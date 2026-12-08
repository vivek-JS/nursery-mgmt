import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material"
import ChevronRightIcon from "@mui/icons-material/ChevronRight"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import RefreshIcon from "@mui/icons-material/Refresh"
import { NetworkManager, API } from "network/core"
import { fmt, slotRangeLabel } from "../capacitySheetUtils"

const CROPS = [
  { key: "banana", label: "Banana" },
  { key: "papaya", label: "Papaya" },
  { key: "watermelon", label: "Watermelon" },
]

const TINTS = ["#ecfdf5", "#eff6ff", "#fefce8", "#f5f3ff"]
const INK = "#0f172a"
const MUTED = "#64748b"
const LINE = "#e2e8f0"
const FAINT = "#cbd5e1"

const empty = { delivery: 0, willBeReady: 0, alreadyReady: 0, overdue: 0, position: 0, days: [] }

function shortCount(crop) {
  if (!crop?.periods?.length) return 0
  return crop.periods.filter((period) =>
    crop.varieties.some((variety) => (period.varieties?.[variety.key]?.position || 0) < 0)
  ).length
}

function periodDays(period, varieties) {
  const seen = new Map()
  for (const variety of varieties) {
    for (const day of period.varieties?.[variety.key]?.days || []) {
      if (!seen.has(day.date)) seen.set(day.date, day)
    }
  }
  return [...seen.values()].sort((a, b) => a.date.localeCompare(b.date))
}

function varietyTotals(crop) {
  const totals = {}
  for (const variety of crop.varieties || []) {
    const sum = { delivery: 0, willBeReady: 0, alreadyReady: 0, position: 0 }
    for (const period of crop.periods || []) {
      const cell = period.varieties?.[variety.key]
      if (!cell) continue
      sum.delivery += cell.delivery || 0
      sum.willBeReady += cell.willBeReady || 0
      sum.alreadyReady += cell.alreadyReady || 0
      sum.position += cell.position || 0
    }
    totals[variety.key] = sum
  }
  return totals
}

function QtyButton({ value, overdue, onOpen }) {
  if (!value) return <Typography sx={{ color: FAINT, fontWeight: 800, fontSize: 13 }}>0</Typography>
  return (
    <Stack alignItems="flex-end" spacing={0}>
      <Button
        onClick={(event) => {
          event.stopPropagation()
          onOpen()
        }}
        sx={{
          minWidth: 0,
          p: 0,
          fontWeight: 800,
          fontSize: 13,
          color: INK,
          fontVariantNumeric: "tabular-nums",
          "&:hover": { bgcolor: "transparent", color: "#1d4ed8" },
        }}
      >
        {fmt(value)}
      </Button>
      {overdue > 0 ? (
        <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: "#b45309" }}>incl. {fmt(overdue)} overdue</Typography>
      ) : null}
    </Stack>
  )
}

function StockLines({ cell, day }) {
  const ready = day ? 0 : cell.alreadyReady || 0
  const coming = cell.willBeReady || 0
  if (!ready && !coming) return <Typography sx={{ color: FAINT, fontWeight: 800, fontSize: 13 }}>0</Typography>
  return (
    <Stack alignItems="flex-end" spacing={0}>
      {ready ? (
        <Typography sx={{ fontSize: 12.5, fontWeight: 800, color: "#047857", lineHeight: 1.25 }}>
          {fmt(ready)}
          <Box component="span" sx={{ display: "block", fontSize: 10, fontWeight: 700, color: MUTED }}>
            Ready now
          </Box>
        </Typography>
      ) : null}
      {coming ? (
        <Typography sx={{ fontSize: 12.5, fontWeight: 800, color: INK, lineHeight: 1.25 }}>
          {fmt(coming)}
          <Box component="span" sx={{ display: "block", fontSize: 10, fontWeight: 700, color: MUTED }}>
            Coming
          </Box>
        </Typography>
      ) : null}
    </Stack>
  )
}

function Position({ value }) {
  const n = Number(value) || 0
  if (!n) return <Typography sx={{ color: FAINT, fontWeight: 800, fontSize: 13 }}>0</Typography>
  const short = n < 0
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        px: 1,
        py: 0.3,
        borderRadius: 999,
        bgcolor: short ? "#ffe4e6" : "#dbeafe",
        color: short ? "#be123c" : "#1d4ed8",
        fontWeight: 800,
        fontSize: 12,
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
      }}
    >
      {short ? "Short" : "Excess"} {fmt(Math.abs(n))}
    </Box>
  )
}

const metricCell = {
  borderBottom: `1px solid ${LINE}`,
  borderRight: `1px solid ${LINE}`,
  px: 1.25,
  py: 1,
  verticalAlign: "middle",
  textAlign: "right",
}

export default function DispatchSchedule() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [data, setData] = useState(null)
  const [cropKey, setCropKey] = useState("banana")
  const [open, setOpen] = useState(() => new Set())
  const [detail, setDetail] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await NetworkManager(API.sowing.GET_DISPATCH_SCHEDULE).request()
      if (res?.data?.success) setData(res.data)
      else setError(res?.data?.message || "Could not load the dispatch schedule")
    } catch (err) {
      if (err?.code === "ERR_CANCELED" || err?.name === "CanceledError") return
      setError(err?.response?.data?.message || err?.message || "Could not load the dispatch schedule")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const crop = useMemo(() => (data?.crops || []).find((row) => row.key === cropKey) || null, [data, cropKey])

  useEffect(() => {
    const current = crop?.periods?.find((period) => period.current)
    setOpen(current ? new Set([current.key]) : new Set())
  }, [crop])

  const totals = useMemo(() => (crop ? varietyTotals(crop) : {}), [crop])
  const updatedAt = data?.generatedAt
    ? new Date(data.generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })
    : ""

  const toggle = (key) => {
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const openOrders = async (variety, range, includeOverdue) => {
    setDetail({ title: `${variety.subtypeName} · ${range.label}`, loading: true, error: "", orders: [] })
    try {
      const res = await NetworkManager(API.sowing.GET_DISPATCH_SLOT).request(
        {},
        {
          plantId: variety.plantId,
          subtypeId: variety.subtypeId,
          from: range.from,
          to: range.to,
          ...(includeOverdue ? { includeOverdue: "1" } : {}),
        }
      )
      const body = res?.data
      if (!body?.success && !Array.isArray(body?.orders)) {
        setDetail({
          title: `${variety.subtypeName} · ${range.label}`,
          loading: false,
          error: body?.message || "Could not load deliveries",
          orders: [],
        })
        return
      }
      setDetail({
        title: `${variety.subtypeName} · ${range.label}`,
        loading: false,
        error: "",
        orders: body.orders || [],
      })
    } catch (err) {
      setDetail({
        title: `${variety.subtypeName} · ${range.label}`,
        loading: false,
        error: err?.response?.data?.message || err?.message || "Could not load deliveries",
        orders: [],
      })
    }
  }

  return (
    <Box>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {CROPS.map((item) => {
            const row = (data?.crops || []).find((cropRow) => cropRow.key === item.key)
            const shorts = shortCount(row)
            const selected = cropKey === item.key
            return (
              <Button
                key={item.key}
                onClick={() => setCropKey(item.key)}
                sx={{
                  textTransform: "none",
                  fontWeight: 800,
                  borderRadius: 999,
                  px: 1.75,
                  color: selected ? "#fff" : INK,
                  bgcolor: selected ? INK : "#fff",
                  border: `1px solid ${selected ? INK : LINE}`,
                  "&:hover": { bgcolor: selected ? "#1e293b" : "#f8fafc" },
                }}
              >
                {item.label}
                {shorts ? (
                  <Box
                    component="span"
                    sx={{
                      ml: 1,
                      px: 0.75,
                      py: 0.1,
                      borderRadius: 999,
                      fontSize: 11,
                      bgcolor: selected ? "#fb7185" : "#ffe4e6",
                      color: selected ? "#fff" : "#be123c",
                    }}
                  >
                    {shorts} short
                  </Box>
                ) : null}
              </Button>
            )
          })}
        </Stack>
        <Stack direction="row" spacing={1} alignItems="center">
          {updatedAt ? (
            <Typography sx={{ fontSize: 12, color: MUTED, fontWeight: 700 }}>Updated {updatedAt}</Typography>
          ) : null}
          <IconButton onClick={load} disabled={loading} aria-label="Refresh schedule" sx={{ bgcolor: "#fff", border: `1px solid ${LINE}` }}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      <Box sx={{ bgcolor: "#fff", border: `1px solid ${LINE}`, borderRadius: 3, overflow: "hidden", boxShadow: "0 8px 24px rgba(15,23,42,0.04)" }}>
        <Stack spacing={0.4} sx={{ px: 2, py: 1.5, borderBottom: `1px solid ${LINE}`, bgcolor: "#f8fafc" }}>
          <Typography sx={{ fontWeight: 900, fontSize: 16, color: INK }}>Dispatch schedule</Typography>
          <Typography sx={{ fontSize: 12.5, color: MUTED, fontWeight: 600, maxWidth: 720 }}>
            Delivery is what still has to go out in that period. A sowing crop’s stock is the plants still expected from its sowings, after mortality. Other crops use lagwad. Excess is safe. Short is the danger.
          </Typography>
        </Stack>

        {error ? (
          <Alert severity="error" sx={{ m: 1.5 }}>
            {error}
          </Alert>
        ) : null}

        {loading && !data ? (
          <Box display="flex" justifyContent="center" py={6}>
            <CircularProgress size={28} />
          </Box>
        ) : !crop || !crop.varieties?.length ? (
          <Alert severity="info" sx={{ m: 1.5 }}>
            No deliveries or lagwad for {CROPS.find((item) => item.key === cropKey)?.label} in the next 6 months.
          </Alert>
        ) : (
          <TableContainer sx={{ overflowX: "auto" }}>
            <Table size="small" stickyHeader sx={{ minWidth: 280 + crop.varieties.length * 320 }}>
              <TableHead>
                <TableRow>
                  <TableCell
                    rowSpan={2}
                    sx={{
                      position: "sticky",
                      left: 0,
                      zIndex: 3,
                      bgcolor: "#f8fafc",
                      borderBottom: `1px solid ${LINE}`,
                      borderRight: `1px solid ${LINE}`,
                      fontWeight: 800,
                      color: MUTED,
                      minWidth: 168,
                    }}
                  >
                    Period
                  </TableCell>
                  {crop.varieties.map((variety, index) => (
                    <TableCell
                      key={variety.key}
                      colSpan={3}
                      align="center"
                      sx={{
                        bgcolor: TINTS[index % TINTS.length],
                        borderBottom: `1px solid ${LINE}`,
                        borderRight: `1px solid ${LINE}`,
                        fontWeight: 900,
                        color: INK,
                        fontSize: 13,
                      }}
                    >
                      {variety.subtypeName}
                    </TableCell>
                  ))}
                </TableRow>
                <TableRow>
                  {crop.varieties.map((variety) =>
                    ["Delivery", "Stock", "Position"].map((label) => (
                      <TableCell
                        key={`${variety.key}-${label}`}
                        align="right"
                        sx={{
                          bgcolor: "#fff",
                          borderBottom: `1px solid ${LINE}`,
                          borderRight: `1px solid ${LINE}`,
                          color: MUTED,
                          fontSize: 11,
                          fontWeight: 800,
                          letterSpacing: 0.3,
                          textTransform: "uppercase",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {label}
                      </TableCell>
                    ))
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {crop.periods.map((period) => {
                  const days = periodDays(period, crop.varieties)
                  const expanded = open.has(period.key) && days.length > 0
                  const danger = crop.varieties.some((variety) => (period.varieties?.[variety.key]?.position || 0) < 0)
                  const rowBg = danger ? "#fff7f7" : "#fff"
                  return (
                    <React.Fragment key={period.key}>
                      <TableRow
                        hover
                        onClick={() => days.length && toggle(period.key)}
                        sx={{ cursor: days.length ? "pointer" : "default" }}
                      >
                        <TableCell
                          sx={{
                            position: "sticky",
                            left: 0,
                            zIndex: 1,
                            bgcolor: rowBg,
                            borderBottom: `1px solid ${LINE}`,
                            borderRight: `1px solid ${LINE}`,
                            borderLeft: danger ? "3px solid #fb7185" : "3px solid transparent",
                            minWidth: 168,
                          }}
                        >
                          <Stack direction="row" alignItems="center" spacing={0.25}>
                            {days.length ? (
                              <IconButton
                                size="small"
                                aria-label={expanded ? `Hide days in ${period.label}` : `Show days in ${period.label}`}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  toggle(period.key)
                                }}
                                sx={{ p: 0.25 }}
                              >
                                {expanded ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
                              </IconButton>
                            ) : (
                              <Box sx={{ width: 26 }} />
                            )}
                            <Box>
                              <Typography sx={{ fontWeight: 800, fontSize: 13, color: INK }}>{period.label}</Typography>
                              {period.current ? (
                                <Typography sx={{ fontSize: 10.5, fontWeight: 800, color: "#b45309" }}>Now</Typography>
                              ) : null}
                            </Box>
                          </Stack>
                        </TableCell>
                        {crop.varieties.map((variety) => {
                          const cell = period.varieties?.[variety.key] || empty
                          return (
                            <React.Fragment key={variety.key}>
                              <TableCell sx={{ ...metricCell, bgcolor: rowBg }}>
                                <QtyButton
                                  value={cell.delivery}
                                  overdue={cell.overdue}
                                  onOpen={() => openOrders(variety, period, period.current)}
                                />
                              </TableCell>
                              <TableCell sx={{ ...metricCell, bgcolor: rowBg }}>
                                <StockLines cell={cell} />
                              </TableCell>
                              <TableCell sx={{ ...metricCell, bgcolor: rowBg }}>
                                <Position value={cell.position} />
                              </TableCell>
                            </React.Fragment>
                          )
                        })}
                      </TableRow>
                      {expanded
                        ? days.map((day) => (
                            <TableRow key={`${period.key}-${day.date}`} sx={{ bgcolor: "#f8fafc" }}>
                              <TableCell
                                sx={{
                                  position: "sticky",
                                  left: 0,
                                  zIndex: 1,
                                  bgcolor: "#f8fafc",
                                  borderBottom: `1px solid ${LINE}`,
                                  borderRight: `1px solid ${LINE}`,
                                  pl: 5.5,
                                  color: MUTED,
                                  fontWeight: 800,
                                  fontSize: 12.5,
                                }}
                              >
                                {day.label}
                              </TableCell>
                              {crop.varieties.map((variety) => {
                                const cell =
                                  (period.varieties?.[variety.key]?.days || []).find((row) => row.date === day.date) || empty
                                return (
                                  <React.Fragment key={`${variety.key}-${day.date}`}>
                                    <TableCell sx={{ ...metricCell, bgcolor: "#f8fafc", py: 0.75 }}>
                                      <QtyButton value={cell.delivery} onOpen={() => openOrders(variety, { ...day, from: day.date, to: day.date }, false)} />
                                    </TableCell>
                                    <TableCell sx={{ ...metricCell, bgcolor: "#f8fafc", py: 0.75 }}>
                                      <StockLines cell={cell} day />
                                    </TableCell>
                                    <TableCell sx={{ ...metricCell, bgcolor: "#f8fafc", py: 0.75 }}>
                                      <Position value={cell.position} />
                                    </TableCell>
                                  </React.Fragment>
                                )
                              })}
                            </TableRow>
                          ))
                        : null}
                    </React.Fragment>
                  )
                })}
                <TableRow>
                  <TableCell
                    sx={{
                      position: "sticky",
                      left: 0,
                      zIndex: 1,
                      bgcolor: "#f1f5f9",
                      borderRight: `1px solid ${LINE}`,
                      fontWeight: 900,
                      color: INK,
                    }}
                  >
                    Total
                  </TableCell>
                  {crop.varieties.map((variety) => {
                    const sum = totals[variety.key] || empty
                    return (
                      <React.Fragment key={variety.key}>
                        <TableCell sx={{ ...metricCell, bgcolor: "#f1f5f9", fontWeight: 900 }}>{fmt(sum.delivery)}</TableCell>
                        <TableCell sx={{ ...metricCell, bgcolor: "#f1f5f9" }}>
                          <StockLines cell={sum} />
                        </TableCell>
                        <TableCell sx={{ ...metricCell, bgcolor: "#f1f5f9" }}>
                          <Position value={sum.position} />
                        </TableCell>
                      </React.Fragment>
                    )
                  })}
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        )}

        <Stack direction="row" spacing={2} sx={{ px: 2, py: 1.25, borderTop: `1px solid ${LINE}` }}>
          <Stack direction="row" spacing={0.75} alignItems="center">
            <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#1d4ed8" }} />
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: MUTED }}>Excess — plants left after delivery</Typography>
          </Stack>
          <Stack direction="row" spacing={0.75} alignItems="center">
            <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#be123c" }} />
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: MUTED }}>Short — not enough plants</Typography>
          </Stack>
        </Stack>
      </Box>

      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 900, pb: 0.5 }}>{detail?.title}</DialogTitle>
        <DialogContent>
          {detail?.loading ? (
            <Box display="flex" justifyContent="center" py={3}>
              <CircularProgress size={24} />
            </Box>
          ) : null}
          {detail?.error ? (
            <Alert severity="error" sx={{ my: 1 }}>
              {detail.error}
            </Alert>
          ) : null}
          {!detail?.loading && !detail?.error && !detail?.orders?.length ? (
            <Typography sx={{ py: 2, color: MUTED, fontWeight: 600 }}>No deliveries in this range.</Typography>
          ) : null}
          <Stack spacing={1} sx={{ py: 1 }}>
            {(detail?.orders || []).map((order) => (
              <Stack key={`${order.orderId}-${order.deliveryDate}`} direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 800, fontSize: 14 }} noWrap>
                    {order.farmerName || "Farmer"}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: MUTED, fontWeight: 600 }}>
                    {slotRangeLabel(order.deliveryDate, order.deliveryDate) || order.deliveryDate}
                    {order.pastDue ? " · overdue" : ""}
                  </Typography>
                </Box>
                <Typography sx={{ fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{fmt(order.plants)}</Typography>
              </Stack>
            ))}
          </Stack>
        </DialogContent>
      </Dialog>
    </Box>
  )
}
