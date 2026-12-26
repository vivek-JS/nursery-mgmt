import React from "react";
import { Box, Typography } from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { COUNTER } from "./counterTheme";

export default function CounterPhasePlaceholder({ title, phase }) {
  return (
    <Box
      sx={{
        py: 8,
        px: 3,
        textAlign: "center",
        border: `1px dashed ${COUNTER.line}`,
        borderRadius: 3,
        bgcolor: COUNTER.surfaceLow,
      }}
    >
      <LockOutlinedIcon sx={{ fontSize: 48, color: COUNTER.onSurfaceVariant, mb: 1 }} />
      <Typography sx={{ fontSize: 20, fontWeight: 700 }}>{title}</Typography>
      <Typography sx={{ mt: 1, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
        Available in master <strong>Phase {phase}</strong>. Phase 1 covers onboarding, items, and opening stock dry-run.
      </Typography>
    </Box>
  );
}