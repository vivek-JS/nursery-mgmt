import React, { useMemo } from "react"
import { Box, Chip, Drawer, IconButton, Stack, Typography } from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import { orderCoverBreakdown } from "./requestOrderSowLine"

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN")

function dayLabel(value) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

export function orderPlantQty(order) {
  const b = orderCoverBreakdown(order)
  return b.fromThis
}

function coverKindOf(order) {
  return String(order?.coverKind || "").toLowerCase()
}

function isExcessKind(order) {
  return ["excess", "mixed"].includes(coverKindOf(order))
}


/**
 * Cover cell: cover / pool (exp. ready) + order count.
 * Prefer explicit coverPlants; never invent cover from full order sizes.
 */
export function SowEntryCoverCell({ orders, coverPlants = null, poolPlants = null, orderQty = null }) {
  const fromOrders = (orders || []).reduce((sum, order) => sum + orderPlantQty(order), 0)
  const hasBooked = coverPlants != null && coverPlants !== ""
  const booked = Number(coverPlants)
  const rawCover = hasBooked
    ? Number.isFinite(booked) && booked > 0
      ? booked
      : 0
    : fromOrders
  const pool = Number(poolPlants)
  const showPool = Number.isFinite(pool) && pool > 0
  const cover = rawCover
  if (cover < 1 && !(Number(orderQty) > 0)) return "—"
  const n = (orders || []).length
  const ordersTotal = Number(orderQty)
  const showOrderQty = Number.isFinite(ordersTotal) && ordersTotal > 0 && ordersTotal !== cover
  const underPool = showPool && cover < pool
  const overPool = showPool && cover > pool
  const coverColor = overPool ? "#be123c" : underPool ? "#b45309" : "#047857"
  const poolColor = "#64748b"
  return (
    <Box sx={{ textAlign: "right", lineHeight: 1.15 }}>
      <Typography
        component="span"
        sx={{
          fontSize: 12.5,
          fontWeight: 900,
          fontVariantNumeric: "tabular-nums",
          display: "inline-block",
        }}
      >
        {showPool ? (
          <>
            <Box component="span" sx={{ color: coverColor }}>
              {fmt(cover)}
            </Box>
            <Box component="span" sx={{ color: poolColor, fontWeight: 700, mx: "1px" }}>
              /
            </Box>
            <Box component="span" sx={{ color: poolColor, fontWeight: 800 }}>
              {fmt(pool)}
            </Box>
          </>
        ) : (
          <Box component="span" sx={{ color: coverColor }}>
            {fmt(cover)}
          </Box>
        )}
      </Typography>
      {n > 0 || showOrderQty ? (
        <Typography sx={{ fontSize: 11, fontWeight: 800, color: underPool ? "#b45309" : "#0f766e" }}>
          {n > 0 ? `${n} order${n === 1 ? "" : "s"}` : "Orders"}
          {showOrderQty ? ` · ${fmt(ordersTotal)}` : ""}
        </Typography>
      ) : null}
    </Box>
  )
}

function statusMeta(breakdown) {
  if (breakdown.status === "done") return { label: "Covered", bg: "#d1fae5", fg: "#047857" }
  if (breakdown.status === "partial") return { label: "Partial", bg: "#fef3c7", fg: "#b45309" }
  return { label: "Need sow", bg: "#fee2e2", fg: "#b91c1c" }
}

function orderStateChip(order) {
  const status = String(order?.orderStatus || "").toUpperCase()
  if (status === "DISPATCHED" || status === "COMPLETED" || status === "PARTIALLY_COMPLETED" || order?.dispatched) {
    return { label: status === "COMPLETED" ? "Completed" : "Dispatched", bg: "#ccfbf1", fg: "#0f766e" }
  }
  if (status === "ACCEPTED" || status === "READY_FOR_DISPATCH" || status === "FARM_READY") {
    return { label: status === "ACCEPTED" ? "Accepted" : "Ready", bg: "#e0e7ff", fg: "#3730a3" }
  }
  if (status === "CANCELLED" || status === "REJECTED") {
    return { label: "Cancelled", bg: "#f5f5f4", fg: "#78716c" }
  }
  return null
}

function QtyCol({ label, value, tone = "slate" }) {
  const colors = {
    slate: { fg: "#334155", bg: "#f8fafc" },
    green: { fg: "#047857", bg: "#ecfdf5" },
    rose: { fg: "#be123c", bg: "#fff1f2" },
  }
  const c = colors[tone] || colors.slate
  return (
    <Box sx={{ flex: 1, minWidth: 0, px: 0.75, py: 0.55, borderRadius: 1.25, bgcolor: c.bg, textAlign: "center" }}>
      <Typography sx={{ fontSize: 9.5, fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase", color: c.fg, opacity: 0.75 }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: 14, fontWeight: 900, color: c.fg, fontVariantNumeric: "tabular-nums", lineHeight: 1.2 }}>
        {fmt(value)}
      </Typography>
    </Box>
  )
}

/**
 * Order row: Order · Sown here · Remaining (+ delivery).
 */
export function OrderCoverCard({ order, sowLabel, sowDate = null, compact = false }) {
  const b = orderCoverBreakdown(order)
  const kind = coverKindOf(order)
  const status = statusMeta(b)
  const state = orderStateChip(order)
  const del = dayLabel(order.deliveryDate)
  const dispatchedDay = dayLabel(order.dispatchedAt)
  const sowDay = dayLabel(sowDate)

  return (
    <Box
      sx={{
        px: compact ? 1 : 1.15,
        py: compact ? 0.85 : 1,
        borderRadius: 2,
        bgcolor: "#fff",
        border: "1px solid",
        borderColor:
          (b.stillNeed ?? 0) > 0
            ? "#fecdd3"
            : b.remaining > 0
              ? "#fde68a"
              : kind === "excess" || kind === "mixed"
                ? "#fed7aa"
                : "#e7e5e4",
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} mb={0.75}>
        <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 900, color: "#0f291e", lineHeight: 1.2, minWidth: 0 }}>
          #{order.orderNumber || order.orderId}
          <Box component="span" sx={{ fontWeight: 700, color: "#57534e" }}>
            {`  ${order.farmerName || "Farmer"}`}
          </Box>
        </Typography>
        <Stack direction="row" spacing={0.35} flexShrink={0}>
          <Chip
            size="small"
            label={status.label}
            sx={{ height: 20, fontWeight: 800, fontSize: 10.5, bgcolor: status.bg, color: status.fg }}
          />
          {state ? (
            <Chip
              size="small"
              label={state.label}
              sx={{ height: 20, fontWeight: 800, fontSize: 10.5, bgcolor: state.bg, color: state.fg }}
            />
          ) : null}
          {kind === "excess" || kind === "mixed" ? (
            <Chip
              size="small"
              label={kind === "mixed" ? "Mixed" : "Excess"}
              sx={{ height: 20, fontWeight: 800, fontSize: 10.5, bgcolor: "#ffedd5", color: "#c2410c" }}
            />
          ) : null}
        </Stack>
      </Stack>

      <Stack direction="row" spacing={0.5} mb={0.55}>
        <QtyCol label="Order" value={b.booked} />
        <QtyCol label="Sown here" value={b.fromThis} tone="green" />
        <QtyCol
          label="Remaining"
          value={b.remaining}
          tone={(b.stillNeed ?? 0) > 0 ? "rose" : b.remaining > 0 ? "slate" : "green"}
        />
      </Stack>

      <Typography sx={{ fontSize: 11, fontWeight: 700, color: "#78716c" }}>
        {[
          del ? `Delivery ${del}` : null,
          dispatchedDay ? `Dispatched ${dispatchedDay}` : null,
          sowDay ? `Sown ${sowDay}` : null,
          b.others.length
            ? `Also ${b.others.map((s) => `${fmt(s.plants)} ${s.requestNumber}`).join(", ")}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </Typography>
    </Box>
  )
}

function DispatchOrderCard({ order }) {
  const del = dayLabel(order.deliveryDate)
  return (
    <Box
      sx={{
        px: 1.35,
        py: 1.15,
        borderRadius: 2,
        bgcolor: "#fff",
        border: "1px solid #99f6e4",
        boxShadow: "0 1px 0 rgba(15,118,110,0.04)",
      }}
    >
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1.25}>
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 15, fontWeight: 900, color: "#0f291e", lineHeight: 1.2 }}>
            #{order.orderNumber || order.orderId}
          </Typography>
          <Typography noWrap sx={{ mt: 0.15, fontSize: 13, fontWeight: 700, color: "#44403c" }}>
            {order.farmerName || "Farmer"}
          </Typography>
        </Box>
        <Box sx={{ textAlign: "right", flexShrink: 0 }}>
          <Typography sx={{ fontSize: 20, fontWeight: 900, color: "#0f766e", fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
            {fmt(order.plants)}
          </Typography>
          <Typography sx={{ mt: 0.2, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase", color: "#0f766e" }}>
            plants
          </Typography>
        </Box>
      </Stack>
      <Stack direction="row" alignItems="center" spacing={0.6} sx={{ mt: 0.9 }}>
        <Chip
          size="small"
          label="Out from this sowing"
          sx={{ height: 22, fontWeight: 800, fontSize: 11, bgcolor: "#ccfbf1", color: "#0f766e" }}
        />
      </Stack>
      {del ? (
        <Typography sx={{ mt: 0.7, fontSize: 12, fontWeight: 700, color: "#78716c" }}>
          Delivery {del}
        </Typography>
      ) : null}
    </Box>
  )
}

function OutStat({ label, value }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0, px: 1.1, py: 0.85, borderRadius: 1.5, bgcolor: "rgba(255,255,255,0.14)" }}>
      <Typography sx={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "#99f6e4" }}>
        {label}
      </Typography>
      <Typography sx={{ mt: 0.15, fontSize: 18, fontWeight: 900, color: "#fff", fontVariantNumeric: "tabular-nums", lineHeight: 1.15 }}>
        {value}
      </Typography>
    </Box>
  )
}

/**
 * Side drawer: plants that left on a vehicle from this sowing.
 */
export function SowEntryDispatchOrders({
  open = false,
  title,
  sowingId,
  sowDate = null,
  plantName = "",
  subtypeName = "",
  orders,
  loading = false,
  onClose,
}) {
  const list = (orders || []).filter((order) => Number(order?.plants) > 0)
  const sowLabel = String(sowingId || title || "").trim()
  const plants = list.reduce((sum, order) => sum + (Number(order.plants) || 0), 0)
  const sowDay = dayLabel(sowDate)
  const crop = [plantName, subtypeName].filter(Boolean).join(" · ")

  return (
    <Drawer
      anchor="right"
      open={Boolean(open)}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", sm: 420 },
          maxWidth: "100vw",
          bgcolor: "#f0fdfa",
          borderLeft: "1px solid #99f6e4",
          display: "flex",
          flexDirection: "column",
        },
      }}
    >
      <Box
        sx={{
          px: 1.75,
          pt: 1.6,
          pb: 1.4,
          color: "#fff",
          background: "linear-gradient(160deg, #115e59 0%, #0f766e 55%, #0d9488 100%)",
        }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "#99f6e4" }}>
              Out from this sowing
            </Typography>
            <Typography
              sx={{
                mt: 0.35,
                fontSize: 16,
                fontWeight: 900,
                fontFamily: "ui-monospace, Menlo, monospace",
                lineHeight: 1.25,
                wordBreak: "break-all",
              }}
            >
              {sowLabel || "This sowing"}
            </Typography>
            {crop ? (
              <Typography sx={{ mt: 0.35, fontSize: 13, fontWeight: 700, color: "#ccfbf1" }}>{crop}</Typography>
            ) : null}
            {sowDay ? (
              <Typography sx={{ mt: 0.15, fontSize: 12, fontWeight: 700, color: "#99f6e4" }}>Sown {sowDay}</Typography>
            ) : null}
          </Box>
          <IconButton onClick={onClose} size="small" sx={{ color: "#fff", bgcolor: "rgba(255,255,255,0.12)", mt: -0.25 }} aria-label="Close">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Stack direction="row" spacing={0.75} sx={{ mt: 1.35 }}>
          <OutStat label="Plants out" value={fmt(plants)} />
          <OutStat label="Orders" value={String(list.length)} />
        </Stack>
      </Box>
      <Box sx={{ px: 1.5, py: 1.35, overflow: "auto", flex: 1 }}>
        {loading ? (
          <Typography sx={{ fontSize: 13, fontWeight: 700, color: "#115e59", px: 0.5 }}>
            Loading plants out from this sowing…
          </Typography>
        ) : !list.length ? (
          <Box sx={{ px: 1.25, py: 1.5, borderRadius: 2, bgcolor: "#fff", border: "1px dashed #99f6e4" }}>
            <Typography sx={{ fontSize: 14, fontWeight: 900, color: "#115e59" }}>
              Nothing has gone out from this sowing
            </Typography>
            <Typography sx={{ mt: 0.45, fontSize: 12.5, fontWeight: 700, color: "#57534e", lineHeight: 1.45 }}>
              This list is the plants that left from {sowLabel || "this sowing"}.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={0.85}>
            {list.map((order) => (
              <DispatchOrderCard key={String(order.orderId || order.orderNumber)} order={order} />
            ))}
          </Stack>
        )}
      </Box>
    </Drawer>
  )
}

/**
 * Side drawer: orders covered by a sowing entry.
 */
export default function SowEntryCoverOrders({
  open = false,
  title,
  sowingId,
  sowDate = null,
  orders,
  loading = false,
  onClose,
}) {
  const list = orders || []
  const sowLabel = String(sowingId || title || "").trim()
  const sowDay = dayLabel(sowDate)

  const { rows, fromThisTotal, leftoverTotal } = useMemo(() => {
    const excess = []
    const fifo = []
    let fromTotal = 0
    let leftTotal = 0
    for (const o of list) {
      const status = String(o?.orderStatus || "").toUpperCase()
      if (["CANCELLED", "REJECTED", "TEMPORARY_CANCELLED", "DELETED"].includes(status)) continue
      const b = orderCoverBreakdown(o)
      fromTotal += b.fromThis
      // Header = truly unsown across SRs (not Order−Sown here).
      leftTotal += b.stillNeed ?? Math.max(0, b.booked - b.fromThis - b.fromOthers)
      if (isExcessKind(o)) excess.push(o)
      else fifo.push(o)
    }
    return {
      rows: [...excess, ...fifo],
      fromThisTotal: fromTotal,
      leftoverTotal: leftTotal,
    }
  }, [list])

  return (
    <Drawer
      anchor="right"
      open={Boolean(open)}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", sm: 400 },
          maxWidth: "100vw",
          bgcolor: "#fafaf9",
          borderLeft: "1px solid #e7e5e4",
        },
      }}
    >
      <Box sx={{ px: 1.75, pt: 1.5, pb: 1.15, bgcolor: "#fff", borderBottom: "1px solid #e7e5e4" }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              sx={{
                fontSize: 15,
                fontWeight: 900,
                color: "#0f291e",
                fontFamily: "ui-monospace, Menlo, monospace",
                lineHeight: 1.2,
              }}
            >
              {sowLabel || "Orders covered"}
            </Typography>
            <Typography sx={{ mt: 0.4, fontSize: 12.5, fontWeight: 800, color: "#57534e", fontVariantNumeric: "tabular-nums" }}>
              {list.length} order{list.length === 1 ? "" : "s"}
              <Box component="span" sx={{ color: "#a8a29e", mx: 0.5 }}>·</Box>
              <Box component="span" sx={{ color: "#047857" }}>Sown here {fmt(fromThisTotal)}</Box>
              <Box component="span" sx={{ color: "#a8a29e", mx: 0.5 }}>·</Box>
              <Box component="span" sx={{ color: leftoverTotal > 0 ? "#be123c" : "#047857" }}>
                Remaining {fmt(leftoverTotal)}
              </Box>
            </Typography>
            {sowDay ? (
              <Typography sx={{ mt: 0.15, fontSize: 11.5, fontWeight: 700, color: "#78716c" }}>
                Sown {sowDay}
              </Typography>
            ) : null}
          </Box>
          <IconButton onClick={onClose} size="small" sx={{ color: "#44403c", mt: -0.25 }} aria-label="Close">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Box>

      <Box sx={{ px: 1.5, py: 1.25, overflow: "auto", flex: 1 }}>
        {loading ? (
          <Typography sx={{ fontSize: 13, fontWeight: 700, color: "#78716c", px: 0.5 }}>
            Loading linked orders…
          </Typography>
        ) : !rows.length ? (
          <Typography sx={{ fontSize: 13, fontWeight: 700, color: "#78716c", px: 0.5 }}>
            No linked orders on this sowing.
          </Typography>
        ) : (
          <Stack spacing={0.75}>
            {rows.map((order) => (
              <OrderCoverCard
                key={String(order.orderId || order.orderNumber)}
                order={order}
                sowLabel={sowLabel}
                sowDate={sowDate || order.sowingDate || null}
                compact
              />
            ))}
          </Stack>
        )}
      </Box>
    </Drawer>
  )
}
