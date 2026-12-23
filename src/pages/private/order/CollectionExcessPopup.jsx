import React, { useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material"
import { NetworkManager, API } from "network/core"
import {
  COVER_FUTURE_DAYS,
  COVER_LABEL,
  COVER_PAST_DAYS,
  PAPAYA_WINDOW_DAYS,
  SOW_LABEL,
  fmtNum,
  isPapayaPlantName,
  offsetChipLabel,
  windowRangeLabel,
} from "./ExcessBatchCoverDialog"
import { excessSowingMarks, sowingBatchLabel } from "./excessSowingMark"

function dayLabel(value) {
  const text = String(value || "").trim()
  if (!text) return "—"
  const dmy = text.match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (dmy) return `${dmy[1]}-${dmy[2]}-${dmy[3]}`
  const ymd = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (ymd) return `${ymd[3]}-${ymd[2]}-${ymd[1]}`
  return text
}

async function fetchCollectionExcess(query) {
  const res = await NetworkManager(API.sowing.GET_SOWING_ENTRIES_EXCESS).request({}, query)
  if (!res?.data?.success) throw new Error(res?.data?.message || "Failed to load excess sowing")
  return res.data.data || null
}

/** Excess from sowingentries. Default cover window is −3 / +15. Papaya stays ±40. */
export async function fetchCollectionExcessWithFallback({
  plantId,
  subtypeId,
  deliveryDate,
  need,
  plantName = "",
  releaseOrderId = null,
  allSowings = false,
}) {
  const needQty = Math.max(0, Math.floor(Number(need) || 0))
  const papaya = isPapayaPlantName(plantName)
  const past = papaya ? PAPAYA_WINDOW_DAYS : COVER_PAST_DAYS
  const future = papaya ? PAPAYA_WINDOW_DAYS : COVER_FUTURE_DAYS
  const preview = await fetchCollectionExcess({
    plantId: String(plantId),
    subtypeId: String(subtypeId),
    deliveryDate: String(deliveryDate),
    need: needQty,
    pastWindowDays: past,
    windowDays: future,
    ...(allSowings ? { allSowings: 1 } : {}),
    ...(releaseOrderId ? { releaseOrderId: String(releaseOrderId) } : {}),
  })
  return {
    preview,
    windowDays: future,
    pastWindowDays: past,
    allSowings: Boolean(allSowings),
    widened: false,
    nearFree: Number(preview?.totalFree) || 0,
  }
}

function autoFill(entries, need) {
  const next = {}
  let left = Math.max(0, Math.floor(Number(need) || 0))
  for (const row of entries) {
    if (left <= 0) break
    const take = Math.min(left, Math.max(0, Math.floor(Number(row.freePlants) || 0)))
    if (take > 0) {
      next[String(row.entryId)] = take
      left -= take
    }
  }
  return next
}

/**
 * Cover form from sowingentries.
 * Cover marks the order sow completed from the selected entries.
 * पूर्ण sowing leaves the order for a new sowing.
 */
export default function CollectionExcessPopup({
  open,
  onClose,
  query,
  need = 0,
  onCover,
  onSow,
  saving = false,
  initialPicks = null,
  coverLabel = COVER_LABEL,
  sowLabel = SOW_LABEL,
  title = null,
  titleMr = null,
  requireFullCover = false,
  blockWhenNoSowing = false,
  allowNewSow = true,
  /** Sowing entry ids that already hold this order — hide from take-sowing (use mortality instead). */
  excludeEntryIds = [],
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [data, setData] = useState(null)
  const [widened, setWidened] = useState(false)
  const [nearFree, setNearFree] = useState(0)
  const [picks, setPicks] = useState({})
  const [showAll, setShowAll] = useState(false)
  const plantId = query?.plantId || ""
  const subtypeId = query?.subtypeId || ""
  const deliveryDate = query?.deliveryDate || ""
  const plantName = query?.plantName || ""
  const releaseOrderId = query?.releaseOrderId || ""

  useEffect(() => {
    if (!open || !plantId || !subtypeId || !deliveryDate) {
      setData(null)
      setPicks({})
      setError("")
      setShowAll(false)
      return undefined
    }
    let alive = true
    setLoading(true)
    setError("")
    fetchCollectionExcessWithFallback({
      plantId,
      subtypeId,
      deliveryDate,
      need,
      plantName,
      releaseOrderId,
      allSowings: showAll,
    })
      .then((result) => {
        if (!alive) return
        setData(result.preview)
        setWidened(Boolean(result.widened))
        setNearFree(result.nearFree || 0)
      })
      .catch((err) => {
        if (!alive) return
        setData(null)
        setError(err?.message || "Failed to load")
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [open, plantId, subtypeId, deliveryDate, need, plantName, releaseOrderId, showAll])

  const excludeSet = useMemo(
    () => new Set((excludeEntryIds || []).map(String).filter(Boolean)),
    [excludeEntryIds]
  )
  const entries = useMemo(() => {
    const rows = data?.entries || []
    if (!excludeSet.size) return rows
    return rows.filter((row) => !excludeSet.has(String(row.entryId || "")))
  }, [data, excludeSet])
  const needQty = Math.max(0, Math.floor(Number(need) || 0))
  const totalFree = entries.reduce((sum, row) => sum + Math.max(0, Math.floor(Number(row.freePlants) || 0)), 0)
  const isFull = needQty > 0 && totalFree >= needQty
  const rangeLabel = showAll
    ? "all"
    : windowRangeLabel(data?.pastWindowDays ?? COVER_PAST_DAYS, data?.windowDays ?? COVER_FUTURE_DAYS)

  useEffect(() => {
    if (!open || !data) return
    const full = needQty > 0 && totalFree >= needQty
    if (initialPicks && Object.keys(initialPicks).length) setPicks(initialPicks)
    else setPicks(full ? autoFill(entries, needQty) : {})
  }, [open, data, needQty, initialPicks, entries, totalFree])

  const selected = useMemo(
    () => Object.values(picks).reduce((sum, n) => sum + Math.max(0, Math.floor(Number(n) || 0)), 0),
    [picks]
  )
  const sowPossible = data?.newSowingPossible !== false
  const blocked = !loading && !isFull && (requireFullCover || (blockWhenNoSowing && !sowPossible))
  const canCover = isFull && selected === needQty && !loading && !saving

  const setQty = (row, raw) => {
    const cap = Math.max(0, Math.floor(Number(row.freePlants) || 0))
    const qty = Math.min(cap, Math.max(0, Math.floor(Number(raw) || 0)))
    setPicks((prev) => {
      const next = { ...prev }
      if (qty <= 0) delete next[String(row.entryId)]
      else next[String(row.entryId)] = qty
      return next
    })
  }

  const toggle = (row, checked) => {
    const id = String(row.entryId)
    setPicks((prev) => {
      const next = { ...prev }
      if (!checked) {
        delete next[id]
        return next
      }
      const others = Object.entries(next).reduce(
        (sum, [key, value]) => (key === id ? sum : sum + Math.max(0, Math.floor(Number(value) || 0))),
        0
      )
      const take = Math.min(Math.max(0, Math.floor(Number(row.freePlants) || 0)), Math.max(0, needQty - others))
      if (take > 0) next[id] = take
      return next
    })
  }

  const cover = () => {
    const list = entries
      .map((row) => {
        const plants = Math.max(0, Math.floor(Number(picks[String(row.entryId)]) || 0))
        if (plants < 1) return null
        return {
          entryId: String(row.entryId),
          plants,
          sourceBatchId: row.sourceBatchId || "",
          requestNumber: row.requestNumber || "",
          sowingDate: row.sowingDate || "",
          plantReadyDate: row.plantReadyDate || "",
          offsetDays: Number(row.offsetDays) || 0,
        }
      })
      .filter(Boolean)
    onCover?.(list, picks, data?.windowDays, data?.pastWindowDays, showAll)
  }

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 900, pb: 1 }}>
        {title || (totalFree > 0 || loading ? (showAll ? "Excess sowing (all sowings)" : `Excess sowing (${rangeLabel} days)`) : "Excess sowing check")}
        <Typography component="div" fontWeight={800} fontSize="0.9rem" color="text.secondary">
          {titleMr || (totalFree > 0 || loading ? (showAll ? "जास्तीची पेरणी (सर्व पेरणी)" : `जास्तीची पेरणी (${rangeLabel} दिवस)`) : "जास्तीची पेरणी तपासणी")}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={showAll}
                onChange={(event) => setShowAll(event.target.checked)}
                disabled={loading || saving}
              />
            }
            label="Show all sowings · सर्व पेरणी"
            sx={{ ml: 0, "& .MuiFormControlLabel-label": { fontWeight: 800, fontSize: "0.85rem" } }}
          />
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip size="small" label={`Need · गरज ${fmtNum(needQty)}`} sx={{ fontWeight: 800 }} />
            <Chip
              size="small"
              color={isFull ? "success" : "warning"}
              label={`Available · उपलब्ध ${fmtNum(totalFree)}`}
              sx={{ fontWeight: 800 }}
            />
            {isFull && (
              <Chip
                size="small"
                color={selected === needQty ? "success" : "default"}
                label={`Selected · निवडले ${fmtNum(selected)}`}
                sx={{ fontWeight: 800 }}
              />
            )}
          </Stack>
          {widened && !loading && (
            <Alert severity="warning">
              {nearFree > 0
                ? `Only ${fmtNum(nearFree)} excess in the near window — showing the wider sowing list.`
                : "No excess in the near window — showing the wider sowing list."}
            </Alert>
          )}
          {loading ? (
            <Box display="flex" justifyContent="center" py={3}>
              <CircularProgress size={28} />
            </Box>
          ) : error ? (
            <Alert severity="error">{error}</Alert>
          ) : !plantId || !subtypeId || !deliveryDate ? (
            <Alert severity="info">Plant, variety and delivery are required.</Alert>
          ) : !isFull ? (
            <Alert severity={blocked ? "error" : "warning"}>
              {totalFree > 0
                ? `${fmtNum(needQty)} पैकी ${fmtNum(totalFree)} रोपे उपलब्ध. `
                : "या विंडोत जास्तीची रोपे नाहीत. "}
              {blocked
                ? "या तारखेला डिलिव्हरी बदलता येणार नाही."
                : !allowNewSow
                  ? "मागे गेल्यास बदल होणार नाही."
                  : requireFullCover
                    ? "संपूर्ण order साठी रोपे तयार असतील त्याच दिवशी डिलिव्हरी बदलता येते."
                    : `${sowLabel} निवडा, किंवा मागे जा.`}
            </Alert>
          ) : (
            <Alert severity="success">
              खालील पेरणीतून हा order पूर्ण करा (एकूण {fmtNum(needQty)} रोपे)
              {allowNewSow ? (
                <>
                  , किंवा <b>{sowLabel}</b>.
                </>
              ) : (
                "."
              )}
            </Alert>
          )}
          {!loading &&
            entries.map((row) => {
              const id = String(row.entryId)
              const qty = Math.max(0, Math.floor(Number(picks[id]) || 0))
              return (
                <Paper
                  key={id}
                  variant="outlined"
                  sx={{ p: 1, borderRadius: 1.5, borderColor: qty > 0 ? "#166534" : "#e2e8f0", bgcolor: qty > 0 ? "#f0fdf4" : "#fff" }}
                >
                  <Stack direction="row" alignItems="center" spacing={1}>
                    {isFull && (
                      <Checkbox size="small" checked={qty > 0} onChange={(event) => toggle(row, event.target.checked)} />
                    )}
                    <Chip size="small" label={offsetChipLabel(row.offsetDays)} sx={{ fontWeight: 800 }} />
                    <Box flex={1} minWidth={0}>
                      <Stack direction="row" alignItems="center" spacing={0.5} flexWrap="wrap" useFlexGap>
                        <Typography fontWeight={900} fontSize="0.88rem">
                          {row.sowingName || row.requestNumber || "Entry"}
                        </Typography>
                        {excessSowingMarks(row).map((mark) => (
                          <Chip
                            key={mark.id}
                            size="small"
                            label={mark.label}
                            color={mark.tone === "ready" ? "success" : mark.tone === "pending" ? "warning" : "default"}
                            variant={mark.tone === "variety" ? "outlined" : "filled"}
                            sx={{ height: 20, fontWeight: 800, fontSize: "0.68rem" }}
                          />
                        ))}
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        Sow {dayLabel(row.sowingDate)} · ready{" "}
                        <Box component="span" sx={{ fontWeight: 800, color: "text.primary" }}>
                          {dayLabel(row.plantReadyDate)}
                        </Box>
                        {" · "}free {fmtNum(row.freePlants)}
                        {row.sowingName && row.requestNumber ? ` · ${row.requestNumber}` : ""}
                        {sowingBatchLabel(row.batchNumber) ? ` · ${sowingBatchLabel(row.batchNumber)}` : ""}
                      </Typography>
                    </Box>
                    {isFull ? (
                      <TextField
                        size="small"
                        type="number"
                        label="Take"
                        value={qty || ""}
                        onChange={(event) => setQty(row, event.target.value)}
                        inputProps={{ min: 0, max: row.freePlants }}
                        sx={{ width: 110 }}
                      />
                    ) : (
                      <Chip size="small" label={fmtNum(row.freePlants)} />
                    )}
                  </Stack>
                </Paper>
              )
            })}
          {isFull && selected > 0 && selected !== needQty && (
            <Typography variant="caption" color="error.main" fontWeight={700}>
              Selected {fmtNum(selected)} — must equal {fmtNum(needQty)} to cover.
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.25, gap: 1, flexWrap: "wrap" }}>
        <Button onClick={onClose} disabled={saving}>
          {blocked ? "Pick another date" : "Back"}
        </Button>
        {allowNewSow && !blocked && !requireFullCover && (
          <Button variant="outlined" color="warning" disabled={saving || loading} onClick={() => onSow?.(totalFree)}>
            {sowLabel}
          </Button>
        )}
        {isFull && (
          <Button variant="contained" color="success" disabled={!canCover} onClick={cover}>
            {saving ? "Saving…" : `${coverLabel} (${fmtNum(selected)})`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
