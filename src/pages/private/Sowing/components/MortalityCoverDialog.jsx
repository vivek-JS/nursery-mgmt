import React, { useEffect, useState } from "react"
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from "@mui/material"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"

function fmt(n) {
  return (Number(n) || 0).toLocaleString("en-IN")
}

function Line({ label, value, strong, color }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={2}>
      <Typography fontSize="0.82rem" fontWeight={700} color="text.secondary">
        {label}
      </Typography>
      <Typography fontSize={strong ? "1.35rem" : "0.95rem"} fontWeight={800} color={color || "#0f172a"}>
        {value}
      </Typography>
    </Stack>
  )
}

/**
 * Partial order: show the sowing that already holds it, how much mortality
 * will be taken to finish the remainder, then complete.
 */
export default function MortalityCoverDialog({ open, row, onClose, onDone }) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [preview, setPreview] = useState(null)

  useEffect(() => {
    if (!open || !row?.orderId) {
      setPreview(null)
      setError("")
      return undefined
    }
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError("")
      setPreview(null)
      try {
        const res = await NetworkManager(API.sowing.GET_MORTALITY_COVER).request(null, {
          pathParams: [row.orderId],
        })
        if (cancelled) return
        if (!res?.success) throw new Error(res?.message || "Could not load mortality")
        setPreview(res.data?.data || null)
      } catch (err) {
        if (!cancelled) setError(err?.message || "Could not load mortality")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [open, row?.orderId])

  const complete = async () => {
    if (!row?.orderId || !preview?.canComplete || saving) return
    setSaving(true)
    try {
      const res = await NetworkManager(API.sowing.COVER_FROM_MORTALITY).request(
        { entryId: preview.entryId },
        { pathParams: [row.orderId] }
      )
      if (!res?.success) throw new Error(res?.message || "Could not complete from mortality")
      Toast.success(res.message || res.data?.message || `Order #${row.orderNumber} completed`)
      onDone?.(row)
    } catch (err) {
      Toast.error(err?.message || "Could not complete from mortality")
      setSaving(false)
    }
  }

  const sowingLabel = [preview?.requestNumber, preview?.sowingDate].filter(Boolean).join(" · ")

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 800, pb: 0.5 }}>Cover from mortality</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" fontWeight={700} mb={1.5}>
          #{row?.orderNumber} · {row?.farmerName || "—"} · {row?.plantName || "—"} {row?.subtypeName || ""}
        </Typography>
        {loading && (
          <Box py={4} display="flex" justifyContent="center">
            <CircularProgress size={28} />
          </Box>
        )}
        {error && !loading && <Alert severity="error">{error}</Alert>}
        {preview && !loading && (
          <Stack spacing={1.1}>
            <Line label="Sowing" value={sowingLabel || "Not on a sowing"} />
            <Line label="Already held" value={fmt(preview.held)} />
            <Line label="Still needed" value={fmt(preview.remaining)} />
            <Line label="Mortality on this sowing" value={fmt(preview.mortality)} color="#9f1239" />
            <Box sx={{ mt: 0.5, p: 1.25, borderRadius: 2, bgcolor: preview.canComplete ? "#f0fdf4" : "#fff1f2" }}>
              <Line
                label="Taking from mortality"
                value={fmt(preview.take)}
                strong
                color={preview.canComplete ? "#166534" : "#9f1239"}
              />
              {preview.canComplete ? (
                <Typography fontSize="0.75rem" fontWeight={700} color="#166534" mt={0.5}>
                  Mortality left after this: {fmt(preview.mortalityLeft)}. The order is marked sow complete.
                </Typography>
              ) : (
                <Typography fontSize="0.75rem" fontWeight={700} color="#9f1239" mt={0.5}>
                  {preview.message}
                </Typography>
              )}
            </Box>
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving} color="inherit" sx={{ fontWeight: 700 }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={!preview?.canComplete || saving || loading}
          onClick={complete}
          sx={{ fontWeight: 800, bgcolor: "#9f1239", "&:hover": { bgcolor: "#881337" } }}
        >
          {saving ? "Completing…" : "Complete"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
