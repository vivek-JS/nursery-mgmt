import React, { useMemo, useState } from "react"
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from "@mui/material"
import ContentPasteIcon from "@mui/icons-material/ContentPaste"
import { API, NetworkManager } from "network/core"
import {
  matchPerson,
  matchPlant,
  parseWhatsAppOrder,
  placeSearchQueries,
  resolvePlaces,
} from "utils/parseWhatsAppOrder"

const formatDate = (date) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ""
  const d = String(date.getDate()).padStart(2, "0")
  const m = String(date.getMonth() + 1).padStart(2, "0")
  return `${d}/${m}/${date.getFullYear()}`
}

const flattenLocation = (row) => ({
  type: row?.type || "",
  name: row?.name || "",
  taluka: row?.taluka?.name || row?.taluka || "",
  district: row?.district?.name || row?.district || "",
  state: row?.state?.name || row?.state || "Maharashtra",
})

const placeKey = (row) => [row.type, row.name, row.taluka, row.district].join("|")

async function fetchFarmer(phone) {
  const instance = NetworkManager(API.FARMER.GET_FARMER_BY_MOBILE)
  const response = await instance.request(null, [phone], { silent: true })
  return response?.data?.data || null
}

async function searchLocations(parsed) {
  const jobs = [
    ...placeSearchQueries(parsed.villageRaw).slice(0, 6).map((query) => ({ query, type: "villages" })),
    ...placeSearchQueries(parsed.talukaRaw).slice(0, 3).map((query) => ({ query, type: "talukas" })),
    ...placeSearchQueries(parsed.districtRaw).slice(0, 2).map((query) => ({ query, type: "districts" })),
  ]
  const seen = new Set()
  const unique = jobs.filter((job) => {
    const key = `${job.type}:${job.query}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const batches = await Promise.all(
    unique.map(async ({ query, type }) => {
      try {
        const instance = NetworkManager(API.LOCATION.SEARCH)
        const response = await instance.request(null, { query, type }, { silent: true })
        const results = response?.data?.data?.results || response?.data?.results || []
        return Array.isArray(results) ? results.map(flattenLocation) : []
      } catch (error) {
        return []
      }
    })
  )
  const merged = new Map()
  batches.flat().forEach((row) => {
    if (!row.name) return
    merged.set(placeKey(row), row)
  })
  return [...merged.values()]
}

function catalogFrom(plants, plantDetails) {
  return (plants || []).map((plant) => {
    const detail = plantDetails?.get?.(String(plant.value))
    const subtypes = (detail?.subtypes || []).map((subtype) => ({
      id: String(subtype._id || subtype.subtypeId || ""),
      name: subtype.name || subtype.subtypeName || "",
    }))
    return { id: String(plant.value), name: plant.label || detail?.name || "", subtypes }
  })
}

const PreviewLine = ({ label, value }) => (
  <Typography variant="body2" sx={{ fontSize: "0.8rem", lineHeight: 1.45 }}>
    <Box component="span" sx={{ color: "text.secondary" }}>{label}: </Box>
    {value || "—"}
  </Typography>
)

export default function WhatsAppOrderPaste({ plants, plantDetails, dealers, sales, onFill }) {
  const [text, setText] = useState("")
  const [reading, setReading] = useState(false)
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState(null)
  const [villagePick, setVillagePick] = useState(null)
  const [personPick, setPersonPick] = useState(null)
  const [plantPick, setPlantPick] = useState(null)

  const catalog = useMemo(() => catalogFrom(plants, plantDetails), [plants, plantDetails])

  const readMessage = async (source) => {
    const message = (source ?? text).trim()
    if (!message) return
    setReading(true)
    setVillagePick(null)
    setPersonPick(null)
    setPlantPick(null)
    try {
      const parsed = parseWhatsAppOrder(message)
      const plant = matchPlant(parsed, catalog)
      const person = matchPerson(
        parsed,
        (dealers || []).map((row) => ({ id: row.value, name: row.label })),
        (sales || []).map((row) => ({ id: row.value, name: row.label }))
      )
      let farmer = null
      if (parsed.phone) {
        farmer = await fetchFarmer(parsed.phone)
      }
      let place = null
      if (!farmer && (parsed.villageRaw || parsed.talukaRaw || parsed.districtRaw)) {
        const rows = await searchLocations(parsed)
        place = resolvePlaces(parsed, rows)
      }
      const next = { parsed, plant, person, farmer, place }
      setPreview(next)
      return next
    } finally {
      setReading(false)
    }
  }

  const buildDraft = (source, picks = {}) => {
    const parsedRow = source?.parsed
    const placeRow = source?.place
    const plantRow = source?.plant
    const personRow = source?.person
    const farmerRow = source?.farmer
    const villageRow = picks.village || placeRow?.village || null
    const personChoice = picks.person || (personRow?.id ? personRow : null)
    const farmerLocation = farmerRow
      ? {
          village: farmerRow.village || "",
          taluka: farmerRow.talukaName || farmerRow.taluka || "",
          district: farmerRow.districtName || farmerRow.district || "",
          state: farmerRow.stateName || farmerRow.state || "Maharashtra",
        }
      : null
    return {
      phone: parsedRow?.phone,
      name: farmerRow?.name || parsedRow?.name,
      farmer: farmerRow || null,
      village: farmerLocation?.village || villageRow?.name || placeRow?.fallbackVillage || "",
      taluka: farmerLocation?.taluka || villageRow?.taluka || placeRow?.taluka || "",
      district: farmerLocation?.district || villageRow?.district || placeRow?.district || "",
      state: farmerLocation?.state || villageRow?.state || placeRow?.state || "Maharashtra",
      plantId: picks.plantId || plantRow?.plantId || "",
      subtypeId: picks.subtypeId || plantRow?.subtypeId || "",
      quantity: parsedRow?.quantity,
      rate: parsedRow?.rate,
      advance: parsedRow?.advance,
      advanceMode: parsedRow?.advanceMode,
      media: parsedRow?.media,
      cavityCount: parsedRow?.cavityCount,
      deliveryDate: parsedRow?.deliveryDate,
      dealerId: personChoice?.role === "dealer" ? personChoice.id : "",
      salesId: personChoice?.role === "sales" ? personChoice.id : "",
    }
  }

  const copyFromWhatsApp = async () => {
    let message = ""
    try {
      message = (await navigator.clipboard.readText()) || ""
    } catch {
      message = ""
    }
    if (!message.trim()) {
      setOpen(true)
      return
    }
    setText(message)
    const result = await readMessage(message)
    if (!result?.parsed) {
      setOpen(true)
      return
    }
    const needsChoice = Boolean(
      result.place?.needsVillageChoice || result.person?.needsChoice || result.plant?.needsChoice
    )
    if (needsChoice) {
      setOpen(true)
      return
    }
    onFill(buildDraft(result))
    setOpen(false)
  }

  const place = preview?.place
  const plant = preview?.plant
  const person = preview?.person
  const parsed = preview?.parsed
  const farmer = preview?.farmer

  const village = villagePick || place?.village || null
  const chosenPerson = personPick || (person?.id ? person : null)
  const chosenPlantId = plantPick?.plant?.id || plant?.plantId || ""
  const chosenSubtypeId = plantPick?.subtype?.id || plant?.subtypeId || ""

  const needsVillage = Boolean(place?.needsVillageChoice && !villagePick)
  const needsPerson = Boolean(person?.needsChoice && !personPick)
  const needsPlant = Boolean(plant?.needsChoice && !plantPick)
  const canFill = Boolean(preview) && !reading && !needsVillage && !needsPerson && !needsPlant

  const fill = () => {
    if (!canFill || !parsed) return
    onFill(buildDraft(preview, {
      village,
      person: chosenPerson,
      plantId: chosenPlantId,
      subtypeId: chosenSubtypeId,
    }))
    setOpen(false)
  }

  const placeLabel = farmer
    ? [farmer.village, farmer.talukaName || farmer.taluka, farmer.districtName || farmer.district].filter(Boolean).join(", ")
    : [village?.name || place?.fallbackVillage, village?.taluka || place?.taluka, village?.district || place?.district]
        .filter(Boolean)
        .join(", ")

  return (
    <>
      <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 0.75 }}>
        <Button
          size="small"
          variant="outlined"
          startIcon={reading ? <CircularProgress size={14} /> : <ContentPasteIcon />}
          disabled={reading}
          onClick={() => void copyFromWhatsApp()}
          sx={{ textTransform: "none", py: 0.25 }}
        >
          Copy from WhatsApp
        </Button>
      </Box>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ pb: 1 }}>Copy from WhatsApp</DialogTitle>
        <DialogContent>
        <TextField
          fullWidth
          multiline
          minRows={3}
          size="small"
          placeholder="Paste the WhatsApp message"
          value={text}
          onChange={(event) => setText(event.target.value)}
          sx={{ mt: 0.5 }}
        />
        <Button
          size="small"
          variant="outlined"
          sx={{ mt: 1 }}
          disabled={reading || !text.trim()}
          onClick={() => void readMessage()}
        >
          {reading ? "Reading…" : "Read message"}
        </Button>

        {parsed && (
          <Box sx={{ mt: 1.25, display: "flex", flexDirection: "column", gap: 0.4 }}>
            <PreviewLine
              label="Farmer"
              value={
                farmer
                  ? `${farmer.name} · saved farmer · ${parsed.phone}`
                  : [parsed.name, parsed.phone].filter(Boolean).join(" · ")
              }
            />
            <PreviewLine label="Place" value={placeLabel} />
            {needsVillage && (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, my: 0.5 }}>
                <Typography variant="caption" sx={{ width: "100%" }}>
                  Which village?
                </Typography>
                {place.villageChoices.map((row) => (
                  <Chip
                    key={placeKey(row)}
                    size="small"
                    label={[row.name, row.taluka].filter(Boolean).join(", ")}
                    color={villagePick && placeKey(villagePick) === placeKey(row) ? "success" : "default"}
                    onClick={() => setVillagePick(row)}
                  />
                ))}
              </Box>
            )}
            <PreviewLine
              label="Plants"
              value={[
                plantPick?.plant?.name || plant?.plantName,
                plantPick?.subtype?.name || plant?.subtypeName,
                parsed.quantity ? `${parsed.quantity} plants` : "",
              ].filter(Boolean).join(" · ")}
            />
            {plant?.note && (
              <Typography variant="caption" color="text.secondary">{plant.note}</Typography>
            )}
            {needsPlant && (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, my: 0.5 }}>
                <Typography variant="caption" sx={{ width: "100%" }}>
                  Which plant?
                </Typography>
                {plant.choices.map((choice) => (
                  <Chip
                    key={`${choice.plant?.id}-${choice.subtype?.id || "plant"}`}
                    size="small"
                    label={[choice.plant?.name, choice.subtype?.name].filter(Boolean).join(" ")}
                    onClick={() => setPlantPick(choice)}
                    color={plantPick === choice ? "success" : "default"}
                  />
                ))}
              </Box>
            )}
            <PreviewLine
              label="Delivery"
              value={[
                formatDate(parsed.deliveryDate),
                parsed.rate ? `rate ${parsed.rate}` : "",
                parsed.media ? `media ${parsed.media}` : "",
                parsed.advance
                  ? `advance ${parsed.advance}${parsed.advanceMode ? ` ${parsed.advanceMode}` : ""}`
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            />
            <PreviewLine
              label={chosenPerson?.role === "dealer" || parsed.personRole === "dealer" ? "Dealer" : "Sales"}
              value={chosenPerson?.name || parsed.personName}
            />
            {needsPerson && (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, my: 0.5 }}>
                <Typography variant="caption" sx={{ width: "100%" }}>
                  Which {parsed.personRole === "dealer" ? "dealer" : "person"}?
                </Typography>
                {person.choices.map((choice) => (
                  <Chip
                    key={`${choice.role}-${choice.id}`}
                    size="small"
                    label={`${choice.name} (${choice.role === "dealer" ? "dealer" : "sales"})`}
                    onClick={() => setPersonPick(choice)}
                    color={personPick?.id === choice.id ? "success" : "default"}
                  />
                ))}
              </Box>
            )}
          </Box>
        )}
        </DialogContent>
        <DialogActions>
          <Button size="small" onClick={() => setOpen(false)}>Cancel</Button>
          <Button size="small" variant="contained" disabled={!canFill} onClick={fill}>
            Fill form
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
