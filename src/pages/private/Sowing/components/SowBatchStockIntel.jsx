import React, { useCallback, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined"
import { NetworkManager, API } from "network/core"
import { plantLetter } from "./plantLetter"

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN")

function todayYmd() {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  return `${yyyy}-${mm}-${dd}`
}

function plusDays(ymd, days) {
  const d = new Date(`${ymd}T00:00:00`)
  d.setDate(d.getDate() + days)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  return `${yyyy}-${mm}-${dd}`
}

function Kpi({ label, value, color, hint }) {
  return (
    <Box
      sx={{
        px: 1.5,
        py: 1,
        minWidth: 120,
        borderRadius: 2,
        border: "1px solid #d1fae5",
        bgcolor: "#fff",
      }}
    >
      <Typography variant="caption" fontWeight={800} color="text.secondary" display="block">
        {label}
      </Typography>
      <Typography fontWeight={900} fontSize={18} sx={{ color, fontVariantNumeric: "tabular-nums" }}>
        {fmt(value)}
      </Typography>
      {hint ? (
        <Typography variant="caption" color="text.secondary" fontWeight={700}>
          {hint}
        </Typography>
      ) : null}
    </Box>
  )
}

export default function SowBatchStockIntel({ plantId, subtypeId }) {
  const [from, setFrom] = useState(todayYmd)
  const [to, setTo] = useState(() => plusDays(todayYmd(), 9))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [data, setData] = useState(null)

  const run = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const instance = NetworkManager(API.sowing.GET_SOW_BATCH_STOCK_INTEL)
      const res = await instance.request(
        {},
        {
          from,
          to,
          ...(plantId ? { plantId } : {}),
          ...(plantId && subtypeId ? { subtypeId } : {}),
        }
      )
      if (!res?.data?.success) throw new Error(res?.data?.message || "Check failed")
      setData(res.data)
    } catch (e) {
      setData(null)
      setError(e?.message || "Check failed")
    } finally {
      setLoading(false)
    }
  }, [from, to, plantId, subtypeId])

  const summary = data?.summary
  const groups = useMemo(() => data?.groups || [], [data])

  return (
    <Box
      sx={{
        mb: 2,
        p: 1.5,
        borderRadius: 2.5,
        border: "1px solid #99f6e4",
        background: "linear-gradient(180deg, #f0fdfa 0%, #ffffff 70%)",
      }}
    >
      <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} flexWrap="wrap" useFlexGap>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <AutoAwesomeOutlinedIcon sx={{ color: "#0f766e", fontSize: 20 }} />
          <Typography fontWeight={800} color="#0f766e">
            Delivery window
          </Typography>
        </Stack>
        <TextField
          size="small"
          type="date"
          label="From"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          InputLabelProps={{ shrink: true }}
          sx={{ width: 160 }}
        />
        <TextField
          size="small"
          type="date"
          label="To"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          InputLabelProps={{ shrink: true }}
          sx={{ width: 160 }}
        />
        <Button
          variant="contained"
          onClick={run}
          disabled={loading || !from || !to}
          sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#0f766e", "&:hover": { bgcolor: "#0d9488" } }}
        >
          Check excess
        </Button>
        <Typography variant="caption" color="text.secondary" fontWeight={700}>
          Orders by delivery date vs plants ready (sowed) and leftover excess in the same dates
        </Typography>
      </Stack>

      {error ? (
        <Alert severity="error" sx={{ mt: 1.25 }}>
          {error}
        </Alert>
      ) : null}

      {loading ? (
        <Box display="flex" justifyContent="center" py={2}>
          <CircularProgress size={22} />
        </Box>
      ) : summary ? (
        <Box mt={1.5}>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap mb={1.25}>
            <Kpi label="Delivery orders" value={summary.orderCount} hint="in this window" color="#1d4ed8" />
            <Kpi label="Not sown" value={summary.notSownPlants} hint="not in progress" color="#b91c1c" />
            <Kpi label="In progress" value={summary.inProgressPlants} color="#1d4ed8" />
            <Kpi label="Sowed (ready)" value={summary.sowed} hint="ready date in window" color="#0f766e" />
            <Kpi label="Excess" value={summary.excess} color="#15803d" />
            <Kpi label="Short" value={summary.short} hint="not sown − ready" color="#b45309" />
          </Stack>
          {groups.length ? (
            <Box sx={{ border: "1px solid #cfe7e3", borderRadius: 2, overflow: "hidden" }}>
              {groups.map((plant) => {
                const letter = plant.letter || plantLetter(plant.plantName)
                return (
                  <Box key={plant.plantId}>
                    <Typography sx={{ px: 1.25, py: 0.75, bgcolor: "#0f766e", color: "#ecfeff", fontWeight: 900 }}>
                      {letter} {plant.plantName}
                    </Typography>
                    {(plant.varieties || []).map((variety) => (
                      <Box key={variety.subtypeId} sx={{ px: 1.5, py: 1, borderBottom: "1px solid #cfe7e3" }}>
                        <Typography fontWeight={800} fontSize={13.5} mb={0.75}>
                          {variety.subtypeName || "—"}
                        </Typography>
                        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.25 }}>
                          {(variety.dates || []).map((date) => (
                            <Box key={`${variety.subtypeId}-${date.date || date.label}`} sx={{ minWidth: 88 }}>
                              <Typography fontWeight={800} fontSize={13} lineHeight={1.2}>
                                {date.label}
                              </Typography>
                              <Typography fontWeight={900} fontSize={13.5} color="#15803d" lineHeight={1.3} sx={{ fontVariantNumeric: "tabular-nums" }}>
                                {fmt(date.excess)}
                              </Typography>
                              {(date.notSownOrders || []).map((order) => (
                                <Typography key={order._id || order.orderId} fontSize={12} fontWeight={800} color="#b91c1c" lineHeight={1.3}>
                                  #{order.orderId} · {fmt(order.plants)}
                                </Typography>
                              ))}
                              {date.inProgressCount ? (
                                <Typography fontSize={12} fontWeight={800} color="#1d4ed8" lineHeight={1.3}>
                                  In progress {fmt(date.inProgressPlants)}
                                </Typography>
                              ) : null}
                            </Box>
                          ))}
                        </Box>
                      </Box>
                    ))}
                  </Box>
                )
              })}
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary" fontWeight={700}>
              No delivery orders or ready batches in this window.
            </Typography>
          )}
        </Box>
      ) : null}
    </Box>
  )
}
