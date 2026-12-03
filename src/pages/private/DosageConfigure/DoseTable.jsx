import React, { useMemo, useState } from "react"
import {
  Box,
  Drawer,
  IconButton,
  Popover,
  TextField,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import { dayFromLagwadLabel, doseColors, ease, gapFromPrevious, previewDate } from "./dosageRules"

function msgOf(dose) {
  return String(dose?.messages?.mr || dose?.messages?.en || "").trim()
}

function tagOf(dose, index) {
  return dose?.title?.mr || dose?.title?.en || dose?.stage || `D${index + 1}`
}

function snippet(text, n = 56) {
  const clean = String(text || "").replace(/\s+/g, " ").trim()
  if (!clean) return "— no message —"
  return clean.length > n ? `${clean.slice(0, n)}…` : clean
}

function DoseTable({
  doses,
  lagwad,
  selectedIndex,
  onSelect,
  onChange,
  onGap,
  filter = "",
}) {
  const [hover, setHover] = useState({ index: -1, anchor: null })

  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return doses
      .map((dose, index) => ({ dose, index }))
      .filter(({ dose, index }) => {
        if (!q) return true
        const tag = tagOf(dose, index).toLowerCase()
        const msg = msgOf(dose).toLowerCase()
        return `d${index + 1}`.includes(q) || tag.includes(q) || msg.includes(q)
      })
  }, [doses, filter])

  const selected = selectedIndex >= 0 ? doses[selectedIndex] : null

  const setMessage = (index, value) => {
    const dose = doses[index]
    onChange(index, {
      ...dose,
      messages: { mr: value, hi: value, en: value },
      inputs: [],
      waApprovalStatus: "APPROVED",
    })
  }

  const setTitle = (index, value) => {
    const dose = doses[index]
    onChange(index, {
      ...dose,
      title: { mr: value, en: value },
      stage: value,
    })
  }

  return (
    <>
      <Box
        sx={{
          border: `1px solid ${doseColors.line}`,
          borderRadius: "16px",
          overflow: "hidden",
          bgcolor: "#fff",
          boxShadow: "0 8px 28px rgba(20,34,27,0.04)",
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "56px 88px 72px 72px 1fr 88px",
            gap: 0,
            px: 1.5,
            py: 1.1,
            bgcolor: doseColors.soft,
            borderBottom: `1px solid ${doseColors.line}`,
          }}
        >
          {["#", "Tag", "Day", "Gap", "WhatsApp message", "Date"].map((h) => (
            <Typography key={h} sx={{ fontSize: 11, fontWeight: 800, color: doseColors.muted, letterSpacing: 0.4, textTransform: "uppercase" }}>
              {h}
            </Typography>
          ))}
        </Box>

        <Box sx={{ maxHeight: "min(62vh, 720px)", overflow: "auto" }}>
          {rows.map(({ dose, index }) => {
            const active = selectedIndex === index
            const text = msgOf(dose)
            return (
              <Box
                key={`${dose.doseNo}-${index}`}
                onClick={() => onSelect(index)}
                onMouseEnter={(e) => setHover({ index, anchor: e.currentTarget })}
                onMouseLeave={() => setHover({ index: -1, anchor: null })}
                sx={{
                  display: "grid",
                  gridTemplateColumns: "56px 88px 72px 72px 1fr 88px",
                  alignItems: "center",
                  gap: 0,
                  px: 1.5,
                  py: 1.15,
                  cursor: "pointer",
                  borderBottom: `1px solid ${doseColors.line}`,
                  bgcolor: active ? "rgba(27,138,74,0.08)" : "#fff",
                  transition: `background ${ease}, transform ${ease}`,
                  "&:hover": {
                    bgcolor: active ? "rgba(27,138,74,0.12)" : doseColors.soft,
                  },
                }}
              >
                <Box
                  sx={{
                    width: 34,
                    height: 28,
                    borderRadius: "8px",
                    bgcolor: active ? doseColors.green : "#e8f5ec",
                    color: active ? "#fff" : doseColors.greenDark,
                    display: "grid",
                    placeItems: "center",
                    fontWeight: 800,
                    fontSize: 12,
                  }}
                >
                  D{dose.doseNo}
                </Box>
                <Typography sx={{ fontWeight: 800, fontSize: 13, color: doseColors.ink }}>{tagOf(dose, index)}</Typography>
                <Typography sx={{ fontWeight: 700, fontSize: 13, color: doseColors.greenDark }}>
                  {Number(dose.offsetDays) || 0}
                </Typography>
                <Typography sx={{ fontSize: 13, color: doseColors.muted }}>+{gapFromPrevious(doses, index)}</Typography>
                <Typography
                  sx={{
                    fontSize: 12.5,
                    color: text ? doseColors.ink : doseColors.muted,
                    fontStyle: text ? "normal" : "italic",
                    pr: 1,
                  }}
                  noWrap
                >
                  {snippet(text, 64)}
                </Typography>
                <Typography sx={{ fontSize: 11, color: doseColors.muted, whiteSpace: "nowrap" }}>
                  {previewDate(lagwad, dose.offsetDays) || "—"}
                </Typography>
              </Box>
            )
          })}
          {!rows.length && (
            <Typography sx={{ p: 3, color: doseColors.muted }}>No doses match this filter.</Typography>
          )}
        </Box>
      </Box>

      <Popover
        open={Boolean(hover.anchor) && hover.index >= 0 && hover.index !== selectedIndex}
        anchorEl={hover.anchor}
        onClose={() => setHover({ index: -1, anchor: null })}
        disableRestoreFocus
        sx={{ pointerEvents: "none" }}
        anchorOrigin={{ vertical: "center", horizontal: "left" }}
        transformOrigin={{ vertical: "center", horizontal: "right" }}
        slotProps={{
          paper: {
            sx: {
              pointerEvents: "none",
              width: 380,
              maxWidth: "90vw",
              p: 0,
              borderRadius: "16px",
              overflow: "hidden",
              border: `1px solid ${doseColors.line}`,
              boxShadow: "0 18px 50px rgba(20,34,27,0.16)",
            },
          },
        }}
      >
        {hover.index >= 0 && doses[hover.index] && (
          <Box>
            <Box sx={{ px: 2, py: 1.4, bgcolor: doseColors.green, color: "#fff" }}>
              <Typography sx={{ fontWeight: 800, fontSize: 13 }}>
                D{doses[hover.index].doseNo} · {tagOf(doses[hover.index], hover.index)}
              </Typography>
              <Typography sx={{ fontSize: 12, opacity: 0.9 }}>
                {dayFromLagwadLabel(doses, hover.index)} · {previewDate(lagwad, doses[hover.index].offsetDays)}
              </Typography>
            </Box>
            <Box sx={{ px: 2, py: 1.5, maxHeight: 280, overflow: "auto", whiteSpace: "pre-wrap", bgcolor: "#fcfefc" }}>
              <Typography sx={{ fontSize: 13, lineHeight: 1.55, color: doseColors.ink, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                {msgOf(doses[hover.index]) || "No WhatsApp message yet. Click the row to edit."}
              </Typography>
            </Box>
          </Box>
        )}
      </Popover>

      <Drawer
        anchor="right"
        open={selectedIndex >= 0 && Boolean(selected)}
        onClose={() => onSelect(-1)}
        PaperProps={{
          sx: {
            width: { xs: "100%", sm: 440 },
            p: 0,
            bgcolor: "#f7faf8",
          },
        }}
      >
        {selectedIndex >= 0 && selected && (
          <Box sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
            <Box sx={{ px: 2.5, py: 2, bgcolor: doseColors.green, color: "#fff", display: "flex", alignItems: "flex-start", gap: 1 }}>
              <Box sx={{ flex: 1 }}>
                <Typography sx={{ fontSize: 12, opacity: 0.85, fontWeight: 700 }}>WhatsApp dose message</Typography>
                <Typography sx={{ fontSize: 20, fontWeight: 800 }}>
                  D{selected.doseNo} · {tagOf(selected, selectedIndex)}
                </Typography>
                <Typography sx={{ fontSize: 13, opacity: 0.9 }}>
                  {dayFromLagwadLabel(doses, selectedIndex)} · {previewDate(lagwad, selected.offsetDays)}
                </Typography>
              </Box>
              <IconButton onClick={() => onSelect(-1)} sx={{ color: "#fff" }}>
                <CloseIcon />
              </IconButton>
            </Box>

            <Box sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 1.5, flex: 1, overflow: "auto" }}>
              <TextField
                size="small"
                label="Tag"
                value={tagOf(selected, selectedIndex)}
                onChange={(e) => setTitle(selectedIndex, e.target.value)}
                fullWidth
              />
              <TextField
                size="small"
                type="number"
                label={selectedIndex === 0 ? "Days after lagwad" : "Days after previous dose"}
                value={gapFromPrevious(doses, selectedIndex)}
                onChange={(e) => onGap(selectedIndex, e.target.value)}
                inputProps={{ min: selectedIndex === 0 ? 0 : 1 }}
                fullWidth
              />
              <TextField
                label="Full WhatsApp message"
                value={msgOf(selected)}
                onChange={(e) => setMessage(selectedIndex, e.target.value)}
                fullWidth
                multiline
                minRows={14}
                sx={{
                  flex: 1,
                  "& .MuiInputBase-root": {
                    alignItems: "flex-start",
                    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                    fontSize: 13,
                    lineHeight: 1.5,
                    bgcolor: "#fff",
                    borderRadius: "12px",
                  },
                }}
              />
            </Box>
          </Box>
        )}
      </Drawer>
    </>
  )
}

export default DoseTable
