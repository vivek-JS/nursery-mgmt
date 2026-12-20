import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Drawer,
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
import CloseIcon from "@mui/icons-material/Close"
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined"
import RefreshIcon from "@mui/icons-material/Refresh"
import { NetworkManager, API } from "network/core"
import { downloadSheetsXlsx } from "utils/exportExcel"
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
const FAINT = "#94a3b8"
const HEAD = "#f1f5f9"
const PERIOD_W = 156
const METRIC_W = 92
const POSITION_W = 118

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

function stockOf(cell) {
  return (cell?.alreadyReady || 0) + (cell?.willBeReady || 0)
}

function varietyTotals(crop, varieties) {
  const totals = {}
  for (const variety of varieties) {
    const sum = { delivery: 0, willBeReady: 0, alreadyReady: 0, position: 0, days: [], overdueDays: [], readyStock: [] }
    for (const period of crop.periods || []) {
      const cell = period.varieties?.[variety.key]
      if (!cell) continue
      sum.delivery += cell.delivery || 0
      sum.willBeReady += cell.willBeReady || 0
      sum.alreadyReady += cell.alreadyReady || 0
      sum.position += cell.position || 0
      sum.overdueDays.push(...(cell.overdueDays || []))
      sum.readyStock.push(...(cell.readyStock || []))
      sum.days.push(...(cell.days || []).filter((day) => day.delivery || day.willBeReady || (day.orders || []).length || (day.stock || []).length))
    }
    totals[variety.key] = sum
  }
  return totals
}

function collectOrders(cell) {
  const orders = []
  for (const day of cell?.overdueDays || []) {
    for (const order of day.orders || []) orders.push({ ...order, pastDue: true, dayLabel: day.label })
  }
  for (const day of cell?.days || []) {
    for (const order of day.orders || []) orders.push({ ...order, dayLabel: day.label })
  }
  return orders
}

function collectStock(cell) {
  const stock = [...(cell?.readyStock || [])]
  for (const day of cell?.days || []) stock.push(...(day.stock || []))
  return stock
}

function shortDay(ymd) {
  const text = String(ymd || "")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const [, month, day] = text.split("-").map(Number)
  return `${day} ${months[month - 1]}`
}

function coverColor(cover) {
  if (cover === "Covered") return "#047857"
  if (cover === "Not covered") return "#be123c"
  return MUTED
}

function scheduleExportSheets(data) {
  const scheduleRows = []
  const orderRows = []
  for (const crop of data?.crops || []) {
    for (const variety of crop.varieties || []) {
      for (const period of crop.periods || []) {
        const cell = period.varieties?.[variety.key] || empty
        scheduleRows.push([
          crop.label,
          variety.subtypeName,
          period.label,
          cell.delivery || 0,
          stockOf(cell),
          cell.position || 0,
        ])
        for (const order of collectOrders(cell)) {
          orderRows.push([
            crop.label,
            variety.subtypeName,
            period.label,
            order.dayLabel || "",
            order.orderId || "",
            order.farmerName || "",
            order.village || "",
            order.taluka || "",
            order.district || "",
            order.plants || 0,
            order.cover || "Not covered",
          ])
        }
      }
    }
  }
  const weekendRows = (data?.weekendDispatched?.orders || []).map((order) => [
    order.dayLabel || "",
    order.day || "",
    order.crop ? order.crop.charAt(0).toUpperCase() + order.crop.slice(1) : order.plantName || "",
    order.subtypeName || "",
    order.orderId || "",
    order.farmerName || "",
    order.village || "",
    order.taluka || "",
    order.district || "",
    order.plants || 0,
    order.cover || "Not covered",
  ])
  return [
    {
      title: "Schedule",
      headers: ["Crop", "Variety", "Period", "Delivery", "Stock", "Position"],
      rows: scheduleRows,
    },
    {
      title: "Delivery orders",
      headers: ["Crop", "Variety", "Period", "Day", "Order", "Farmer", "Village", "Taluka", "District", "Plants", "Cover"],
      rows: orderRows,
    },
    {
      title: "Friday Saturday dispatched",
      headers: ["Day", "Date", "Crop", "Variety", "Order", "Farmer", "Village", "Taluka", "District", "Plants", "Cover"],
      rows: weekendRows,
    },
  ]
}

function Count({ value, onOpen }) {
  const n = Number(value) || 0
  return (
    <Button
      onClick={(event) => {
        event.stopPropagation()
        onOpen?.()
      }}
      sx={{
        minWidth: 0,
        p: 0,
        fontWeight: 900,
        fontSize: 14,
        color: n ? INK : FAINT,
        fontVariantNumeric: "tabular-nums",
        lineHeight: 1.2,
        "&:hover": { bgcolor: "transparent", color: "#1d4ed8" },
      }}
    >
      {fmt(n)}
    </Button>
  )
}

function positionColor(value) {
  const n = Number(value) || 0
  if (!n) return FAINT
  return n < 0 ? "#be123c" : "#047857"
}

function Position({ value, onOpen }) {
  const n = Number(value) || 0
  return (
    <Button
      onClick={(event) => {
        event.stopPropagation()
        onOpen?.()
      }}
      sx={{
        minWidth: 0,
        p: 0,
        fontWeight: 900,
        fontSize: 14,
        color: positionColor(n),
        fontVariantNumeric: "tabular-nums",
        lineHeight: 1.2,
        "&:hover": { bgcolor: "transparent", color: positionColor(n) },
      }}
    >
      {fmt(Math.abs(n))}
    </Button>
  )
}

function DetailDrawer({ detail, onClose }) {
  const open = Boolean(detail)
  const variety = detail?.variety
  const cell = detail?.cell || empty
  const orders = collectOrders(cell)
  const stock = collectStock(cell)
  const stockLabel = variety?.sowingAllowed ? "Sowing entries" : "Lagwad"
  const days = [
    ...(cell.overdueDays || []).map((day) => ({ ...day, kind: "overdue" })),
    ...(cell.days || []).filter((day) => day.delivery || day.willBeReady || (day.orders || []).length || (day.stock || []).length),
  ]

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{ sx: { width: { xs: "100%", sm: 460 }, maxWidth: "100%" } }}
    >
      {detail ? (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ px: 2, py: 1.5, borderBottom: `1px solid ${LINE}`, bgcolor: HEAD }}>
            <Box sx={{ minWidth: 0, pr: 1 }}>
              <Typography sx={{ fontWeight: 900, fontSize: 16, color: INK }}>{variety?.subtypeName}</Typography>
              <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: MUTED }}>{detail.title}</Typography>
            </Box>
            <IconButton onClick={onClose} aria-label="Close details" size="small">
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>

          <Stack direction="row" spacing={1} sx={{ px: 2, py: 1.25, borderBottom: `1px solid ${LINE}` }}>
            {[
              ["Delivery", fmt(cell.delivery || 0), INK],
              ["Stock", fmt(stockOf(cell)), INK],
              ["Position", fmt(Math.abs(cell.position || 0)), positionColor(cell.position)],
            ].map(([label, value, color]) => (
              <Box key={label} sx={{ flex: 1, bgcolor: "#f8fafc", border: `1px solid ${LINE}`, px: 1, py: 0.75 }}>
                <Typography sx={{ fontSize: 10.5, fontWeight: 800, color: MUTED, textTransform: "uppercase" }}>{label}</Typography>
                <Typography sx={{ fontSize: 15, fontWeight: 900, color, fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
              </Box>
            ))}
          </Stack>

          <Box sx={{ flex: 1, overflow: "auto", px: 2, py: 1.5 }}>
            {days.length ? (
              <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: 11, fontWeight: 900, color: MUTED, letterSpacing: 0.4, textTransform: "uppercase", mb: 0.75 }}>
                  Days
                </Typography>
                <Box component="table" sx={{ width: "100%", borderCollapse: "collapse" }}>
                  <Box component="thead">
                    <Box component="tr">
                      {["Day", "Delivery", "Stock"].map((label) => (
                        <Box
                          component="th"
                          key={label}
                          sx={{
                            textAlign: label === "Day" ? "left" : "right",
                            fontSize: 10.5,
                            fontWeight: 800,
                            color: MUTED,
                            borderBottom: `1px solid ${LINE}`,
                            py: 0.4,
                          }}
                        >
                          {label}
                        </Box>
                      ))}
                    </Box>
                  </Box>
                  <Box component="tbody">
                    {days.map((day) => (
                      <Box component="tr" key={`${day.kind || "day"}-${day.date}`}>
                        <Box component="td" sx={{ py: 0.45, fontSize: 12.5, fontWeight: 800, color: INK, borderBottom: `1px solid ${HEAD}` }}>
                          {day.label}
                          {day.kind === "overdue" ? (
                            <Box component="span" sx={{ ml: 0.75, color: "#b45309", fontSize: 10.5, fontWeight: 800 }}>
                              overdue
                            </Box>
                          ) : null}
                        </Box>
                        <Box component="td" sx={{ py: 0.45, textAlign: "right", fontSize: 13, fontWeight: 900, fontVariantNumeric: "tabular-nums", borderBottom: `1px solid ${HEAD}` }}>
                          {fmt(day.delivery || 0)}
                        </Box>
                        <Box component="td" sx={{ py: 0.45, textAlign: "right", fontSize: 13, fontWeight: 900, fontVariantNumeric: "tabular-nums", borderBottom: `1px solid ${HEAD}` }}>
                          {fmt(stockOf(day))}
                        </Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Box>
            ) : null}

            <Typography sx={{ fontSize: 11, fontWeight: 900, color: MUTED, letterSpacing: 0.4, textTransform: "uppercase", mb: 0.75 }}>
              Delivery orders
            </Typography>
            {orders.length ? (
              <Box component="table" sx={{ width: "100%", borderCollapse: "collapse", mb: 2 }}>
                <Box component="thead">
                  <Box component="tr">
                    {["Farmer", "Village", "Taluka", "District", "Plants", "Cover"].map((label) => (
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
                          pr: 0.75,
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
                      <Box component="td" sx={{ py: 0.5, pr: 0.75, fontSize: 12.5, fontWeight: 800, color: INK, borderBottom: `1px solid ${HEAD}` }}>
                        {order.farmerName || "Farmer"}
                        {order.pastDue ? (
                          <Box component="span" sx={{ display: "block", color: "#b45309", fontSize: 10.5, fontWeight: 800 }}>
                            overdue
                          </Box>
                        ) : null}
                      </Box>
                      <Box component="td" sx={{ py: 0.5, pr: 0.75, fontSize: 12, fontWeight: 700, color: INK, borderBottom: `1px solid ${HEAD}` }}>
                        {order.village || "—"}
                      </Box>
                      <Box component="td" sx={{ py: 0.5, pr: 0.75, fontSize: 12, fontWeight: 700, color: INK, borderBottom: `1px solid ${HEAD}` }}>
                        {order.taluka || "—"}
                      </Box>
                      <Box component="td" sx={{ py: 0.5, pr: 0.75, fontSize: 12, fontWeight: 700, color: INK, borderBottom: `1px solid ${HEAD}` }}>
                        {order.district || "—"}
                      </Box>
                      <Box component="td" sx={{ py: 0.5, textAlign: "right", fontSize: 13, fontWeight: 900, fontVariantNumeric: "tabular-nums", borderBottom: `1px solid ${HEAD}` }}>
                        {fmt(order.plants)}
                      </Box>
                      <Box component="td" sx={{ py: 0.5, pl: 0.75, fontSize: 12, fontWeight: 900, color: coverColor(order.cover), borderBottom: `1px solid ${HEAD}` }}>
                        {order.cover || "Not covered"}
                      </Box>
                    </Box>
                  ))}
                </Box>
              </Box>
            ) : (
              <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: MUTED, mb: 2 }}>No delivery orders.</Typography>
            )}

            <Typography sx={{ fontSize: 11, fontWeight: 900, color: MUTED, letterSpacing: 0.4, textTransform: "uppercase", mb: 0.75 }}>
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
                    sx={{ py: 0.45, borderBottom: `1px solid ${HEAD}` }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: 12.5, fontWeight: 800, color: INK }}>{entry.title || stockLabel}</Typography>
                      <Typography sx={{ fontSize: 11, fontWeight: 700, color: MUTED }}>
                        {[entry.subtitle, entry.shed && entry.shed !== entry.subtitle ? entry.shed : "", entry.readyDate ? `Ready ${entry.readyDate}` : ""]
                          .filter(Boolean)
                          .join(" · ")}
                      </Typography>
                    </Box>
                    <Typography sx={{ fontSize: 13, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{fmt(entry.plants)}</Typography>
                  </Stack>
                ))}
              </Stack>
            ) : (
              <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: MUTED }}>
                {variety?.sowingAllowed ? "No sowing entries." : "No lagwad."}
              </Typography>
            )}
          </Box>
        </Box>
      ) : null}
    </Drawer>
  )
}

const metricCell = {
  borderBottom: `1px solid ${LINE}`,
  borderRight: `1px solid ${LINE}`,
  px: 1,
  py: 0.85,
  verticalAlign: "middle",
  textAlign: "right",
  width: METRIC_W,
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
  const [detail, setDetail] = useState(null)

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
    setDetail(null)
  }, [cropKey])

  useEffect(() => {
    setDetail(null)
  }, [windowDays])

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

  const toggleVariety = (key) => {
    setHiddenVarieties((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const openDetail = (variety, cell, title) => {
    setDetail({ variety, cell: cell || empty, title })
  }

  const tableWidth = PERIOD_W + varieties.length * (METRIC_W * 2 + POSITION_W)
  const weekend = data?.weekendDispatched || { friday: "", saturday: "", orders: [] }
  const weekendOrders = weekend.orders || []
  const coveredCount = weekendOrders.filter((order) => order.cover === "Covered").length
  const uncoveredCount = weekendOrders.filter((order) => order.cover !== "Covered").length

  const onExport = () => {
    downloadSheetsXlsx(`dispatch-schedule-${data?.today || "list"}`, scheduleExportSheets(data), { stamp: false })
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
          <Button
            variant="outlined"
            startIcon={<FileDownloadOutlinedIcon />}
            onClick={onExport}
            disabled={!data}
            sx={{ textTransform: "none", fontWeight: 700, bgcolor: "#fff", borderColor: LINE, color: INK }}
          >
            Export
          </Button>
        </Stack>
      </Stack>

      <Box sx={{ width: "100%", bgcolor: "#fff", border: `1px solid ${GRID}`, overflow: "hidden", boxShadow: "0 8px 24px rgba(15,23,42,0.04)" }}>
        <Stack spacing={1} sx={{ px: 1.5, py: 1.25, borderBottom: `1px solid ${GRID}`, bgcolor: HEAD }}>
          <Stack direction={{ xs: "column", lg: "row" }} spacing={1} justifyContent="space-between" alignItems={{ lg: "center" }}>
            <Box>
              <Typography sx={{ fontWeight: 900, fontSize: 16, color: INK }}>Dispatch schedule</Typography>
              <Typography sx={{ fontSize: 12.5, color: MUTED, fontWeight: 600, maxWidth: 640 }}>
                Delivery is what still has to go out in that period. Stock is plants ready or becoming ready. Click a number to see orders, village, and stock.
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
          <TableContainer sx={{ overflowX: "auto", maxWidth: "100%", width: "fit-content" }}>
            <Table
              size="small"
              stickyHeader
              sx={{
                width: tableWidth,
                minWidth: tableWidth,
                tableLayout: "fixed",
                borderCollapse: "separate",
                borderSpacing: 0,
              }}
            >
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
                      width: PERIOD_W,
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
                          width: metricIndex === 2 ? POSITION_W : METRIC_W,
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
                  const danger = varieties.some((variety) => (period.varieties?.[variety.key]?.position || 0) < 0)
                  const rowBg = danger ? "#fff7f7" : "#fff"
                  return (
                    <TableRow key={period.key} hover>
                      <TableCell
                        sx={{
                          position: "sticky",
                          left: 0,
                          zIndex: 1,
                          bgcolor: rowBg,
                          borderBottom: `1px solid ${LINE}`,
                          borderRight: `3px solid ${INK}`,
                          borderLeft: danger ? "3px solid #fb7185" : "3px solid transparent",
                          width: PERIOD_W,
                        }}
                      >
                        <Typography sx={{ fontWeight: 800, fontSize: 13, color: INK }}>{period.label}</Typography>
                        {period.current ? (
                          <Typography sx={{ fontSize: 10.5, fontWeight: 800, color: "#b45309" }}>Now · {windowDays} days</Typography>
                        ) : (
                          <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: MUTED }}>{windowDays} days</Typography>
                        )}
                      </TableCell>
                      {varieties.map((variety) => {
                        const cell = period.varieties?.[variety.key] || empty
                        const title = `${period.label}${period.current ? " · Now" : ""}`
                        return (
                          <React.Fragment key={variety.key}>
                            <TableCell sx={{ ...metricCell, bgcolor: rowBg }}>
                              <Count value={cell.delivery} onOpen={() => openDetail(variety, cell, title)} />
                            </TableCell>
                            <TableCell sx={{ ...metricCell, bgcolor: rowBg }}>
                              <Count value={stockOf(cell)} onOpen={() => openDetail(variety, cell, title)} />
                            </TableCell>
                            <TableCell sx={{ ...metricCell, borderRight: `3px solid ${INK}`, bgcolor: rowBg, width: POSITION_W }}>
                              <Position value={cell.position} onOpen={() => openDetail(variety, cell, title)} />
                            </TableCell>
                          </React.Fragment>
                        )
                      })}
                    </TableRow>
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
                        <TableCell sx={{ ...metricCell, bgcolor: "#e2e8f0", borderTop: `2px solid ${INK}` }}>
                          <Count value={sum.delivery} onOpen={() => openDetail(variety, sum, "All periods")} />
                        </TableCell>
                        <TableCell sx={{ ...metricCell, bgcolor: "#e2e8f0", borderTop: `2px solid ${INK}` }}>
                          <Count value={stockOf(sum)} onOpen={() => openDetail(variety, sum, "All periods")} />
                        </TableCell>
                        <TableCell sx={{ ...metricCell, borderRight: `3px solid ${INK}`, bgcolor: "#e2e8f0", borderTop: `2px solid ${INK}`, width: POSITION_W }}>
                          <Position value={sum.position} onOpen={() => openDetail(variety, sum, "All periods")} />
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
            <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#047857" }} />
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: MUTED }}>Green — plants left after delivery</Typography>
          </Stack>
          <Stack direction="row" spacing={0.75} alignItems="center">
            <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#be123c" }} />
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: MUTED }}>Red — not enough plants</Typography>
          </Stack>
        </Stack>
      </Box>

      <Box sx={{ mt: 1.5, bgcolor: "#fff", border: `1px solid ${GRID}`, overflow: "hidden", boxShadow: "0 8px 24px rgba(15,23,42,0.04)" }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1} justifyContent="space-between" alignItems={{ md: "center" }} sx={{ px: 1.5, py: 1.25, borderBottom: `1px solid ${GRID}`, bgcolor: HEAD }}>
          <Box>
            <Typography sx={{ fontWeight: 900, fontSize: 16, color: INK }}>
              Dispatched Friday and Saturday
            </Typography>
            <Typography sx={{ fontSize: 12.5, color: MUTED, fontWeight: 600 }}>
              {weekend.friday && weekend.saturday
                ? `All banana, papaya, and watermelon orders dispatched on ${shortDay(weekend.friday)} and ${shortDay(weekend.saturday)}. Covered when sowing is done, otherwise Not covered.`
                : "Orders that left on Friday and Saturday."}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Chip label={`${fmt(coveredCount)} covered`} sx={{ fontWeight: 800, bgcolor: "#ecfdf5", color: "#047857" }} />
            <Chip label={`${fmt(uncoveredCount)} not covered`} sx={{ fontWeight: 800, bgcolor: "#fff1f2", color: "#be123c" }} />
          </Stack>
        </Stack>
        {weekendOrders.length ? (
          <TableContainer sx={{ overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 920 }}>
              <TableHead>
                <TableRow>
                  {["Day", "Cover", "Crop", "Variety", "Farmer", "Village", "Taluka", "District", "Plants"].map((label) => (
                    <TableCell
                      key={label}
                      align={label === "Plants" ? "right" : "left"}
                      sx={{ bgcolor: "#fff", color: MUTED, fontSize: 10.5, fontWeight: 800, letterSpacing: 0.3, textTransform: "uppercase", borderBottom: `1px solid ${GRID}` }}
                    >
                      {label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {weekendOrders.map((order) => (
                  <TableRow key={`${order.orderId}-${order.day}-${order.farmerName}`} hover>
                    <TableCell sx={{ fontWeight: 800, color: INK, borderBottom: `1px solid ${LINE}` }}>
                      {order.dayLabel}
                      <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: MUTED }}>{shortDay(order.day)}</Typography>
                    </TableCell>
                    <TableCell sx={{ fontWeight: 900, color: coverColor(order.cover), borderBottom: `1px solid ${LINE}`, whiteSpace: "nowrap" }}>{order.cover || "Not covered"}</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: INK, borderBottom: `1px solid ${LINE}`, textTransform: "capitalize" }}>{order.crop || order.plantName}</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: INK, borderBottom: `1px solid ${LINE}` }}>{order.subtypeName}</TableCell>
                    <TableCell sx={{ fontWeight: 800, color: INK, borderBottom: `1px solid ${LINE}` }}>{order.farmerName}</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: INK, borderBottom: `1px solid ${LINE}` }}>{order.village || "—"}</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: INK, borderBottom: `1px solid ${LINE}` }}>{order.taluka || "—"}</TableCell>
                    <TableCell sx={{ fontWeight: 700, color: INK, borderBottom: `1px solid ${LINE}` }}>{order.district || "—"}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 900, fontVariantNumeric: "tabular-nums", borderBottom: `1px solid ${LINE}` }}>{fmt(order.plants)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <Alert severity="info" sx={{ m: 1.5 }}>
            No orders dispatched on Friday or Saturday.
          </Alert>
        )}
      </Box>

      <DetailDrawer detail={detail} onClose={() => setDetail(null)} />
    </Box>
  )
}
