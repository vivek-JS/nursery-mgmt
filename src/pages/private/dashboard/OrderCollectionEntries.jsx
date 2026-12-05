import React, { useEffect, useState } from "react"
import { Box, Chip, CircularProgress, Stack, Typography } from "@mui/material"
import { NetworkManager, API } from "network/core"

function fmtNum(n) {
  return Number(n || 0).toLocaleString("en-IN")
}

/** One sowing per order: the one that sowed the most plants. */
function primarySowing(items) {
  if (!Array.isArray(items) || items.length < 2) return items || []
  const ranked = [...items].sort((a, b) => {
    const sowed = (Number(b.sowedQuantity) || 0) - (Number(a.sowedQuantity) || 0)
    if (sowed) return sowed
    return (Number(b.plantsForThisOrder) || 0) - (Number(a.plantsForThisOrder) || 0)
  })
  return [ranked[0]]
}

function dayLabel(value) {
  const text = String(value || "").trim()
  const dmy = text.match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (dmy) return `${dmy[1]}-${dmy[2]}-${dmy[3]}`
  const ymd = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (ymd) return `${ymd[3]}-${ymd[2]}-${ymd[1]}`
  return text || "—"
}

/**
 * Entries in the new sowing collection that list this order.
 * Separate from the old sowing-request box.
 */
export default function OrderCollectionEntries({ orderMongoId }) {
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState([])

  useEffect(() => {
    if (!orderMongoId) {
      setItems([])
      return undefined
    }
    let alive = true
    setLoading(true)
    NetworkManager(API.sowing.GET_SOWING_ENTRIES_FOR_ORDER)
      .request({}, { orderId: String(orderMongoId) })
      .then((res) => {
        if (!alive) return
        setItems(res?.data?.success ? res.data.items || [] : [])
      })
      .catch(() => {
        if (alive) setItems([])
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [orderMongoId])

  const shown = primarySowing(items)
  const linkedHere = shown.reduce((sum, row) => sum + Math.max(0, Number(row.plantsForThisOrder) || 0), 0)

  return (
    <Box sx={{ p: 1.5, borderRadius: 2, border: "1px solid #a5b4fc", bgcolor: "#eef2ff" }}>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mb={1}>
        <Typography variant="body2" fontWeight={900} color="#312e81">
          New collection · this order
        </Typography>
        {!loading && shown.length > 0 && (
          <Chip
            size="small"
            label={`1 sowing${linkedHere > 0 ? ` · ${fmtNum(linkedHere)} plants` : ""}`}
            sx={{ fontWeight: 800, bgcolor: "#c7d2fe", color: "#312e81" }}
          />
        )}
      </Stack>
      {loading ? (
        <Stack direction="row" spacing={1} alignItems="center">
          <CircularProgress size={14} />
          <Typography variant="caption">Loading linked entries…</Typography>
        </Stack>
      ) : shown.length === 0 ? (
        <Typography variant="caption" color="text.secondary">
          This order is not on a sowing entry in the new collection.
        </Typography>
      ) : (
        <Stack spacing={0.75}>
          {shown.map((row) => {
            const here = Math.max(0, Number(row.plantsForThisOrder) || 0)
            return (
              <Box
                key={row._id || row.requestNumber}
                sx={{
                  px: 1.1,
                  py: 0.85,
                  borderRadius: 1.5,
                  border: "1px solid #c7d2fe",
                  bgcolor: "#fff",
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                  <Box minWidth={0}>
                    <Typography fontWeight={900} fontSize="0.84rem">
                      {row.requestNumber || "Entry"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" display="block">
                      {row.subtypeName || row.plantName || "—"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" display="block">
                      Sow {dayLabel(row.sowingDate)} · ready {dayLabel(row.plantReadyDate)}
                    </Typography>
                  </Box>
                  <Stack alignItems="flex-end" spacing={0.25}>
                    <Typography fontWeight={900} fontSize="0.84rem" color="#312e81">
                      {here > 0 ? `${fmtNum(here)} here` : "Linked"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      sowed {fmtNum(row.sowedQuantity)} · excess {fmtNum(row.excessPlants)}
                    </Typography>
                  </Stack>
                </Stack>
              </Box>
            )
          })}
        </Stack>
      )}
    </Box>
  )
}
