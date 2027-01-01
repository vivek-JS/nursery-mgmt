import React, { useCallback, useEffect, useState } from "react"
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
import WhatsAppIcon from "@mui/icons-material/WhatsApp"
import { API, NetworkManager } from "network/core"
import { isApiErrorResponse } from "network/core/responseParser"

const POLL_MS = 12000

const KIND = {
  lagwad: "Primary lagwad",
  receive: "Primary receive",
  dispatch: "Primary dispatch",
}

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

function fmtQty(value) {
  return Math.floor(Number(value) || 0).toLocaleString("en-IN")
}

function SummaryStat({ label, value, hint }) {
  return (
    <Box sx={{ minWidth: 0, px: 1.5, py: 1.15 }}>
      <Typography variant="caption" sx={{ color: "#6b7a6e", fontWeight: 700, letterSpacing: 0.2 }}>
        {label}
      </Typography>
      <Typography sx={{ fontWeight: 800, fontSize: 18, letterSpacing: -0.3, color: "#163024", lineHeight: 1.2 }}>
        {value}
      </Typography>
      {hint ? (
        <Typography variant="caption" sx={{ color: "#7a877c", display: "block", mt: 0.15 }}>
          {hint}
        </Typography>
      ) : null}
    </Box>
  )
}

function primaryNumber(value) {
  const text = String(value || "")
  const named = text.match(/primary\s*(\d+)/i)
  if (named) return named[1]
  const code = text.match(/^P(\d+)$/i)
  return code ? code[1] : ""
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

function batchKey(value) {
  let text = String(value || "").trim().toUpperCase()
  if (/^\d{2,6}$/.test(text)) text = `RB ${text}`
  text = text.replace(/([A-Z]+)(\d+)/g, "$1 $2").replace(/(\d+)([A-Z]+)/g, "$1 $2")
  return text.split(/[^A-Z0-9]+/).filter(Boolean).join("")
}

function batchesMatch(row, number) {
  const left = batchKey(row?.batchNumber)
  const right = batchKey(number)
  return Boolean(left && right && left === right)
}

function batchLabel(row, plants) {
  return [row?.batchNumber, batchPlant(row, plants)].filter(Boolean).join(" · ")
}

function listFromCms(res) {
  const raw = res?.data?.data
  if (Array.isArray(raw)) return raw
  if (Array.isArray(raw?.data)) return raw.data
  return []
}

function shadeValue(shade) {
  return String(shade?.name || "").trim()
}

function shadeMatches(shade, slipShed) {
  const want = primaryNumber(slipShed)
  if (!want) return String(slipShed || "").trim() === shadeValue(shade)
  return primaryNumber(shade?.name) === want || String(shade?.number || "").toUpperCase() === `P${want}`
}

function whole(value) {
  const n = Math.floor(Number(String(value ?? "").replace(/,/g, "")))
  return Number.isFinite(n) && n >= 0 ? n : 0
}

function ymd(value) {
  const text = String(value || "").slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : ""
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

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

function readyDateLabel(sowDate, readyDays) {
  const days = Math.floor(Number(readyDays) || 0)
  if (!ymd(sowDate) || days < 1) return ""
  return fmtSlipDate(addDays(sowDate, days))
}

function blankForm(slip) {
  return {
    batchId: slip.batchId || "",
    batchNumber: slip.batchNumber || "",
    shed: slip.shed || "",
    ladies: String(slip.laboursLadies ?? 0),
    gents: String(slip.laboursGents ?? 0),
    sowDate: ymd(slip.sowDate),
    sowDateText: fmtSlipDate(slip.sowDate),
    readyDays: "",
    lines: (slip.lines || []).map((line) => ({
      size: line.size,
      plants: String(line.plants ?? ""),
      bottles: String(line.bottles ?? ""),
    })),
  }
}

export default function WhatsAppPendingPrimaryDialog({ canApprove }) {
  const [pending, setPending] = useState([])
  const [batches, setBatches] = useState([])
  const [cmsPlants, setCmsPlants] = useState([])
  const [sheds, setSheds] = useState([])
  const [form, setForm] = useState(null)
  const [formSlipId, setFormSlipId] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [batchMissing, setBatchMissing] = useState(false)

  const load = useCallback(async () => {
    if (!canApprove) return
    try {
      const res = await NetworkManager(API.PLANT_OUTWARD.GET_PENDING_PRIMARY).request()
      const data = res?.data || res || {}
      setPending(Array.isArray(data.pending) ? data.pending : [])
    } catch {
      /* next poll retries */
    }
  }, [canApprove])

  useEffect(() => {
    if (!canApprove) return undefined
    load()
    const timer = setInterval(load, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === "visible") load()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [canApprove, load])

  const slip = pending[0] || null

  useEffect(() => {
    if (!slip) {
      setForm(null)
      setFormSlipId("")
      return
    }
    if (formSlipId === String(slip._id)) return
    setForm(blankForm(slip))
    setFormSlipId(String(slip._id))
    setError("")
    setBatchMissing(false)
  }, [slip, formSlipId])

  useEffect(() => {
    if (!slip) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const [batchRes, plantRes, shadeRes] = await Promise.all([
          NetworkManager(API.BATCH.GET_BATCHES).request({}, { page: 1, limit: 500 }),
          NetworkManager(API.plantCms.GET_PLANTS).request({}, { page: 1, limit: 500 }),
          NetworkManager(API.SHADE.GET_SHADES).request({}, { page: 1, limit: 100, status: "true" }),
        ])
        const batchRows = listFromCms(batchRes)
        const shadeRows = listFromCms(shadeRes)
        const batchList = batchRows
          .filter((row) => row?.batchNumber)
          .sort((a, b) => String(a.batchNumber).localeCompare(String(b.batchNumber), undefined, { numeric: true }))
        if (!cancelled) setCmsPlants(listFromCms(plantRes))
        const shadeList = (Array.isArray(shadeRows) ? shadeRows : [])
          .filter((row) => row?.isActive !== false && row?.is_primary === true)
          .sort((a, b) => Number(primaryNumber(a.name) || 0) - Number(primaryNumber(b.name) || 0))
        if (cancelled) return
        setBatches(batchList)
        setSheds(shadeList)
        setForm((current) => {
          if (!current) return current
          const next = { ...current }
          const wanted = slip.batchNumber || next.batchNumber
          const batch =
            batchList.find((row) => String(row._id) === String(next.batchId)) ||
            batchList.find((row) => batchesMatch(row, wanted))
          if (batch) {
            next.batchId = batch._id
            next.batchNumber = batch.batchNumber
            if (!next.readyDays) next.readyDays = String(readyDaysForSize(batch, "R1"))
            setBatchMissing(false)
          } else if (!next.batchId) {
            setBatchMissing(true)
          }
          const shed = shadeList.find((row) => shadeMatches(row, next.shed))
          if (shed) next.shed = shadeValue(shed)
          return next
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
  }, [slip?._id])

  const setLine = (size, field, value) => {
    setForm((current) => {
      if (!current) return current
      return {
        ...current,
        lines: current.lines.map((line) => (line.size === size ? { ...line, [field]: value } : line)),
      }
    })
  }

  const accept = async () => {
    if (!slip || !form) return
    setBusy(true)
    setError("")
    try {
      const res = await NetworkManager(API.PLANT_OUTWARD.ACCEPT_PRIMARY_SLIP).request(
        {
          batchId: form.batchId || undefined,
          batchNumber: form.batchNumber,
          shed: form.shed,
          laboursLadies: form.ladies,
          laboursGents: form.gents,
          sowDate: form.sowDate,
          readyDays: form.readyDays,
          lines: form.lines.map((line) => ({
            size: line.size,
            plants: line.plants,
            bottles: line.bottles,
          })),
        },
        [slip._id]
      )
      if (isApiErrorResponse(res) || res?.success === false) {
        setError(res?.message || res?.error || "Could not accept")
        return
      }
      const data = res?.data || {}
      if (data?.success === false) {
        setError(data?.message || "Could not accept")
        return
      }
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not accept")
    } finally {
      setBusy(false)
    }
  }

  const reject = async () => {
    if (!slip) return
    setBusy(true)
    setError("")
    try {
      const res = await NetworkManager(API.PLANT_OUTWARD.REJECT_PRIMARY_SLIP).request({}, [slip._id])
      if (isApiErrorResponse(res)) {
        setError(res?.message || "Could not reject")
        return
      }
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not reject")
    } finally {
      setBusy(false)
    }
  }

  if (!canApprove || !slip || !form) return null

  const plantsLabel = slip.kind === "receive" ? "Bottles" : "Quantity"
  const totalPlants = form.lines.reduce((sum, line) => sum + whole(line.plants), 0)
  const totalBottles = form.lines.reduce((sum, line) => sum + whole(line.bottles), 0)
  const trays = totalBottles > 0 ? totalBottles / 30 : whole(slip.trays)
  const people = whole(form.ladies) + whole(form.gents)
  const perPerson = people > 0 && totalPlants > 0 ? Math.round(totalPlants / people) : 0
  const readyDate = slip.kind === "lagwad" ? readyDateLabel(form.sowDate, form.readyDays) : ""

  const shedSelected = sheds.some((row) => shadeValue(row) === form.shed)
  const traysLabel = Number.isInteger(trays) ? fmtQty(trays) : Number(trays).toLocaleString("en-IN", { maximumFractionDigits: 2 })

  return (
    <Dialog
      open
      disableEscapeKeyDown
      onClose={() => {}}
      maxWidth="md"
      fullWidth
      sx={{ zIndex: 200000 }}
      PaperProps={{
        sx: {
          borderRadius: 3,
          overflow: "hidden",
          border: "1px solid #d7e4d4",
          boxShadow: "0 24px 60px rgba(22, 48, 36, 0.18)",
        },
      }}
    >
      <DialogTitle sx={{ bgcolor: "#f4faf3", borderBottom: "1px solid #dce8da", px: 2.5, py: 1.75 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1.5}>
          <Stack direction="row" alignItems="center" spacing={1.25} minWidth={0}>
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: 1.5,
                bgcolor: "#1f7a4d",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <WhatsAppIcon sx={{ color: "#fff", fontSize: 20 }} />
            </Box>
            <Box minWidth={0}>
              <Typography sx={{ fontWeight: 800, color: "#163024", letterSpacing: -0.3, lineHeight: 1.15 }}>
                {KIND[slip.kind] || "Primary"}
              </Typography>
              <Typography variant="caption" sx={{ color: "#5d6d60" }}>
                Filled from the message
                {slip.supervisorName ? ` · ${slip.supervisorName}` : ""}
              </Typography>
            </Box>
          </Stack>
          <Chip
            size="small"
            label={`${pending.length} waiting`}
            sx={{ fontWeight: 800, bgcolor: "#f4e8c8", color: "#8a5a10", border: "1px solid #e6d19a" }}
          />
        </Stack>
      </DialogTitle>
      <DialogContent sx={{ px: 2.5, py: 2, bgcolor: "#f7faf6" }}>
        <Stack spacing={1.75} sx={{ mt: 0.25 }}>
          {error ? <Alert severity="error">{error}</Alert> : null}

          {slip.kind !== "dispatch" ? (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr 1fr",
                  sm: slip.kind === "lagwad" ? "repeat(4, 1fr)" : "repeat(2, 1fr)",
                },
                bgcolor: "#fff",
                border: "1px solid #e4ebe3",
                borderRadius: 2,
                overflow: "hidden",
                "& > * + *": { borderLeft: { sm: "1px solid #eef3ec" } },
              }}
            >
              {slip.kind === "lagwad" ? (
                <SummaryStat label="Total plants" value={fmtQty(totalPlants)} />
              ) : (
                <SummaryStat label="Total bottles" value={fmtQty(totalBottles || slip.totalBottles)} />
              )}
              {slip.kind !== "dispatch" ? (
                <SummaryStat
                  label="Bottle tray"
                  value={`${traysLabel}/${fmtQty(totalBottles || slip.totalBottles)}`}
                  hint="30 bottles = 1 tray"
                />
              ) : null}
              {slip.kind === "lagwad" ? (
                <SummaryStat
                  label="Per person"
                  value={perPerson ? fmtQty(perPerson) : "—"}
                  hint="Plants / (ladies + gents)"
                />
              ) : null}
              {slip.kind === "lagwad" ? (
                <SummaryStat
                  label="Ready"
                  value={readyDate || "—"}
                  hint={form.readyDays ? `Lagwad + ${form.readyDays} days` : "Pick a batch"}
                />
              ) : null}
            </Box>
          ) : null}

          <Box
            sx={{
              bgcolor: "#fff",
              border: "1px solid #e4ebe3",
              borderRadius: 2,
              p: 1.75,
            }}
          >
            <Typography variant="caption" sx={{ color: "#6b7a6e", fontWeight: 800, letterSpacing: 0.3 }}>
              Where it belongs
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} sx={{ mt: 1.1 }}>
              <Autocomplete
                sx={{ flex: 1.4, minWidth: 0 }}
                options={batches}
                value={batches.find((row) => String(row._id) === String(form.batchId)) || null}
                onChange={(_, value) => {
                  setBatchMissing(false)
                  setForm((current) =>
                    current
                      ? {
                          ...current,
                          batchId: value?._id || "",
                          batchNumber: value?.batchNumber || "",
                          readyDays: value ? String(readyDaysForSize(value, "R1")) : current.readyDays,
                        }
                      : current
                  )
                }}
                openOnFocus
                getOptionLabel={(option) => batchLabel(option, cmsPlants)}
                isOptionEqualToValue={(option, value) => String(option._id) === String(value._id)}
                slotProps={{
                  popper: { sx: { zIndex: "200010 !important" } },
                  paper: { sx: { minWidth: 320 } },
                }}
                componentsProps={{
                  popper: { sx: { zIndex: "200010 !important" } },
                }}
                renderOption={(props, option) => (
                  <li {...props}>
                    <Stack>
                      <Typography fontWeight={800}>{option.batchNumber}</Typography>
                      {batchPlant(option, cmsPlants) ? (
                        <Typography variant="caption" color="text.secondary">
                          {batchPlant(option, cmsPlants)}
                        </Typography>
                      ) : null}
                    </Stack>
                  </li>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Batch"
                    size="small"
                    placeholder="Select batch"
                    error={batchMissing && !form.batchId}
                    helperText={
                      batchMissing && !form.batchId
                        ? `No batch found${slip.batchNumber ? ` · ${slip.batchNumber}` : ""}`
                        : slip.batchNumber
                          ? `Message said ${slip.batchNumber}`
                          : "CMS batches"
                    }
                    sx={fieldSx}
                  />
                )}
              />
              <TextField
                select
                label="Shed"
                size="small"
                value={shedSelected ? form.shed : ""}
                onChange={(event) =>
                  setForm((current) => (current ? { ...current, shed: event.target.value } : current))
                }
                helperText={slip.shed ? `Message said ${slip.shed}` : "Primary shed"}
                SelectProps={{ MenuProps: { sx: { zIndex: "200010 !important" } } }}
                sx={{ ...fieldSx, flex: 1, minWidth: 0 }}
              >
                {sheds.map((shade) => (
                  <MenuItem key={shade._id || shade.id} value={shadeValue(shade)}>
                    {shadeValue(shade)}
                    {shade.number ? ` · ${shade.number}` : ""}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </Box>

          {(slip.kind === "lagwad" || slip.kind === "receive") ? (
            <Box
              sx={{
                bgcolor: "#fff",
                border: "1px solid #e4ebe3",
                borderRadius: 2,
                p: 1.75,
              }}
            >
              <Typography variant="caption" sx={{ color: "#6b7a6e", fontWeight: 800, letterSpacing: 0.3 }}>
                {slip.kind === "lagwad" ? "Sowing" : "Inward"}
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} sx={{ mt: 1.1 }}>
                {slip.kind === "lagwad" ? (
                  <>
                    <TextField
                      label="Ladies"
                      size="small"
                      value={form.ladies}
                      onChange={(event) =>
                        setForm((current) => (current ? { ...current, ladies: event.target.value } : current))
                      }
                      inputProps={{ inputMode: "numeric" }}
                      sx={{ ...fieldSx, flex: 1 }}
                    />
                    <TextField
                      label="Gents"
                      size="small"
                      value={form.gents}
                      onChange={(event) =>
                        setForm((current) => (current ? { ...current, gents: event.target.value } : current))
                      }
                      inputProps={{ inputMode: "numeric" }}
                      sx={{ ...fieldSx, flex: 1 }}
                    />
                  </>
                ) : null}
                <TextField
                  label={slip.kind === "receive" ? "Inward date" : "Lagwad date"}
                  size="small"
                  value={form.sowDateText || fmtSlipDate(form.sowDate)}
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
                  placeholder="18-Dec-2026"
                  sx={{ ...fieldSx, flex: 1.2 }}
                />
                {slip.kind === "lagwad" ? (
                  <TextField
                    label="Ready date"
                    size="small"
                    value={readyDate}
                    helperText={
                      form.readyDays
                        ? `Lagwad date + ${form.readyDays} days`
                        : "Select a batch"
                    }
                    InputProps={{ readOnly: true }}
                    sx={{ ...fieldSx, flex: 1.2 }}
                  />
                ) : null}
              </Stack>
            </Box>
          ) : null}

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
                  key={line.size}
                  sx={{
                    bgcolor: "#fff",
                    border: `1px solid ${tone.border}`,
                    borderRadius: 2,
                    overflow: "hidden",
                  }}
                >
                  <Box sx={{ height: 4, bgcolor: tone.bar }} />
                  <Box sx={{ px: 1.5, pt: 1.15, pb: 1.4 }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
                      <Chip
                        size="small"
                        label={line.size}
                        sx={{ fontWeight: 800, bgcolor: tone.bg, color: tone.fg, height: 24 }}
                      />
                      <Typography variant="caption" sx={{ color: "#6b7a6e", fontWeight: 700 }}>
                        {slip.kind === "receive"
                          ? `${fmtQty(line.bottles)} bottles`
                          : `${fmtQty(line.plants)} plants`}
                      </Typography>
                    </Stack>
                    <Stack spacing={1}>
                      <TextField
                        label={plantsLabel}
                        size="small"
                        value={slip.kind === "receive" ? line.bottles : line.plants}
                        onChange={(event) =>
                          setLine(line.size, slip.kind === "receive" ? "bottles" : "plants", event.target.value)
                        }
                        inputProps={{ inputMode: "numeric" }}
                        fullWidth
                        sx={fieldSx}
                      />
                      {slip.kind === "lagwad" ? (
                        <TextField
                          label="Bottles"
                          size="small"
                          value={line.bottles}
                          onChange={(event) => setLine(line.size, "bottles", event.target.value)}
                          inputProps={{ inputMode: "numeric" }}
                          fullWidth
                          sx={fieldSx}
                        />
                      ) : null}
                    </Stack>
                  </Box>
                </Box>
              )
            })}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions
        sx={{
          px: 2.5,
          py: 1.75,
          borderTop: "1px solid #e4ebe3",
          bgcolor: "#fff",
          justifyContent: "space-between",
        }}
      >
        <Button
          disabled={busy}
          onClick={reject}
          sx={{ textTransform: "none", fontWeight: 700, color: "#8a3b32" }}
        >
          Reject
        </Button>
        <Button
          variant="contained"
          disabled={busy || !form.batchId || !shedSelected}
          onClick={accept}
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
          {busy ? <CircularProgress size={18} color="inherit" /> : "Accept"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
