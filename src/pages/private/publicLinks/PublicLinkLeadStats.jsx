import React from "react"
import { Box, Typography } from "@mui/material"

const CARDS = [
  {
    key: "totalLeads",
    label: "Total leads",
    hint: "Submitted on a public link",
    bg: "#163027",
    color: "#fff",
    hintColor: "rgba(255,255,255,0.72)"
  },
  {
    key: "newFarmers",
    label: "New farmers",
    hint: "Not in old sales or current farmers",
    bg: "#E8F5EE",
    color: "#1B7A4E",
    hintColor: "#3E6B56"
  },
  {
    key: "repeatFarmers",
    label: "Repeat farmers",
    hint: "Already in old sales or current farmers",
    bg: "#FFF6E8",
    color: "#8A5A00",
    hintColor: "#8A6A3B"
  }
]

const PublicLinkLeadStats = ({ stats }) => (
  <Box sx={{ mb: 2.5 }}>
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" }, gap: 1.25 }}>
      {CARDS.map((card) => (
        <Box
          key={card.key}
          sx={{
            borderRadius: 3,
            backgroundColor: card.bg,
            color: card.color,
            px: 2,
            py: 1.75,
            minHeight: 96
          }}>
          <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.4, textTransform: "uppercase" }}>
            {card.label}
          </Typography>
          <Typography sx={{ fontSize: 32, fontWeight: 800, lineHeight: 1.15, mt: 0.5 }}>
            {stats ? Number(stats[card.key] || 0).toLocaleString("en-IN") : "—"}
          </Typography>
          <Typography sx={{ fontSize: 11.5, color: card.hintColor, mt: 0.4 }}>{card.hint}</Typography>
        </Box>
      ))}
    </Box>
  </Box>
)

export default PublicLinkLeadStats
