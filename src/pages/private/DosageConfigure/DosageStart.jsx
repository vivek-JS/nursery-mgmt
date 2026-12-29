import React, { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Box, Button, Chip, MenuItem, TextField, Typography } from "@mui/material"
import DoseTable from "./DoseTable"
import PlantedFarmersBoard from "./PlantedFarmersBoard"
import { CROP_TEMPLATES, findCropTemplate } from "./doseTemplates"
import { blankPlantingDose, doseColors, ease, plantingMessageOf } from "./dosageRules"

const QUICK = [
  { label: "Banana G9", plant: /banana|केळी/i, subtype: /g9|grand\s*naine/i, templateId: "banana-g9" },
  { label: "Papaya", plant: /papaya|पपई/i, subtype: /./i, templateId: "papaya" },
  { label: "Sugarcane Co-86032", plant: /sugarcane|ऊस/i, subtype: /86032/i },
  { label: "Grapes Super Sonaka", plant: /grape|द्राक्ष/i, subtype: /sonaka/i },
  { label: "Pomegranate", plant: /pomegranate|डाळिंब|dalimb/i, subtype: /bhagwa|भगवा|./i },
]

function matchQuick(plants, rule) {
  const plant = plants.find((row) => rule.plant.test(row.name || ""))
  if (!plant) return null
  const subtype = (plant.subtypes || []).find((row) => rule.subtype.test(row.name || "")) || plant.subtypes?.[0]
  if (!subtype) return null
  return { plantId: plant._id, subtypeId: subtype._id }
}

function templateMeta(rule) {
  if (!rule.templateId) return null
  return CROP_TEMPLATES.find((item) => item.id === rule.templateId) || null
}

function DosageStart({ plants, schedules, selection, onSelect, onCreate, onEdit, busy }) {
  const [previewIndex, setPreviewIndex] = useState(-1)
  const [filter, setFilter] = useState("")
  const lagwad = useMemo(() => new Date().toISOString().slice(0, 10), [])

  const options = useMemo(() => {
    const rows = []
    plants.forEach((plant) => {
      (plant.subtypes || []).forEach((subtype) => {
        rows.push({
          key: `${plant._id}:${subtype._id}`,
          plantId: plant._id,
          subtypeId: subtype._id,
          label: `${plant.name} · ${subtype.name}`,
          plantName: plant.name,
          subtypeName: subtype.name,
        })
      })
    })
    return rows
  }, [plants])

  const selectedKey = selection ? `${selection.plantId}:${selection.subtypeId}` : ""
  const selectedOption = options.find((row) => row.key === selectedKey)

  const activeTemplate = useMemo(() => {
    if (selection?.templateId) {
      return CROP_TEMPLATES.find((item) => item.id === selection.templateId) || null
    }
    return findCropTemplate(
      selection?.plantName || selectedOption?.plantName || selection?.label,
      selection?.subtypeName || selectedOption?.subtypeName || selection?.label
    )
  }, [selection, selectedOption])

  const previewDoses = useMemo(
    () => (activeTemplate ? activeTemplate.doses() : []),
    [activeTemplate]
  )

  const previewPlanting = useMemo(() => {
    if (!activeTemplate) return blankPlantingDose()
    if (typeof activeTemplate.plantingDose === "function") return activeTemplate.plantingDose()
    return blankPlantingDose()
  }, [activeTemplate])
  const d0Text = plantingMessageOf(previewPlanting)

  return (
    <Box sx={{ maxWidth: 1180, mx: "auto", py: 3 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, mb: 2, flexWrap: "wrap" }}>
        <Box>
          <Typography sx={{ fontSize: 26, fontWeight: 800, color: doseColors.ink }}>Dosage Configure</Typography>
          <Typography sx={{ color: doseColors.muted }}>Ram Biotech · केळी / पपई templates ready</Typography>
          <Button component={Link} to="/u/telecaller" size="small" sx={{ px: 0, textTransform: "none", color: doseColors.green }}>
            Open Telecaller Dashboard →
          </Button>
        </Box>
        <Button
          variant="contained"
          disabled={!selection || busy}
          onClick={onCreate}
          sx={{
            bgcolor: doseColors.green,
            borderRadius: "12px",
            textTransform: "none",
            fontWeight: 700,
            px: 2.5,
            transition: `background ${ease}`,
            "&:hover": { bgcolor: doseColors.greenDark },
          }}
        >
          + New Crop Schedule{activeTemplate ? ` (${activeTemplate.doseCount})` : ""}
        </Button>
      </Box>

      <Box
        sx={{
          background: doseColors.wash,
          border: `1px solid ${doseColors.line}`,
          borderRadius: "20px",
          px: { xs: 2, md: 4 },
          py: { xs: 3, md: 4 },
        }}
      >
        <Typography sx={{ fontSize: 22, fontWeight: 800, color: doseColors.ink }}>
          Start a plant-wise dose schedule
        </Typography>
        <Typography sx={{ color: doseColors.green, fontWeight: 700, mt: 0.5 }}>
          नवीन डोस वेळापत्रक · tags जसे 6-1, 9-5
        </Typography>
        <Typography sx={{ color: doseColors.muted, mt: 1, maxWidth: 640 }}>
          Pick Banana or Papaya — the dose table and WhatsApp messages appear below. Hover a row to preview the full text, click to open it.
        </Typography>

        <TextField
          select
          fullWidth
          size="small"
          label="Select Crop & Variety"
          value={selectedKey}
          onChange={(event) => {
            const hit = options.find((row) => row.key === event.target.value)
            if (hit) {
              const tmpl = findCropTemplate(hit.plantName, hit.subtypeName)
              onSelect({
                plantId: hit.plantId,
                subtypeId: hit.subtypeId,
                label: hit.label,
                plantName: hit.plantName,
                subtypeName: hit.subtypeName,
                templateId: tmpl?.id,
              })
              setPreviewIndex(-1)
            }
          }}
          sx={{ mt: 2.5, bgcolor: "#fff", borderRadius: "12px" }}
        >
          {options.map((row) => (
            <MenuItem key={row.key} value={row.key}>{row.label}</MenuItem>
          ))}
        </TextField>

        <Typography sx={{ mt: 2.5, mb: 1, fontSize: 11, letterSpacing: 1, color: doseColors.muted, fontWeight: 700 }}>
          QUICK START
        </Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
          {QUICK.map((rule) => {
            const tmpl = templateMeta(rule)
            const count = tmpl?.doseCount
            const selected = selection?.templateId === rule.templateId
              || (selectedOption && rule.plant.test(selectedOption.plantName || ""))
            return (
              <Chip
                key={rule.label}
                label={count ? `${rule.label} · ${count} doses` : rule.label}
                clickable
                onClick={() => {
                  const hit = matchQuick(plants, rule)
                  if (!hit) return
                  const option = options.find((row) => row.plantId === hit.plantId && row.subtypeId === hit.subtypeId)
                  onSelect({
                    ...hit,
                    label: option?.label || rule.label,
                    plantName: option?.plantName,
                    subtypeName: option?.subtypeName,
                    templateId: rule.templateId,
                  })
                  setPreviewIndex(-1)
                }}
                sx={{
                  bgcolor: selected ? "#dff5e7" : "#fff",
                  border: `1px solid ${doseColors.line}`,
                  fontWeight: 700,
                  height: 36,
                  transition: `transform ${ease}, background ${ease}`,
                  "&:hover": { bgcolor: "#e7f6ec" },
                }}
              />
            )
          })}
        </Box>
      </Box>

      {activeTemplate && previewDoses.length > 0 && (
        <Box sx={{ mt: 3 }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, mb: 1.5, flexWrap: "wrap" }}>
            <Box>
              <Typography sx={{ fontWeight: 800, fontSize: 18, color: doseColors.ink }}>
                {activeTemplate.label} · dose table
              </Typography>
              <Typography sx={{ color: doseColors.muted, fontSize: 13 }}>
                D0 + {previewDoses.length} tagged messages · hover to read · click for full text
              </Typography>
            </Box>
            <TextField
              size="small"
              placeholder="Filter tag / message"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              sx={{ width: { xs: "100%", sm: 220 }, bgcolor: "#fff" }}
            />
          </Box>

          <Box
            sx={{
              mb: 1.5,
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
                  {previewPlanting?.title?.mr || "D0 · लागवड करताना"}
                </Typography>
                <Typography sx={{ fontSize: 12, color: doseColors.muted }}>
                  Before lagwad · after dispatch · not counted in D1–Dn
                </Typography>
              </Box>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: doseColors.amber }}>Planting</Typography>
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
            doses={previewDoses}
            lagwad={lagwad}
            selectedIndex={previewIndex}
            onSelect={setPreviewIndex}
            onChange={() => {}}
            onGap={() => {}}
            filter={filter}
          />
        </Box>
      )}

      <Typography sx={{ mt: 4, mb: 1.5, fontWeight: 800, color: doseColors.ink }}>
        Existing schedules
      </Typography>
      {schedules.length === 0 && (
        <Typography sx={{ color: doseColors.muted }}>No dosage schedule yet.</Typography>
      )}
      {schedules.map((row) => {
        const count = row.doseCount ?? row.doses?.length ?? 0
        const tmpl = findCropTemplate(row.plantName, row.subtypeName)
        const short = tmpl && count < tmpl.doseCount
        const hasD0 = Boolean(plantingMessageOf(row.plantingDose))
        return (
          <Box
            key={row.id || `${row.plantId}-${row.subtypeId}-${row.version}`}
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr auto", md: "1.4fr 0.7fr 0.6fr 0.4fr 0.7fr auto" },
              gap: 1,
              alignItems: "center",
              border: `1px solid ${doseColors.line}`,
              borderRadius: "14px",
              px: 2,
              py: 1.4,
              mb: 1,
              bgcolor: "#fff",
            }}
          >
            <Box>
              <Typography sx={{ fontWeight: 700 }}>{row.plantName} · {row.subtypeName}</Typography>
              {short && (
                <Typography sx={{ fontSize: 12, color: doseColors.amber || "#9C6300" }}>
                  Template has {tmpl.doseCount} doses — open Edit → Load template
                </Typography>
              )}
              {!hasD0 && (
                <Typography sx={{ fontSize: 12, color: doseColors.amber }}>
                  D0 missing — Edit → save planting message, then Publish
                </Typography>
              )}
            </Box>
            <Typography sx={{ color: doseColors.muted }}>{hasD0 ? "D0 + " : ""}{count} doses</Typography>
            <Typography sx={{ color: row.status === "PUBLISHED" ? doseColors.green : doseColors.muted, fontWeight: 700 }}>
              {row.status === "PUBLISHED" ? "Published" : "Draft"}
            </Typography>
            <Typography>v{row.version}</Typography>
            <Typography sx={{ color: doseColors.muted, fontSize: 13 }}>
              {row.updatedAt ? new Date(row.updatedAt).toLocaleDateString("en-IN") : ""}
            </Typography>
            <Button size="small" onClick={() => onEdit(row)} sx={{ color: doseColors.greenDark, fontWeight: 700, textTransform: "none" }}>
              Edit
            </Button>
          </Box>
        )
      })}

      <PlantedFarmersBoard />
    </Box>
  )
}

export default DosageStart
