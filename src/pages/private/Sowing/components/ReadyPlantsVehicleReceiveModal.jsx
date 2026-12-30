import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined"
import ReplayIcon from "@mui/icons-material/Replay"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { addDaysToYmd, daysBetweenYmd, todayYmd, toYmd, ymdToDdMm } from "../admin-direct-sow/directSowUtils"
import { fetchAllSowingEntries } from "./fetchAllSowingEntries"
import { isPendingEntry } from "./ReceiveSelectedDialog"
import { readyDateOf, readyDateLabel } from "./sowingEntryMeta"
import { arrivedQty, fifoQtyByEntry, orderedQty, pendingRemain, sortPendingFifo } from "./readyPlantsFifo"

const SOWING_SHED_NUMBERS = new Set(["12", "14", "15", "23"])
const NURSERY_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "AN", label: "AN" },
  { id: "CB", label: "CB" },
  { id: "SB", label: "SB" },
]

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

function nurseryToken(row) {
  return String(row?.nurseryCode || "")
    .trim()
    .toUpperCase()
}

function sumQtyMap(qty) {
  return Object.values(qty || {}).reduce(
    (sum, raw) => sum + Math.max(0, parseInt(String(raw || "").replace(/\D/g, ""), 10) || 0),
    0
  )
}

function readyYmd(row) {
  return toYmd(readyDateOf(row))
}

function readyDaysOnRow(row) {
  const ymd = readyYmd(row)
  if (!ymd) return null
  return Math.max(0, daysBetweenYmd(todayYmd(), ymd) ?? 0)
}

function varietyHeadline(row) {
  const variety = String(row?.subtypeName || row?.plantName || "").trim()
  const nursery = nurseryToken(row)
  if (variety && nursery) return `${variety}${nursery}`
  return variety || row?.requestNumber || "Entry"
}

export default function ReadyPlantsVehicleReceiveModal({ open, onClose, onSuccess }) {
  const [loadingPending, setLoadingPending] = useState(false)
  const [pendingRows, setPendingRows] = useState([])
  const [nurseryFilter, setNurseryFilter] = useState("ALL")
  const [vehicleHere, setVehicleHere] = useState(false)
  const [batchNumber, setBatchNumber] = useState("")
  const [shedName, setShedName] = useState("")
  const [readyDate, setReadyDate] = useState("")
  const [ladies, setLadies] = useState("1")
  const [gents, setGents] = useState("0")
  const [totalOnVehicle, setTotalOnVehicle] = useState("")
  const [qty, setQty] = useState({})
  const [sheds, setSheds] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const wasOpen = useRef(false)
  const skipFifo = useRef(false)

  const filteredRows = useMemo(() => {
    const base = pendingRows.filter(isPendingEntry)
    if (nurseryFilter === "ALL") return base
    return base.filter((row) => nurseryToken(row) === nurseryFilter)
  }, [pendingRows, nurseryFilter])

  useEffect(() => {
    if (open && !wasOpen.current) {
      setNurseryFilter("ALL")
      setVehicleHere(false)
      setBatchNumber("")
      setShedName("")
      setLadies("1")
      setGents("0")
      setTotalOnVehicle("")
      setQty({})
      setError("")
      setReadyDate("")
    }
    wasOpen.current = open
  }, [open])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    ;(async () => {
      setLoadingPending(true)
      setError("")
      try {
        const rows = await fetchAllSowingEntries({
          readyPlantsReceived: "false",
          sort: "sowDate",
          dir: "asc",
        })
        if (cancelled) return
        const pending = rows.filter(isPendingEntry)
        setPendingRows(pending)
        const dates = pending.map((row) => toYmd(readyDateOf(row))).filter(Boolean)
        setReadyDate((prev) => prev || dates[0] || todayYmd())
      } catch (e) {
        if (!cancelled) {
          setPendingRows([])
          setError(e?.response?.data?.message || e?.message || "Failed to load pending entries")
        }
      } finally {
        if (!cancelled) setLoadingPending(false)
      }
    })()
    return () => {
      cancelled = true
    }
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

  useEffect(() => {
    if (!open || skipFifo.current) {
      skipFifo.current = false
      return
    }
    const total = Math.max(0, parseInt(String(totalOnVehicle).replace(/\D/g, ""), 10) || 0)
    if (!total || !filteredRows.length) {
      if (!total) setQty(Object.fromEntries(filteredRows.map((row) => [String(row._id), ""])))
      return
    }
    setQty(fifoQtyByEntry(filteredRows, total, readyYmd))
  }, [open, totalOnVehicle, filteredRows, nurseryFilter])

  const allocated = sumQtyMap(qty)
  const vehicleTotal = Math.max(0, parseInt(String(totalOnVehicle).replace(/\D/g, ""), 10) || 0)

  const applyFifo = () => {
    skipFifo.current = false
    const total = Math.max(0, parseInt(String(totalOnVehicle).replace(/\D/g, ""), 10) || 0)
    setQty(fifoQtyByEntry(filteredRows, total, readyYmd))
  }

  const patchQty = (id, value) => {
    skipFifo.current = true
    setQty((prev) => ({ ...prev, [id]: value.replace(/[^\d]/g, "") }))
  }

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
    const lines = filteredRows
      .map((row) => ({
        row,
        plants: Math.max(0, parseInt(String(qty[String(row._id)] || "").replace(/\D/g, ""), 10) || 0),
      }))
      .filter((line) => line.plants > 0)
    if (!lines.length) {
      setError("Enter plants on at least one pending entry")
      return
    }

    setSaving(true)
    const saved = []
    try {
      const instance = NetworkManager(API.sowing.SUBMIT_READY_PLANTS_RECEIVE)
      for (const line of lines) {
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
      const plantsSum = lines.reduce((s, l) => s + l.plants, 0)
      Toast.success(
        lines.length > 1
          ? `Truck recorded · ${fmtInline(plantsSum)} plants · ${lines.length} entries`
          : `Truck recorded · ${fmtInline(plantsSum)} plants`
      )
      onSuccess?.()
      onClose?.()
    } catch (e) {
      const msg = e?.response?.data?.message || e?.message || "Failed to receive"
      const prefix = saved.length ? `${saved.length} received. ` : ""
      setError(prefix + msg)
      Toast.error(prefix + msg)
      if (saved.length) {
        setPendingRows((prev) => prev.filter((row) => !saved.includes(String(row._id))))
      }
    } finally {
      setSaving(false)
    }
  }

  const readyDays = Math.max(0, daysBetweenYmd(todayYmd(), readyDate) ?? 0)

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="md"
      PaperProps={{
        sx: {
          borderRadius: 3,
          overflow: "hidden",
          border: "1px solid #fed7aa",
          boxShadow: "0 24px 48px rgba(205, 102, 0, 0.12)",
        },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "flex-start",
          gap: 1.5,
          pr: 1,
          py: 2,
          background: "linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)",
          borderBottom: "1px solid #fed7aa",
        }}
      >
        <Box
          sx={{
            width: 44,
            height: 44,
            borderRadius: 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            bgcolor: "#cd6600",
            color: "#fff",
            flexShrink: 0,
          }}
        >
          <LocalShippingOutlinedIcon />
        </Box>
        <Box flex={1}>
          <Typography fontWeight={900} fontSize={18} color="#9a3412">
            Vehicle received
          </Typography>
          <Typography variant="body2" color="text.secondary" fontWeight={600}>
            Pick nursery · FIFO on earliest ready day first · edit any line before saving
          </Typography>
        </Box>
        <IconButton onClick={onClose} disabled={saving} size="small" sx={{ mt: -0.5 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ bgcolor: "#fafafa", borderColor: "#fed7aa" }}>
        {loadingPending ? (
          <Box py={5} display="flex" justifyContent="center">
            <CircularProgress size={32} sx={{ color: "#cd6600" }} />
          </Box>
        ) : (
          <Stack spacing={2} pt={1}>
            {error ? <Alert severity="error">{error}</Alert> : null}

            <Box
              sx={{
                p: 1.5,
                borderRadius: 2,
                border: "1px solid #fed7aa",
                bgcolor: "#fff",
              }}
            >
              <Typography fontWeight={800} fontSize={13} color="#9a3412" mb={1}>
                Nursery
              </Typography>
              <ToggleButtonGroup
                exclusive
                value={nurseryFilter}
                onChange={(_, next) => next && setNurseryFilter(next)}
                size="small"
                sx={{
                  flexWrap: "wrap",
                  gap: 0.75,
                  "& .MuiToggleButtonGroup-grouped": {
                    border: "1px solid #fdba74 !important",
                    borderRadius: "8px !important",
                    mx: 0,
                    textTransform: "none",
                    fontWeight: 800,
                    color: "#9a3412",
                    "&.Mui-selected": {
                      bgcolor: "#cd6600",
                      color: "#fff",
                      "&:hover": { bgcolor: "#a65200" },
                    },
                  },
                }}
              >
                {NURSERY_FILTERS.map((opt) => (
                  <ToggleButton key={opt.id} value={opt.id}>
                    {opt.label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
              <Stack direction="row" spacing={1} mt={1.25} flexWrap="wrap" useFlexGap>
                <Chip
                  size="small"
                  label={`${filteredRows.length} pending`}
                  sx={{ fontWeight: 800, bgcolor: "#ffedd5", color: "#9a3412" }}
                />
                {vehicleTotal > 0 ? (
                  <Chip
                    size="small"
                    label={`Allocated ${fmtInline(allocated)} / ${fmtInline(vehicleTotal)}`}
                    color={allocated === vehicleTotal ? "success" : allocated > vehicleTotal ? "error" : "warning"}
                    sx={{ fontWeight: 800 }}
                  />
                ) : null}
              </Stack>
            </Box>

            {!filteredRows.length ? (
              <Alert severity="info" sx={{ borderRadius: 2 }}>
                No pending ready-plants entries{nurseryFilter !== "ALL" ? ` for ${nurseryFilter}` : ""}.
              </Alert>
            ) : null}

            <Box
              sx={{
                p: 1.5,
                borderRadius: 2,
                border: "1px solid #e5e7eb",
                bgcolor: "#fff",
              }}
            >
              <Typography fontWeight={800} fontSize={13} mb={1.25}>
                Truck details
              </Typography>
              <Stack spacing={1.25}>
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
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
                  <TextField
                    label="Plants on this vehicle"
                    value={totalOnVehicle}
                    onChange={(e) => setTotalOnVehicle(e.target.value.replace(/[^\d]/g, ""))}
                    size="small"
                    fullWidth
                    inputMode="numeric"
                    helperText="FIFO fills earliest ready day first (29 Dec before 12 Jan) — change any row after"
                  />
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<ReplayIcon />}
                    onClick={applyFifo}
                    disabled={!vehicleTotal || !filteredRows.length}
                    sx={{
                      textTransform: "none",
                      fontWeight: 800,
                      whiteSpace: "nowrap",
                      borderColor: "#cd6600",
                      color: "#cd6600",
                      alignSelf: { xs: "stretch", sm: "center" },
                      minWidth: { sm: 140 },
                    }}
                  >
                    Redo FIFO
                  </Button>
                </Stack>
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
              </Stack>
            </Box>

            {filteredRows.length > 0 ? (
              <Box>
                <Typography fontWeight={800} fontSize={13} color="#9a3412" mb={1}>
                  Pending entries · earliest ready first
                </Typography>
                <Stack spacing={1} sx={{ maxHeight: 340, overflow: "auto", pr: 0.5 }}>
                  {sortPendingFifo(filteredRows, readyYmd).map((row, index) => {
                    const rd = readyDaysOnRow(row)
                    const readyLabel = readyDateLabel(row)
                    const fifoLead = index === 0 && vehicleTotal > 0
                    return (
                      <Box
                        key={row._id}
                        sx={{
                          p: 1.25,
                          border: fifoLead ? "2px solid #0f766e" : "1px solid #fed7aa",
                          borderRadius: 2,
                          bgcolor: fifoLead ? "#ecfdf5" : "#fff7ed",
                          boxShadow: fifoLead ? "0 0 0 1px rgba(15,118,110,0.15)" : "none",
                        }}
                      >
                        <Stack
                          direction={{ xs: "column", sm: "row" }}
                          spacing={1}
                          alignItems={{ sm: "center" }}
                        >
                          <Box flex={1} minWidth={0}>
                            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap mb={0.5}>
                              <Chip
                                size="small"
                                label={
                                  rd != null && readyLabel
                                    ? `Ready · ${readyLabel} · ${rd}d`
                                    : readyLabel
                                      ? `Ready · ${readyLabel}`
                                      : "Ready date —"
                                }
                                sx={{
                                  fontWeight: 900,
                                  fontSize: 12,
                                  height: 26,
                                  bgcolor: "#0f766e",
                                  color: "#fff",
                                  "& .MuiChip-label": { px: 1.25 },
                                }}
                              />
                              {fifoLead ? (
                                <Chip
                                  size="small"
                                  label="FIFO starts here"
                                  sx={{
                                    fontWeight: 800,
                                    fontSize: 11,
                                    height: 24,
                                    bgcolor: "#ccfbf1",
                                    color: "#115e59",
                                  }}
                                />
                              ) : null}
                            </Stack>
                            <Typography fontWeight={900} fontSize={14} noWrap color="#9a3412">
                              {varietyHeadline(row)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" fontWeight={700}>
                              {row.requestNumber} · ordered {fmtInline(orderedQty(row))} · received{" "}
                              {fmtInline(arrivedQty(row))}
                              {pendingRemain(row) > 0 ? ` · due ${fmtInline(pendingRemain(row))}` : ""}
                            </Typography>
                          </Box>
                          <TextField
                            label="On this truck"
                            value={qty[String(row._id)] || ""}
                            onChange={(e) => patchQty(String(row._id), e.target.value)}
                            size="small"
                            inputMode="numeric"
                            sx={{ width: { xs: "100%", sm: 150 } }}
                          />
                        </Stack>
                      </Box>
                    )
                  })}
                </Stack>
              </Box>
            ) : null}

            <Alert severity="info" icon={false} sx={{ py: 0.75, borderRadius: 2, bgcolor: "#eff6ff", color: "#1e40af" }}>
              Sowing stays <strong>pending</strong> until <strong>Received complete</strong>. You can put more plants on
              one line than still due (e.g. 4,000 on a single entry).
            </Alert>
          </Stack>
        )}
      </DialogContent>
      <DialogActions
        sx={{
          px: 2.5,
          py: 1.75,
          bgcolor: "#fff",
          borderTop: "1px solid #fed7aa",
          gap: 1,
        }}
      >
        <Button onClick={onClose} disabled={saving} sx={{ textTransform: "none", fontWeight: 700 }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disableElevation
          onClick={submit}
          disabled={saving || loadingPending || !filteredRows.length}
          sx={{
            textTransform: "none",
            fontWeight: 800,
            px: 2.5,
            bgcolor: "#cd6600",
            "&:hover": { bgcolor: "#a65200" },
          }}
        >
          {saving ? (
            <CircularProgress size={18} color="inherit" />
          ) : (
            `Record truck${allocated > 0 ? ` · ${fmtInline(allocated)} plants` : ""}`
          )}
        </Button>
      </DialogActions>
    </Dialog>
  )
}