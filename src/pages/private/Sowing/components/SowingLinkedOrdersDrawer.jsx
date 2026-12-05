import React, { useEffect, useMemo, useState } from "react"
import {
  Drawer,
  Box,
  Typography,
  IconButton,
  Stack,
  CircularProgress,
  Divider,
  Chip,
  Alert,
  Button,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import { NetworkManager, API } from "network/core"
import DrawerExportButton from "components/DrawerExportButton"
import SeedPlanChip from "./SeedPlanChip"
import { fmt } from "./sowingPackingUtils"

const exportDay = (value) => {
  if (!value) return ""
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
}

/**
 * Orders on this sowing request only — linkedOrderIds (+ uncovered leftovers).
 * Do not invent nearby-slot / ±4d orders; that drifts from the request.
 */
export default function SowingLinkedOrdersDrawer({
  open,
  onClose,
  card,
  canCoverFromStock = false,
  onCoverOrder,
}) {
  const req = card?.activeRequest || card?.pendingRequest || null
  const linkedIds = useMemo(
    () =>
      [...(req?.linkedOrderIds || []), ...(req?.uncoveredOrderIds || [])]
        .map(String)
        .filter(Boolean),
    [req?.linkedOrderIds, req?.uncoveredOrderIds]
  )
  const flaggedExcess =
    Boolean(req?.isExcessiveSowing) || Boolean(card?.isExcessiveSowing)
  const pureExcess = flaggedExcess && linkedIds.length === 0

  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState([])
  const linkedKey = linkedIds.join(",")

  useEffect(() => {
    if (!open || !card || pureExcess) {
      setRows([])
      return
    }
    if (!linkedIds.length) {
      setRows([])
      return
    }
    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        const instance = NetworkManager(API.sowing.GET_ORDER_WISE_SOWING)
        const linkedRes = await instance.request(
          {},
          {
            plantId: card.plantId,
            subtypeId: card.subtypeId,
            orderIds: linkedIds.join(","),
          }
        )
        if (cancelled) return
        const linked = Array.isArray(linkedRes?.data?.data) ? linkedRes.data.data : []
        // Prefer request linkedOrderIds order (mongo id and/or public orderId).
        const byId = new Map()
        for (const o of linked) {
          for (const key of [o._id, o.orderMongoId, o.orderId, o.orderNumber]) {
            if (key != null && key !== "") byId.set(String(key), o)
          }
        }
        const ordered = []
        const seen = new Set()
        for (const id of linkedIds) {
          const o = byId.get(String(id))
          if (!o) continue
          const k = String(o._id || o.orderMongoId || o.orderId)
          if (seen.has(k)) continue
          seen.add(k)
          ordered.push(o)
        }
        for (const o of linked) {
          const k = String(o._id || o.orderMongoId || o.orderId)
          if (seen.has(k)) continue
          seen.add(k)
          ordered.push(o)
        }
        setRows(ordered)
      } catch {
        if (!cancelled) setRows([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [open, card, pureExcess, linkedKey, linkedIds])

  const pkts =
    Number(req?.packetsRequested) || Number(card?.totalPacketsInProgress) || 0

  const getExportSheets = () => [
    {
      title: "Summary",
      headers: ["Request", "Status", "Packets"],
      rows: [[req?.requestNumber || "", req?.status || "", pkts]],
    },
    {
      title: "Orders",
      headers: [
        "Order",
        "Farmer",
        "Plants",
        "Suggested packets",
        "Booking date",
        "Delivery date",
        "Sow by",
        "Sowing",
        "Seed source",
        "Company packets",
        "Raising packets",
        "Customer seed in hand (pkt)",
      ],
      rows: rows.map((o) => [
        o.orderNumber,
        o.farmerName,
        o.numberOfPlants,
        o.suggestedPackets,
        exportDay(o.bookingDate || o.orderBookingDate || o.createdAt),
        exportDay(o.deliveryDate),
        o.sowByDate,
        o.sowingDone ? "Done" : "Need sow",
        o.sowingPlan?.seedSource,
        o.sowingPlan?.companySeedPackets,
        o.sowingPlan?.raisingSeedPackets,
        o.raisingInHandPackets,
      ]),
    },
  ]

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{ sx: { width: { xs: "100%", sm: 420 } } }}
    >
      <Box sx={{ p: 2, height: "100%", display: "flex", flexDirection: "column" }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
          <Box>
            <Typography variant="h6" fontWeight={700}>
              {pureExcess ? "Excess sowing" : "Covered orders"}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {card?.plantName} · {card?.subtypeName}
            </Typography>
          </Box>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            {!pureExcess && rows.length > 0 ? (
              <DrawerExportButton
                getSheets={getExportSheets}
                fileName={`sowing-covered-orders-${req?.requestNumber || card?.subtypeName || ""}`}
              />
            ) : null}
            <IconButton onClick={onClose}>
              <CloseIcon />
            </IconButton>
          </Stack>
        </Stack>

        <Typography variant="body2" sx={{ mb: 1.5 }}>
          {req?.requestNumber || "—"}
          {pkts > 0 ? ` · ${fmt(pkts, 2)} pkt` : ""}
          {req?.status ? ` · ${req.status}` : ""}
        </Typography>
        <Divider sx={{ mb: 1.5 }} />

        {pureExcess ? (
          <Box
            sx={{
              p: 2.5,
              borderRadius: 2.5,
              bgcolor: "#fef3c7",
              border: "1.5px solid #fbbf24",
              textAlign: "center",
            }}
          >
            <Chip
              label="EXCESS"
              sx={{
                mb: 1.5,
                fontWeight: 900,
                bgcolor: "#f59e0b",
                color: "#fff",
                fontSize: "0.85rem",
                height: 32,
              }}
            />
            <Typography fontWeight={800} color="#92400e" gutterBottom>
              Excessive sowing — no farmer orders covered yet
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Surplus / buffer stock. Farmer orders are linked explicitly on the
              request when covered — not by nearby ready-date scan.
            </Typography>
            {pkts > 0 && (
              <Typography mt={1.5} fontWeight={700} color="#b45309">
                {fmt(pkts, 2)} packets issued for excess
              </Typography>
            )}
          </Box>
        ) : loading ? (
          <Box display="flex" justifyContent="center" py={4}>
            <CircularProgress size={28} />
          </Box>
        ) : rows.length === 0 ? (
          <Alert severity="info">
            {linkedIds.length
              ? "Linked covered orders could not be loaded."
              : "No orders linked to this request yet."}
          </Alert>
        ) : (
          <Stack spacing={1.25} sx={{ flex: 1, overflow: "auto", pb: 2 }}>
            {flaggedExcess && (
              <Alert severity="warning" sx={{ py: 0.5 }}>
                Excess request — {rows.length} linked order
                {rows.length === 1 ? "" : "s"} on this sowing.
              </Alert>
            )}
            <Typography variant="caption" fontWeight={700} color="text.secondary">
              {rows.length} order{rows.length === 1 ? "" : "s"} linked on this request
            </Typography>
            {rows.map((o) => (
              <Box
                key={String(o.orderId)}
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  border: "1px solid #bfdbfe",
                  bgcolor: o.sowingDone ? "#ecfdf5" : "#eff6ff",
                }}
              >
                <Stack direction="row" justifyContent="space-between" gap={1} alignItems="flex-start">
                  <Typography fontWeight={700} variant="body2">
                    #{o.orderNumber} · {o.farmerName || "Farmer"}
                  </Typography>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    {o.dispatched ||
                    ["DISPATCHED", "DISPATCH_PROCESS", "COMPLETED", "PARTIALLY_COMPLETED"].includes(
                      String(o.orderStatus || "").toUpperCase()
                    ) ? (
                      <Chip
                        size="small"
                        label="Dispatched"
                        sx={{
                          height: 20,
                          fontWeight: 800,
                          fontSize: "0.65rem",
                          bgcolor: "#dbeafe",
                          color: "#1d4ed8",
                        }}
                      />
                    ) : o.sowingDone ? (
                      <Chip
                        size="small"
                        label="Sown"
                        sx={{
                          height: 20,
                          fontWeight: 800,
                          fontSize: "0.65rem",
                          bgcolor: "#bbf7d0",
                          color: "#166534",
                        }}
                      />
                    ) : (
                      <>
                        {o.leftoverFromIncomplete || o.partiallyCovered ? (
                          <Chip
                            size="small"
                            label={`Partial sow · leftover ${Number(o.leftoverPlants || o.numberOfPlants) || 0}`}
                            sx={{
                              height: 20,
                              fontWeight: 800,
                              fontSize: "0.65rem",
                              bgcolor: "#fde68a",
                              color: "#92400e",
                            }}
                          />
                        ) : null}
                        <Chip
                          size="small"
                          label="Need sow"
                          sx={{
                            height: 20,
                            fontWeight: 800,
                            fontSize: "0.65rem",
                            bgcolor: "#e2e8f0",
                            color: "#334155",
                          }}
                        />
                        {canCoverFromStock && onCoverOrder ? (
                          <Button
                            size="small"
                            variant="outlined"
                            color="success"
                            onClick={() => onCoverOrder(String(o.orderId || o._id || o.orderMongoId))}
                            sx={{ textTransform: "none", fontWeight: 700, py: 0, minHeight: 24 }}
                          >
                            Cover
                          </Button>
                        ) : null}
                      </>
                    )}
                  </Stack>
                </Stack>
                <Typography variant="caption" color="text.secondary" display="block">
                  {o.numberOfPlants} plants
                  {o.suggestedPackets != null ? ` · ~${o.suggestedPackets} pkt` : ""}
                </Typography>
                {(o.bookingDate || o.orderBookingDate || o.createdAt) && (
                  <Typography variant="caption" fontWeight={700} display="block" sx={{ mt: 0.25 }}>
                    Booking:{" "}
                    {new Date(
                      o.bookingDate || o.orderBookingDate || o.createdAt
                    ).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </Typography>
                )}
                {(o.deliveryDate || o.sowByDate) && (
                  <Typography variant="caption" fontWeight={700} display="block" sx={{ mt: 0.25 }}>
                    {o.deliveryDate
                      ? `Delivery: ${new Date(o.deliveryDate).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}`
                      : ""}
                    {o.sowByDate ? ` · sow by ${o.sowByDate}` : ""}
                  </Typography>
                )}
                <Box mt={0.75} display="flex" flexWrap="wrap" gap={0.5}>
                  <SeedPlanChip
                    seedSource={o.sowingPlan?.seedSource}
                    companyPackets={o.sowingPlan?.companySeedPackets}
                    raisingPackets={o.sowingPlan?.raisingSeedPackets}
                  />
                  {o.raisingInHandPackets > 0 && (
                    <Chip
                      size="small"
                      label={`${o.raisingInHandPackets} cust. in hand`}
                      sx={{ height: 22, bgcolor: "#fff8e1" }}
                    />
                  )}
                </Box>
              </Box>
            ))}
          </Stack>
        )}
      </Box>
    </Drawer>
  )
}
