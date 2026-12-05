import React from "react"
import { ToggleButton, ToggleButtonGroup } from "@mui/material"
import { useNavigate } from "react-router-dom"

const NEW_PATH = "/u/sowing-gap-analysis"
const OLD_PATH = "/u/old-sowing-gap-analysis"

export default function SowingViewToggle({ value, onChange }) {
  const navigate = useNavigate()

  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={value}
      onChange={(_, next) => {
        if (!next || next === value) return
        if (onChange) onChange(next)
        else navigate(next === "old" ? OLD_PATH : NEW_PATH)
      }}
      sx={{
        bgcolor: "#fff",
        "& .MuiToggleButton-root": {
          textTransform: "none",
          fontWeight: 800,
          px: 1.5,
          py: 0.55,
          color: "#475569",
          borderColor: "#cbd5e1",
        },
        "& .Mui-selected": {
          bgcolor: "#0f766e !important",
          color: "#fff !important",
          borderColor: "#0f766e !important",
        },
      }}
    >
      <ToggleButton value="new">New</ToggleButton>
      <ToggleButton value="old">Old sowing</ToggleButton>
    </ToggleButtonGroup>
  )
}
