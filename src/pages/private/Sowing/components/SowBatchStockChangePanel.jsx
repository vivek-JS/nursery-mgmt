import React, { useEffect, useState } from "react"
import { Alert, Box, CircularProgress, Typography } from "@mui/material"
import { NetworkManager, API } from "network/core"

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN")

export default function SowBatchStockChangePanel({ batchId }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [item, setItem] = useState(null)

  useEffect(() => {
    if (!batchId) return
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError("")
      try {
        const instance = NetworkManager(API.sowing.GET_SOW_BATCH_STOCK_DETAIL)
        const res = await instance.request({}, [batchId])
        if (cancelled) return
        if (!res?.data?.success) throw new Error(res?.data?.message || "Failed to load sowing")
        setItem(res.data.item || null)
      } catch (e) {
        if (!cancelled) {
          setItem(null)
          setError(e?.message || "Failed to load sowing")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [batchId])

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" py={2}>
        <CircularProgress size={22} />
      </Box>
    )
  }
  if (error) return <Alert severity="error">{error}</Alert>
  if (!item) return null

  const tiles = [
    ["Request", item.requestNumber || "—"],
    ["Shed", item.shedName || "—"],
    ["Sow", item.sowingDate || "—"],
    ["Ready", item.plantReadyDate || "—"],
    ["Sowed", fmt(item.plantsSowed)],
    ["Cover", fmt(item.covered)],
    ["Excess", fmt(item.excess)],
    ["Mortality", fmt(item.mortality)],
    ["Destroyed", fmt(item.destroyedPlants)],
  ]

  return (
    <Box
      onClick={(e) => e.stopPropagation()}
      sx={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(108px, 1fr))",
        gap: 0.75,
        p: 1.25,
        bgcolor: "#f8fafc",
      }}
    >
      {tiles.map(([label, value]) => (
        <Box key={label} sx={{ px: 1, py: 0.7, borderRadius: 1.25, bgcolor: "#fff", border: "1px solid #e2e8f0" }}>
          <Typography variant="caption" fontWeight={800} color="text.secondary" display="block">
            {label}
          </Typography>
          <Typography fontWeight={900} fontSize={13.5} sx={{ fontVariantNumeric: "tabular-nums" }}>
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  )
}
