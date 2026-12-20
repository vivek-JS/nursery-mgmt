import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material"
import ChevronRightIcon from "@mui/icons-material/ChevronRight"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import RefreshIcon from "@mui/icons-material/Refresh"
import UnfoldLessIcon from "@mui/icons-material/UnfoldLess"
import UnfoldMoreIcon from "@mui/icons-material/UnfoldMore"
import { NetworkManager, API } from "network/core"
import { fmt } from "../capacitySheetUtils"

const CROPS = [
  { key: "banana", label: "Banana" },
  { key: "papaya", label: "Papaya" },
  { key: "watermelon", label: "Watermelon" },
]
const DAY_CHIPS = [10, 15, 20]
const TINTS = ["#ecfdf5", "#eff6ff", "#fefce8", "#f5f3ff", "#fff7ed", "#f0fdfa"]
const INK = "#0f172a"
const MUTED = "#64748b"
const LINE = "#cbd5e1"
const GRID = "#94a3b8"
const FAINT = "#cbd5e1"
const HEAD = "#f1f5f9"

const empty = {
  delivery: 0,
  willBeReady: 0,
  alreadyReady: 0,
  overdue: 0,
  position: 0,
  days: [],
  overdueDays: [],
  readyStock: [],
}

function shortCount(crop) {
  if (!crop?.periods?.length) return 0
  return crop.periods.filter((period) =>
    crop.varieties.some((variety) => (period.varieties?.[variety.key]?.position || 0) < 0)
  ).length
}

function varietyTotals(crop, varieties) {
  const totals = {}
  for (const variety of varieties) {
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

function periodDays(period, varieties) {
  const seen = new Map()
  for (const variety of varieties) {
    const cell = period.varieties?.[variety.key] || empty
    for (const day of cell.overdueDays || []) {
      if (!seen.has(`overdue-${day.date}`)) seen.set(`overdue-${day.date}`, { ...day, kind: "overdue" })
    }
    if ((cell.readyStock || []).length && !seen.has("ready")) {
      seen.set("ready", { date: "ready", label: "Ready now", kind: "ready" })
    }
    for (const day of cell.days || []) {
      if (!seen.has(day.date)) seen.set(day.date, { ...day, kind: "day" })
    }
  }
  const overdue = [...seen.values()].filter((day) => day.kind === "overdue").sort((a, b) => a.date.localeCompare(b.date))
  const ready = seen.get("ready")
  const days = [...seen.values()].filter((day) => day.kind === "day").sort((a, b) => a.date.localeCompare(b.date))
  return [...overdue, ...(ready ? [ready] : []), ...days]
}

function dayCell(period, varietyKey, day) {
  const cell = period.varieties?.[varietyKey] || empty
  if (day.kind === "ready") {
    return {
      ...empty,
      alreadyReady: cell.alreadyReady || 0,
      position: cell.alreadyReady || 0,
      stock: cell.readyStock || [],
    }
  }
  if (day.kind === "overdue") {
    return (cell.overdueDays || []).find((row) => row.date === day.date) || empty
  }
  return (cell.days || []).find((row) => row.date === day.date) || empty
}

function Qty({ value, overdue, onOpen }) {
  if (!value) return <Typography sx={{ color: FAINT, fontWeight: 800, fontSize: 12.5 }}>0</Typography>
  return (
    <Stack alignItems="flex-end" spacing={0}>
      <Button
        onClick={(event) => {
          event.stopPropagation()
          onOpen?.()
        }}
        sx={{
          minWidth: 0,
          p: 0,
          fontWeight: 800,
          fontSize: 12.5,
          color: INK,
          fontVariantNumeric: "tabular-nums",
          "&:hover": { bgcolor: "transparent", color: "#1d4ed8" },
        }}
      >
        {fmt(value)}
      </Button>
      {overdue > 0 ? (
        <Typography sx={{ fontSize: 10, fontWeight: 700, color: "#b45309" }}>incl. {fmt(overdue)} overdue</Typography>
      ) : null}
    </Stack>
  )
}

function StockLines({ cell, day }) {
  const ready = day ? cell.alreadyReady || 0 : cell.alreadyReady || 0
  const coming = cell.willBeReady || 0
  if (!ready && !coming) return <Typography sx={{ color: FAINT, fontWeight: 800, fontSize: 12.5 }}>0</Typography>
  return (
    <Stack alignItems="flex-end" spacing={0}>
      {ready ? (
        <Typography sx={{ fontSize: 12, fontWeight: 800, color: "#047857", lineHeight: 1.2 }}>
          {fmt(ready)}
          <Box component="span" sx={{ display: "block", fontSize: 10, fontWeight: 700, color: MUTED }}>
            Ready now
          </Box>
        </Typography>
      ) : null}
      {coming ? (
        <Typography sx={{ fontSize: 12, fontWeight: 800, color: INK, lineHeight: 1.2 }}>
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
  if (!n) return <Typography sx={{ color: FAINT, fontWeight: 800, fontSize: 12.5 }}>0</Typography>
  const short = n < 0
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        px: 0.85,
        py: 0.2,
        borderRadius: 0.75,
        bgcolor: short ? "#ffe4e6" : "#dbeafe",
        color: short ? "#be123c" : "#1d4ed8",
        fontWeight: 800,
        fontSize: 11.5,
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
      }}
    >
      {short ? "Short" : "Excess"} {fmt(Math.abs(n))}
    </Box>
  )
}

function DetailBlock({ varieties, period, day }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: `repeat(${Math.min(varieties.length, 2)}, minmax(0, 1fr))` }, gap: 1.25 }}>
      {varieties.map((variety, index) => {
        const cell = dayCell(period, variety.key, day)
        const orders = cell.orders || []
        const stock = cell.stock || []
        const stockLabel = variety.sowingAllowed ? "Sowing entries" : "Lagwad"
        return (
          <Box
            key={variety.key}
            sx={{
              border: `1px solid ${LINE}`,
              borderLeft: `4px solid ${GRID}`,
              bgcolor: "#fff",
              overflow: "hidden",
            }}
          >
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 1.25, py: 0.75, bgcolor: TINTS[index % TINTS.length], borderBottom: `1px solid ${LINE}` }}>
              <Typography sx={{ fontWeight: 900, fontSize: 13, color: INK }}>{variety.subtypeName}</Typography>
              <Typography sx={{ fontSize: 11, fontWeight: 800, color: MUTED }}>
                {orders.length} {orders.length === 1 ? "order" : "orders"} · {stock.length} {stock.length === 1 ? stockLabel.toLowerCase().replace(/s$/, "") : stockLabel.toLowerCase()}
              </Typography>
            </Stack>
            <Box sx={{ px: 1.25, py: 1 }}>
              <Typography sx={{ fontSize: 11, fontWeight: 900, color: MUTED, letterSpacing: 0.4, textTransform: "uppercase", mb: 0.5 }}>
                Delivery orders
              </Typography>
              {orders.length ? (
                <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", mb: 1.25 }}>
                  <Box component="thead">
                    <Box component="tr">
                      {["Farmer", "Village", "Taluka", "District", "Plants"].map((label) => (
                        <Box
                          component="th"
                          key={label}
                          sx={{
                            textAlign: label === "Plants" ? "right" : "left",
                            fontSize: 10.5,
                            fontWeight: 800,
                            color: MUTED,
                            borderBottom: `1px solid ${LINE}`,
                            py: 0.4,
                            pr: 1,
                          }}
                        >
                          {label}
                        </Box>
                      ))}
                    </Box>
                  </Box>
                  <Box component="tbody">
                    {orders.map((order) => (
                      <Box component="tr" key={`${order.orderId}-${order.deliveryDate}-${order.farmerName}`}>
                        <Box component="td" sx={{ py: 0.45, pr: 1, fontSize: 12.5, fontWeight: 800, color: INK, borderBottom: `1px solid ${HEAD}` }}>
                          {order.farmerName || "Farmer"}
                          {order.pastDue ? (
                            <Box component="span" sx={{ ml: 0.75, color: "#b45309", fontSize: 10.5, fontWeight: 800 }}>
                              overdue
                            </Box>
                          ) : null}
                        </Box>
                        <Box component="td" sx={{ py: 0.45, pr: 1, fontSize: 12, fontWeight: 700, color: INK, borderBottom: `1px solid ${HEAD}` }}>
                          {order.village || "—"}
                        </Box>
                        <Box component="td" sx={{ py: 0.45, pr: 1, fontSize: 12, fontWeight: 700, color: INK, borderBottom: `1px solid ${HEAD}` }}>
                          {order.taluka || "—"}
                        </Box>
                        <Box component="td" sx={{ py: 0.45, pr: 1, fontSize: 12, fontWeight: 700, color: INK, borderBottom: `1px solid ${HEAD}` }}>
                          {order.district || "—"}
                        </Box>
                        <Box component="td" sx={{ py: 0.45, textAlign: "right", fontSize: 12.5, fontWeight: 900, fontVariantNumeric: "tabular-nums", borderBottom: `1px solid ${HEAD}` }}>
                          {fmt(order.plants)}
                        </Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              ) : (
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: MUTED, mb: 1.25 }}>No deliveries on this day.</Typography>
              )}

              <Typography sx={{ fontSize: 11, fontWeight: 900, color: MUTED, letterSpacing: 0.4, textTransform: "uppercase", mb: 0.5 }}>
                {stockLabel}
              </Typography>
              {stock.length ? (
                <Stack spacing={0.5}>
                  {stock.map((entry, entryIndex) => (
                    <Stack
                      key={`${entry.title}-${entry.readyDate}-${entryIndex}`}
                      direction="row"
                      justifyContent="space-between"
                      spacing={1}
                      sx={{ py: 0.35, borderBottom: `1px solid ${HEAD}` }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: 12.5, fontWeight: 800, color: INK }}>{entry.title || stockLabel}</Typography>
                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: MUTED }}>
                          {[entry.subtitle, entry.shed && entry.shed !== entry.subtitle ? entry.shed : "", entry.readyDate ? `Ready ${entry.readyDate}` : ""].filter(Boolean).join(" · ")}
                        </Typography>
                      </Box>
                      <Typography sx={{ fontSize: 12.5, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{fmt(entry.plants)}</Typography>
                    </Stack>
                  ))}
                </Stack>
              ) : (
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: MUTED }}>
                  {variety.sowingAllowed ? "No sowing entries on this day." : "No lagwad on this day."}
                </Typography>
              )}
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

const metricCell = {
  borderBottom: `1px solid ${LINE}`,
  borderRight: `1px solid ${LINE}`,
  px: 1,
  py: 0.7,
  verticalAlign: "middle",
  textAlign: "right",
}

function varietyEdge(isLastMetric) {
  return isLastMetric ? { borderRight: `3px solid ${INK}` } : null
}

export default function DispatchSchedule() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [data, setData] = useState(null)
  const [cropKey, setCropKey] = useState("banana")
  const [windowDays, setWindowDays] = useState(10)
  const [customDays, setCustomDays] = useState("10")
  const [customMode, setCustomMode] = useState(false)
  const [hiddenVarieties, setHiddenVarieties] = useState(() => new Set())
  const [open, setOpen] = useState(() => new Set())
  const [openDays, setOpenDays] = useState(() => new Set())

  const load = useCallback(async (days = windowDays, bust = false) => {
    setLoading(true)
    setError("")
    try {
      const res = await NetworkManager(API.sowing.GET_DISPATCH_SCHEDULE).request(
        {},
        { windowDays: days, ...(bust ? { _t: Date.now() } : {}) }
      )
      if (res?.data?.success) setData(res.data)
      else setError(res?.data?.message || "Could not load the dispatch schedule")
    } catch (err) {
      if (err?.code === "ERR_CANCELED" || err?.name === "CanceledError") return
      setError(err?.response?.data?.message || err?.message || "Could not load the dispatch schedule")
    } finally {
      setLoading(false)
    }
  }, [windowDays])

  useEffect(() => {
    load(windowDays)
  }, [load, windowDays])

  const crop = useMemo(() => (data?.crops || []).find((row) => row.key === cropKey) || null, [data, cropKey])
  const varieties = useMemo(
    () => (crop?.varieties || []).filter((variety) => !hiddenVarieties.has(variety.key)),
    [crop, hiddenVarieties]
  )

  useEffect(() => {
    setHiddenVarieties(new Set())
  }, [cropKey])

  useEffect(() => {
    const current = crop?.periods?.find((period) => period.current)
    setOpen(current ? new Set([current.key]) : new Set())
    setOpenDays(new Set())
  }, [crop, windowDays])

  const totals = useMemo(() => (crop ? varietyTotals(crop, varieties) : {}), [crop, varieties])
  const updatedAt = data?.generatedAt
    ? new Date(data.generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })
    : ""

  const applyDays = (days) => {
    const next = Math.min(30, Math.max(1, Math.floor(Number(days) || 0)))
    if (!next) return
    setCustomDays(String(next))
    setCustomMode(!DAY_CHIPS.includes(next))
    setWindowDays(next)
  }

  const toggle = (key) => {
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const toggleDay = (key) => {
    setOpenDays((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const allOpen = Boolean(crop?.periods?.length) && crop.periods.every((period) => open.has(period.key))

  const toggleAll = () => {
    if (!crop?.periods?.length) return
    if (allOpen) {
      setOpen(new Set())
      setOpenDays(new Set())
      return
    }
    setOpen(new Set(crop.periods.map((period) => period.key)))
  }

  const toggleVariety = (key) => {
    setHiddenVarieties((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <Box>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} justifyContent="space-between" sx={{ mb: 1.25 }}>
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
          <IconButton onClick={() => load(windowDays, true)} disabled={loading} aria-label="Refresh schedule" sx={{ bgcolor: "#fff", border: `1px solid ${LINE}` }}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      <Box sx={{ bgcolor: "#fff", border: `1px solid ${GRID}`, overflow: "hidden", boxShadow: "0 8px 24px rgba(15,23,42,0.04)" }}>
        <Stack spacing={1} sx={{ px: 1.5, py: 1.25, borderBottom: `1px solid ${GRID}`, bgcolor: HEAD }}>
          <Stack direction={{ xs: "column", lg: "row" }} spacing={1} justifyContent="space-between" alignItems={{ lg: "center" }}>
            <Box>
              <Typography sx={{ fontWeight: 900, fontSize: 16, color: INK }}>Dispatch schedule</Typography>
              <Typography sx={{ fontSize: 12.5, color: MUTED, fontWeight: 600, maxWidth: 760 }}>
                Delivery is what still has to go out in that period. A sowing crop’s stock is the plants still expected from its sowings, after mortality. Other crops use lagwad. Open a period to see days, orders, and stock.
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography sx={{ fontSize: 11, fontWeight: 900, color: MUTED, letterSpacing: 0.4, textTransform: "uppercase" }}>Days</Typography>
              {DAY_CHIPS.map((days) => {
                const selected = !customMode && windowDays === days
                return (
                  <Chip
                    key={days}
                    label={days}
                    onClick={() => applyDays(days)}
                    sx={{
                      fontWeight: 800,
                      height: 28,
                      bgcolor: selected ? INK : "#fff",
                      color: selected ? "#fff" : INK,
                      border: `1px solid ${selected ? INK : LINE}`,
                    }}
                  />
                )
              })}
              <TextField
                size="small"
                value={customDays}
                onChange={(event) => setCustomDays(event.target.value.replace(/[^\d]/g, "").slice(0, 2))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") applyDays(customDays)
                }}
                onBlur={() => customDays && applyDays(customDays)}
                inputProps={{ "aria-label": "Custom interval days", inputMode: "numeric" }}
                placeholder="Days"
                sx={{
                  width: 78,
                  bgcolor: "#fff",
                  "& .MuiInputBase-input": { fontSize: 13, fontWeight: 800, py: 0.55, textAlign: "center" },
                }}
              />
              <Button
                size="small"
                variant="outlined"
                startIcon={allOpen ? <UnfoldLessIcon /> : <UnfoldMoreIcon />}
                onClick={toggleAll}
                disabled={!crop?.periods?.length}
                sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#fff", borderColor: LINE, color: INK }}
              >
                {allOpen ? "Collapse" : "Expand"}
              </Button>
            </Stack>
          </Stack>

          {crop?.varieties?.length ? (
            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography sx={{ fontSize: 11, fontWeight: 900, color: MUTED, letterSpacing: 0.4, textTransform: "uppercase" }}>Variety</Typography>
              <Chip
                label="All"
                onClick={() => setHiddenVarieties(new Set())}
                sx={{
                  fontWeight: 800,
                  height: 28,
                  bgcolor: hiddenVarieties.size === 0 ? INK : "#fff",
                  color: hiddenVarieties.size === 0 ? "#fff" : INK,
                  border: `1px solid ${hiddenVarieties.size === 0 ? INK : LINE}`,
                }}
              />
              {crop.varieties.map((variety, index) => {
                const selected = !hiddenVarieties.has(variety.key)
                return (
                  <Chip
                    key={variety.key}
                    label={variety.subtypeName}
                    onClick={() => toggleVariety(variety.key)}
                    onDelete={selected ? () => toggleVariety(variety.key) : undefined}
                    sx={{
                      fontWeight: 800,
                      height: 28,
                      bgcolor: selected ? TINTS[index % TINTS.length] : "#fff",
                      color: selected ? INK : MUTED,
                      border: `1px solid ${selected ? GRID : LINE}`,
                      opacity: selected ? 1 : 0.7,
                    }}
                  />
                )
              })}
            </Stack>
          ) : null}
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
        ) : !varieties.length ? (
          <Alert severity="info" sx={{ m: 1.5 }}>
            Select at least one variety to see the sheet.
          </Alert>
        ) : (
          <TableContainer sx={{ overflowX: "auto", maxHeight: "72vh" }}>
            <Table size="small" stickyHeader sx={{ minWidth: 220 + varieties.length * 300, borderCollapse: "separate", borderSpacing: 0 }}>
              <TableHead>
                <TableRow>
                  <TableCell
                    rowSpan={2}
                    sx={{
                      position: "sticky",
                      left: 0,
                      zIndex: 4,
                      bgcolor: HEAD,
                      borderBottom: `1px solid ${GRID}`,
                      borderRight: `3px solid ${INK}`,
                      fontWeight: 900,
                      color: INK,
                      minWidth: 168,
                    }}
                  >
                    Period
                  </TableCell>
                  {varieties.map((variety, index) => (
                    <TableCell
                      key={variety.key}
                      colSpan={3}
                      align="center"
                      sx={{
                        bgcolor: TINTS[index % TINTS.length],
                        borderBottom: `1px solid ${GRID}`,
                        borderRight: `3px solid ${INK}`,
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
                  {varieties.map((variety) =>
                    ["Delivery", "Stock", "Position"].map((label, metricIndex) => (
                      <TableCell
                        key={`${variety.key}-${label}`}
                        align="right"
                        sx={{
                          bgcolor: "#fff",
                          borderBottom: `1px solid ${GRID}`,
                          borderRight: metricIndex === 2 ? `3px solid ${INK}` : `1px solid ${LINE}`,
                          color: MUTED,
                          fontSize: 10.5,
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
                  const days = periodDays(period, varieties)
                  const expanded = open.has(period.key)
                  const danger = varieties.some((variety) => (period.varieties?.[variety.key]?.position || 0) < 0)
                  const rowBg = danger ? "#fff7f7" : "#fff"
                  return (
                    <React.Fragment key={period.key}>
                      <TableRow hover onClick={() => toggle(period.key)} sx={{ cursor: "pointer" }}>
                        <TableCell
                          sx={{
                            position: "sticky",
                            left: 0,
                            zIndex: 1,
                            bgcolor: rowBg,
                            borderBottom: `1px solid ${LINE}`,
                            borderRight: `3px solid ${INK}`,
                            borderLeft: danger ? "3px solid #fb7185" : "3px solid transparent",
                            minWidth: 168,
                          }}
                        >
                          <Stack direction="row" alignItems="center" spacing={0.25}>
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
                            <Box>
                              <Typography sx={{ fontWeight: 800, fontSize: 13, color: INK }}>{period.label}</Typography>
                              {period.current ? (
                                <Typography sx={{ fontSize: 10.5, fontWeight: 800, color: "#b45309" }}>Now · {windowDays} days</Typography>
                              ) : (
                                <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: MUTED }}>{windowDays} days</Typography>
                              )}
                            </Box>
                          </Stack>
                        </TableCell>
                        {varieties.map((variety) => {
                          const cell = period.varieties?.[variety.key] || empty
                          return (
                            <React.Fragment key={variety.key}>
                              <TableCell sx={{ ...metricCell, bgcolor: rowBg }}>
                                <Qty
                                  value={cell.delivery}
                                  overdue={cell.overdue}
                                  onOpen={() => setOpen((prev) => new Set(prev).add(period.key))}
                                />
                              </TableCell>
                              <TableCell sx={{ ...metricCell, bgcolor: rowBg }}>
                                <StockLines cell={cell} />
                              </TableCell>
                              <TableCell sx={{ ...metricCell, ...varietyEdge(true), bgcolor: rowBg }}>
                                <Position value={cell.position} />
                              </TableCell>
                            </React.Fragment>
                          )
                        })}
                      </TableRow>
                      {expanded
                        ? days.map((day) => {
                            const dayKey = `${period.key}|${day.kind}|${day.date}`
                            const dayOpen = openDays.has(dayKey)
                            const dayBg = day.kind === "overdue" ? "#fff7ed" : day.kind === "ready" ? "#ecfdf5" : "#f8fafc"
                            return (
                              <React.Fragment key={dayKey}>
                                <TableRow hover onClick={() => toggleDay(dayKey)} sx={{ cursor: "pointer", bgcolor: dayBg }}>
                                  <TableCell
                                    sx={{
                                      position: "sticky",
                                      left: 0,
                                      zIndex: 1,
                                      bgcolor: dayBg,
                                      borderBottom: `1px solid ${LINE}`,
                                      borderRight: `3px solid ${INK}`,
                                      pl: 2,
                                      color: MUTED,
                                      fontWeight: 800,
                                      fontSize: 12.5,
                                    }}
                                  >
                                    <Stack direction="row" alignItems="center" spacing={0.25}>
                                      {dayOpen ? <ExpandMoreIcon sx={{ fontSize: 16 }} /> : <ChevronRightIcon sx={{ fontSize: 16 }} />}
                                      <Box>
                                        <Typography sx={{ fontWeight: 800, fontSize: 12.5, color: INK }}>{day.label}</Typography>
                                        {day.kind === "overdue" ? (
                                          <Typography sx={{ fontSize: 10, fontWeight: 800, color: "#b45309" }}>Overdue</Typography>
                                        ) : null}
                                      </Box>
                                    </Stack>
                                  </TableCell>
                                  {varieties.map((variety) => {
                                    const cell = dayCell(period, variety.key, day)
                                    return (
                                      <React.Fragment key={`${variety.key}-${day.date}`}>
                                        <TableCell sx={{ ...metricCell, bgcolor: dayBg, py: 0.55 }}>
                                          <Qty value={cell.delivery} onOpen={() => setOpenDays((prev) => new Set(prev).add(dayKey))} />
                                        </TableCell>
                                        <TableCell sx={{ ...metricCell, bgcolor: dayBg, py: 0.55 }}>
                                          <StockLines cell={cell} day={day.kind !== "ready"} />
                                        </TableCell>
                                        <TableCell sx={{ ...metricCell, ...varietyEdge(true), bgcolor: dayBg, py: 0.55 }}>
                                          <Position value={cell.position} />
                                        </TableCell>
                                      </React.Fragment>
                                    )
                                  })}
                                </TableRow>
                                {dayOpen ? (
                                  <TableRow>
                                    <TableCell
                                      colSpan={1 + varieties.length * 3}
                                      sx={{ bgcolor: "#f8fafc", borderBottom: `1px solid ${GRID}`, p: 1.25 }}
                                    >
                                      <DetailBlock varieties={varieties} period={period} day={day} />
                                    </TableCell>
                                  </TableRow>
                                ) : null}
                              </React.Fragment>
                            )
                          })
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
                      bgcolor: "#e2e8f0",
                      borderRight: `3px solid ${INK}`,
                      borderTop: `2px solid ${INK}`,
                      fontWeight: 900,
                      color: INK,
                    }}
                  >
                    Total
                  </TableCell>
                  {varieties.map((variety) => {
                    const sum = totals[variety.key] || empty
                    return (
                      <React.Fragment key={variety.key}>
                        <TableCell sx={{ ...metricCell, bgcolor: "#e2e8f0", borderTop: `2px solid ${INK}`, fontWeight: 900 }}>{fmt(sum.delivery)}</TableCell>
                        <TableCell sx={{ ...metricCell, bgcolor: "#e2e8f0", borderTop: `2px solid ${INK}` }}>
                          <StockLines cell={sum} />
                        </TableCell>
                        <TableCell sx={{ ...metricCell, ...varietyEdge(true), bgcolor: "#e2e8f0", borderTop: `2px solid ${INK}` }}>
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

        <Stack direction="row" spacing={2} sx={{ px: 2, py: 1.1, borderTop: `1px solid ${GRID}` }}>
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
    </Box>
  )
}
