import React, { useEffect, useRef, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { addDaysToYmd, daysBetweenYmd, todayYmd, toYmd, ymdToDdMm } from "../admin-direct-sow/directSowUtils"
import { readyDateOf } from "./sowingEntryMeta"

const SOWING_SHED_NUMBERS = new Set(["12", "14", "15", "23"])

export function isPendingEntry(row) {
  if (!row) return false
  if (row.readyPlantsReceived === false || row.readyPlantsPending === true) return true
  return /^pending/i.test(String(row.shedName || ""))
}

export function ReceivedButton({ disabled, onClick }) {
  return (
    <Button
      size="small"
      variant="contained"
      disableElevation
      disabled={disabled}
      onClick={onClick}
      sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#cd6600", "&:hover": { bgcolor: "#a65200" } }}
    >
      Truck received
    </Button>
  )
}

export function CompleteButton({ disabled, onClick }) {
  return (
    <Button
      size="small"
      variant="outlined"
      disabled={disabled}
      onClick={onClick}
      sx={{ textTransform: "none", fontWeight: 800, color: "#9a3412", borderColor: "#fdba74" }}
    >
      Received complete
    </Button>
  )
}

export function VarietyLead({ row, old, picked, onToggle }) {
  const pending = isPendingEntry(row)
  return (
    <>
      {pending ? (
        <Checkbox
          size="small"
          checked={Boolean(picked[String(row._id)])}
          onClick={(event) => event.stopPropagation()}
          onChange={() => onToggle(String(row._id))}
          sx={{ p: 0.25, mr: 0.5 }}
        />
      ) : null}
      {row.subtypeName || row.plantName}
      {row.entryKind === "komb" || row.entryKind === "excess" ? (
        <Typography
          component="span"
          sx={{
            ml: 0.75,
            px: 0.75,
            py: 0.15,
            borderRadius: 1,
            fontSize: 11,
            fontWeight: 800,
            color: row.entryKind === "komb" ? "#9a3412" : "#c2410c",
            bgcolor: row.entryKind === "komb" ? "#ffedd5" : "#fff7ed",
          }}
        >
          {row.entryKind === "komb" ? "Komb" : "Excess"}
        </Typography>
      ) : null}
      {pending ? <PendingMark /> : null}
      {old ? (
        <span style={{ marginLeft: 6, display: "inline-flex", verticalAlign: "middle" }}>
          {old}
        </span>
      ) : null}
    </>
  )
}

export function PendingMark() {
  return (
    <Typography
      component="span"
      sx={{
        ml: 0.75,
        px: 0.75,
        py: 0.15,
        borderRadius: 1,
        fontSize: 11,
        fontWeight: 800,
        color: "#9a3412",
        bgcolor: "#ffedd5",
      }}
    >
      Pending
    </Typography>
  )
}

function parsePagedList(res) {
  const body = res?.data
  const nested = body?.data?.data
  if (Array.isArray(nested)) return nested
  if (Array.isArray(body?.data)) return body.data
  if (Array.isArray(body)) return body
  return []
}

function shedOption(row) {
  const name = String(row?.name || row?.title || "").trim()
  const loc = String(row?.location || row?.number || "").trim()
  const value = name || loc
  if (!value) return null
  const label = name && loc && name !== loc ? `${name} — ${loc}` : value
  return { value, label }
}

function fmtInline(n) {
  return Number(n || 0).toLocaleString("en-IN")
}

function orderedQty(row) {
  return Math.max(0, Math.floor(Number(row?.sowedQuantity ?? row?.plantsSowed) || 0))
}

function arrivedQty(row) {
  return Math.max(0, Math.floor(Number(row?.plantsReceived) || 0))
}

/**
 * One truck for the checked pending sowing entries.
 * Each row stays its own entry and keeps its own received quantity.
 */
export default function ReceiveSelectedDialog({ open, rows, onClose, onDone }) {
  const [vehicleHere, setVehicleHere] = useState(false)
  const [batchNumber, setBatchNumber] = useState("")
  const [shedName, setShedName] = useState("")
  const [readyDate, setReadyDate] = useState("")
  const [ladies, setLadies] = useState("1")
  const [gents, setGents] = useState("0")
  const [qty, setQty] = useState({})
  const [sheds, setSheds] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const wasOpen = useRef(false)

  useEffect(() => {
    if (open && !wasOpen.current) {
      setVehicleHere(false)
      setBatchNumber("")
      setShedName("")
      setLadies("1")
      setGents("0")
      setError("")
      const dates = rows.map((row) => toYmd(readyDateOf(row))).filter(Boolean)
      setReadyDate(dates[0] || "")
      setQty(Object.fromEntries(rows.map((row) => [String(row._id), ""])))
    }
    wasOpen.current = open
  }, [open, rows])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    ;(async () => {
      try {
        const shadeRes = await NetworkManager(API.SHADE.GET_SHADES).request(
          {},
          { page: 1, limit: 500, status: "true" }
        )
        if (cancelled) return
        const options = parsePagedList(shadeRes)
          .filter(
            (shed) =>
              shed?.isActive !== false &&
              SOWING_SHED_NUMBERS.has(String(shed?.number ?? "").trim())
          )
          .map(shedOption)
          .filter(Boolean)
        setSheds(options)
      } catch {
        if (!cancelled) setSheds([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open])

  const submit = async () => {
    setError("")
    if (!vehicleHere) {
      setError("Check Vehicle is here")
      return
    }
    const batch = batchNumber.trim()
    if (!batch || /^PENDING-/i.test(batch)) {
      setError("Enter the truck batch number")
      return
    }
    if (!shedName || /^pending/i.test(shedName)) {
      setError("Select shed")
      return
    }
    if (!readyDate) {
      setError("Enter ready date")
      return
    }
    const labL = Math.max(0, parseInt(String(ladies).replace(/\D/g, ""), 10) || 0)
    const labG = Math.max(0, parseInt(String(gents).replace(/\D/g, ""), 10) || 0)
    if (labL + labG < 1) {
      setError("Enter women or men")
      return
    }
    const ready = rows
      .map((row) => ({
        row,
        plants: Math.max(0, parseInt(String(qty[String(row._id)] || "").replace(/\D/g, ""), 10) || 0),
      }))
      .filter((line) => line.plants > 0)
    if (ready.length !== rows.length) {
      setError("Enter a quantity for each selected entry")
      return
    }

    setSaving(true)
    const saved = []
    try {
      const instance = NetworkManager(API.sowing.SUBMIT_READY_PLANTS_RECEIVE)
      for (const line of ready) {
        const requestId = line.row.sowingRequestId || line.row.requestId
        if (!requestId) throw new Error(`${line.row.requestNumber || "Entry"} has no request id`)
        const res = await instance.request({
          requestId,
          batchNumber: batch,
          plants: line.plants,
          shedName,
          readyDate,
          laboursLadies: labL,
          laboursGents: labG,
        })
        if (res?.data?.success === false) {
          throw new Error(res.data.message || "Receive failed")
        }
        saved.push(String(line.row._id))
      }
      Toast.success(ready.length > 1 ? `${ready.length} trucks recorded` : "Truck recorded")
      onDone?.(saved)
    } catch (e) {
      const msg = e?.response?.data?.message || e?.message || "Failed to receive"
      const prefix = saved.length ? `${saved.length} received. ` : ""
      setError(prefix + msg)
      Toast.error(prefix + msg)
      if (saved.length) onDone?.(saved, true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 900 }}>
        Truck received
        <Typography variant="body2" color="text.secondary" fontWeight={700}>
          Adds to Received. The sowing stays pending until Received complete.
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.25} pt={0.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <FormControlLabel
            control={
              <Checkbox
                checked={vehicleHere}
                onChange={(e) => setVehicleHere(e.target.checked)}
                sx={{ color: "#cd6600", "&.Mui-checked": { color: "#cd6600" } }}
              />
            }
            label={<Typography fontWeight={800}>Vehicle is here</Typography>}
          />
          <TextField
            label="Batch number"
            value={batchNumber}
            onChange={(e) => setBatchNumber(e.target.value)}
            fullWidth
            size="small"
          />
          <TextField
            select
            label="Shed"
            value={shedName}
            onChange={(e) => setShedName(e.target.value)}
            fullWidth
            size="small"
          >
            {sheds.map((shed) => (
              <MenuItem key={shed.value} value={shed.value}>
                {shed.label}
              </MenuItem>
            ))}
          </TextField>
          {(() => {
            const readyDays = Math.max(0, daysBetweenYmd(todayYmd(), readyDate) ?? 0)
            return (
              <Stack direction="row" spacing={1.25}>
                <TextField
                  label="Ready days"
                  value={readyDate ? String(readyDays) : ""}
                  onChange={(e) => {
                    const n = Math.max(0, parseInt(e.target.value.replace(/\D/g, ""), 10) || 0)
                    setReadyDate(addDaysToYmd(todayYmd(), n))
                  }}
                  size="small"
                  inputMode="numeric"
                  sx={{ width: 130 }}
                />
                <TextField
                  label="Ready date"
                  type="date"
                  value={readyDate}
                  onChange={(e) => setReadyDate(e.target.value)}
                  fullWidth
                  size="small"
                  InputLabelProps={{ shrink: true }}
                  helperText={readyDate ? `${ymdToDdMm(readyDate)} · ${readyDays} days` : " "}
                />
              </Stack>
            )
          })()}
          <Stack direction="row" spacing={1.5}>
            <TextField
              label="Women"
              value={ladies}
              onChange={(e) => setLadies(e.target.value.replace(/[^\d]/g, ""))}
              fullWidth
              size="small"
            />
            <TextField
              label="Men"
              value={gents}
              onChange={(e) => setGents(e.target.value.replace(/[^\d]/g, ""))}
              fullWidth
              size="small"
            />
          </Stack>
          {rows.map((row) => (
            <Box
              key={row._id}
              sx={{ p: 1.25, border: "1px solid #fed7aa", borderRadius: 2, bgcolor: "#fff7ed" }}
            >
              <Typography fontWeight={800} fontSize={13}>
                {row.subtypeName || row.plantName} · {row.requestNumber}
              </Typography>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                Ordered {fmtInline(orderedQty(row))} · Received {fmtInline(arrivedQty(row))}
              </Typography>
              <TextField
                label="Plants on this truck"
                value={qty[String(row._id)] || ""}
                onChange={(e) =>
                  setQty((prev) => ({
                    ...prev,
                    [String(row._id)]: e.target.value.replace(/[^\d]/g, ""),
                  }))
                }
                fullWidth
                size="small"
                sx={{ mt: 1 }}
              />
            </Box>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} disabled={saving} sx={{ textTransform: "none", fontWeight: 700 }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disableElevation
          onClick={submit}
          disabled={saving || !rows.length}
          sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#cd6600", "&:hover": { bgcolor: "#a65200" } }}
        >
          {saving ? <CircularProgress size={16} color="inherit" /> : `Record truck${rows.length > 1 ? ` · ${rows.length}` : ""}`}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function needsShed(row) {
  return /^pending/i.test(String(row?.shedName || ""))
}

/** Pending rows only. Opens the order size for loading. Sowed does not change. */
export function CompleteReceiveDialog({ open, rows, onClose, onDone }) {
  const [shedName, setShedName] = useState("")
  const [sheds, setSheds] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const wasOpen = useRef(false)
  const shedRequired = rows.some(needsShed)

  useEffect(() => {
    if (open && !wasOpen.current) {
      setShedName("")
      setError("")
    }
    wasOpen.current = open
  }, [open])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    ;(async () => {
      try {
        const shadeRes = await NetworkManager(API.SHADE.GET_SHADES).request(
          {},
          { page: 1, limit: 500, status: "true" }
        )
        if (cancelled) return
        setSheds(
          parsePagedList(shadeRes)
            .filter(
              (shed) =>
                shed?.isActive !== false &&
                SOWING_SHED_NUMBERS.has(String(shed?.number ?? "").trim())
            )
            .map(shedOption)
            .filter(Boolean)
        )
      } catch {
        if (!cancelled) setSheds([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open])

  const submit = async () => {
    setError("")
    if (!rows.length) return
    if (shedRequired && (!shedName || /^pending/i.test(shedName))) {
      setError("Select shed")
      return
    }
    setSaving(true)
    const saved = []
    try {
      const instance = NetworkManager(API.sowing.SUBMIT_READY_PLANTS_RECEIVE_COMPLETE)
      for (const row of rows) {
        const requestId = row.sowingRequestId || row.requestId
        if (!requestId) throw new Error(`${row.requestNumber || "Entry"} has no request id`)
        const res = await instance.request({
          requestId,
          ...(shedName ? { shedName } : {}),
        })
        if (res?.data?.success === false) {
          throw new Error(res.data.message || "Complete failed")
        }
        saved.push(String(row._id))
      }
      Toast.success(rows.length > 1 ? `${rows.length} entries received complete` : "Received complete")
      onDone?.(saved)
    } catch (e) {
      const msg = e?.response?.data?.message || e?.message || "Failed to complete"
      const prefix = saved.length ? `${saved.length} completed. ` : ""
      setError(prefix + msg)
      Toast.error(prefix + msg)
      if (saved.length) onDone?.(saved, true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 900 }}>
        Received complete
        <Typography variant="body2" color="text.secondary" fontWeight={700}>
          The order size stays. This sowing can be loaded.
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.25} pt={0.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          {rows.map((row) => (
            <Typography key={row._id} fontWeight={800} fontSize={13}>
              {row.subtypeName || row.plantName} · {row.requestNumber} · ordered{" "}
              {fmtInline(orderedQty(row))} · received {fmtInline(arrivedQty(row))}
            </Typography>
          ))}
          {shedRequired ? (
            <TextField
              select
              label="Shed"
              value={shedName}
              onChange={(e) => setShedName(e.target.value)}
              fullWidth
              size="small"
            >
              {sheds.map((shed) => (
                <MenuItem key={shed.value} value={shed.value}>
                  {shed.label}
                </MenuItem>
              ))}
            </TextField>
          ) : (
            <Alert severity="info" sx={{ py: 0.5 }}>
              Shed stays the one already on the sowing, or the latest truck.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} disabled={saving} sx={{ textTransform: "none", fontWeight: 700 }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disableElevation
          onClick={submit}
          disabled={saving || !rows.length}
          sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#cd6600", "&:hover": { bgcolor: "#a65200" } }}
        >
          {saving ? <CircularProgress size={16} color="inherit" /> : "Received complete"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
