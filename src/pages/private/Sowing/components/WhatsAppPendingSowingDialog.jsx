import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import {
  Add as AddIcon,
  CheckCircle as CheckIcon,
  DeleteOutline as DeleteIcon,
  Remove as MinimizeIcon,
  WarningAmber as WarningIcon,
  WhatsApp as WhatsAppIcon,
} from "@mui/icons-material"
import WhatsAppPendingMinimizedChip from "components/WhatsAppPendingMinimizedChip"
import { API, NetworkManager } from "network/core"

const SOWING_SHED_NUMBERS = new Set(["12", "14", "15", "23"])
/** Dialog is pinned at 200000. The menu must sit above it, or the list opens behind the dialog. */
const SELECT_MENU = {
  disableScrollLock: true,
  slotProps: { root: { style: { zIndex: 200010 } } },
  sx: { zIndex: 200010 },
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
  const number = String(row?.number || "").trim()
  const value = name || number
  if (!value) return null
  const label = name && number && name !== number ? `${name} — ${number}` : value
  return { value, label, number }
}

function shedNumberOf(value) {
  return String(value || "")
    .trim()
    .replace(/\s*no\.?$/i, "")
    .trim()
}

function resolveShed(value, sheds) {
  const raw = String(value || "").trim()
  if (!sheds.length) return raw
  const exact = sheds.find((s) => s.value === raw || s.number === raw)
  if (exact) return exact.value
  const byNumber = sheds.find((s) => s.number === shedNumberOf(raw))
  return byNumber?.value || raw
}

function shedChoices(current, sheds) {
  if (current && !sheds.some((s) => s.value === current)) {
    return [{ value: current, label: current, number: "" }, ...sheds]
  }
  return sheds
}

function emptyRow(defaultShed = "") {
  return {
    rawLine: "",
    rawCrop: "",
    rawVariety: "",
    plantId: "",
    plantName: "",
    subtypeId: "",
    subtypeName: "",
    plantReadyDays: null,
    plantsSowed: 0,
    packetsUsed: 0,
    traySize: 104,
    shedName: defaultShed,
    matchedRequestId: "",
    matchedRequestNumber: "",
    matchStatus: "unmatched",
    matchNote: "Added manually",
  }
}

export default function WhatsAppPendingSowingDialog({ canSow, refreshToken, onApproved }) {
  const [pendingList, setPendingList] = useState([])
  const [catalog, setCatalog] = useState([])
  const [openRequests, setOpenRequests] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [confirmReject, setConfirmReject] = useState(false)
  const [sheds, setSheds] = useState([])
  const [minimized, setMinimized] = useState(false)

  // Editable form state for the active (first) pending slip
  const [sowDate, setSowDate] = useState("")
  const [shedName, setShedName] = useState("")
  const [laboursLadies, setLaboursLadies] = useState(0)
  const [laboursGents, setLaboursGents] = useState(0)
  const [machineStartTime, setMachineStartTime] = useState("")
  const [machineEndTime, setMachineEndTime] = useState("")
  const [items, setItems] = useState([])

  const activeSlip = pendingList[0] || null
  const hasPendingRef = useRef(false)
  const inFlightRef = useRef(false)
  hasPendingRef.current = pendingList.length > 0

  useEffect(() => {
    if (!activeSlip) setMinimized(false)
  }, [activeSlip])

  const loadPending = useCallback(async ({ force = false } = {}) => {
    if (!canSow) return
    // Never refresh while a slip is open — avoids API spam and form resets.
    if (!force && hasPendingRef.current) return
    if (inFlightRef.current) return
    inFlightRef.current = true
    try {
      const res = await NetworkManager(API.sowing.GET_WHATSAPP_PENDING_SOWING).request()
      const data = res?.data || res || {}
      if (data?.success !== false) {
        setPendingList(Array.isArray(data.pending) ? data.pending : [])
        setCatalog(Array.isArray(data.catalog) ? data.catalog : [])
        setOpenRequests(Array.isArray(data.openRequests) ? data.openRequests : [])
      }
    } catch {
      // Silent — next focus / explicit refresh will retry
    } finally {
      inFlightRef.current = false
    }
  }, [canSow])

  // Mount / role / explicit refresh only — no setInterval (was calling every 30s globally).
  useEffect(() => {
    if (!canSow) return undefined
    loadPending({ force: true })
    const onBump = () => loadPending({ force: true })
    const onVisible = () => {
      if (document.visibilityState === "visible") loadPending()
    }
    window.addEventListener("whatsapp-pending-refresh", onBump)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.removeEventListener("whatsapp-pending-refresh", onBump)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [loadPending, refreshToken, canSow])

  useEffect(() => {
    if (!canSow) return undefined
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
  }, [canSow])

  useEffect(() => {
    if (!activeSlip) return
    setError("")
    setConfirmReject(false)
    setSowDate(activeSlip.sowDate || new Date().toISOString().slice(0, 10))
    setShedName(resolveShed(activeSlip.shedName || "", sheds))
    setLaboursLadies(Number(activeSlip.laboursLadies) || 0)
    setLaboursGents(Number(activeSlip.laboursGents) || 0)
    setMachineStartTime(activeSlip.machineStartTime || "")
    setMachineEndTime(activeSlip.machineEndTime || "")
    setItems(
      (activeSlip.items || []).map((it) => ({
        ...it,
        plantId: it.plantId ? String(it.plantId) : "",
        subtypeId: it.subtypeId ? String(it.subtypeId) : "",
        matchedRequestId: it.matchedRequestId ? String(it.matchedRequestId) : "",
        plantsSowed: Number(it.plantsSowed) || 0,
        packetsUsed: Number(it.packetsUsed) || 0,
        traySize: Number(it.traySize) || 104,
        shedName: resolveShed(it.shedName || activeSlip.shedName || "", sheds),
      }))
    )
  }, [activeSlip?._id, sheds])

  const plantMap = useMemo(() => {
    const m = new Map()
    for (const p of catalog) m.set(String(p._id), p)
    return m
  }, [catalog])

  const requestMap = useMemo(() => {
    const m = new Map()
    for (const r of openRequests) m.set(String(r._id), r)
    return m
  }, [openRequests])

  const updateRow = (idx, patch) => {
    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)))
  }

  const handlePlantChange = (idx, nextPlantId) => {
    const plant = plantMap.get(nextPlantId)
    const firstSub = plant?.subtypes?.[0] || null
    const autoReq = openRequests.find(
      (r) =>
        String(r.plantId) === nextPlantId &&
        firstSub &&
        String(r.subtypeId) === String(firstSub._id)
    )
    updateRow(idx, {
      plantId: nextPlantId,
      plantName: plant?.name || "",
      subtypeId: firstSub ? String(firstSub._id) : "",
      subtypeName: firstSub?.name || "",
      plantReadyDays: Number(firstSub?.plantReadyDays) || null,
      matchedRequestId: autoReq ? String(autoReq._id) : "",
      matchedRequestNumber: autoReq?.requestNumber || "",
      matchStatus: autoReq ? "matched" : "unmatched",
      matchNote: autoReq ? `Matched ${autoReq.requestNumber}` : "No open SowingRequest",
    })
  }

  const handleSubtypeChange = (idx, nextSubtypeId) => {
    const row = items[idx]
    const plant = plantMap.get(row.plantId)
    const sub = (plant?.subtypes || []).find((s) => String(s._id) === nextSubtypeId)
    const autoReq = openRequests.find(
      (r) => String(r.plantId) === row.plantId && String(r.subtypeId) === nextSubtypeId
    )
    updateRow(idx, {
      subtypeId: nextSubtypeId,
      subtypeName: sub?.name || "",
      plantReadyDays: Number(sub?.plantReadyDays) || null,
      matchedRequestId: autoReq ? String(autoReq._id) : "",
      matchedRequestNumber: autoReq?.requestNumber || "",
      matchStatus: autoReq ? "matched" : "unmatched",
      matchNote: autoReq ? `Matched ${autoReq.requestNumber}` : "No open SowingRequest",
    })
  }

  const handleRequestChange = (idx, nextReqId) => {
    const reqObj = requestMap.get(nextReqId)
    if (!reqObj) {
      updateRow(idx, {
        matchedRequestId: "",
        matchedRequestNumber: "",
        matchStatus: "unmatched",
        matchNote: "Unmatched — record only",
      })
      return
    }
    updateRow(idx, {
      matchedRequestId: String(reqObj._id),
      matchedRequestNumber: reqObj.requestNumber || "",
      plantId: reqObj.plantId ? String(reqObj.plantId) : items[idx].plantId,
      plantName: reqObj.plantName || items[idx].plantName,
      subtypeId: reqObj.subtypeId ? String(reqObj.subtypeId) : items[idx].subtypeId,
      subtypeName: reqObj.subtypeName || items[idx].subtypeName,
      matchStatus: "matched",
      matchNote: `Matched ${reqObj.requestNumber || ""}`.trim(),
    })
  }

  const handleApprove = async () => {
    if (!activeSlip || saving) return
    setSaving(true)
    setError("")
    try {
      const res = await NetworkManager(API.sowing.APPROVE_WHATSAPP_PENDING_SOWING).request(
        {
          sowDate,
          shedName,
          laboursLadies: Number(laboursLadies) || 0,
          laboursGents: Number(laboursGents) || 0,
          machineStartTime,
          machineEndTime,
          items: items.map((it) => ({
            ...it,
            plantId: it.plantId || null,
            subtypeId: it.subtypeId || null,
            matchedRequestId: it.matchedRequestId || null,
            plantsSowed: Number(it.plantsSowed) || 0,
            packetsUsed: Number(it.packetsUsed) || 0,
            traySize: Number(it.traySize) || 104,
            shedName: it.shedName || shedName,
          })),
        },
        [activeSlip._id]
      )
      const data = res?.data || res || {}
      if (data?.success === false) {
        setError(data?.message || "Approval failed")
        return
      }
      await loadPending({ force: true })
      onApproved?.()
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Approval failed")
    } finally {
      setSaving(false)
    }
  }

  const handleReject = async () => {
    if (!activeSlip || saving) return
    setSaving(true)
    setError("")
    try {
      await NetworkManager(API.sowing.REJECT_WHATSAPP_PENDING_SOWING).request(
        { reason: "Rejected by Office Admin" },
        [activeSlip._id]
      )
      await loadPending({ force: true })
      onApproved?.()
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Reject failed")
    } finally {
      setSaving(false)
    }
  }

  if (!canSow || !activeSlip) return null

  if (minimized) {
    return (
      <WhatsAppPendingMinimizedChip
        label={`Sowing approval · ${pendingList.length}`}
        onRestore={() => setMinimized(false)}
      />
    )
  }

  const totalPlants = items.reduce((s, it) => s + (Number(it.plantsSowed) || 0), 0)

  return (
    <Dialog
      open={Boolean(activeSlip)}
      disableEscapeKeyDown
      disableEnforceFocus
      onClose={(_, reason) => {
        if (reason === "backdropClick" || reason === "escapeKeyDown") return
      }}
      maxWidth="lg"
      fullWidth
      sx={{ zIndex: 200000 }}
    >
      <DialogTitle sx={{ bgcolor: "#ecfdf5", borderBottom: "1px solid #a7f3d0", py: 1.5 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <WhatsAppIcon sx={{ color: "#16a34a" }} />
            <Typography variant="h6" fontWeight={800} color="#065f46">
              WhatsApp Sowing Approval Required
            </Typography>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Chip
              size="small"
              color="warning"
              label={`Pending ${pendingList.length} slip${pendingList.length > 1 ? "s" : ""}`}
              sx={{ fontWeight: 700 }}
            />
            <Tooltip title="Minimize">
              <IconButton
                size="small"
                aria-label="Minimize sowing approval"
                onClick={() => setMinimized(true)}
                sx={{ color: "#065f46" }}
              >
                <MinimizeIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>
      </DialogTitle>

      <DialogContent sx={{ pt: 2 }}>
        <Stack spacing={2}>
          {error ? <Alert severity="error">{error}</Alert> : null}

          <Box
            sx={{
              p: 1.5,
              bgcolor: "#f8fafc",
              border: "1px solid #cbd5e1",
              borderRadius: 1.5,
              whiteSpace: "pre-wrap",
              fontFamily: "monospace",
              fontSize: 13,
            }}
          >
            {activeSlip.rawMessage}
          </Box>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} flexWrap="wrap">
            <TextField
              label="Sow Date"
              type="date"
              size="small"
              value={sowDate}
              onChange={(e) => setSowDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ width: 165 }}
            />
            <TextField
              select
              label="Default Shed"
              size="small"
              value={shedName}
              onChange={(e) => {
                const next = e.target.value
                setShedName(next)
                setItems((prev) =>
                  prev.map((row) =>
                    !row.shedName || row.shedName === shedName ? { ...row, shedName: next } : row
                  )
                )
              }}
              SelectProps={{ MenuProps: SELECT_MENU }}
              sx={{ width: 220 }}
            >
              <MenuItem value="">Select shed</MenuItem>
              {shedChoices(shedName, sheds).map((shed) => (
                <MenuItem key={shed.value} value={shed.value}>
                  {shed.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Ladies"
              type="number"
              size="small"
              value={laboursLadies}
              onChange={(e) => setLaboursLadies(e.target.value)}
              sx={{ width: 95 }}
            />
            <TextField
              label="Gents"
              type="number"
              size="small"
              value={laboursGents}
              onChange={(e) => setLaboursGents(e.target.value)}
              sx={{ width: 95 }}
            />
            <TextField
              label="Start Time"
              size="small"
              value={machineStartTime}
              onChange={(e) => setMachineStartTime(e.target.value)}
              placeholder="14:10"
              sx={{ width: 110 }}
            />
            <TextField
              label="Stop Time"
              size="small"
              value={machineEndTime}
              onChange={(e) => setMachineEndTime(e.target.value)}
              placeholder="14:45"
              sx={{ width: 110 }}
            />
          </Stack>

          <Stack spacing={1.5}>
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Typography variant="subtitle2" fontWeight={800}>
                Sowing Lines (Total: {totalPlants.toLocaleString("en-IN")} plants)
              </Typography>
              <Button
                size="small"
                startIcon={<AddIcon />}
                onClick={() => setItems((prev) => [...prev, emptyRow(shedName)])}
              >
                Add Line
              </Button>
            </Stack>

            {items.map((row, idx) => {
              const plant = plantMap.get(row.plantId)
              const subtypes = plant?.subtypes || []
              const matched = Boolean(row.matchedRequestId)
              return (
                <Box
                  key={idx}
                  sx={{
                    p: 1.5,
                    borderRadius: 1.5,
                    border: "1px solid",
                    borderColor: matched ? "#86efac" : "#fcd34d",
                    bgcolor: matched ? "#f0fdf4" : "#fffbeb",
                  }}
                >
                  <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Chip
                        size="small"
                        icon={matched ? <CheckIcon /> : <WarningIcon />}
                        color={matched ? "success" : "warning"}
                        label={
                          matched
                            ? `Matched · ${row.matchedRequestNumber || "Request"}`
                            : `Unmatched · ${row.matchNote || "No open request"}`
                        }
                        sx={{ fontWeight: 700 }}
                      />
                      {row.rawLine ? (
                        <Typography variant="caption" color="text.secondary">
                          Raw: {row.rawLine}
                        </Typography>
                      ) : null}
                    </Stack>
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      disabled={items.length <= 1}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Stack>

                  <Stack direction={{ xs: "column", md: "row" }} spacing={1.2}>
                    <TextField
                      select
                      label="Plant"
                      size="small"
                      value={row.plantId}
                      onChange={(e) => handlePlantChange(idx, e.target.value)}
                      SelectProps={{ MenuProps: SELECT_MENU }}
                      sx={{ minWidth: 160 }}
                    >
                      <MenuItem value="">— Select Plant —</MenuItem>
                      {catalog.map((p) => (
                        <MenuItem key={p._id} value={String(p._id)}>
                          {p.name}
                        </MenuItem>
                      ))}
                    </TextField>

                    <TextField
                      select
                      label="Subtype"
                      size="small"
                      value={row.subtypeId}
                      onChange={(e) => handleSubtypeChange(idx, e.target.value)}
                      SelectProps={{ MenuProps: SELECT_MENU }}
                      sx={{ minWidth: 160 }}
                    >
                      <MenuItem value="">— Select Subtype —</MenuItem>
                      {subtypes.map((s) => (
                        <MenuItem key={s._id} value={String(s._id)}>
                          {s.name}
                        </MenuItem>
                      ))}
                    </TextField>

                    <TextField
                      select
                      label="Linked Sowing Request"
                      size="small"
                      value={row.matchedRequestId}
                      onChange={(e) => handleRequestChange(idx, e.target.value)}
                      SelectProps={{ MenuProps: SELECT_MENU }}
                      sx={{ minWidth: 230, flex: 1 }}
                    >
                      <MenuItem value="">Unmatched (keep in record only)</MenuItem>
                      {openRequests.map((r) => (
                        <MenuItem key={r._id} value={String(r._id)}>
                          {r.requestNumber} · {r.plantName} / {r.subtypeName} ({r.packetsIssued} pkt)
                        </MenuItem>
                      ))}
                    </TextField>

                    <TextField
                      label="Plants"
                      type="number"
                      size="small"
                      value={row.plantsSowed}
                      onChange={(e) => updateRow(idx, { plantsSowed: e.target.value })}
                      sx={{ width: 105 }}
                    />
                    <TextField
                      label="Packets"
                      type="number"
                      size="small"
                      inputProps={{ step: "0.25" }}
                      value={row.packetsUsed}
                      onChange={(e) => updateRow(idx, { packetsUsed: e.target.value })}
                      sx={{ width: 95 }}
                    />
                    <TextField
                      label="Tray"
                      type="number"
                      size="small"
                      value={row.traySize}
                      onChange={(e) => updateRow(idx, { traySize: e.target.value })}
                      sx={{ width: 80 }}
                    />
                    <TextField
                      select
                      label="Shed"
                      size="small"
                      value={row.shedName}
                      onChange={(e) => updateRow(idx, { shedName: e.target.value })}
                      SelectProps={{ MenuProps: SELECT_MENU }}
                      sx={{ width: 200 }}
                    >
                      <MenuItem value="">Select shed</MenuItem>
                      {shedChoices(row.shedName, sheds).map((shed) => (
                        <MenuItem key={`${idx}-${shed.value}`} value={shed.value}>
                          {shed.label}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Stack>
                </Box>
              )
            })}
          </Stack>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, borderTop: "1px solid #e2e8f0", justifyContent: "space-between" }}>
        {confirmReject ? (
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="body2" color="error" fontWeight={700}>
              Discard this slip?
            </Typography>
            <Button size="small" color="error" variant="contained" onClick={handleReject} disabled={saving}>
              Confirm Discard
            </Button>
            <Button size="small" onClick={() => setConfirmReject(false)} disabled={saving}>
              Cancel
            </Button>
          </Stack>
        ) : (
          <Button color="error" onClick={() => setConfirmReject(true)} disabled={saving}>
            Reject / Discard
          </Button>
        )}

        <Button
          variant="contained"
          color="success"
          size="large"
          startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <CheckIcon />}
          onClick={handleApprove}
          disabled={saving || items.length === 0}
          sx={{ fontWeight: 800, textTransform: "none" }}
        >
          {saving ? "Approving..." : "Approve & Record Sowing"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
