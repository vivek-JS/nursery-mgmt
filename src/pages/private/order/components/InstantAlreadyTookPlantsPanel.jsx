import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Box,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
  CircularProgress,
} from "@mui/material"
import { NetworkManager, API } from "network/core"

/**
 * Instant Add Order: farmer already took plants from shed (WhatsApp unlinked or manual pick).
 */
export default function InstantAlreadyTookPlantsPanel({
  enabled,
  onEnabledChange,
  plantLineItems = [],
  value,
  onChange,
  /** When a WA unlinked row is picked — parent should autofill order qty (and keep for link on save). */
  onSelectUnlinkedEntry,
}) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [shedLines, setShedLines] = useState([])
  const [sowBatches, setSowBatches] = useState([])
  const [loadingStock, setLoadingStock] = useState(false)

  const firstLine = plantLineItems[0] || null
  const sowingAllowed = Boolean(firstLine?.sowingAllowed)
  const plantCmsId = firstLine?.plantName || ""
  const plantSubtypeId = firstLine?.plantSubtype || ""
  const needQty = plantLineItems.reduce((s, l) => s + (Number(l.numberOfPlants) || 0), 0)

  const selection = value || {
    unlinkedLoadId: "",
    mode: "entry",
    inwardSelections: [],
    sowBatchSelections: [],
    shedBatchKey: "",
    shedId: "",
    sowBatchId: "",
  }

  const setSel = (patch) => onChange?.({ ...selection, ...patch })

  const loadUnlinked = useCallback(async () => {
    if (!enabled) return
    setLoading(true)
    try {
      const inst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_UNLINKED_SHED_LOADS)
      const res = await inst.request({}, { status: "unlinked", limit: 80 })
      const data = res?.data?.data || res?.data || {}
      setRows(Array.isArray(data.rows) ? data.rows : [])
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [enabled])

  useEffect(() => {
    loadUnlinked()
  }, [loadUnlinked])

  const loadManualStock = useCallback(async () => {
    if (!enabled || !plantCmsId || !plantSubtypeId) return
    setLoadingStock(true)
    try {
      if (sowingAllowed) {
        // Sow options need a dispatch; list empty until after create — office can still pick unlinked.
        // For pre-create we show unlinked + note; sow pick uses batches after create via link API body.
        setSowBatches([])
      } else {
        const inst = NetworkManager(API.PLANT_OUTWARD.FARMER_DISPATCH_PICKUP_BATCH_SUGGESTIONS)
        const res = await inst.request(
          {},
          { plantCmsId: String(plantCmsId), plantSubtypeId: String(plantSubtypeId) }
        )
        const payload = res?.data?.data ?? res?.data
        const raw = Array.isArray(payload?.suggestions) ? payload.suggestions : []
        setShedLines(raw.filter((ln) => (Number(ln?.availableQuantity) || Number(ln?.remainingPlants) || 0) > 0))
      }
    } catch {
      setShedLines([])
      setSowBatches([])
    } finally {
      setLoadingStock(false)
    }
  }, [enabled, plantCmsId, plantSubtypeId, sowingAllowed])

  useEffect(() => {
    if (enabled && selection.mode === "manual") loadManualStock()
  }, [enabled, selection.mode, loadManualStock])

  const batchOptions = useMemo(() => {
    const map = new Map()
    for (const ln of shedLines) {
      const key = String(ln.batchNumber || ln.batchId || "")
      if (!key || map.has(key)) continue
      map.set(key, ln)
    }
    return [...map.entries()]
  }, [shedLines])

  const shedsForBatch = useMemo(() => {
    const key = selection.shedBatchKey
    if (!key) return []
    return shedLines.filter((ln) => String(ln.batchNumber || ln.batchId) === key)
  }, [shedLines, selection.shedBatchKey])

  const buildManualSelections = (next) => {
    const s = { ...selection, ...next }
    if (sowingAllowed) {
      // sowBatchSelections filled at link time if we have sowBatchId + order plants
      return {
        ...s,
        inwardSelections: [],
        sowBatchSelections: s.sowBatchId
          ? [{ batchId: s.sowBatchId, plants: needQty }]
          : [],
      }
    }
    const line = shedLines.find((ln) => String(ln.secondaryInwardId) === String(s.shedId))
    if (!line) {
      return { ...s, inwardSelections: [], sowBatchSelections: [] }
    }
    return {
      ...s,
      inwardSelections: [
        {
          secondaryInwardId: String(line.secondaryInwardId),
          plants: Math.min(needQty || Number(line.remainingPlants) || 0, Number(line.remainingPlants) || needQty || 0),
        },
      ],
      sowBatchSelections: [],
    }
  }

  if (!enabled) {
    return (
      <FormControlLabel
        control={
          <Checkbox
            checked={false}
            onChange={(e) => onEnabledChange?.(e.target.checked)}
          />
        }
        label="शेतकऱ्याने रोपे घेतली आहे का (shed मधून)?"
      />
    )
  }

  return (
    <Box className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 mb-2">
      <FormControlLabel
        control={
          <Checkbox checked onChange={(e) => onEnabledChange?.(e.target.checked)} />
        }
        label="शेतकऱ्याने रोपे घेतली आहे का (shed मधून)?"
      />
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
        Choose plant &amp; variety first. Pick a WA entry to autofill quantity; on save it loads that shed/batch and completes the order.
      </Typography>

      <RadioGroup
        row
        value={selection.mode}
        onChange={(e) => setSel({ mode: e.target.value, unlinkedLoadId: "" })}
      >
        <FormControlLabel value="entry" control={<Radio size="small" />} label="WA entry" />
        <FormControlLabel value="manual" control={<Radio size="small" />} label="Own shed / sowing" />
      </RadioGroup>

      {selection.mode === "entry" && (
        <Box sx={{ mt: 1 }}>
          {loading ? (
            <CircularProgress size={20} />
          ) : rows.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No unlinked WA entries. Switch to Own shed / sowing.
            </Typography>
          ) : (
            <RadioGroup
              value={selection.unlinkedLoadId}
              onChange={(e) => {
                const id = e.target.value
                setSel({
                  unlinkedLoadId: id,
                  inwardSelections: [],
                  sowBatchSelections: [],
                })
                const row = rows.find((r) => String(r._id) === String(id))
                if (row) onSelectUnlinkedEntry?.(row)
              }}
            >
              {rows.map((row) => (
                <FormControlLabel
                  key={row._id}
                  value={row._id}
                  control={<Radio size="small" />}
                  label={
                    <Stack direction="row" spacing={1} alignItems="center">
                      {row.photoUrls?.[0] && (
                        <img
                          src={row.photoUrls[0]}
                          alt=""
                          style={{ width: 36, height: 36, objectFit: "cover", borderRadius: 4 }}
                        />
                      )}
                      <span>
                        {[row.shed, row.batchNumber || row.sowingDate, row.plant, row.variety]
                          .filter(Boolean)
                          .join(" · ")}{" "}
                        — {Number(row.qty || 0).toLocaleString("en-IN")}
                      </span>
                    </Stack>
                  }
                />
              ))}
            </RadioGroup>
          )}
        </Box>
      )}

      {selection.mode === "manual" && (
        <Box sx={{ mt: 1 }}>
          {loadingStock ? (
            <CircularProgress size={20} />
          ) : sowingAllowed ? (
            <Typography variant="body2" color="text.secondary">
              Sowing plant: pick a WhatsApp entry with a sowing date, or complete from Dispatched vehicles after create if no entry.
            </Typography>
          ) : (
            <Stack spacing={1} direction={{ xs: "column", sm: "row" }}>
              <TextField
                select
                size="small"
                label="Batch"
                value={selection.shedBatchKey || ""}
                onChange={(e) => {
                  const next = buildManualSelections({
                    shedBatchKey: e.target.value,
                    shedId: "",
                  })
                  onChange?.(next)
                }}
                sx={{ minWidth: 160 }}
              >
                {batchOptions.map(([key, ln]) => (
                  <MenuItem key={key} value={key}>
                    {ln.batchNumber || key}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Shed"
                value={selection.shedId || ""}
                disabled={!selection.shedBatchKey}
                onChange={(e) => {
                  const next = buildManualSelections({ shedId: e.target.value })
                  onChange?.(next)
                }}
                sx={{ minWidth: 160 }}
              >
                {shedsForBatch.map((ln) => (
                  <MenuItem key={String(ln.secondaryInwardId)} value={String(ln.secondaryInwardId)}>
                    {ln.pollyhouse || "Shed"} ({Number(ln.remainingPlants || ln.availableQuantity || 0).toLocaleString("en-IN")})
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          )}
        </Box>
      )}
    </Box>
  )
}
