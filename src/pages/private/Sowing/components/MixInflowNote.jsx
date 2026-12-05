import React from "react"
import { Box, Typography } from "@mui/material"

function line(row) {
  const name = [row?.sowingDate, row?.requestNumber].filter(Boolean).join(" ")
  const plants = Math.max(0, Math.floor(Number(row?.plants) || 0))
  return [name, plants ? String(plants) : ""].filter(Boolean).join(" · ")
}

/** Sowings poured into a mix batch, with the plants that came from each. */
export default function MixInflowNote({ inflows }) {
  const rows = (Array.isArray(inflows) ? inflows : [])
    .map((row) => ({ ...row, text: line(row) }))
    .filter((row) => row.text)
  if (!rows.length) return null
  return (
    <Box sx={{ mt: 0.35 }}>
      {rows.map((row, index) => (
        <Typography
          key={`${row.sourceEntryId || row.requestNumber || "in"}-${index}`}
          sx={{ fontSize: 11, fontWeight: 700, color: "#9a3412", lineHeight: 1.35, fontFamily: "inherit" }}
        >
          {row.text}
        </Typography>
      ))}
    </Box>
  )
}
