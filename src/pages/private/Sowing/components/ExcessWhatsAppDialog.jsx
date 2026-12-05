import React, { useEffect, useMemo, useState } from "react"
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import WhatsAppIcon from "@mui/icons-material/WhatsApp"
import { Toast } from "helpers/toasts/toastHelper"
import { cropName, varietyName } from "../readyPlantsMessage"
import {
  buildExcessWhatsAppMessage,
  dayLabel,
  excessLineSort,
  excessRowsOf,
  readyDateOf,
} from "./excessWhatsAppMessage"

const MR_DIGITS = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"]

function digits(text, lang) {
  return lang === "mr" ? String(text).replace(/\d/g, (d) => MR_DIGITS[d]) : String(text)
}

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN")

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const el = document.createElement("textarea")
  el.value = text
  document.body.appendChild(el)
  el.select()
  document.execCommand("copy")
  document.body.removeChild(el)
}

function groupsOf(rows) {
  const plants = new Map()
  for (const row of rows) {
    const plantId = String(row.plantId || row.plantName || "plant")
    if (!plants.has(plantId)) {
      plants.set(plantId, { id: plantId, name: row.plantName || "Plant", dates: new Map() })
    }
    const plant = plants.get(plantId)
    const ready = readyDateOf(row)
    const variety = row.subtypeName || "Variety"
    const lineKey = `${row.subtypeId || variety}::${ready.key}`
    if (!plant.dates.has(lineKey)) {
      plant.dates.set(lineKey, {
        id: `${plantId}::${lineKey}`,
        variety,
        dateLabel: ready.label,
        dateKey: ready.key,
        rows: [],
      })
    }
    plant.dates.get(lineKey).rows.push(row)
  }
  return [...plants.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((plant) => ({
      ...plant,
      dates: excessLineSort([...plant.dates.values()]),
    }))
}

function CheckRow({ checked, indeterminate, label, detail, onChange, inset = 0, expanded, onToggle }) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        pl: inset,
        py: 0.15,
      }}
    >
      {onToggle ? (
        <IconButton size="small" onClick={onToggle} aria-label={expanded ? "Collapse date" : "Expand date"} sx={{ p: 0.25 }}>
          {expanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
        </IconButton>
      ) : null}
      <Checkbox
        size="small"
        checked={checked}
        indeterminate={indeterminate}
        onChange={onChange}
        sx={{ p: 0.5 }}
      />
      <Typography variant="body2" fontWeight={inset ? 600 : 800} sx={{ flex: 1 }}>
        {label}
      </Typography>
      {detail ? (
        <Typography variant="caption" color="text.secondary">
          {detail}
        </Typography>
      ) : null}
    </Box>
  )
}

export default function ExcessWhatsAppDialog({ open, onClose, items = [] }) {
  const rows = useMemo(() => excessRowsOf(items), [items])
  const groups = useMemo(() => groupsOf(rows), [rows])
  const [lang, setLang] = useState("mr")
  const [picked, setPicked] = useState(() => new Set())
  const [openDates, setOpenDates] = useState(() => new Set())

  useEffect(() => {
    if (!open) return
    setPicked(new Set())
    setOpenDates(new Set())
  }, [open])

  const selected = useMemo(
    () => rows.filter((row) => picked.has(String(row.batchId))),
    [rows, picked]
  )
  const text = useMemo(() => buildExcessWhatsAppMessage(selected, lang), [selected, lang])

  const setIds = (ids, on) => {
    setPicked((prev) => {
      const next = new Set(prev)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }

  const boxState = (ids) => {
    const on = ids.filter((id) => picked.has(id)).length
    return { checked: on > 0 && on === ids.length, indeterminate: on > 0 && on < ids.length }
  }

  const onCopy = async () => {
    try {
      await copyText(text)
      Toast.success("Message copied — paste it in WhatsApp")
    } catch {
      Toast.error("Could not copy. Select the text and copy it.")
    }
  }

  const onShare = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer")
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", pr: 1 }}>
        <WhatsAppIcon sx={{ color: "#16a34a", mr: 1 }} />
        <Box flex={1}>
          <Typography fontWeight={800}>{lang === "mr" ? "एक्सेस" : "Excess available"}</Typography>
          <Typography variant="caption" color="text.secondary">
            {selected.length} of {rows.length} sowings
          </Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="Close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {rows.length === 0 ? (
          <Typography color="text.secondary">No excess sowing in this list.</Typography>
        ) : (
          <>
          <ToggleButtonGroup exclusive size="small" value={lang} onChange={(_, v) => v && setLang(v)} sx={{ mb: 1.5 }}>
            <ToggleButton value="mr">मराठी</ToggleButton>
            <ToggleButton value="en">English</ToggleButton>
          </ToggleButtonGroup>
          <Box sx={{ display: "flex", gap: 2, flexDirection: { xs: "column", md: "row" } }}>
            <Box flex={1} minWidth={0} sx={{ maxHeight: 420, overflowY: "auto" }}>
              {groups.map((plant) => {
                const plantIds = plant.dates.flatMap((date) => date.rows.map((row) => String(row.batchId)))
                const plantBox = boxState(plantIds)
                return (
                  <Box key={plant.id} sx={{ mb: 1 }}>
                    <CheckRow
                      checked={plantBox.checked}
                      indeterminate={plantBox.indeterminate}
                      label={cropName(plant.name, lang)}
                      onChange={() => setIds(plantIds, !plantBox.checked)}
                    />
                    {plant.dates.map((date) => {
                      const dateIds = date.rows.map((row) => String(row.batchId))
                      const dateBox = boxState(dateIds)
                      const expanded = openDates.has(date.id)
                      const dateExcess = date.rows.reduce((sum, row) => sum + (Number(row.excess) || 0), 0)
                      return (
                        <Box key={date.id}>
                          <CheckRow
                            inset={2}
                            checked={dateBox.checked}
                            indeterminate={dateBox.indeterminate}
                            expanded={expanded}
                            label={`${varietyName(date.variety, lang)} · ${digits(date.dateLabel, lang)}`}
                            detail={`${digits(fmt(dateExcess), lang)} ${lang === "mr" ? "एक्सेस" : "excess"}`}
                            onToggle={() =>
                              setOpenDates((prev) => {
                                const next = new Set(prev)
                                if (next.has(date.id)) next.delete(date.id)
                                else next.add(date.id)
                                return next
                              })
                            }
                            onChange={() => setIds(dateIds, !dateBox.checked)}
                          />
                          {expanded
                            ? date.rows.map((row) => (
                                <CheckRow
                                  key={row.batchId}
                                  inset={7}
                                  checked={picked.has(String(row.batchId))}
                                  label={`${lang === "mr" ? "पेरणी" : "Sow"} ${digits(dayLabel(row.sowingDate), lang)}${row.shedName ? ` · ${lang === "mr" ? "शेड" : "shed"} ${row.shedName}` : ""}`}
                                  detail={`${digits(fmt(row.excess), lang)} ${lang === "mr" ? "एक्सेस" : "excess"}`}
                                  onChange={() =>
                                    setIds([String(row.batchId)], !picked.has(String(row.batchId)))
                                  }
                                />
                              ))
                            : null}
                        </Box>
                      )
                    })}
                  </Box>
                )
              })}
            </Box>
            <Box
              flex={1}
              minWidth={0}
              sx={{
                p: 1.25,
                borderRadius: 1.5,
                bgcolor: "#f0fdf4",
                border: "1px solid #bbf7d0",
                whiteSpace: "pre-wrap",
                fontSize: 13,
                fontWeight: 600,
                lineHeight: 1.45,
                maxHeight: 420,
                overflowY: "auto",
              }}
            >
              {text || (lang === "mr" ? "संदेशसाठी एक वाण निवडा." : "Select a sowing to build the message.")}
            </Box>
          </Box>
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.25 }}>
        <Button onClick={onCopy} disabled={!text}>
          Copy
        </Button>
        <Button
          variant="contained"
          startIcon={<WhatsAppIcon />}
          disabled={!text}
          onClick={onShare}
          sx={{ bgcolor: "#16a34a", "&:hover": { bgcolor: "#15803d" } }}
        >
          WhatsApp
        </Button>
      </DialogActions>
    </Dialog>
  )
}
