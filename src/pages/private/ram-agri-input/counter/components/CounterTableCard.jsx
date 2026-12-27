import React from "react";
import { Box, Typography } from "@mui/material";
import { cardSx, sectionTitleSx } from "../counterUi";
import { COUNTER } from "../counterTheme";

/** Table wrapper with optional header row */
export default function CounterTableCard({ title, action, children }) {
  return (
    <Box sx={cardSx}>
      {title && (
        <Box
          sx={{
            px: 2.5,
            py: 1.75,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            bgcolor: COUNTER.surfaceLow,
            borderBottom: `1px solid ${COUNTER.line}`,
          }}
        >
          <Typography sx={sectionTitleSx}>{title}</Typography>
          {action}
        </Box>
      )}
      <Box sx={{ overflowX: "auto" }}>{children}</Box>
    </Box>
  );
}