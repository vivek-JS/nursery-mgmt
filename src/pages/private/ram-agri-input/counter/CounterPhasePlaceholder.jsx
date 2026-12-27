import React from "react";
import { Box, Typography } from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { COUNTER } from "./counterTheme";
import { cardSx, pageCanvasSx, sectionTitleSx } from "./counterUi";

export default function CounterPhasePlaceholder({ title, phase }) {
  return (
    <Box sx={pageCanvasSx}>
      <Box
        sx={{
          ...cardSx,
          py: 10,
          px: 4,
          textAlign: "center",
          maxWidth: 560,
          mx: "auto",
        }}
      >
        <Box
          sx={{
            width: 72,
            height: 72,
            borderRadius: "16px",
            bgcolor: COUNTER.surfaceLow,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            mb: 2,
          }}
        >
          <LockOutlinedIcon sx={{ fontSize: 36, color: COUNTER.onSurfaceVariant }} />
        </Box>
        <Typography sx={{ ...sectionTitleSx, fontSize: 22 }}>{title}</Typography>
        <Typography sx={{ mt: 1.5, fontWeight: 600, fontSize: 15, color: COUNTER.onSurfaceVariant, lineHeight: 1.5 }}>
          This area unlocks in master <strong>Phase {phase}</strong>. Phase 1 focuses on merchant onboarding, items, and
          opening stock validation.
        </Typography>
      </Box>
    </Box>
  );
}