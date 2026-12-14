import React from "react"
import { Box, Typography, Stack } from "@mui/material"
import { fmtDate, fmtNum } from "./sowingEntryMeta"

const EVENT_LABEL = {
  ORDERS_MARKED_SOWED: "Orders marked sown",
  ORDERS_COVERED: "Orders covered",
  ORDER_COVER_APPLIED: "Order cover applied",
  ORDER_COVER_REVERSED: "Order cover reversed",
  ORDER_LINKED: "Order linked",
  COVER_FROM_EXCESS: "Covered from excess",
  SOW_COMPLETED: "Sowing completed",
  SOW_ENTRY_EDITED: "Entry edited",
  READY_PLANTS_RECEIVED: "Received complete",
  READY_PLANTS_TRUCK: "Truck received",
  PLANTS_SOWED: "Plants sowed",
  PACKETS_USED: "Packets used",
  PACKETS_RETURNED: "Packets returned",
  PACKETS_ISSUED: "Packets issued",
  MORTALITY_TO_EXCESS: "Mortality → excess",
  BATCH_DESTROYED: "Batch destroyed",
  BATCH_IRRELEVANT: "Marked old / irrelevant",
  SLOT_MOVED: "Slot moved",
  NOTE: "Note",
}

const TONE = {
  PACKETS_USED: { bg: "#ecfdf5", border: "#a7f3d0", fg: "#047857" },
  PACKETS_RETURNED: { bg: "#fff7ed", border: "#fed7aa", fg: "#c2410c" },
  PACKETS_ISSUED: { bg: "#eff6ff", border: "#bfdbfe", fg: "#1d4ed8" },
  SOW_COMPLETED: { bg: "#f0fdfa", border: "#99f6e4", fg: "#0f766e" },
  SOW_ENTRY_EDITED: { bg: "#f5f3ff", border: "#ddd6fe", fg: "#5b21b6" },
  READY_PLANTS_RECEIVED: { bg: "#fff7ed", border: "#fed7aa", fg: "#c2410c" },
  READY_PLANTS_TRUCK: { bg: "#fff7ed", border: "#fed7aa", fg: "#c2410c" },
  PLANTS_SOWED: { bg: "#fffbeb", border: "#fde68a", fg: "#b45309" },
  ORDERS_MARKED_SOWED: { bg: "#ecfdf5", border: "#a7f3d0", fg: "#047857" },
  ORDERS_COVERED: { bg: "#ecfdf5", border: "#a7f3d0", fg: "#047857" },
  ORDER_COVER_APPLIED: { bg: "#ecfdf5", border: "#a7f3d0", fg: "#047857" },
  ORDER_COVER_REVERSED: { bg: "#fef2f2", border: "#fecaca", fg: "#b91c1c" },
  COVER_FROM_EXCESS: { bg: "#fff7ed", border: "#fed7aa", fg: "#c2410c" },
  MORTALITY_TO_EXCESS: { bg: "#fff1f2", border: "#fecdd3", fg: "#be123c" },
  BATCH_DESTROYED: { bg: "#fef2f2", border: "#fecaca", fg: "#b91c1c" },
  BATCH_IRRELEVANT: { bg: "#f8fafc", border: "#e2e8f0", fg: "#475569" },
  SLOT_MOVED: { bg: "#eff6ff", border: "#bfdbfe", fg: "#1d4ed8" },
  NOTE: { bg: "#fff", border: "#e7e5e4", fg: "#44403c" },
}

function unitLabel(unit) {
  const u = String(unit || "").toLowerCase()
  if (u === "pkt" || u === "packet" || u === "packets") return "packets"
  if (u === "plant" || u === "plants") return "plants"
  return unit || ""
}

export default function SowingEntryEventHistory({ events = [] }) {
  if (!events.length) return null
  return (
    <Box mb={2}>
      <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: "#78716c", mb: 1.25 }}>
        Event history
      </Typography>
      <Stack spacing={0.85}>
        {events.map((ev, i) => {
          const tone = TONE[ev.type] || { bg: "#fff", border: "#e7e5e4", fg: "#1c1917" }
          const qty = Number(ev.quantity)
          const unit = unitLabel(ev.unit)
          return (
            <Box
              key={`${ev.type}-${ev.at || i}`}
              sx={{
                px: 1.35,
                py: 1.1,
                borderRadius: 2,
                bgcolor: tone.bg,
                border: `1px solid ${tone.border}`,
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={1}>
                <Typography sx={{ fontSize: 12, fontWeight: 800, color: tone.fg }}>
                  {EVENT_LABEL[ev.type] || ev.type}
                </Typography>
                {Number.isFinite(qty) && qty !== 0 ? (
                  <Typography sx={{ fontSize: 15, fontWeight: 900, color: "#0f291e", fontVariantNumeric: "tabular-nums" }}>
                    {fmtNum(qty)} {unit}
                  </Typography>
                ) : null}
              </Stack>
              {ev.message ? (
                <Typography sx={{ mt: 0.35, fontSize: 12.5, fontWeight: 600, color: "#44403c", lineHeight: 1.35, wordBreak: "break-word" }}>
                  {ev.message}
                </Typography>
              ) : null}
              <Typography sx={{ mt: 0.3, fontSize: 11, fontWeight: 700, color: "#a8a29e" }}>{fmtDate(ev.at)}</Typography>
            </Box>
          )
        })}
      </Stack>
    </Box>
  )
}
