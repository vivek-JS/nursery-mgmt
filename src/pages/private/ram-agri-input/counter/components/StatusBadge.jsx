import React from "react";
import { Box } from "@mui/material";
import { COUNTER } from "../counterTheme";

const META = {
  PENDING: { label: "Pending", bg: COUNTER.warnContainer, color: COUNTER.onWarnContainer, dot: COUNTER.warn },
  ACTIVE: { label: "Active", bg: COUNTER.primaryContainer, color: COUNTER.onPrimaryContainer, dot: COUNTER.primary },
  BLOCKED: { label: "Blocked", bg: COUNTER.errorContainer, color: COUNTER.block, dot: COUNTER.block },
  REJECTED: { label: "Rejected", bg: COUNTER.errorContainer, color: COUNTER.block, dot: COUNTER.block },
  CONFIRMED: { label: "Confirmed", bg: COUNTER.primaryContainer, color: COUNTER.onPrimaryContainer, dot: COUNTER.primary },
  RECEIVED: { label: "Received", bg: COUNTER.primaryContainer, color: COUNTER.onPrimaryContainer, dot: COUNTER.primary },
  SENT: { label: "Sent", bg: COUNTER.primaryContainer, color: COUNTER.onPrimaryContainer, dot: COUNTER.primary },
  PART_RECEIVED: { label: "Part received", bg: COUNTER.warnContainer, color: COUNTER.onWarnContainer, dot: COUNTER.warn },
  PENDING_APPROVAL: { label: "Pending approval", bg: COUNTER.warnContainer, color: COUNTER.onWarnContainer, dot: COUNTER.warn },
  DRAFT: { label: "Draft", bg: COUNTER.surfaceLow, color: COUNTER.ink, dot: COUNTER.line },
  CANCELLED: { label: "Cancelled", bg: COUNTER.errorContainer, color: COUNTER.block, dot: COUNTER.block },
};

export default function StatusBadge({ status }) {
  const m = META[status] || { label: status || "—", bg: COUNTER.surfaceLow, color: COUNTER.ink, dot: COUNTER.line };
  return (
    <Box
      component="span"
      role="status"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.75,
        px: 1.35,
        py: 0.45,
        borderRadius: "6px",
        border: `1px solid ${COUNTER.line}`,
        bgcolor: m.bg,
        color: m.color,
        fontWeight: 700,
        fontSize: 12,
        lineHeight: 1.35,
        whiteSpace: "nowrap",
      }}
    >
      <Box component="span" sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: m.dot, flexShrink: 0 }} />
      {m.label}
    </Box>
  );
}