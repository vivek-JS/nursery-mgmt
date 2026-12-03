import React, { useState } from "react"
import { Box, Collapse, IconButton, TextField, Typography } from "@mui/material"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import { dayFromLagwadLabel, doseColors, ease, gapFromPrevious } from "./dosageRules"

const fieldSx = {
  "& .MuiOutlinedInput-root": { borderRadius: "10px", transition: `border-color ${ease}` },
}

function DoseCard({ dose, index, doses, onChange, onGap, expanded, onToggle }) {
  const [localOpen, setLocalOpen] = useState(false)
  const open = expanded ?? localOpen
  const toggle = () => (onToggle ? onToggle(index) : setLocalOpen((v) => !v))

  const message = dose.messages?.mr || dose.messages?.en || ""
  const tag = dose.title?.mr || dose.title?.en || dose.stage || `D${dose.doseNo}`
  const preview = String(message).replace(/\s+/g, " ").trim().slice(0, 72)

  const setMessage = (value) => onChange(index, {
    ...dose,
    messages: { mr: value, hi: value, en: value },
    inputs: [],
    waApprovalStatus: "APPROVED",
  })

  const setTitle = (value) => onChange(index, {
    ...dose,
    title: { mr: value, en: value },
    stage: value,
  })

  return (
    <Box
      sx={{
        border: `1px solid ${open ? doseColors.green : doseColors.line}`,
        borderRadius: "14px",
        mb: 1,
        bgcolor: doseColors.card,
        overflow: "hidden",
        transition: `border-color ${ease}`,
      }}
    >
      <Box
        onClick={toggle}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.25,
          px: 1.5,
          py: 1.1,
          cursor: "pointer",
          "&:hover": { bgcolor: doseColors.soft },
        }}
      >
        <Box
          sx={{
            minWidth: 40,
            height: 36,
            borderRadius: "10px",
            bgcolor: doseColors.green,
            color: "#fff",
            display: "grid",
            placeItems: "center",
            fontWeight: 800,
            fontSize: 13,
            flexShrink: 0,
          }}
        >
          D{dose.doseNo}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 800, color: doseColors.ink, fontSize: 14, lineHeight: 1.2 }}>
            {tag}
            <Typography component="span" sx={{ ml: 1, color: doseColors.green, fontWeight: 700, fontSize: 12 }}>
              {dayFromLagwadLabel(doses, index)}
            </Typography>
          </Typography>
          {!open && (
            <Typography noWrap sx={{ color: doseColors.muted, fontSize: 12 }}>
              {preview || "No WhatsApp message yet"}
            </Typography>
          )}
        </Box>
        <Typography sx={{ color: doseColors.muted, fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
          +{gapFromPrevious(doses, index)}d
        </Typography>
        <IconButton
          size="small"
          onClick={(e) => { e.stopPropagation(); toggle() }}
          sx={{
            transform: open ? "rotate(180deg)" : "none",
            transition: `transform ${ease}`,
          }}
        >
          <ExpandMoreIcon fontSize="small" />
        </IconButton>
      </Box>

      <Collapse in={open} unmountOnExit>
        <Box sx={{ px: 1.5, pb: 1.5, pt: 0.5, borderTop: `1px solid ${doseColors.line}` }} onClick={(e) => e.stopPropagation()}>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.25, mb: 1.25 }}>
            <TextField
              size="small"
              label="Tag"
              value={tag}
              onChange={(e) => setTitle(e.target.value)}
              sx={{ ...fieldSx, width: 120 }}
            />
            <TextField
              size="small"
              type="number"
              label={index === 0 ? "Days after lagwad" : "Days after previous"}
              value={gapFromPrevious(doses, index)}
              onChange={(e) => onGap(index, e.target.value)}
              inputProps={{ min: index === 0 ? 0 : 1 }}
              sx={{ ...fieldSx, width: 180 }}
            />
          </Box>
          <TextField
            fullWidth
            multiline
            minRows={5}
            size="small"
            label="WhatsApp message"
            placeholder="Paste the farmer WhatsApp message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            sx={fieldSx}
          />
        </Box>
      </Collapse>
    </Box>
  )
}

export default React.memo(DoseCard)
