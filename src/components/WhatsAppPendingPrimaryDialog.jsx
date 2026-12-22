import React, { useCallback, useEffect, useState } from "react"
import {
  Alert,
  Autocomplete,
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

function blankForm(slip) {
  return {
    batchId: slip.batchId || "",
    batchNumber: slip.batchNumber || "",
    shed: slip.shed || "",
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

  return (
    <Dialog
      open
      disableEscapeKeyDown
      onClose={() => {}}
      maxWidth="sm"
      fullWidth
      sx={{ zIndex: 200000 }}
    >
      <DialogTitle sx={{ bgcolor: "#ecfdf5", borderBottom: "1px solid #a7f3d0" }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <WhatsAppIcon sx={{ color: "#16a34a" }} />
            <Typography fontWeight={800} color="#065f46">
              {KIND[slip.kind] || "Primary"}
            </Typography>
          </Stack>
          <Chip size="small" color="warning" label={`${pending.length} waiting`} sx={{ fontWeight: 700 }} />
        </Stack>
      </DialogTitle>
      <DialogContent sx={{ pt: 2 }}>
        <Stack spacing={1.5} sx={{ mt: 1 }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Typography variant="body2" color="text.secondary">
            Filled from the message
            {slip.laboursLadies || slip.laboursGents
              ? ` · ${slip.laboursLadies} ladies · ${slip.laboursGents} gents`
              : ""}
            {slip.kind !== "dispatch" && (slip.trays || slip.totalBottles)
              ? ` · bottle tray ${slip.trays || (Number(slip.totalBottles) || 0) / 30}/${slip.totalBottles || 0}`
              : ""}
            {slip.kind === "lagwad" && (slip.plantsPerPerson || slip.totalPlants)
              ? ` · per person ${slip.plantsPerPerson || Math.round((Number(slip.totalPlants) || 0) / Math.max(1, (Number(slip.laboursLadies) || 0) + (Number(slip.laboursGents) || 0)))}`
              : ""}
            {slip.supervisorName ? ` · ${slip.supervisorName}` : ""}
          </Typography>
          <Autocomplete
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
                    : "CMS batches"
                }
              />
            )}
          />
          <TextField
            select
            label="Shed"
            size="small"
            value={sheds.some((row) => shadeValue(row) === form.shed) ? form.shed : ""}
            onChange={(event) =>
              setForm((current) => (current ? { ...current, shed: event.target.value } : current))
            }
            helperText={slip.shed ? `Message said ${slip.shed}` : "Primary shed"}
            SelectProps={{ MenuProps: { sx: { zIndex: "200010 !important" } } }}
          >
            {sheds.map((shade) => (
              <MenuItem key={shade._id || shade.id} value={shadeValue(shade)}>
                {shadeValue(shade)}
                {shade.number ? ` · ${shade.number}` : ""}
              </MenuItem>
            ))}
          </TextField>
          {form.lines.map((line) => (
            <Stack key={line.size} direction="row" spacing={1} alignItems="center">
              <Typography sx={{ width: 36, fontWeight: 800 }}>{line.size}</Typography>
              <TextField
                label={plantsLabel}
                size="small"
                value={slip.kind === "receive" ? line.bottles : line.plants}
                onChange={(event) =>
                  setLine(line.size, slip.kind === "receive" ? "bottles" : "plants", event.target.value)
                }
                inputProps={{ inputMode: "numeric" }}
                fullWidth
              />
              {slip.kind === "lagwad" ? (
                <TextField
                  label="Bottles"
                  size="small"
                  value={line.bottles}
                  onChange={(event) => setLine(line.size, "bottles", event.target.value)}
                  inputProps={{ inputMode: "numeric" }}
                  fullWidth
                />
              ) : null}
            </Stack>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, borderTop: "1px solid #e2e8f0", justifyContent: "space-between" }}>
        <Button color="inherit" disabled={busy} onClick={reject} sx={{ textTransform: "none" }}>
          Reject
        </Button>
        <Button
          variant="contained"
          disabled={
            busy ||
            !form.batchId ||
            !sheds.some((row) => shadeValue(row) === form.shed)
          }
          onClick={accept}
          sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#1f7a4d", "&:hover": { bgcolor: "#17643f" } }}
        >
          {busy ? <CircularProgress size={18} color="inherit" /> : "Accept"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
