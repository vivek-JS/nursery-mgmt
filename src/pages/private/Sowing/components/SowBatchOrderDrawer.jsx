import React, { useEffect, useState } from "react"
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Divider,
  Drawer,
  IconButton,
  Stack,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import { NetworkManager, API } from "network/core"
import { remainingPlantsOf, bookedPlantsOf, sownPlantsOf } from "./sowingPackingUtils"

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN")

function day(v) {
  if (!v) return "—"
  const d = new Date(v)
  return Number.isNaN(d.getTime())
    ? String(v)
    : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
}

export default function SowBatchOrderDrawer({
  open,
  onClose,
  plantId,
  subtypeId,
  plantName,
  subtypeName,
  orderMongoId,
  orderNumber,
}) {
  const [loading, setLoading] = useState(false)
  const [row, setRow] = useState(null)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!open || !plantId || !subtypeId || !orderMongoId) {
      setRow(null)
      return
    }
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError("")
      try {
        const instance = NetworkManager(API.sowing.GET_ORDER_WISE_SOWING)
        const res = await instance.request(
          {},
          { plantId, subtypeId, orderIds: String(orderMongoId) }
        )
        if (cancelled) return
        const data = res?.data?.data || []
        setRow(Array.isArray(data) ? data[0] || null : null)
      } catch (e) {
        if (!cancelled) {
          setRow(null)
          setError(e?.message || "Could not load order")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [open, plantId, subtypeId, orderMongoId])

  const booked = bookedPlantsOf(row)
  const sown = sownPlantsOf(row)
  const remaining = remainingPlantsOf(row)
  const fullySown = booked > 0 && remaining < 1 && sown >= booked

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{ sx: { width: { xs: "100%", sm: 400 } } }}
    >
      <Box sx={{ p: 2, height: "100%", display: "flex", flexDirection: "column" }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" mb={1}>
          <Box>
            <Typography variant="h6" fontWeight={800}>
              #{orderNumber || row?.orderNumber || "—"}
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={600}>
              {plantName} · {subtypeName}
            </Typography>
          </Box>
          <IconButton onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Stack>
        <Divider sx={{ mb: 1.5 }} />

        {loading ? (
          <Box display="flex" justifyContent="center" py={4}>
            <CircularProgress size={28} />
          </Box>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : !row ? (
          <Alert severity="info">Order details are not available.</Alert>
        ) : (
          <Stack spacing={1.25}>
            <Typography fontWeight={800}>{row.farmerName || "Farmer"}</Typography>
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {fullySown ? (
                <Chip size="small" label="Sown" sx={{ fontWeight: 800, bgcolor: "#bbf7d0", color: "#166534" }} />
              ) : remaining > 0 && sown > 0 ? (
                <Chip size="small" label="Partial sow" sx={{ fontWeight: 800, bgcolor: "#fde68a", color: "#92400e" }} />
              ) : (
                <Chip size="small" label="Need sow" sx={{ fontWeight: 800, bgcolor: "#e2e8f0", color: "#334155" }} />
              )}
            </Stack>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 1,
                p: 1.25,
                borderRadius: 2,
                border: "1px solid #e2e8f0",
                bgcolor: "#f8fafc",
              }}
            >
              <Stat label="Booked" value={fmt(booked)} />
              <Stat label="Sown" value={fmt(sown)} color="#0f766e" />
              <Stat label="Remaining" value={fmt(remaining)} color="#b45309" />
            </Box>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              Booking {day(row.bookingDate || row.orderBookingDate || row.createdAt)}
              {row.deliveryDate ? ` · Delivery ${day(row.deliveryDate)}` : ""}
              {row.sowByDate ? ` · Sow by ${row.sowByDate}` : ""}
            </Typography>
          </Stack>
        )}
      </Box>
    </Drawer>
  )
}

function Stat({ label, value, color }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
        {label}
      </Typography>
      <Typography fontWeight={900} sx={{ color: color || "#0f172a", fontVariantNumeric: "tabular-nums" }}>
        {value}
      </Typography>
    </Box>
  )
}
