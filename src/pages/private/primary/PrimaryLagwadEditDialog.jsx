import React, { useEffect, useMemo, useState } from "react"
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import { API, NetworkManager } from "network/core"
import { isApiErrorResponse } from "network/core/responseParser"

const SIZE_TONE = {
  R1: { bg: "#e7f6ee", fg: "#146c43", bar: "#1f8a4c", border: "#c7e8d4" },
  R2: { bg: "#e6f4f3", fg: "#0f5f5a", bar: "#0f766e", border: "#c5e4e1" },
  R3: { bg: "#fbf3e4", fg: "#8a4b08", bar: "#c47a12", border: "#ecd9b4" },
}

const fieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: 1.5,
    bgcolor: "#fff",
    "& fieldset": { borderColor: "#d7e2d6" },
    "&:hover fieldset": { borderColor: "#b7c9b4" },
    "&.Mui-focused fieldset": { borderColor: "#1f7a4d" },
  },
  "& .MuiInputLabel-root.Mui-focused": { color: "#1f7a4d" },
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function whole(value) {
  const n = Math.floor(Number(String(value ?? "").replace(/,/g, "")))
  return Number.isFinite(n) && n >= 0 ? n : 0
}

function ymd(value) {
  if (!value) return ""
  const date = new Date(value)
  if (!Number.isNaN(date.getTime()) && String(value).includes("T")) return date.toISOString().slice(0, 10)
  const text = String(value).slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : ""
}

function fmtSlipDate(value) {
  const start = ymd(value)
  if (!start) return ""
  const [year, month, day] = start.split("-").map(Number)
  return `${day}-${MONTHS[month - 1]}-${year}`
}

function parseSlipDate(value) {
  const text = String(value || "").trim()
  if (!text) return ""
  const iso = ymd(text)
  if (iso) return iso
  const named = text.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{4})$/)
  if (named) {
    const month = MONTHS.findIndex((name) => name.toLowerCase() === named[2].toLowerCase()) + 1
    if (month > 0) return `${named[3]}-${String(month).padStart(2, "0")}-${String(named[1]).padStart(2, "0")}`
  }
  const dmy = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/)
  if (!dmy) return ""
  let year = Number(dmy[3])
  if (year < 100) year += 2000
  return `${year}-${String(dmy[2]).padStart(2, "0")}-${String(dmy[1]).padStart(2, "0")}`
}

function addDays(day, days) {
  const start = ymd(day)
  if (!start) return ""
  const [year, month, date] = start.split("-").map(Number)
  const next = new Date(Date.UTC(year, month - 1, date + Math.max(0, Math.floor(Number(days) || 0))))
  return next.toISOString().slice(0, 10)
}

function readyDaysForSize(batch, size) {
  const base = Math.max(1, Math.floor(Number(batch?.primaryPlantReadyDays) || 0) || 1)
  const key = String(size || "").toUpperCase()
  const specific =
    key === "R2"
      ? Math.floor(Number(batch?.primaryR2PlantReadyDays) || 0)
      : key === "R3"
        ? Math.floor(Number(batch?.primaryR3PlantReadyDays) || 0)
        : base
  return specific > 0 ? specific : base
}

function listFromCms(res) {
  const raw = res?.data?.data
  if (Array.isArray(raw)) return raw
  if (Array.isArray(raw?.data)) return raw.data
  return []
}

function cmsPlantRecord(row, plants) {
  const id = row?.plantCmsId?._id || row?.plantCmsId
  const fromCms = (plants || []).find((plant) => String(plant?._id) === String(id))
  if (fromCms) return fromCms
  return row?.plantCmsId && typeof row.plantCmsId === "object" ? row.plantCmsId : null
}

function batchPlant(row, plants) {
  const plant = cmsPlantRecord(row, plants)
  if (!plant?.name) return ""
  const subtype = (plant.subtypes || []).find((item) => String(item?._id) === String(row?.plantSubtypeId))
  return [plant.name, subtype?.name].filter(Boolean).join(" · ")
}

function batchLabel(row, plants) {
  return [row?.batchNumber, batchPlant(row, plants)].filter(Boolean).join(" · ")
}

function primaryNumber(value) {
  const text = String(value || "")
  const named = text.match(/primary\s*(\d+)/i)
  if (named) return named[1]
  const code = text.match(/^P(\d+)$/i)
  return code ? code[1] : ""
}

function shadeValue(shade) {
  return String(shade?.name || "").trim()
}

function shadeMatches(shade, slipShed) {
  const want = primaryNumber(slipShed)
  if (!want) return String(slipShed || "").trim() === shadeValue(shade)
  return primaryNumber(shade?.name) === want || String(shade?.number || "").toUpperCase() === `P${want}`
}

function fmtQty(value) {
  return Math.floor(Number(value) || 0).toLocaleString("en-IN")
}

export default function PrimaryLagwadEditDialog({ group, open, onClose, onSaved }) {
  const [batches, setBatches] = useState([])
  const [cmsPlants, setCmsPlants] = useState([])
  const [sheds, setSheds] = useState([])
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!open || !group) {
      setForm(null)
      return
    }
    setError("")
    setForm({
      batchId: group.batchId || "",
      shed: group.shed || "",
      ladies: String(group.laboursLadies ?? 0),
      gents: String(group.laboursGents ?? 0),
      sowDate: ymd(group.sowDate),
      sowDateText: fmtSlipDate(group.sowDate),
      lines: (group.rows || []).map((row) => ({
        id: row.id,
        size: row.size,
        plants: String(row.expectedPlants ?? ""),
        bottles: String(row.bottlesUsed ?? ""),
        plantsSent: row.plantsSent || 0,
      })),
    })
  }, [open, group])

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const [batchRes, plantRes, shadeRes] = await Promise.all([
          NetworkManager(API.BATCH.GET_BATCHES).request({}, { page: 1, limit: 500 }),
          NetworkManager(API.plantCms.GET_PLANTS).request({}, { page: 1, limit: 500 }),
          NetworkManager(API.SHADE.GET_SHADES).request({}, { page: 1, limit: 100, status: "true" }),
        ])
        if (cancelled) return
        const batchList = listFromCms(batchRes)
          .filter((row) => row?.batchNumber)
          .sort((a, b) => String(a.batchNumber).localeCompare(String(b.batchNumber), undefined, { numeric: true }))
        const shadeList = listFromCms(shadeRes)
          .filter((row) => row?.isActive !== false && row?.is_primary === true)
          .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), undefined, { numeric: true }))
        setBatches(batchList)
        setCmsPlants(listFromCms(plantRes))
        setSheds(shadeList)
        setForm((current) => {
          if (!current) return current
          const shed = shadeList.find((row) => shadeMatches(row, current.shed))
          return shed ? { ...current, shed: shadeValue(shed) } : current
        })
      } catch {
        if (!cancelled) {
          setBatches([])
          setSheds([])
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open])

  const selectedBatch = batches.find((row) => String(row._id) === String(form?.batchId)) || null
  const totalPlants = (form?.lines || []).reduce((sum, line) => sum + whole(line.plants), 0)
  const totalBottles = (form?.lines || []).reduce((sum, line) => sum + whole(line.bottles), 0)
  const trays = totalBottles > 0 ? totalBottles / 30 : 0
  const people = whole(form?.ladies) + whole(form?.gents)
  const perPerson = people > 0 && totalPlants > 0 ? Math.round(totalPlants / people) : 0
  const readyDays = selectedBatch ? readyDaysForSize(selectedBatch, "R1") : 0
  const readyDate = form?.sowDate && readyDays ? fmtSlipDate(addDays(form.sowDate, readyDays)) : ""
  const sent = (form?.lines || []).some((line) => whole(line.plantsSent) > 0)
  const traysLabel = Number.isInteger(trays) ? fmtQty(trays) : Number(trays).toLocaleString("en-IN", { maximumFractionDigits: 2 })
  const shedSelected = Boolean(form?.shed)

  const setLine = (id, field, value) => {
    setForm((current) =>
      current
        ? { ...current, lines: current.lines.map((line) => (line.id === id ? { ...line, [field]: value } : line)) }
        : current
    )
  }

  const save = async () => {
    if (!form || !group) return
    setBusy(true)
    setError("")
    try {
      const sowIds = form.lines.map((line) => line.id)
      const res = await NetworkManager(API.PLANT_OUTWARD.PATCH_PRIMARY_LAGWAD).request(
        {
          sowIds,
          batchId: form.batchId,
          shed: form.shed,
          sowDate: form.sowDate,
          laboursLadies: form.ladies,
          laboursGents: form.gents,
          lines: form.lines.map((line) => ({
            id: line.id,
            size: line.size,
            plants: line.plants,
            bottles: line.bottles,
          })),
        },
        [sowIds[0]]
      )
      if (isApiErrorResponse(res) || res?.success === false) {
        setError(res?.message || res?.error || "Could not save")
        return
      }
      onSaved?.()
      onClose?.()
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not save")
    } finally {
      setBusy(false)
    }
  }

  const canSave = useMemo(() => {
    if (!form?.batchId || !shedSelected || !form.sowDate) return false
    if (whole(form.ladies) + whole(form.gents) < 1) return false
    return form.lines.every((line) => whole(line.plants) > 0 && whole(line.bottles) > 0)
  }, [form, shedSelected])

  if (!group) return null

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ bgcolor: "#f4faf3", borderBottom: "1px solid #dce8da", px: 2.5, py: 1.75 }}>
        <Typography sx={{ fontWeight: 800, color: "#163024", letterSpacing: -0.3 }}>Edit lagwad</Typography>
        <Typography variant="caption" sx={{ color: "#5d6d60" }}>
          {group.batchNumber || "Batch"}
          {group.plant ? ` · ${[group.plant, group.subtype].filter(Boolean).join(" · ")}` : ""}
        </Typography>
      </DialogTitle>
      <DialogContent sx={{ px: 2.5, py: 2, bgcolor: "#f7faf6" }}>
        {!form ? (
          <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
            <CircularProgress size={24} sx={{ color: "#1f7a4d" }} />
          </Box>
        ) : (
          <Stack spacing={1.75} sx={{ mt: 0.25 }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            {sent ? (
              <Alert severity="info">Plants already sent stay sent. Batch cannot change after a send.</Alert>
            ) : null}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, 1fr)" },
                bgcolor: "#fff",
                border: "1px solid #e4ebe3",
                borderRadius: 2,
                overflow: "hidden",
              }}
            >
              {[
                ["Total plants", fmtQty(totalPlants), ""],
                ["Bottle tray", `${traysLabel}/${fmtQty(totalBottles)}`, "30 bottles = 1 tray"],
                ["Per person", perPerson ? fmtQty(perPerson) : "—", "Plants / (ladies + gents)"],
                ["Ready", readyDate || "—", readyDays ? `Lagwad + ${readyDays} days` : "Pick a batch"],
              ].map(([label, value, hint]) => (
                <Box key={label} sx={{ px: 1.5, py: 1.15 }}>
                  <Typography variant="caption" sx={{ color: "#6b7a6e", fontWeight: 700 }}>
                    {label}
                  </Typography>
                  <Typography sx={{ fontWeight: 800, fontSize: 18, color: "#163024" }}>{value}</Typography>
                  {hint ? (
                    <Typography variant="caption" sx={{ color: "#7a877c" }}>
                      {hint}
                    </Typography>
                  ) : null}
                </Box>
              ))}
            </Box>

            <Box sx={{ bgcolor: "#fff", border: "1px solid #e4ebe3", borderRadius: 2, p: 1.75 }}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
                <Autocomplete
                  sx={{ flex: 1.4, minWidth: 0 }}
                  options={batches}
                  disabled={sent}
                  value={selectedBatch}
                  onChange={(_, value) =>
                    setForm((current) => (current ? { ...current, batchId: value?._id || "" } : current))
                  }
                  getOptionLabel={(option) => batchLabel(option, cmsPlants)}
                  isOptionEqualToValue={(option, value) => String(option._id) === String(value._id)}
                  renderInput={(params) => (
                    <TextField {...params} label="Batch" size="small" sx={fieldSx} />
                  )}
                />
                <TextField
                  select
                  label="Shed"
                  size="small"
                  value={form.shed || ""}
                  onChange={(event) =>
                    setForm((current) => (current ? { ...current, shed: event.target.value } : current))
                  }
                  sx={{ ...fieldSx, flex: 1, minWidth: 0 }}
                >
                  {sheds.map((shade) => (
                    <MenuItem key={shade._id || shade.id} value={shadeValue(shade)}>
                      {shadeValue(shade)}
                    </MenuItem>
                  ))}
                  {form.shed && !sheds.some((row) => shadeValue(row) === form.shed) ? (
                    <MenuItem value={form.shed}>{form.shed}</MenuItem>
                  ) : null}
                </TextField>
              </Stack>
            </Box>

            <Box sx={{ bgcolor: "#fff", border: "1px solid #e4ebe3", borderRadius: 2, p: 1.75 }}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
                <TextField
                  label="Ladies"
                  size="small"
                  value={form.ladies}
                  onChange={(event) =>
                    setForm((current) => (current ? { ...current, ladies: event.target.value } : current))
                  }
                  sx={{ ...fieldSx, flex: 1 }}
                />
                <TextField
                  label="Gents"
                  size="small"
                  value={form.gents}
                  onChange={(event) =>
                    setForm((current) => (current ? { ...current, gents: event.target.value } : current))
                  }
                  sx={{ ...fieldSx, flex: 1 }}
                />
                <TextField
                  label="Lagwad date"
                  size="small"
                  value={form.sowDateText}
                  onChange={(event) =>
                    setForm((current) =>
                      current
                        ? {
                            ...current,
                            sowDateText: event.target.value,
                            sowDate: parseSlipDate(event.target.value) || current.sowDate,
                          }
                        : current
                    )
                  }
                  onBlur={() =>
                    setForm((current) => {
                      if (!current) return current
                      const parsed = parseSlipDate(current.sowDateText) || current.sowDate
                      return { ...current, sowDate: parsed, sowDateText: fmtSlipDate(parsed) }
                    })
                  }
                  sx={{ ...fieldSx, flex: 1.2 }}
                />
              </Stack>
            </Box>

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: `repeat(${Math.max(form.lines.length, 1)}, 1fr)` },
                gap: 1.25,
              }}
            >
              {form.lines.map((line) => {
                const tone = SIZE_TONE[line.size] || SIZE_TONE.R1
                return (
                  <Box
                    key={line.id}
                    sx={{ bgcolor: "#fff", border: `1px solid ${tone.border}`, borderRadius: 2, overflow: "hidden" }}
                  >
                    <Box sx={{ height: 4, bgcolor: tone.bar }} />
                    <Box sx={{ px: 1.5, pt: 1.15, pb: 1.4 }}>
                      <Chip
                        size="small"
                        label={line.size}
                        sx={{ fontWeight: 800, bgcolor: tone.bg, color: tone.fg, height: 24, mb: 1 }}
                      />
                      <Stack spacing={1}>
                        <TextField
                          label="Quantity"
                          size="small"
                          value={line.plants}
                          onChange={(event) => setLine(line.id, "plants", event.target.value)}
                          sx={fieldSx}
                        />
                        <TextField
                          label="Bottles"
                          size="small"
                          value={line.bottles}
                          onChange={(event) => setLine(line.id, "bottles", event.target.value)}
                          sx={fieldSx}
                        />
                      </Stack>
                    </Box>
                  </Box>
                )
              })}
            </Box>
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.75, borderTop: "1px solid #e4ebe3", justifyContent: "space-between" }}>
        <Button disabled={busy} onClick={onClose} sx={{ textTransform: "none", fontWeight: 700, color: "#5d6d60" }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={busy || !canSave}
          onClick={save}
          sx={{
            textTransform: "none",
            fontWeight: 800,
            px: 2.5,
            borderRadius: 1.5,
            bgcolor: "#1f7a4d",
            boxShadow: "none",
            "&:hover": { bgcolor: "#17643f", boxShadow: "none" },
          }}
        >
          {busy ? <CircularProgress size={18} color="inherit" /> : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
