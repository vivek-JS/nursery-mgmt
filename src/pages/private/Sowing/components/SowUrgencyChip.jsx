import React from "react"
import { Chip } from "@mui/material"

const TONE = {
  super: { bgcolor: "#b91c1c", color: "#fff" },
  urgent: { bgcolor: "#ea580c", color: "#fff" },
  progress: { bgcolor: "#dbeafe", color: "#1d4ed8" },
  upcoming: { bgcolor: "#f1f5f9", color: "#475569" },
}

export default function SowUrgencyChip({ urgency, size = "small" }) {
  if (!urgency) return null
  const tone = TONE[urgency.key] || TONE.upcoming
  return (
    <Chip
      size={size}
      label={urgency.label}
      sx={{
        height: size === "small" ? 22 : 26,
        fontWeight: 800,
        fontSize: size === "small" ? "0.65rem" : "0.72rem",
        ...tone,
        ...(urgency.blink
          ? {
              "@keyframes sowUrgentBlink": {
                "0%, 100%": { opacity: 1 },
                "50%": { opacity: 0.38 },
              },
              animation: "sowUrgentBlink 1.05s ease-in-out infinite",
            }
          : {}),
      }}
    />
  )
}
