import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  MenuItem,
  Typography,
} from "@mui/material"
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded"
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded"
import WarehouseRoundedIcon from "@mui/icons-material/WarehouseRounded"
import CloseRoundedIcon from "@mui/icons-material/CloseRounded"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { useIsOfficeAdmin, useIsSuperAdmin } from "utils/roleUtils"
import MachineTimeField, {
  EMPTY_CLOCK,
  durationLabel,
  machineMinutes,
  toClock24,
} from "./MachineTimeField"
import { plantsLeft, sowAllEntry } from "./sowAllPayload"
import { cropPool, findSmartShed, shedWouldOverflowMix } from "../smartShedWarn"

const SOWING_SHED_NUMBERS = new Set(["12", "14", "15", "23"])

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN")

function todayYmd() {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  return `${yyyy}-${mm}-${dd}`
}

function parsePagedList(res) {
  const body = res?.data
  const nested = body?.data?.data
  if (Array.isArray(nested)) return nested
  if (Array.isArray(body?.data)) return body.data
  if (Array.isArray(body)) return body
  return []
}

const fieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: 2,
    bgcolor: "#fff",
    "& fieldset": { borderColor: "#d1fae5" },
    "&:hover fieldset": { borderColor: "#5eead4" },
    "&.Mui-focused fieldset": { borderColor: "#0f766e", borderWidth: 1.5 },
  },
  "& .MuiInputLabel-root.Mui-focused": { color: "#0f766e" },
}

function FieldCard({ icon, label, children }) {
  return (
    <Box
      sx={{
        p: 1.25,
        borderRadius: 2.5,
        bgcolor: "#f0fdfa",
        border: "1px solid #ccfbf1",
        minWidth: 0,
      }}
    >
      <Stack direction="row" alignItems="center" spacing={0.6} mb={0.75}>
        {icon}
        <Typography fontSize="0.72rem" fontWeight={800} letterSpacing={0.4} color="#0f766e">
          {label}
        </Typography>
      </Stack>
      {children}
    </Box>
  )
}

function houseOption(row) {
  const name = String(row?.name || row?.title || row?.pollyHouseName || "").trim()
  const loc = String(row?.location || row?.number || "").trim()
  const value = name || loc || String(row?._id || "")
  if (!value) return null
  const label = name && loc && name !== loc ? `${name} — ${loc}` : name || loc || value
  return { value, label }
}

export default function SowAllTable({ open = false, onClose, refreshToken = 0, onSowed }) {
  const canSow = useIsSuperAdmin() || useIsOfficeAdmin()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [rows, setRows] = useState([])
  const [sowed, setSowed] = useState({})
  const [status, setStatus] = useState({})
  const [error, setError] = useState("")
  const [sheds, setSheds] = useState([])
  const [shedName, setShedName] = useState("")
  const [smartSheds, setSmartSheds] = useState([])
  const [labour, setLabour] = useState("")
  const [machineStart, setMachineStart] = useState(EMPTY_CLOCK)
  const [machineEnd, setMachineEnd] = useState(EMPTY_CLOCK)

  const load = useCallback(async (keepStatus = false) => {
    setLoading(true)
    setError("")
    try {
      const res = await NetworkManager(API.sowing.GET_ISSUED_SOWING_QUEUE).request()
      const body = res?.data
      const list = (body?.success && Array.isArray(body.data) ? body.data : []).filter(
        (row) => plantsLeft(row) > 0
      )
      if (!body?.success) setError(body?.message || "Could not load issued sowing")
      setRows(list)
      setSowed((prev) => {
        const next = {}
        for (const row of list) {
          const id = String(row._id)
          next[id] = prev[id] != null ? prev[id] : String(plantsLeft(row) || "")
        }
        return next
      })
      if (!keepStatus) setStatus({})
    } catch (err) {
      setRows([])
      setError(err?.response?.data?.message || err?.message || "Could not load issued sowing")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!canSow || !open) return
    load()
  }, [canSow, open, load, refreshToken])

  useEffect(() => {
    if (!canSow || !open) return
    let cancelled = false
    ;(async () => {
      try {
        const shadeRes = await NetworkManager(API.SHADE.GET_SHADES).request(
          {},
          { page: 1, limit: 500, status: "true" }
        )
        if (cancelled) return
        const seen = new Set()
        const options = parsePagedList(shadeRes)
          .filter(
            (s) => s?.isActive !== false && SOWING_SHED_NUMBERS.has(String(s?.number ?? "").trim())
          )
          .map(houseOption)
          .filter(Boolean)
          .filter((o) => {
            if (seen.has(o.value)) return false
            seen.add(o.value)
            return true
          })
        setSheds(options)
      } catch {
        if (!cancelled) setSheds([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [canSow, open])

  useEffect(() => {
    if (!canSow || !open) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await NetworkManager(API.sowing.GET_SMART_SHED).request()
        if (!cancelled && res?.data?.success) setSmartSheds(res.data.sheds || [])
      } catch {
        if (!cancelled) setSmartSheds([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [canSow, open])

  const start24 = toClock24(machineStart)
  const end24 = toClock24(machineEnd)

  const plan = useMemo(() => {
    return rows
      .map((row) => {
        const id = String(row._id)
        const entry = sowAllEntry({
          row,
          plantsSowed: sowed[id],
          common: {
            shedName,
            labour,
            sowDate: todayYmd(),
            machineStart: start24,
            machineEnd: end24,
          },
        })
        return entry ? { id, row, ...entry } : null
      })
      .filter(Boolean)
  }, [rows, sowed, shedName, labour, start24, end24])

  const partialCount = plan.filter((item) => item.partial).length
  const sowAdds = plan.reduce(
    (sum, item) => {
      const pool = cropPool(item.row?.plantName)
      if (pool === "papaya") sum.papaya += item.payload.plantsSowed
      if (pool === "melon") sum.melon += item.payload.plantsSowed
      return sum
    },
    { papaya: 0, melon: 0 }
  )
  const shedOverflow = shedWouldOverflowMix(findSmartShed(smartSheds, shedName), sowAdds.papaya, sowAdds.melon)

  const sowAll = async () => {
    if (!shedName.trim() || !start24 || !end24) {
      Toast.error("Enter machine start, machine end, and shed")
      return
    }
    if (!plan.length) {
      Toast.error("Enter plants sowed on at least one row")
      return
    }
    setSaving(true)
    setStatus({})
    let ok = 0
    for (const item of plan) {
      try {
        const res = await NetworkManager(API.sowing.COMPLETE_SOWING_REQUEST).request(item.payload, {
          pathParams: [item.id],
        })
        const body = res?.data
        if (body?.success) {
          ok += 1
          const data = body.data || {}
          const note = data.sowingIncomplete
            ? `Partial · ${fmt(data.partialPlants || 0)} held · ${data.waitingOrders || 0} still open`
            : "Sown"
          setStatus((prev) => ({ ...prev, [item.id]: { ok: true, note } }))
        } else {
          setStatus((prev) => ({
            ...prev,
            [item.id]: { ok: false, note: body?.message || "Failed" },
          }))
        }
      } catch (err) {
        setStatus((prev) => ({
          ...prev,
          [item.id]: { ok: false, note: err?.response?.data?.message || err?.message || "Failed" },
        }))
      }
    }
    setSaving(false)
    if (ok > 0) {
      Toast.success(`Sowed ${ok} of ${plan.length}`)
      onSowed?.()
      load(true)
    } else {
      Toast.error("Nothing was sowed")
    }
  }

  if (!canSow) return null

  const ran = start24 && end24 ? durationLabel(machineMinutes(start24, end24)) : ""

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="lg"
      PaperProps={{
        sx: {
          borderRadius: 3,
          overflow: "hidden",
          border: "1px solid #99f6e4",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
        },
      }}
    >
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ sm: "center" }}
        gap={1.5}
        sx={{
          px: 2.5,
          py: 2,
          color: "#fff",
          background: "linear-gradient(120deg, #0f766e 0%, #0d9488 58%, #115e59 100%)",
        }}
      >
        <Box>
          <Typography fontWeight={900} fontSize="1.25rem" lineHeight={1.2}>
            Sow all
          </Typography>
          <Typography fontSize="0.82rem" fontWeight={600} sx={{ color: "#ccfbf1", mt: 0.35 }}>
            Issued requests that still have plants to sow. Lower the sowed number for a partial sow.
          </Typography>
        </Box>
        <Button
          variant="contained"
          disabled={saving || loading || !rows.length}
          onClick={sowAll}
          sx={{
            textTransform: "none",
            fontWeight: 900,
            px: 2.5,
            py: 1,
            borderRadius: 2,
            bgcolor: "#fff",
            color: "#0f766e",
            boxShadow: "none",
            flexShrink: 0,
            "&:hover": { bgcolor: "#f0fdfa", boxShadow: "none" },
            "&.Mui-disabled": { bgcolor: "rgba(255,255,255,0.45)", color: "#115e59" },
          }}
        >
          {saving ? "Sowing…" : partialCount ? `Sow all · ${partialCount} partial` : "Sow all"}
        </Button>
        <IconButton
          onClick={onClose}
          disabled={saving}
          aria-label="Close"
          sx={{ color: "#fff", alignSelf: "flex-start" }}
        >
          <CloseRoundedIcon />
        </IconButton>
      </Stack>

      <Box sx={{ p: 2, bgcolor: "#f8fffd", overflow: "auto" }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1.3fr 1.3fr 0.7fr 1fr" },
            gap: 1.25,
            mb: 2,
          }}
        >
          <FieldCard
            label="Machine start"
            icon={<AccessTimeRoundedIcon sx={{ fontSize: 16, color: "#0f766e" }} />}
          >
            <MachineTimeField
              hideLabel
              label="Machine start"
              value={machineStart}
              onChange={setMachineStart}
              disabled={saving}
              inputSx={fieldSx}
            />
          </FieldCard>
          <FieldCard
            label={ran ? `Machine end · ${ran}` : "Machine end"}
            icon={<AccessTimeRoundedIcon sx={{ fontSize: 16, color: "#0f766e" }} />}
          >
            <MachineTimeField
              hideLabel
              label="Machine end"
              value={machineEnd}
              onChange={setMachineEnd}
              disabled={saving}
              inputSx={fieldSx}
            />
          </FieldCard>
          <FieldCard label="Labour" icon={<GroupsRoundedIcon sx={{ fontSize: 16, color: "#0f766e" }} />}>
            <TextField
              placeholder="0"
              type="number"
              size="small"
              fullWidth
              value={labour}
              onChange={(e) => setLabour(e.target.value)}
              disabled={saving}
              inputProps={{ min: 0 }}
              sx={fieldSx}
            />
          </FieldCard>
          <FieldCard label="Shed" icon={<WarehouseRoundedIcon sx={{ fontSize: 16, color: "#0f766e" }} />}>
            <TextField
              select
              size="small"
              fullWidth
              value={shedName}
              onChange={(e) => setShedName(e.target.value)}
              disabled={saving}
              sx={fieldSx}
            >
              <MenuItem value="">Select shed</MenuItem>
              {sheds.map((shed) => (
                <MenuItem key={shed.value} value={shed.value}>
                  {shed.label}
                </MenuItem>
              ))}
            </TextField>
            {shedOverflow ? (
              <Alert severity="warning" sx={{ mt: 1, py: 0.25 }}>
                This sow would push the shed over 100% of its shared papaya and watermelon space. You can still save.
              </Alert>
            ) : null}
          </FieldCard>
        </Box>

        {error ? (
          <Alert severity="error" sx={{ mb: 1.5, borderRadius: 2 }}>
            {error}
          </Alert>
        ) : null}

        {loading ? (
          <Box display="flex" justifyContent="center" py={4}>
            <CircularProgress size={26} sx={{ color: "#0f766e" }} />
          </Box>
        ) : rows.length === 0 ? (
          <Alert severity="info" sx={{ borderRadius: 2 }}>
            No issued request still has plants to sow.
          </Alert>
        ) : (
          <Box sx={{ borderRadius: 2.5, overflow: "hidden", border: "1px solid #d1fae5", bgcolor: "#fff" }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: "#f0fdfa" }}>
                  {["Plant", "Variety", "Plants", "Sowed"].map((label) => (
                    <TableCell
                      key={label}
                      align={label === "Plants" || label === "Sowed" ? "right" : "left"}
                      sx={{
                        fontWeight: 800,
                        fontSize: "0.72rem",
                        letterSpacing: 0.4,
                        color: "#115e59",
                        borderBottom: "1px solid #ccfbf1",
                        width: label === "Sowed" ? 150 : undefined,
                      }}
                    >
                      {label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => {
                  const id = String(row._id)
                  const left = plantsLeft(row)
                  const entered = Math.floor(Number(sowed[id]) || 0)
                  const partial = entered > 0 && entered < left
                  const rowStatus = status[id]
                  return (
                    <TableRow
                      key={id}
                      hover
                      sx={{
                        bgcolor: partial ? "#fffbeb" : "#fff",
                        "&:last-child td": { borderBottom: 0 },
                      }}
                    >
                      <TableCell sx={{ fontWeight: 800, color: "#134e4a" }}>{row.plantName || "—"}</TableCell>
                      <TableCell>
                        <Stack direction="row" alignItems="center" spacing={0.75} flexWrap="wrap">
                          <Typography fontWeight={800} fontSize="0.92rem" color="#1e293b">
                            {row.subtypeName || "—"}
                          </Typography>
                          {partial ? (
                            <Chip
                              size="small"
                              label="Partial"
                              sx={{ height: 20, fontWeight: 800, fontSize: "0.68rem", bgcolor: "#fde68a", color: "#92400e" }}
                            />
                          ) : null}
                        </Stack>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>
                          {row.requestNumber}
                          {row.isExcess ? " · excess" : ""}
                          {row.linkedOrderCount ? ` · ${row.linkedOrderCount} orders` : ""}
                        </Typography>
                        {rowStatus ? (
                          <Typography
                            variant="caption"
                            display="block"
                            fontWeight={800}
                            color={rowStatus.ok ? "#047857" : "#b91c1c"}
                          >
                            {rowStatus.note}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 800, color: "#334155" }}>
                        {fmt(left)}
                      </TableCell>
                      <TableCell align="right">
                        <TextField
                          size="small"
                          type="number"
                          value={sowed[id] ?? ""}
                          disabled={saving}
                          onChange={(e) => setSowed((prev) => ({ ...prev, [id]: e.target.value }))}
                          inputProps={{ min: 0, style: { textAlign: "right", fontWeight: 800 } }}
                          sx={{
                            width: 124,
                            ...fieldSx,
                            "& .MuiOutlinedInput-root": {
                              ...fieldSx["& .MuiOutlinedInput-root"],
                              bgcolor: partial ? "#fff" : "#f0fdf4",
                            },
                          }}
                        />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </Box>
        )}
      </Box>
    </Dialog>
  )
}
