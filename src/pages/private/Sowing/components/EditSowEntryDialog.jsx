import React, { useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import {
  addDaysToYmd,
  daysBetweenYmd,
  todayYmd,
  toYmd,
  ymdToDdMm,
} from "../admin-direct-sow/directSowUtils"
import { readyDateOf } from "./sowingEntryMeta"

/** Completions list uses composite `_id` (`mongoId-entryIndex`); API needs real ObjectId. */
function resolveRequestId(row) {
  const candidates = [
    row?.requestId,
    row?.sowingRequestId,
    row?.sowingRequest?._id,
    row?.affectedSlot?.sowingRequestId,
    row?._id,
  ]
  for (const raw of candidates) {
    if (raw == null) continue
    const s = typeof raw === "object" && raw._id != null ? String(raw._id) : String(raw)
    const cleaned = s.trim()
    if (/^[a-f\d]{24}$/i.test(cleaned)) return cleaned
    const m = cleaned.match(/^([a-f\d]{24})(?:-\d+)?$/i)
    if (m) return m[1]
  }
  return ""
}

function isPendingReceiveEntry(row) {
  if (!row) return false
  if (row.readyPlantsReceived === false || row.readyPlantsPending === true) return true
  if (row.affectedSlot?.readyPlantsReceived === false) return true
  const shed = String(row.shedName || row.affectedSlot?.shedName || "")
  return /^pending/i.test(shed)
}

/**
 * Edit completed sowing entry.
 * - Not-received (ready plants): sow = today auto; only ready date + plants.
 * - Normal sowing: sow date, ready days, ready date, plants — all editable.
 */
export default function EditSowEntryDialog({ open, row, onClose, onDone }) {
  const pendingReceive = isPendingReceiveEntry(row)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [sowDate, setSowDate] = useState("")
  const [readyDays, setReadyDays] = useState("")
  const [readyDate, setReadyDate] = useState("")
  const [plantsQty, setPlantsQty] = useState("")
  const [sowingName, setSowingName] = useState("")

  useEffect(() => {
    if (!open || !row) return
    setError("")
    const today = todayYmd()
    if (pendingReceive) {
      setSowDate(today)
      setReadyDate(toYmd(readyDateOf(row)) || today)
      setReadyDays("")
    } else {
      const sow = toYmd(
        row.affectedSlot?.sowingDate || row.sowingDate || row.sowingCompletedDate
      )
      const ready = toYmd(readyDateOf(row))
      const days = ready && sow ? daysBetweenYmd(sow, ready) ?? 0 : 0
      setSowDate(sow || today)
      setReadyDate(ready || "")
      setReadyDays(String(Math.max(0, days)))
    }
    setPlantsQty(
      String(
        Number(row.affectedSlot?.batchPlantsSowed) ||
          Number(row.sowedQuantity) ||
          ""
      )
    )
    setSowingName(String(row.sowingName || ""))
  }, [open, row, pendingReceive])

  const readyHint = useMemo(() => {
    if (!sowDate || pendingReceive) return ""
    const d = Math.max(0, parseInt(String(readyDays).replace(/\D/g, ""), 10) || 0)
    return addDaysToYmd(sowDate, d)
  }, [sowDate, readyDays, pendingReceive])

  const onReadyDaysChange = (v) => {
    const cleaned = v.replace(/[^\d]/g, "")
    setReadyDays(cleaned)
    if (!sowDate) return
    const d = Math.max(0, parseInt(cleaned || "0", 10) || 0)
    setReadyDate(addDaysToYmd(sowDate, d))
  }

  const onReadyDateChange = (v) => {
    setReadyDate(v)
    if (pendingReceive || !sowDate || !v) return
    const diff = daysBetweenYmd(sowDate, v)
    if (diff != null && diff >= 0) setReadyDays(String(diff))
  }

  const onSowDateChange = (v) => {
    setSowDate(v)
    if (pendingReceive || !v) return
    const d = Math.max(0, parseInt(String(readyDays).replace(/\D/g, ""), 10) || 0)
    setReadyDate(addDaysToYmd(v, d))
  }

  const submit = async () => {
    setError("")
    const requestId = resolveRequestId(row)
    if (!requestId) {
      setError("Missing sowing request id")
      return
    }
    const qty = Math.max(0, parseInt(String(plantsQty).replace(/\D/g, ""), 10) || 0)
    const effectiveSow = pendingReceive ? todayYmd() : sowDate
    if (!effectiveSow) {
      setError("Enter sow date")
      return
    }
    if (!readyDate) {
      setError("Enter ready date")
      return
    }
    if (readyDate < effectiveSow) {
      setError("Ready date cannot be before sow date")
      return
    }
    if (qty < 1) {
      setError("Enter plant quantity")
      return
    }

    setSaving(true)
    try {
      const instance = NetworkManager(API.sowing.EDIT_SOW_ENTRY)
      const payload = pendingReceive
        ? {
            sowDate: effectiveSow,
            plantReadyDate: readyDate,
            plantsSowed: qty,
            sowingName,
            reason: "OFFICE_EDIT",
          }
        : {
            sowDate: effectiveSow,
            plantReadyDate: readyDate,
            plantReadyDays: Math.max(
              0,
              parseInt(String(readyDays).replace(/\D/g, ""), 10) ||
                daysBetweenYmd(effectiveSow, readyDate) ||
                0
            ),
            plantsSowed: qty,
            sowingName,
            reason: "OFFICE_EDIT",
          }
      // Ready date always wins on the server when plantReadyDate is sent.
      const res = await instance.request(payload, { pathParams: [String(requestId)] })
      const body = res?.data
      if (body?.success === false) {
        throw new Error(body?.message || "Update failed")
      }
      Toast.success(body?.message || "Sowing entry updated")
      onDone?.(body?.data)
      onClose?.()
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || "Failed to update sow entry")
    } finally {
      setSaving(false)
    }
  }

  if (!row) return null

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle sx={{ pr: 6, fontWeight: 900 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <EditOutlinedIcon sx={{ color: "#0f766e" }} />
          <Box>
            Edit sowing entry
            <Typography variant="body2" color="text.secondary" fontWeight={700}>
              {row.plantName}
              {row.subtypeName ? ` · ${row.subtypeName}` : ""}
              {row.requestNumber ? ` · ${row.requestNumber}` : ""}
              {pendingReceive ? " · not received" : ""}
            </Typography>
          </Box>
        </Stack>
        <IconButton
          onClick={onClose}
          disabled={saving}
          sx={{ position: "absolute", right: 8, top: 8 }}
          aria-label="Close"
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.75} pt={0.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}

          {pendingReceive ? (
            <Alert severity="info" sx={{ py: 0.75 }}>
              Not received — sow date is <strong>today ({ymdToDdMm(todayYmd())})</strong>.
              Set ready date only.
            </Alert>
          ) : (
            <TextField
              label="Sow date"
              type="date"
              value={sowDate}
              onChange={(e) => onSowDateChange(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
              size="small"
            />
          )}

          {!pendingReceive ? (
            <Stack direction="row" spacing={1.5}>
              <TextField
                label="Ready days"
                value={readyDays}
                onChange={(e) => onReadyDaysChange(e.target.value)}
                fullWidth
                size="small"
                helperText="0 = ready same day"
              />
              <TextField
                label="Ready date"
                type="date"
                value={readyDate}
                onChange={(e) => onReadyDateChange(e.target.value)}
                InputLabelProps={{ shrink: true }}
                inputProps={sowDate ? { min: sowDate } : undefined}
                fullWidth
                size="small"
              />
            </Stack>
          ) : (
            <TextField
              label="Ready date"
              type="date"
              value={readyDate}
              onChange={(e) => onReadyDateChange(e.target.value)}
              InputLabelProps={{ shrink: true }}
              inputProps={{ min: todayYmd() }}
              fullWidth
              size="small"
              helperText={
                readyDate
                  ? `Plants land on slot for ${ymdToDdMm(readyDate)}`
                  : "When plants are ready"
              }
            />
          )}

          {!pendingReceive && (readyDate || readyHint) ? (
            <Typography variant="caption" fontWeight={700} color="text.secondary">
              Plants land on slot for {ymdToDdMm(readyDate || readyHint)}
            </Typography>
          ) : null}

          <TextField
            label={row.readyPlants && !pendingReceive ? "Plants received" : "Plants sowed"}
            value={plantsQty}
            onChange={(e) => setPlantsQty(e.target.value.replace(/[^\d]/g, ""))}
            fullWidth
            size="small"
          />
          <TextField
            label="Sowing name"
            value={sowingName}
            onChange={(e) => setSowingName(e.target.value)}
            placeholder="Old/June"
            fullWidth
            size="small"
            helperText="Shown instead of the sow date. June is Old/June. The date stays saved."
          />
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
          disabled={saving}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}
          sx={{
            textTransform: "none",
            fontWeight: 800,
            bgcolor: "#0f766e",
            "&:hover": { bgcolor: "#115e59" },
          }}
        >
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
