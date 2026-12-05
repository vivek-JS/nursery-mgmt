import React, { useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import { NetworkManager, API } from "network/core"
import { fmt, slotRangeLabel } from "../capacitySheetUtils"
import {
  excessLineFromBatch,
  groupExcessByAge,
  todayExcessSlotIds,
} from "../excessAgeUtils"

async function loadExcessLines(slotIds) {
  const unique = [...new Set((slotIds || []).map(String).filter(Boolean))]
  const lines = []
  // Small concurrency so many "now" slots don't stampede the API.
  const chunk = 6
  for (let i = 0; i < unique.length; i += chunk) {
    const slice = unique.slice(i, i + chunk)
    const packs = await Promise.all(
      slice.map(async (slotId) => {
        const res = await NetworkManager(API.sowing.GET_CAPACITY_SLOT).request({}, { slotId })
        if (!res?.data?.success) return null
        return res.data
      })
    )
    for (const pack of packs) {
      if (!pack?.slot) continue
      const slot = pack.slot
      const meta = {
        plantName: slot.plantName || "",
        subtypeName: slot.subtypeName || "",
        slotLabel: slot.startDay
          ? slotRangeLabel(slot.startDay, slot.endDay || slot.startDay)
          : "",
        slotId: String(slot.slotId || ""),
      }
      const rows = pack.lagwadEntries?.length
        ? pack.lagwadEntries
        : (pack.batches || []).filter((batch) => Number(batch.excessPlants) > 0)
      for (const batch of rows) {
        const line = excessLineFromBatch(batch, meta)
        if (line) lines.push(line)
      }
    }
  }
  return lines
}

function AgeGroup({ group }) {
  const oldTone = group.ageDays != null && group.ageDays >= 7
  return (
    <Box
      sx={{
        border: "1px solid #e2e8f0",
        borderRadius: 2,
        overflow: "hidden",
        borderTop: `3px solid ${oldTone ? "#b45309" : "#10b981"}`,
      }}
    >
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        sx={{ px: 1.5, py: 1, bgcolor: oldTone ? "#fffbeb" : "#ecfdf5" }}
      >
        <Box>
          <Typography sx={{ fontSize: 13, fontWeight: 900, color: "#0f172a" }}>
            {group.readyDate
              ? `Ready ${slotRangeLabel(group.readyDate, group.readyDate)}`
              : "Ready date unknown"}
          </Typography>
          <Typography sx={{ fontSize: 12, fontWeight: 700, color: oldTone ? "#b45309" : "#047857" }}>
            {group.ageLabel}
          </Typography>
        </Box>
        <Typography sx={{ fontSize: 16, fontWeight: 900, color: "#047857", fontVariantNumeric: "tabular-nums" }}>
          {fmt(group.plants)}
        </Typography>
      </Stack>
      <Stack spacing={0.75} sx={{ p: 1.25 }}>
        {group.lines.map((line) => (
          <Stack
            key={`${line.batchId}-${line.requestNumber}-${line.slotId}`}
            direction="row"
            justifyContent="space-between"
            alignItems="flex-start"
            spacing={1}
            sx={{
              px: 1,
              py: 0.75,
              borderRadius: 1.25,
              bgcolor: "#fff",
              border: "1px solid #f1f5f9",
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 12.5, fontWeight: 800, color: "#0f172a" }} noWrap>
                {line.plantName}
                {line.subtypeName ? ` · ${line.subtypeName}` : ""}
              </Typography>
              <Typography sx={{ fontSize: 11, color: "#64748b" }} noWrap>
                {line.requestNumber || "Sowing"}
                {line.sowingDate ? ` · sow ${slotRangeLabel(line.sowingDate, line.sowingDate)}` : ""}
                {line.shedName ? ` · ${line.shedName}` : ""}
                {line.slotLabel ? ` · slot ${line.slotLabel}` : ""}
              </Typography>
            </Box>
            <Typography
              sx={{
                fontSize: 13,
                fontWeight: 900,
                color: "#047857",
                flexShrink: 0,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {fmt(line.excess)}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Box>
  )
}

/**
 * Sellable excess for one date (Now / past / future), split by ready date / age.
 * Pass `slotIds` for that date, or `rows` to use every Now cell with free plants.
 */
export default function ExcessAgeModal({ open, onClose, slotIds, rows, today, title, subtitle }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [lines, setLines] = useState([])

  const idsKey = useMemo(() => {
    if (slotIds?.length) {
      return [...new Set(slotIds.map(String))].sort().join(",")
    }
    if (rows) return `today:${todayExcessSlotIds(rows).sort().join(",")}`
    return ""
  }, [slotIds, rows])

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    const resolvedIds = idsKey.startsWith("today:")
      ? idsKey.slice("today:".length).split(",").filter(Boolean)
      : idsKey.split(",").filter(Boolean)
    ;(async () => {
      setLoading(true)
      setError("")
      setLines([])
      try {
        if (!resolvedIds.length) {
          if (!cancelled) setLines([])
          return
        }
        const next = await loadExcessLines(resolvedIds)
        if (!cancelled) setLines(next)
      } catch (err) {
        if (!cancelled) {
          setError(err?.response?.data?.message || err?.message || "Could not load excess age")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, idsKey])

  const groups = useMemo(() => groupExcessByAge(lines, today), [lines, today])
  const total = groups.reduce((sum, group) => sum + group.plants, 0)

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" scroll="paper">
      <DialogTitle sx={{ pr: 6 }}>
        <Typography sx={{ fontSize: 11, fontWeight: 800, color: "#047857", textTransform: "uppercase" }}>
          Sellable excess
        </Typography>
        <Typography sx={{ fontSize: 18, fontWeight: 900, color: "#0f172a" }}>
          {title || "By ready date & age"}
        </Typography>
        {subtitle ? (
          <Typography sx={{ fontSize: 13, color: "#64748b", fontWeight: 600 }}>{subtitle}</Typography>
        ) : null}
        <Typography sx={{ fontSize: 12.5, color: "#64748b", fontWeight: 600 }}>
          Oldest plants first
          {total ? ` · ${fmt(total)} free` : ""}
        </Typography>
        <IconButton
          onClick={onClose}
          sx={{ position: "absolute", right: 8, top: 8 }}
          aria-label="Close"
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ bgcolor: "#f8fafc" }}>
        {loading ? (
          <Box display="flex" justifyContent="center" py={5}>
            <CircularProgress size={28} />
          </Box>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : groups.length === 0 ? (
          <Alert severity="info">No sellable excess on today’s slots for this selection.</Alert>
        ) : (
          <Stack spacing={1.25}>
            {groups.map((group) => (
              <AgeGroup key={group.key} group={group} />
            ))}
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  )
}
