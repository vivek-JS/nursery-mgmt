import React, { useEffect, useRef, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { addDaysToYmd, daysBetweenYmd, todayYmd, ymdToDdMm } from "../admin-direct-sow/directSowUtils"

function plantIdOf(p) {
  return String(p?._id || p?.id || "")
}

function subtypeIdOf(s) {
  return String(s?._id || s?.id || "")
}

function varietyKey(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "")
}

/** GH15 is not a separate variety. Greenhouse is a nursery on Pandurang. */
function isGreenhouseAlias(name) {
  return varietyKey(name) === "gh15"
}

function bookableSubtypes(plant) {
  return (plant?.subtypes || []).filter((row) => !isGreenhouseAlias(row?.name))
}

function firstSubtype(plant) {
  const subs = bookableSubtypes(plant)
  const pandurang = subs.find((row) => varietyKey(row?.name) === "pandurang")
  const chosen = pandurang || subs[0]
  return chosen ? subtypeIdOf(chosen) : ""
}

function isPapaya(plant) {
  const name = String(plant?.name || "").toLowerCase()
  return name.includes("papaya") || name.includes("पपई")
}

function defaultPlant(plants) {
  return plants.find(isPapaya) || plants[0] || null
}

const SOWING_SHED_NUMBERS = new Set(["12", "14", "15", "23"])

function parsePagedList(res) {
  const body = res?.data
  const nested = body?.data?.data
  if (Array.isArray(nested)) return nested
  if (Array.isArray(body?.data)) return body.data
  if (Array.isArray(body)) return body
  return []
}

function shedOption(row) {
  const name = String(row?.name || row?.title || "").trim()
  const loc = String(row?.location || row?.number || "").trim()
  const value = name || loc
  if (!value) return null
  const label = name && loc && name !== loc ? `${name} — ${loc}` : value
  return { value, label }
}

/**
 * Gap Analysis: create ready-plants sowing entry as NOT received.
 * Only a ready date is entered (excess on that day). Order/sow date = today.
 * Ready date can be changed on truck receive in shed-ops.
 */
export default function ReadyPlantsSowModal({ open, onClose, onSuccess }) {
  const [loadingMeta, setLoadingMeta] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [plants, setPlants] = useState([])

  const [lines, setLines] = useState([])
  const [batchNumber, setBatchNumber] = useState("")
  /** Day plants are ready — excess on this calendar slot. */
  const [readyDate, setReadyDate] = useState(() => todayYmd())
  const [ladies, setLadies] = useState("1")
  const [gents, setGents] = useState("0")
  /** Receive is not needed — save as already received, not pending. */
  const [alreadyReceived, setAlreadyReceived] = useState(false)
  /** First truck on a pending order. The sowing stays pending. */
  const [truckQty, setTruckQty] = useState("")
  const [shedName, setShedName] = useState("")
  const [sheds, setSheds] = useState([])
  const [nurseries, setNurseries] = useState([])
  const lineKey = useRef(1)

  const makeLine = (plantId = "", subtypeId = "", nurseryCode = "") => ({
    key: lineKey.current++,
    plantId,
    subtypeId,
    nurseryCode,
    qty: "",
  })

  const reset = () => {
    setError("")
    setLines([])
    setBatchNumber("")
    setReadyDate(todayYmd())
    setLadies("1")
    setGents("0")
    setAlreadyReceived(false)
    setTruckQty("")
    setShedName("")
  }

  const patchLine = (key, patch) => {
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  }

  useEffect(() => {
    if (!open) return
    let cancelled = false
    ;(async () => {
      setLoadingMeta(true)
      setError("")
      try {
        const plantRes = await NetworkManager(API.plantCms.GET_PLANTS).request()
        if (cancelled) return
        const list = Array.isArray(plantRes?.data?.data) ? plantRes.data.data : []
        const sowingPlants = list
          .filter((p) => p?.sowingAllowed)
          .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
        setPlants(sowingPlants)
        try {
          const nurseryRes = await NetworkManager(API.NURSERY_SITE.LIST).request(
            {},
            { activeOnly: "true" }
          )
          const nurseryRows = nurseryRes?.data?.data
          if (!cancelled) setNurseries(Array.isArray(nurseryRows) ? nurseryRows : [])
        } catch {
          if (!cancelled) setNurseries([])
        }
        try {
          const shadeRes = await NetworkManager(API.SHADE.GET_SHADES).request(
            {},
            { page: 1, limit: 500, status: "true" }
          )
          if (!cancelled) {
            setSheds(
              parsePagedList(shadeRes)
                .filter(
                  (shed) =>
                    shed?.isActive !== false &&
                    SOWING_SHED_NUMBERS.has(String(shed?.number ?? "").trim())
                )
                .map(shedOption)
                .filter(Boolean)
            )
          }
        } catch {
          if (!cancelled) setSheds([])
        }
        setLines((prev) => {
          if (prev.length) return prev
          const first = defaultPlant(sowingPlants)
          return [makeLine(first ? plantIdOf(first) : "", first ? firstSubtype(first) : "")]
        })
      } catch (e) {
        if (!cancelled) {
          setError(e?.response?.data?.message || e?.message || "Failed to load plants")
        }
      } finally {
        if (!cancelled) setLoadingMeta(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open])

  const submit = async () => {
    setError("")
    const labL = Math.max(0, parseInt(String(ladies).replace(/\D/g, ""), 10) || 0)
    const labG = Math.max(0, parseInt(String(gents).replace(/\D/g, ""), 10) || 0)
    const batch = String(batchNumber || "").trim()
    if (!readyDate) {
      setError("Enter ready date")
      return
    }
    const ready = lines
      .map((line) => ({
        ...line,
        qty: Math.max(0, parseInt(String(line.qty).replace(/\D/g, ""), 10) || 0),
      }))
      .filter((line) => line.plantId && line.subtypeId && line.qty > 0)
    if (!ready.length) {
      setError("Add a crop, variety, and quantity")
      return
    }
    if (ready.some((line) => !String(line.nurseryCode || "").trim())) {
      setError("Select nursery")
      return
    }

    const firstTruck = alreadyReceived
      ? 0
      : Math.max(0, parseInt(String(truckQty).replace(/\D/g, ""), 10) || 0)
    const truckNow = !alreadyReceived && firstTruck > 0
    if (alreadyReceived || truckNow) {
      if (!shedName || /^pending/i.test(shedName)) {
        setError("Select shed")
        return
      }
      if (labL + labG < 1) {
        setError("Enter women or men")
        return
      }
    }
    if (truckNow && !batch) {
      setError("Enter the truck batch number")
      return
    }
    const orderDate = todayYmd()
    const receivedBatch = batch || `RCV-${orderDate.replace(/-/g, "")}`
    setSaving(true)
    const savedKeys = []
    try {
      const instance = NetworkManager(API.sowing.SUBMIT_READY_PLANTS_SOW)
      for (const line of ready) {
        const res = await instance.request({
          plantId: line.plantId,
          subtypeId: line.subtypeId,
          nurseryCode: String(line.nurseryCode || "").trim().toUpperCase(),
          plantsSowed: line.qty,
          shedName: alreadyReceived || truckNow ? shedName : "Pending receive",
          ...(alreadyReceived || truckNow || batch
            ? { batchNumber: alreadyReceived ? receivedBatch : batch }
            : {}),
          sowDate: orderDate,
          readyDate,
          laboursLadies: labL,
          laboursGents: labG,
          pendingReceive: !alreadyReceived,
          ...(truckNow ? { plantsReceived: firstTruck } : {}),
          notes: alreadyReceived
            ? `Ready plants · received · ${line.qty} plants · ready ${readyDate}`
            : `Ready plants · not received · ${line.qty} plants · ready ${readyDate}`,
        })
        const body = res?.data
        if (body?.success === false) {
          throw new Error(body?.message || "Save failed")
        }
        savedKeys.push(line.key)
      }
      const done = alreadyReceived ? "received" : "pending truck receive"
      Toast.success(
        ready.length > 1
          ? `${ready.length} sowing entries created — ${done}`
          : `Sowing entry created — ${done}`
      )
      reset()
      onSuccess?.()
      onClose?.()
    } catch (e) {
      const msg =
        e?.response?.data?.message || e?.message || "Failed to save ready plants sow"
      if (savedKeys.length) {
        setLines((prev) => prev.filter((line) => !savedKeys.includes(line.key)))
      }
      const prefix = savedKeys.length ? `${savedKeys.length} saved. ` : ""
      setError(prefix + msg)
      Toast.error(prefix + msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1, pr: 1 }}>
        <LocalShippingOutlinedIcon sx={{ color: "#cd6600" }} />
        <Box flex={1}>
          <Typography fontWeight={800}>Ready plants · pending receive</Typography>
          <Typography variant="caption" color="text.secondary" fontWeight={600}>
            Add each plant and variety · one sowing entry each
          </Typography>
        </Box>
        <IconButton onClick={onClose} disabled={saving} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {loadingMeta ? (
          <Box py={4} display="flex" justifyContent="center">
            <CircularProgress size={28} />
          </Box>
        ) : (
          <Stack spacing={1.5} pt={0.5}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            {lines.map((line, index) => {
              const plant = plants.find((p) => plantIdOf(p) === line.plantId) || null
              const subtypes = bookableSubtypes(plant)
              return (
                <Box
                  key={line.key}
                  sx={{ p: 1.25, border: "1px solid #fed7aa", borderRadius: 2, bgcolor: "#fff7ed" }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography fontWeight={800} fontSize={13}>
                      Variety {index + 1}
                    </Typography>
                    {lines.length > 1 ? (
                      <Button
                        size="small"
                        color="error"
                        disabled={saving}
                        onClick={() => setLines((prev) => prev.filter((row) => row.key !== line.key))}
                        sx={{ textTransform: "none", fontWeight: 700 }}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </Stack>
                  <Stack spacing={1.25} mt={1}>
                    <TextField
                      select
                      label="Crop (sowing-allowed)"
                      value={line.plantId}
                      onChange={(e) => {
                        const nextPlant = plants.find((p) => plantIdOf(p) === e.target.value)
                        patchLine(line.key, {
                          plantId: e.target.value,
                          subtypeId: firstSubtype(nextPlant),
                        })
                      }}
                      fullWidth
                      size="small"
                    >
                      {plants.map((p) => (
                        <MenuItem key={plantIdOf(p)} value={plantIdOf(p)}>
                          {p.name}
                        </MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      select
                      label="Variety"
                      value={line.subtypeId}
                      onChange={(e) => patchLine(line.key, { subtypeId: e.target.value })}
                      fullWidth
                      size="small"
                      disabled={!line.plantId}
                    >
                      {subtypes.map((s) => (
                        <MenuItem key={subtypeIdOf(s)} value={subtypeIdOf(s)}>
                          {s.name}
                        </MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      select
                      label="Nursery"
                      value={line.nurseryCode}
                      onChange={(e) => patchLine(line.key, { nurseryCode: e.target.value })}
                      fullWidth
                      size="small"
                      disabled={!nurseries.length}
                    >
                      {nurseries.map((site) => {
                        const code = String(site.code || "").trim().toUpperCase()
                        const name = String(site.name || "").trim().toUpperCase()
                        const token = name && name.length <= 4 ? name : code && code.length <= 4 ? code : code || name
                        const detail = token === name ? code : name
                        return (
                          <MenuItem key={site._id || token} value={token}>
                            {detail && detail !== token ? `${token} — ${detail}` : token}
                          </MenuItem>
                        )
                      })}
                    </TextField>
                    <TextField
                      label="Plants (planned)"
                      value={line.qty}
                      onChange={(e) =>
                        patchLine(line.key, { qty: e.target.value.replace(/[^\d]/g, "") })
                      }
                      fullWidth
                      size="small"
                      inputMode="numeric"
                    />
                  </Stack>
                </Box>
              )
            })}
            <Button
              variant="outlined"
              disabled={saving || !plants.length}
              onClick={() => {
                const first = defaultPlant(plants)
                setLines((prev) => [
                  ...prev,
                  makeLine(first ? plantIdOf(first) : "", first ? firstSubtype(first) : ""),
                ])
              }}
              sx={{ textTransform: "none", fontWeight: 800, borderColor: "#cd6600", color: "#cd6600" }}
            >
              Add plant / variety
            </Button>
            <FormControlLabel
              control={
                <Checkbox
                  checked={alreadyReceived}
                  onChange={(e) => setAlreadyReceived(e.target.checked)}
                  sx={{ color: "#cd6600", "&.Mui-checked": { color: "#cd6600" } }}
                />
              }
              label={
                <Typography fontWeight={800}>
                  Receive not needed — already received
                </Typography>
              }
            />
            {!alreadyReceived ? (
              <TextField
                label="Received on this vehicle (optional)"
                value={truckQty}
                onChange={(e) => setTruckQty(e.target.value.replace(/[^\d]/g, ""))}
                fullWidth
                size="small"
                inputMode="numeric"
                helperText="Leaves the order pending. Received complete opens it later."
              />
            ) : null}
            <TextField
              label={alreadyReceived ? "Batch" : truckQty ? "Truck batch" : "Planned batch (optional)"}
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              fullWidth
              size="small"
              placeholder={alreadyReceived ? "Filled automatically if left blank" : "Leave blank until a truck arrives"}
            />
            {alreadyReceived || truckQty ? (
              <TextField
                select
                label="Shed"
                value={shedName}
                onChange={(e) => setShedName(e.target.value)}
                fullWidth
                size="small"
              >
                {sheds.map((shed) => (
                  <MenuItem key={shed.value} value={shed.value}>
                    {shed.label}
                  </MenuItem>
                ))}
              </TextField>
            ) : null}
            {(() => {
              const readyDays = Math.max(0, daysBetweenYmd(todayYmd(), readyDate) ?? 0)
              return (
                <Stack direction="row" spacing={1.5}>
                  <TextField
                    label="Ready days"
                    value={String(readyDays)}
                    onChange={(e) => {
                      const n = Math.max(0, parseInt(e.target.value.replace(/\D/g, ""), 10) || 0)
                      setReadyDate(addDaysToYmd(todayYmd(), n))
                    }}
                    size="small"
                    inputMode="numeric"
                    sx={{ width: 140 }}
                    helperText="From today"
                  />
                  <TextField
                    label="Ready date"
                    type="date"
                    value={readyDate}
                    onChange={(e) => setReadyDate(e.target.value)}
                    fullWidth
                    size="small"
                    InputLabelProps={{ shrink: true }}
                    helperText={
                      readyDate
                        ? `${ymdToDdMm(readyDate)} · ${readyDays} days`
                        : " "
                    }
                  />
                </Stack>
              )
            })()}
            {alreadyReceived ? (
              <Alert severity="success" sx={{ py: 0.5 }}>
                This entry is counted as received. It will not go to pending receive.
              </Alert>
            ) : truckQty ? (
              <Alert severity="info" sx={{ py: 0.5 }}>
                This vehicle is recorded on Received. The sowing stays pending until Received complete.
              </Alert>
            ) : (
              <Alert severity="info" sx={{ py: 0.5 }}>
                Shed is selected in the shed app when the truck is marked Received. Ready date can be updated there.
              </Alert>
            )}
            <Stack direction="row" spacing={1.5}>
              <TextField
                label="Women"
                value={ladies}
                onChange={(e) => setLadies(e.target.value.replace(/[^\d]/g, ""))}
                fullWidth
                size="small"
              />
              <TextField
                label="Men"
                value={gents}
                onChange={(e) => setGents(e.target.value.replace(/[^\d]/g, ""))}
                fullWidth
                size="small"
              />
            </Stack>
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} disabled={saving} sx={{ textTransform: "none", fontWeight: 700 }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disableElevation
          onClick={submit}
          disabled={saving || loadingMeta}
          sx={{
            textTransform: "none",
            fontWeight: 800,
            bgcolor: "#cd6600",
            "&:hover": { bgcolor: "#a65200" },
          }}
        >
          {saving
            ? "Saving…"
            : alreadyReceived
              ? lines.length > 1
                ? `Create ${lines.length} entries (received)`
                : "Create entry (received)"
              : lines.length > 1
                ? `Create ${lines.length} entries (not received)`
                : "Create entry (not received)"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
