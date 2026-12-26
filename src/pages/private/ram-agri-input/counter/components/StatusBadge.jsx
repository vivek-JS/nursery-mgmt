import React from "react";
import { Box } from "@mui/material";
import { COUNTER } from "../counterTheme";

const META = {
  PENDING: { label: "Pending", bg: COUNTER.warnContainer, color: COUNTER.onWarnContainer, dot: COUNTER.warn },
  ACTIVE: { label: "Active", bg: COUNTER.primaryContainer, color: COUNTER.onPrimaryContainer, dot: COUNTER.primary },
  BLOCKED: { label: "Blocked", bg: COUNTER.errorContainer, color: COUNTER.block, dot: COUNTER.block },
  REJECTED: { label: "Rejected", bg: COUNTER.errorContainer, color: COUNTER.block, dot: COUNTER.block },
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
        px: 1.25,
        py: 0.35,
        borderRadius: "4px",
        border: `1px solid ${COUNTER.line}`,
        bgcolor: m.bg,
        color: m.color,
        fontWeight: 700,
        fontSize: 12,
        lineHeight: 1.4,
      }}
    >
      <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: m.dot }} />
      {m.label}
    </Box>
  );
}