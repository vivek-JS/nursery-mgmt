import React, { useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from "@mui/material"
import DoseTable from "./DoseTable"
import { findCropTemplate } from "./doseTemplates"
import {
  MAX_DOSES,
  blankPlantingDose,
  doseColors,
  ease,
  plantingMessageOf,
  resizeDoses,
  setDoseGap,
  validateDoses,
} from "./dosageRules"

const PRESETS = [4, 7, 14, 20, 30, 43, 47, 50]

function DosageCreator({ draft, label, saving, onBack, onSave, onPublish }) {
  const [doses, setDoses] = useState(draft.doses?.length ? draft.doses : resizeDoses([], 4))
  const [plantingDose, setPlantingDose] = useState(() => (
    plantingMessageOf(draft?.plantingDose) ? draft.plantingDose : blankPlantingDose()
  ))
  const [editD0, setEditD0] = useState(false)
  const [lagwad, setLagwad] = useState(() => new Date().toISOString().slice(0, 10))
  const [problems, setProblems] = useState([])
  const [askPublish, setAskPublish] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [filter, setFilter] = useState("")
  const count = doses.length

  const template = useMemo(
    () => findCropTemplate(label, label) || findCropTemplate(draft?.plantName, draft?.subtypeName),
    [label, draft?.plantName, draft?.subtypeName]
  )

  const filled = useMemo(
    () => doses.filter((d) => String(d.messages?.mr || d.messages?.en || "").trim()).length,
    [doses]
  )
  const d0Text = plantingMessageOf(plantingDose)

  const changeDose = (index, next) => {
    setDoses((current) => current.map((dose, i) => (i === index ? next : dose)))
  }

  const changeGap = (index, gap) => {
    setDoses((current) => setDoseGap(current, index, gap))
  }

  const save = () => onSave({ ...draft, doses, plantingDose })

  const openPublish = () => {
    const found = validateDoses(doses)
    if (!d0Text) found.unshift("D0: paste the at-planting WhatsApp message")
    setProblems(found)
    if (!found.length) setAskPublish(true)
  }

  const applyTemplate = () => {
    if (!template) return
    const next = template.doses()
    setDoses(next)
    if (typeof template.plantingDose === "function") setPlantingDose(template.plantingDose())
    setSelectedIndex(0)
    setProblems([])
  }

  const setD0Message = (value) => {
    setPlantingDose((current) => ({
      ...current,
      title: current?.title || { mr: "D0 · लागवड करताना", en: "D0 · At planting" },
      messages: { mr: value, hi: value, en: value },
    }))
  }

  return (
    <Box sx={{ maxWidth: 1180, mx: "auto", py: 2 }}>
      <Box
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 8,
          bgcolor: "rgba(247,250,248,0.94)",
          backdropFilter: "blur(8px)",
          borderBottom: `1px solid ${doseColors.line}`,
          mx: { xs: -2, md: 0 },
          px: { xs: 2, md: 0 },
          py: 1.5,
          mb: 2,
        }}
      >
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2, flexWrap: "wrap" }}>
          <Box>
            <Button onClick={onBack} sx={{ color: doseColors.muted, textTransform: "none", px: 0, minWidth: 0 }}>
              ← Dosage planner
            </Button>
            <Typography sx={{ fontSize: 24, fontWeight: 800, color: doseColors.ink, lineHeight: 1.2 }}>{label}</Typography>
            <Typography sx={{ color: doseColors.green, fontWeight: 700, fontSize: 13 }}>
              D0 + {count} doses · {filled} with messages · hover row to preview · click to edit
            </Typography>
          </Box>
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
            <TextField
              type="date"
              size="small"
              label="Sample lagwad"
              value={lagwad}
              onChange={(e) => setLagwad(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ width: 170 }}
            />
            {template && (
              <Button
                variant="outlined"
                disabled={saving}
                onClick={applyTemplate}
                sx={{
                  borderColor: doseColors.green,
                  color: doseColors.greenDark,
                  textTransform: "none",
                  fontWeight: 700,
                  borderRadius: "12px",
                }}
              >
                Load {template.label} ({template.doseCount})
              </Button>
            )}
            <Button
              variant="outlined"
              disabled={saving}
              onClick={save}
              sx={{ borderColor: doseColors.line, color: doseColors.ink, textTransform: "none", fontWeight: 700, borderRadius: "12px" }}
            >
              Save Draft
            </Button>
            <Button
              variant="contained"
              disabled={saving}
              onClick={openPublish}
              sx={{ bgcolor: doseColors.green, textTransform: "none", fontWeight: 700, borderRadius: "12px", "&:hover": { bgcolor: doseColors.greenDark } }}
            >
              Save & Publish
            </Button>
          </Box>
        </Box>
      </Box>

      {template && count < template.doseCount && (
        <Alert
          severity="info"
          sx={{ mb: 2, borderRadius: "12px" }}
          action={(
            <Button color="inherit" size="small" onClick={applyTemplate} sx={{ fontWeight: 800 }}>
              Load template
            </Button>
          )}
        >
          This draft has {count} doses. {template.label} template has {template.doseCount} tagged WhatsApp messages.
        </Alert>
      )}

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", mb: 1.5 }}>
        <Typography sx={{ fontWeight: 800, mr: 0.5 }}>Dose table</Typography>
        <TextField
          size="small"
          type="number"
          label="Count"
          value={count}
          onChange={(e) => setDoses((current) => resizeDoses(current, e.target.value))}
          inputProps={{ min: 1, max: MAX_DOSES }}
          sx={{ width: 96 }}
        />
        {PRESETS.filter((n) => n <= MAX_DOSES).map((value) => (
          <Button
            key={value}
            size="small"
            onClick={() => setDoses((current) => resizeDoses(current, value))}
            sx={{
              minWidth: 40,
              borderRadius: "10px",
              textTransform: "none",
              fontWeight: 700,
              transition: `background ${ease}`,
              bgcolor: count === value ? doseColors.green : "#fff",
              color: count === value ? "#fff" : doseColors.ink,
              border: `1px solid ${count === value ? doseColors.green : doseColors.line}`,
            }}
          >
            {value}
          </Button>
        ))}
        <Button
          size="small"
          disabled={count >= MAX_DOSES}
          onClick={() => setDoses((current) => resizeDoses(current, Math.min(MAX_DOSES, current.length + 1)))}
          sx={{ textTransform: "none", fontWeight: 700, color: doseColors.greenDark }}
        >
          + Add
        </Button>
        <TextField
          size="small"
          placeholder="Filter tag / message"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          sx={{ ml: "auto", width: { xs: "100%", sm: 220 } }}
        />
      </Box>

      {problems.length > 0 && (
        <Alert severity="warning" sx={{ mb: 1.5 }} onClose={() => setProblems([])}>
          {problems.slice(0, 8).map((line) => <div key={line}>{line}</div>)}
          {problems.length > 8 && <div>+{problems.length - 8} more</div>}
        </Alert>
      )}

      <Box
        onClick={() => setEditD0(true)}
        sx={{
          mb: 1.5,
          border: `1px solid ${doseColors.line}`,
          borderRadius: "16px",
          overflow: "hidden",
          bgcolor: "#fff",
          cursor: "pointer",
          boxShadow: "0 8px 28px rgba(20,34,27,0.04)",
          "&:hover": { bgcolor: doseColors.soft },
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "56px 1fr auto",
            gap: 1.5,
            alignItems: "center",
            px: 1.5,
            py: 1.25,
            borderBottom: `1px solid ${doseColors.line}`,
            bgcolor: "rgba(156,99,0,0.08)",
          }}
        >
          <Box
            sx={{
              width: 34,
              height: 28,
              borderRadius: "8px",
              bgcolor: doseColors.amber,
              color: "#fff",
              display: "grid",
              placeItems: "center",
              fontWeight: 800,
              fontSize: 12,
            }}
          >
            D0
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 800, fontSize: 14, color: doseColors.ink }}>
              {plantingDose?.title?.mr || "D0 · लागवड करताना"}
            </Typography>
            <Typography sx={{ fontSize: 12, color: doseColors.muted }}>
              Before lagwad · after dispatch · telecaller WhatsApp when लागवड नोंद नाही
            </Typography>
          </Box>
          <Typography sx={{ fontSize: 12, fontWeight: 700, color: doseColors.amber }}>Edit</Typography>
        </Box>
        <Typography
          sx={{
            px: 1.5,
            py: 1.2,
            fontSize: 12.5,
            color: d0Text ? doseColors.ink : doseColors.muted,
            fontStyle: d0Text ? "normal" : "italic",
            whiteSpace: "pre-wrap",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          }}
        >
          {d0Text || "— no D0 planting message —"}
        </Typography>
      </Box>

      <DoseTable
        doses={doses}
        lagwad={lagwad}
        selectedIndex={selectedIndex}
        onSelect={setSelectedIndex}
        onChange={changeDose}
        onGap={changeGap}
        filter={filter}
      />

      <Dialog open={editD0} onClose={() => setEditD0(false)} fullWidth maxWidth="sm">
        <DialogTitle>D0 · At planting WhatsApp</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: doseColors.muted, fontSize: 13, mb: 1.5 }}>
            Shown on telecaller cards before lagwad is recorded. Not part of the D1–Dn schedule.
          </Typography>
          <TextField
            label="Full WhatsApp message"
            value={d0Text}
            onChange={(e) => setD0Message(e.target.value)}
            fullWidth
            multiline
            minRows={10}
            sx={{
              "& .MuiInputBase-root": {
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 13,
                lineHeight: 1.5,
              },
            }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setPlantingDose(blankPlantingDose())} sx={{ textTransform: "none", mr: "auto" }}>
            Reset default
          </Button>
          <Button onClick={() => setEditD0(false)} variant="contained" sx={{ bgcolor: doseColors.green, textTransform: "none" }}>
            Done
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={askPublish} onClose={() => setAskPublish(false)}>
        <DialogTitle>Publish this schedule?</DialogTitle>
        <DialogContent>
          <Typography>
            D0 + {count} doses will go live for {label}. New crop plans use this version; already-sent doses stay as they were.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button onClick={() => { setAskPublish(false); onPublish(doses, false, plantingDose) }} sx={{ textTransform: "none" }}>
            New farmers only
          </Button>
          <Button
            variant="contained"
            onClick={() => { setAskPublish(false); onPublish(doses, true, plantingDose) }}
            sx={{ bgcolor: doseColors.green, textTransform: "none", "&:hover": { bgcolor: doseColors.greenDark } }}
          >
            Also pending doses
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default DosageCreator
