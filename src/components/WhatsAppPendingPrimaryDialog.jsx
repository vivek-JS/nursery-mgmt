import React, { useCallback, useEffect, useState } from "react"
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
  Stack,
  Typography,
} from "@mui/material"
import WhatsAppIcon from "@mui/icons-material/WhatsApp"
import { API, NetworkManager } from "network/core"

const POLL_MS = 12000

const KIND = {
  lagwad: "Primary lagwad",
  receive: "Primary receive",
  dispatch: "Primary dispatch",
}

function fmt(n) {
  return Math.floor(Number(n) || 0).toLocaleString("en-IN")
}

function fmtDay(value) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
}

export default function WhatsAppPendingPrimaryDialog({ canApprove }) {
  const [pending, setPending] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    if (!canApprove) return
    try {
      const res = await NetworkManager(API.PLANT_OUTWARD.GET_PENDING_PRIMARY).request()
      const data = res?.data || res || {}
      setPending(Array.isArray(data.pending) ? data.pending : [])
    } catch {
      /* next poll retries */
    }
  }, [canApprove])

  useEffect(() => {
    if (!canApprove) return undefined
    load()
    const timer = setInterval(load, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === "visible") load()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [canApprove, load])

  const slip = pending[0] || null

  const accept = async () => {
    if (!slip) return
    setBusy(true)
    setError("")
    try {
      const res = await NetworkManager(API.PLANT_OUTWARD.ACCEPT_PRIMARY_SLIP).request({}, [slip._id])
      const data = res?.data || res || {}
      if (data?.success === false) {
        setError(data?.message || "Could not accept")
        return
      }
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not accept")
    } finally {
      setBusy(false)
    }
  }

  const reject = async () => {
    if (!slip) return
    setBusy(true)
    setError("")
    try {
      await NetworkManager(API.PLANT_OUTWARD.REJECT_PRIMARY_SLIP).request({}, [slip._id])
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not reject")
    } finally {
      setBusy(false)
    }
  }

  if (!canApprove || !slip) return null

  return (
    <Dialog
      open
      disableEscapeKeyDown
      onClose={() => {}}
      maxWidth="sm"
      fullWidth
      sx={{ zIndex: 200000 }}
    >
      <DialogTitle sx={{ bgcolor: "#ecfdf5", borderBottom: "1px solid #a7f3d0" }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <WhatsAppIcon sx={{ color: "#16a34a" }} />
            <Typography fontWeight={800} color="#065f46">
              Primary message — accept
            </Typography>
          </Stack>
          <Chip size="small" color="warning" label={`${pending.length} waiting`} sx={{ fontWeight: 700 }} />
        </Stack>
      </DialogTitle>
      <DialogContent sx={{ pt: 2 }}>
        <Stack spacing={1.5} sx={{ mt: 1 }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Stack direction="row" spacing={1} flexWrap="wrap">
            <Chip label={KIND[slip.kind] || slip.kind} sx={{ fontWeight: 800, bgcolor: "#e7f6ee", color: "#146c43" }} />
            {slip.shed ? <Chip label={slip.shed} variant="outlined" /> : null}
            <Chip label={`Batch ${slip.batchNumber || "—"}`} variant="outlined" />
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {fmtDay(slip.sowDate)}
            {slip.laboursLadies || slip.laboursGents
              ? ` · ${fmt(slip.laboursLadies)} ladies · ${fmt(slip.laboursGents)} gents`
              : ""}
            {slip.supervisorName ? ` · ${slip.supervisorName}` : ""}
          </Typography>
          <Box sx={{ border: "1px solid #e4ebe3", borderRadius: 2, overflow: "hidden" }}>
            {(slip.lines || []).map((line) => (
              <Stack
                key={`${slip._id}-${line.size}`}
                direction="row"
                justifyContent="space-between"
                sx={{ px: 1.5, py: 1, borderTop: "1px solid #eef1ea", "&:first-of-type": { borderTop: 0 } }}
              >
                <Typography fontWeight={800}>{line.size}</Typography>
                <Typography>
                  {slip.kind === "receive" ? `${fmt(line.bottles)} bottles` : `${fmt(line.plants)} plants`}
                  {slip.kind === "lagwad" ? ` · ${fmt(line.bottles)} bottles` : ""}
                </Typography>
              </Stack>
            ))}
          </Box>
          <Typography variant="body2">
            {slip.kind === "receive"
              ? `${fmt(slip.totalBottles)} bottles from the lab.`
              : `${fmt(slip.totalPlants)} plants. ${fmt(slip.totalBottles)} bottles from the lab.`}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, borderTop: "1px solid #e2e8f0", justifyContent: "space-between" }}>
        <Button color="inherit" disabled={busy} onClick={reject} sx={{ textTransform: "none" }}>
          Reject
        </Button>
        <Button
          variant="contained"
          disabled={busy}
          onClick={accept}
          sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#1f7a4d", "&:hover": { bgcolor: "#17643f" } }}
        >
          {busy ? <CircularProgress size={18} color="inherit" /> : "Accept"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
