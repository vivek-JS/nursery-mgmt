import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Drawer,
  IconButton,
  InputAdornment,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  TableSortLabel,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline"
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight"
import RefreshIcon from "@mui/icons-material/Refresh"
import SearchIcon from "@mui/icons-material/Search"
import WarehouseOutlinedIcon from "@mui/icons-material/WarehouseOutlined"
import { NetworkManager, API } from "network/core"
import DrawerExportButton from "components/DrawerExportButton"
import DestroyPlantsDialog from "pages/private/LagwadAnalysis/DestroyPlantsDialog"
import { fmt } from "../capacitySheetUtils"

const ReloadStock = React.createContext(() => {})
const OpenGone = React.createContext(null)

/* ───────────────────────── look & feel ───────────────────────── */

const C = {
  ink: "#0f172a",
  muted: "#64748b",
  faint: "#cbd5e1",
  line: "#e3e8ee",
  grid: "#d5dbe3",
  head: "#eef2f7",
  sowed: "#0f766e",
  remaining: "#15803d",
  orders: "#2563eb",
  gone: "#b45309",
  destroyed: "#e11d48",
  returned: "#d97706",
  current: "#15803d",
  currentBg: "#f0fdf4",
  expected: "#0369a1",
  expectedBg: "#f0f9ff",
}

const FILTERS = [
  { value: "stock", label: "With stock" },
  { value: "ready", label: "Current (ready)" },
  { value: "expected", label: "Expected" },
  { value: "all", label: "All" },
]

const VIEWS = [
  { value: "shed", label: "By shed" },
  { value: "batch", label: "All batches" },
]

/* ───────────────────────── helpers ───────────────────────── */

const n = (value) => Number(value) || 0

const IST_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })

/** `YYYY-MM-DD` for the Indian calendar day of a date (null if it is not a date). */
function istDay(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : IST_DAY.format(date)
}

function dayDiff(fromDay, toDay) {
  return Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / 86400000)
}

function formatDate(value) {
  const day = istDay(value)
  if (!day) return "—"
  return new Date(`${day}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
}

function formatDateTime(value) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  })
}

function currentWeekLoads(rows) {
  return rows.filter((row) => !row.isOldGone)
}

function goneLoadsOf(batch, inwardId) {
  const loads = batch.loads || []
  const rows = loads.length
    ? loads
    : (batch.orders || []).map((order) => ({
        ...order,
        loadId: order.orderId,
        loadedAt: order.loadedAt || order.lastAt || null,
        inwardId: "",
        isOldGone: false,
      }))
  return rows
    .filter((row) => !inwardId || row.inwardId === inwardId)
    .map((row) => ({
      ...row,
      key: row.loadId || `${batch.batchId}-${row.orderId}-${row.loadedAt || ""}`,
      shed: batch.shed,
      batchNumber: batch.batchNumber,
      plantName: batch.plantName,
      subtypeName: batch.subtypeName,
      loadedAt: row.loadedAt || row.lastAt || null,
    }))
}

function buildGonePopup(scope, data) {
  if (!scope) return null
  if (scope.kind === "all") {
    const batches = (data.sheds || []).flatMap((shed) => shed.batches || [])
    return {
      title: "All sheds",
      gone: n(data.totals?.gone),
      toOrders: n(data.totals?.toOrders),
      destroyed: n(data.totals?.destroyed),
      otherGone: n(data.totals?.otherGone),
      showShed: true,
      showBatch: true,
      rows: batches.flatMap((batch) => goneLoadsOf(batch)),
    }
  }
  if (scope.kind === "shed") {
    const shed = scope.shed
    return {
      title: shed.shed,
      gone: n(shed.gone),
      toOrders: n(shed.toOrders),
      destroyed: n(shed.destroyed),
      otherGone: n(shed.otherGone),
      showShed: false,
      showBatch: true,
      rows: (shed.batches || []).flatMap((batch) => goneLoadsOf(batch)),
    }
  }
  if (scope.kind === "line") {
    const { batch, line } = scope
    const rows = goneLoadsOf(batch, line.inwardId)
    const counted = currentWeekLoads(rows)
    const toOrders = counted.reduce((total, row) => total + n(row.plants), 0)
    return {
      title: `${batchTitle(batch)} · ${formatDate(line.lagwadDate)}`,
      gone: n(line.gone),
      toOrders,
      destroyed: n(line.destroyed),
      otherGone: n(line.otherGone),
      showShed: false,
      showBatch: false,
      rows,
    }
  }
  const batch = scope.batch
  return {
    title: batchTitle(batch),
    gone: n(batch.gone),
    toOrders: n(batch.toOrders),
    destroyed: n(batch.destroyed),
    otherGone: n(batch.otherGone),
    showShed: Boolean(batch.shed),
    showBatch: false,
    rows: goneLoadsOf(batch),
  }
}

function relDays(days) {
  if (days == null) return ""
  if (days === 0) return "today"
  return days > 0 ? `in ${days}d` : `${Math.abs(days)}d ago`
}

/** Plants on one line for "Gets ready" — API readyScheduleQty (same as board Remaining when not ready). */
function scheduleQtyOnLine(line) {
  if (line.readyScheduleQty != null && line.readyScheduleQty !== "") return n(line.readyScheduleQty)
  return n(line.remaining)
}

function buildSchedule(lines, today) {
  const byDay = new Map()
  lines.forEach((line) => {
    const qty = scheduleQtyOnLine(line)
    if (qty <= 0) return
    const key = line.readyDay || "none"
    const entry = byDay.get(key) || { day: line.readyDay, qty: 0, days: line.readyDay ? dayDiff(today, line.readyDay) : null }
    entry.qty += qty
    byDay.set(key, entry)
  })
  return [...byDay.values()].sort((a, b) => (a.day && b.day ? a.day.localeCompare(b.day) : a.day ? -1 : b.day ? 1 : 0))
}

/** API schedule uses readyDay; table chips use day + days. */
function normalizeScheduleItem(item, today) {
  if (!item) return null
  const day = item.day || item.readyDay || null
  return {
    day,
    qty: n(item.qty),
    days: item.days != null ? item.days : item.daysToReady != null ? item.daysToReady : day ? dayDiff(today, day) : null,
  }
}

function normalizeSchedule(apiSchedule, lines, today) {
  if (Array.isArray(apiSchedule) && apiSchedule.length) {
    return apiSchedule.map((item) => normalizeScheduleItem(item, today)).filter(Boolean)
  }
  return buildSchedule(lines, today)
}

/**
 * Counts stay exactly as the shed-stock API returned them.
 * This only adds ready-date labels used by the table.
 */
function enrichData(sheds, today) {
  const day = today || istDay(new Date())
  return sheds.map((shed) => {
    const batches = (shed.batches || []).map((batch) => {
      const lines = (batch.lines || []).map((line) => {
        const ready = Boolean(line.ready)
        const readyDay = istDay(line.readyDate)
        return {
          ...line,
          current: n(line.current),
          expected: ready ? 0 : n(line.expected),
          expectedMortality: n(line.expectedMortality),
          readyDay,
          daysToReady: ready ? 0 : readyDay ? dayDiff(day, readyDay) : null,
        }
      })
      const schedule = normalizeSchedule(batch.schedule, lines, day)
      const nextReady = batch.nextReady
        ? normalizeScheduleItem(batch.nextReady, day)
        : schedule.find((item) => item.day) || null
      const expected = lines.reduce((acc, line) => acc + (line.oldStock ? 0 : line.expected), 0)
      return {
        ...batch,
        shed: shed.shed,
        lines,
        orders: batch.orders || [],
        current: lines.reduce((acc, line) => acc + line.current, 0),
        expected,
        schedule,
        nextReady,
        nextReadyDay: nextReady ? nextReady.day : batch.nextReadyDay || null,
      }
    })
    const schedule = normalizeSchedule(
      shed.schedule,
      batches.flatMap((batch) => batch.lines),
      day
    )
    const nextReady = shed.nextReady
      ? normalizeScheduleItem(shed.nextReady, day)
      : schedule.find((item) => item.day) || null
    return {
      ...shed,
      batches,
      current: batches.reduce((acc, batch) => acc + n(batch.current), 0),
      expected: batches.reduce((acc, batch) => acc + n(batch.expected), 0),
      schedule,
      nextReady,
      nextReadyDay: nextReady ? nextReady.day : shed.nextReadyDay || null,
    }
  })
}

function batchVisible(batch, filter) {
  if (filter === "all") return true
  if (filter === "ready") return batch.current > 0
  if (filter === "expected") return batch.expected > 0
  return n(batch.remaining) > 0
}

function shedVisible(shed, filter) {
  if (filter === "all") return true
  if (filter === "ready") return shed.current > 0
  if (filter === "expected") return shed.expected > 0
  return n(shed.remaining) > 0
}

function matchesSearch(batch, q) {
  return `${batch.shed} ${batch.batchNumber} ${batch.plantName} ${batch.subtypeName}`.toLowerCase().includes(q)
}

const sumOf = (rows, key) => rows.reduce((total, row) => total + n(row[key]), 0)
const batchTitle = (batch) => [batch.batchNumber, batch.plantName, batch.subtypeName].filter(Boolean).join(" · ")

function nextReadyText(item) {
  return item ? `${formatDate(item.day)} (${relDays(item.days)})` : ""
}

/* ───────────────────────── small pieces ───────────────────────── */

function Num({ value, color }) {
  const v = n(value)
  return (
    <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: v ? 800 : 500, color: v ? color : C.faint }}>
      {v ? fmt(v) : "–"}
    </Box>
  )
}

function GoneNum({ value, scope }) {
  const openGone = React.useContext(OpenGone)
  const v = n(value)
  if (!v || !openGone || !scope) return <Num value={value} color={C.gone} />
  return (
    <Tooltip arrow title="Orders · dispatch date · load date">
      <Box
        component="button"
        type="button"
        aria-label={`Gone ${fmt(v)} · orders, dispatch date and load date`}
        onClick={(event) => {
          event.stopPropagation()
          openGone(scope)
        }}
        sx={{
          border: 0,
          background: "none",
          p: 0,
          m: 0,
          cursor: "pointer",
          font: "inherit",
          textDecoration: "underline",
          textDecorationStyle: "dotted",
          textUnderlineOffset: 3,
        }}
      >
        <Num value={value} color={C.gone} />
      </Box>
    </Tooltip>
  )
}

const destroyedCol = {
  key: "destroyed",
  label: "Destroyed",
  numeric: true,
  render: (r) => <Num value={r.destroyed} color={C.destroyed} />,
  total: (rows) => fmt(sumOf(rows, "destroyed")),
}

const mortalityCol = {
  key: "expectedMortality",
  label: "Mortality",
  numeric: true,
  render: (r) => <Num value={r.expectedMortality} color={C.muted} />,
  total: (rows) => fmt(sumOf(rows, "expectedMortality")),
}

const returnedCol = {
  key: "returned",
  label: "Returned",
  numeric: true,
  render: (r) => <Num value={r.returned} color={C.returned} />,
  total: (rows) => fmt(sumOf(rows, "returned")),
}

function NextReady({ item }) {
  if (!item) {
    return (
      <Box component="span" sx={{ color: C.faint }}>
        —
      </Box>
    )
  }
  return (
    <Box component="span" sx={{ whiteSpace: "nowrap" }}>
      <Box component="span" sx={{ fontWeight: 800, color: C.ink }}>
        {formatDate(item.day)}
      </Box>{" "}
      <Box component="span" sx={{ fontSize: 11, fontWeight: 700, color: C.expected }}>
        {relDays(item.days)}
      </Box>
    </Box>
  )
}

/** Remaining / orders / destroyed / other gone as a share of everything that came in (sowed + returned). */
function FlowBar({ row }) {
  const total = Math.max(1, n(row.sowed) + n(row.returned))
  const pct = (value) => `${Math.min(100, (n(value) / total) * 100)}%`
  return (
    <Tooltip
      arrow
      placement="top"
      title={`Remaining ${fmt(row.remaining)} · Orders ${fmt(row.toOrders)} · Destroyed ${fmt(row.destroyed)} · Other gone ${fmt(row.otherGone)}`}
    >
      <Box sx={{ display: "flex", height: 8, minWidth: 90, borderRadius: 99, overflow: "hidden", bgcolor: "#eef2f6" }}>
        <Box sx={{ width: pct(row.remaining), bgcolor: "#22c55e" }} />
        <Box sx={{ width: pct(row.toOrders), bgcolor: C.orders }} />
        <Box sx={{ width: pct(row.destroyed), bgcolor: C.destroyed }} />
        <Box sx={{ width: pct(row.otherGone), bgcolor: "#f59e0b" }} />
      </Box>
    </Tooltip>
  )
}

function Legend() {
  const items = [
    ["Remaining", "#22c55e"],
    ["To orders", C.orders],
    ["Destroyed", C.destroyed],
    ["Earlier / unlinked out", "#f59e0b"],
  ]
  return (
    <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
      {items.map(([label, color]) => (
        <Stack key={label} direction="row" spacing={0.6} alignItems="center">
          <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color }} />
          <Typography variant="caption" fontWeight={700} color={C.muted}>
            {label}
          </Typography>
        </Stack>
      ))}
    </Stack>
  )
}

function Tile({ label, value, color, hint, onClick }) {
  const body = (
    <Box
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `${label} ${fmt(value)} · orders, dispatch date and load date` : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault()
                onClick(event)
              }
            }
          : undefined
      }
      sx={{
        bgcolor: "#fff",
        border: `1px solid ${C.line}`,
        borderRadius: 2.5,
        px: 1.75,
        py: 1.15,
        boxShadow: "0 1px 0 rgba(15, 23, 42, 0.03)",
        cursor: onClick ? "pointer" : "default",
        "&:hover": onClick ? { borderColor: color } : undefined,
      }}
    >
      <Typography sx={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 0.5, color: C.muted, textTransform: "uppercase" }}>{label}</Typography>
      <Typography sx={{ fontWeight: 900, fontSize: 22, lineHeight: 1.2, color: n(value) ? color : C.faint, fontVariantNumeric: "tabular-nums", textDecoration: onClick ? "underline" : "none", textDecorationStyle: "dotted", textUnderlineOffset: 3 }}>{fmt(value)}</Typography>
    </Box>
  )
  return hint ? (
    <Tooltip arrow placement="top" title={hint}>
      {body}
    </Tooltip>
  ) : (
    body
  )
}

function SummaryStrip({ totals, onGoneClick }) {
  if (!totals) return null
  const current = n(totals.current)
  const expected = n(totals.expected)
  const mortality = n(totals.expectedMortality)
  const tiles = [
    { label: "Sheds", value: totals.sheds, color: C.ink },
    { label: "Sowed", value: totals.sowed, color: C.sowed, hint: "Plants lagwad-ed into sheds that still have stock." },
    ...(n(totals.returned) > 0
      ? [{ label: "Returned", value: totals.returned, color: C.returned, hint: "Plants brought back from vehicles into sheds." }]
      : []),
    {
      label: "Gone",
      value: totals.gone,
      color: C.gone,
      hint: "Plants out this Sunday onward (to orders + destroyed). Older loads stay in the popup. Click for dispatch and load dates.",
      onClick: n(totals.gone) && onGoneClick ? onGoneClick : undefined,
    },
    { label: "To orders", value: totals.toOrders, color: C.orders, hint: "Plants loaded against orders from this Sunday (IST). Older loads stay in Gone details." },
    { label: "Destroyed", value: totals.destroyed, color: C.destroyed, hint: "Gone plants recorded as destroyed (dead / damaged / old stock)." },
    { label: "Remaining", value: totals.remaining, color: C.remaining, hint: "Sellable left: Expected (90% sowed) − out. Mortality is separate. Physical stock is physicalRemaining on each line." },
    { label: "Current", value: current, color: C.current, hint: "Ready now — sellable after 10% mortality, capped by slot sync." },
    { label: "Expected", value: expected, color: C.expected, hint: "Not ready lines only — 90% of lagwad sowed (fixed). Ready lines show 0. Gets ready uses 90% of remaining." },
    { label: "Mortality", value: mortality, color: C.muted, hint: "Not ready: Expected is 90% of sowed, Mortality is 10% of sowed (fixed at lagwad). Remaining is physical stock left." },
  ]
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)", xl: `repeat(${tiles.length}, 1fr)` }, gap: 1.25, mb: 2 }}>
      {tiles.map((tile) => (
        <Tile key={tile.label} {...tile} />
      ))}
    </Box>
  )
}

/** "850 on 12 Oct (in 8d) · 2,000 on 20 Oct (in 16d)" — when the expected plants become ready. */
function ReadySchedule({ schedule, dense = false }) {
  if (!schedule.length) {
    return (
      <Typography variant="caption" color={C.muted} fontWeight={700}>
        Nothing is waiting to get ready.
      </Typography>
    )
  }
  return (
    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap alignItems="center">
      <Typography variant="caption" fontWeight={800} color={C.expected} sx={{ mr: 0.5 }}>
        Gets ready:
      </Typography>
      {schedule.map((item) => (
        <Chip
          key={item.day || "none"}
          size="small"
          label={item.day ? `${fmt(item.qty)} on ${formatDate(item.day)} · ${relDays(item.days)}` : `${fmt(item.qty)} · date not set`}
          sx={{ height: dense ? 22 : 24, fontWeight: 800, fontSize: 11.5, bgcolor: C.expectedBg, color: C.expected, border: "1px solid #bae6fd" }}
        />
      ))}
    </Stack>
  )
}

/* ───────────────────────── the Excel-like table ───────────────────────── */

const cellSx = {
  borderRight: `1px solid ${C.line}`,
  borderBottom: `1px solid ${C.line}`,
  py: 0.7,
  px: 1.25,
  fontSize: 13,
  color: C.ink,
}

/**
 * columns: [{ key, label, numeric?, align?, minWidth?, bg?, sortValue?(row), render(row), total?(rows) }]
 * Click a header to sort (click again to reverse). Rows are clickable when `onRowClick` / `renderExpanded` is set.
 */
function SortableTable({ columns, rows, rowKey, defaultSort, onRowClick, expandedKey, renderExpanded, showTotals = false, maxHeight, emptyText = "Nothing to show." }) {
  const [sort, setSort] = useState(defaultSort || null)

  const sorted = useMemo(() => {
    const column = sort && columns.find((item) => item.key === sort.key)
    if (!column) return rows
    const read = column.sortValue || ((row) => row[column.key])
    const dir = sort.dir === "asc" ? 1 : -1
    return rows.slice().sort((a, b) => {
      const x = read(a)
      const y = read(b)
      const xEmpty = x == null || x === ""
      const yEmpty = y == null || y === ""
      if (xEmpty && yEmpty) return 0
      if (xEmpty) return 1
      if (yEmpty) return -1
      if (typeof x === "number" && typeof y === "number") return (x - y) * dir
      return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" }) * dir
    })
  }, [rows, columns, sort])

  const toggleSort = (column) => {
    setSort((prev) =>
      prev && prev.key === column.key ? { key: column.key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key: column.key, dir: column.numeric ? "desc" : "asc" }
    )
  }

  const clickable = Boolean(onRowClick || renderExpanded)
  const colSpan = columns.length + 1

  return (
    <TableContainer sx={{ maxHeight, border: `1px solid ${C.grid}`, borderRadius: 2, bgcolor: "#fff" }}>
      <Table size="small" stickyHeader sx={{ borderCollapse: "separate" }}>
        <TableHead>
          <TableRow>
            <TableCell sx={{ ...cellSx, bgcolor: C.head, width: 56, fontWeight: 800, color: C.muted, textAlign: "center" }}>#</TableCell>
            {columns.map((column) => (
              <TableCell
                key={column.key}
                align={column.align || (column.numeric ? "right" : "left")}
                sortDirection={sort && sort.key === column.key ? sort.dir : false}
                sx={{
                  ...cellSx,
                  bgcolor: C.head,
                  fontWeight: 800,
                  fontSize: 11.5,
                  letterSpacing: 0.4,
                  textTransform: "uppercase",
                  whiteSpace: "nowrap",
                  minWidth: column.minWidth,
                }}
              >
                {column.sortable === false ? (
                  column.label
                ) : (
                  <TableSortLabel active={Boolean(sort && sort.key === column.key)} direction={sort && sort.key === column.key ? sort.dir : "asc"} onClick={() => toggleSort(column)}>
                    {column.label}
                  </TableSortLabel>
                )}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {sorted.map((row, index) => {
            const key = rowKey(row)
            const open = expandedKey === key
            return (
              <React.Fragment key={key}>
                <TableRow
                  hover={clickable}
                  onClick={clickable ? () => onRowClick && onRowClick(row) : undefined}
                  sx={{
                    cursor: clickable ? "pointer" : "default",
                    bgcolor: open ? "#ecfdf5" : index % 2 ? "#fafbfd" : "#fff",
                    "&:hover td": clickable ? { bgcolor: open ? "#dcfce7" : "#f1f7ff" } : undefined,
                  }}
                >
                  <TableCell sx={{ ...cellSx, textAlign: "center", color: C.muted, fontWeight: 700 }}>
                    <Stack direction="row" alignItems="center" justifyContent="center" spacing={0.25}>
                      {renderExpanded ? (
                        <KeyboardArrowRightIcon sx={{ fontSize: 18, transform: open ? "rotate(90deg)" : "none", transition: "0.15s", color: open ? C.remaining : C.muted }} />
                      ) : null}
                      <span>{index + 1}</span>
                    </Stack>
                  </TableCell>
                  {columns.map((column) => (
                    <TableCell
                      key={column.key}
                      align={column.align || (column.numeric ? "right" : "left")}
                      sx={{ ...cellSx, bgcolor: column.bg || undefined, whiteSpace: column.wrap ? "normal" : "nowrap" }}
                    >
                      {column.render(row)}
                    </TableCell>
                  ))}
                </TableRow>
                {open && renderExpanded ? (
                  <TableRow>
                    <TableCell colSpan={colSpan} sx={{ p: 0, bgcolor: "#f8fafc", borderBottom: `2px solid ${C.grid}` }}>
                      {renderExpanded(row)}
                    </TableCell>
                  </TableRow>
                ) : null}
              </React.Fragment>
            )
          })}
          {!sorted.length ? (
            <TableRow>
              <TableCell colSpan={colSpan} sx={{ ...cellSx, textAlign: "center", color: C.muted, py: 3 }}>
                {emptyText}
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
        {showTotals && sorted.length ? (
          <TableFooter>
            <TableRow>
              <TableCell sx={{ ...cellSx, bgcolor: C.head, position: "sticky", bottom: 0, fontWeight: 900 }} />
              {columns.map((column, index) => (
                <TableCell
                  key={column.key}
                  align={column.align || (column.numeric ? "right" : "left")}
                  sx={{ ...cellSx, bgcolor: C.head, position: "sticky", bottom: 0, fontWeight: 900, whiteSpace: "nowrap" }}
                >
                  {column.total ? column.total(sorted) : index === 0 ? `Total · ${sorted.length}` : ""}
                </TableCell>
              ))}
            </TableRow>
          </TableFooter>
        ) : null}
      </Table>
    </TableContainer>
  )
}

/* ───────────────────────── batch detail (entries + orders) ───────────────────────── */

const entryColumns = [
  {
    key: "size",
    label: "Size",
    sortValue: (r) => r.size || "",
    render: (r) => (
      <>
        {r.size || "—"}
        {r.isReturn ? (
          <Chip size="small" label="Returned" sx={{ ml: 0.75, height: 18, fontWeight: 800, bgcolor: "#fef3c7", color: "#92400e" }} />
        ) : null}
      </>
    ),
  },
  { key: "cavity", label: "Cavity", sortValue: (r) => r.cavity || "", render: (r) => r.cavity || "—" },
  { key: "label", label: "Label", sortValue: (r) => r.label || "", render: (r) => r.label || "—" },
  { key: "lagwadDate", label: "Lagwad date", sortValue: (r) => istDay(r.lagwadDate), render: (r) => formatDate(r.lagwadDate) },
  { key: "readyDay", label: "Ready on", sortValue: (r) => r.readyDay, render: (r) => formatDate(r.readyDate) },
  {
    key: "status",
    label: "Status",
    sortValue: (r) => (r.ready ? -1 : r.daysToReady == null ? 99999 : r.daysToReady),
    render: (r) =>
      r.ready ? (
        <Chip size="small" label="Ready" sx={{ height: 20, fontWeight: 800, bgcolor: "#dcfce7", color: "#166534" }} />
      ) : (
        <Chip
          size="small"
          label={r.daysToReady == null ? "Date not set" : `Ready ${relDays(r.daysToReady)}`}
          sx={{ height: 20, fontWeight: 800, bgcolor: C.expectedBg, color: C.expected, border: "1px solid #bae6fd" }}
        />
      ),
  },
  { key: "sowed", label: "Sowed", numeric: true, render: (r) => <Num value={r.sowed} color={C.sowed} />, total: (rows) => fmt(sumOf(rows, "sowed")) },
  { key: "gone", label: "Gone", numeric: true, render: (r) => <GoneNum value={r.gone} />, total: (rows) => fmt(sumOf(rows, "gone")) },
  destroyedCol,
  { key: "remaining", label: "Remaining", numeric: true, render: (r) => <Num value={r.remaining} color={C.remaining} />, total: (rows) => fmt(sumOf(rows, "remaining")) },
  { key: "current", label: "Current", numeric: true, bg: C.currentBg, render: (r) => <Num value={r.current} color={C.current} />, total: (rows) => fmt(sumOf(rows, "current")) },
  mortalityCol,
  { key: "expected", label: "Expected", numeric: true, bg: C.expectedBg, render: (r) => <Num value={r.expected} color={C.expected} />, total: (rows) => fmt(sumOf(rows, "expected")) },
]

const orderColumns = [
  { key: "orderNumber", label: "Order", sortValue: (r) => r.orderNumber ?? r.orderId, render: (r) => (r.orderNumber ? `#${r.orderNumber}` : r.orderId || "—") },
  { key: "farmerName", label: "Farmer", sortValue: (r) => r.farmerName || "", render: (r) => r.farmerName || "—" },
  { key: "farmerMobile", label: "Mobile", sortValue: (r) => r.farmerMobile || "", render: (r) => r.farmerMobile || "—" },
  { key: "dispatchedAt", label: "Dispatched", sortValue: (r) => r.dispatchedAt || "", render: (r) => formatDateTime(r.dispatchedAt) },
  { key: "loadedAt", label: "Loaded", sortValue: (r) => r.loadedAt || r.lastAt || "", render: (r) => formatDateTime(r.loadedAt || r.lastAt) },
  { key: "plants", label: "Plants", numeric: true, render: (r) => <Num value={r.plants} color={C.orders} />, total: (rows) => fmt(sumOf(rows, "plants")) },
]

function gonePopupColumns(popup) {
  const columns = []
  if (popup?.showShed) columns.push({ key: "shed", label: "Shed", sortValue: (r) => r.shed || "", render: (r) => r.shed || "—" })
  if (popup?.showBatch) {
    columns.push({
      key: "batchNumber",
      label: "Batch",
      sortValue: (r) => r.batchNumber || "",
      render: (r) => [r.batchNumber, r.plantName, r.subtypeName].filter(Boolean).join(" · ") || "—",
    })
  }
  columns.push(
    { key: "orderNumber", label: "Order", sortValue: (r) => r.orderNumber ?? r.orderId, render: (r) => (r.orderNumber ? `#${r.orderNumber}` : r.orderId || "—") },
    { key: "farmerName", label: "Farmer", sortValue: (r) => r.farmerName || "", render: (r) => r.farmerName || "—" },
    { key: "plants", label: "Plants", numeric: true, render: (r) => <Num value={r.plants} color={C.orders} />, total: (rows) => fmt(sumOf(rows, "plants")) },
    { key: "dispatchedAt", label: "Dispatched", sortValue: (r) => r.dispatchedAt || "", render: (r) => formatDateTime(r.dispatchedAt) },
    {
      key: "loadedAt",
      label: "Loaded",
      sortValue: (r) => r.loadedAt || "",
      render: (r) => (
        <Stack direction="row" spacing={0.75} alignItems="center">
          <span>{formatDateTime(r.loadedAt)}</span>
          {r.isOldGone ? <Chip size="small" label="Before Sunday" sx={{ height: 18, fontWeight: 800, bgcolor: "#f1f5f9", color: C.muted }} /> : null}
        </Stack>
      ),
    }
  )
  return columns
}

function GoneOrdersDialog({ popup, onClose }) {
  const columns = useMemo(() => gonePopupColumns(popup), [popup])
  return (
    <Dialog open={Boolean(popup)} onClose={onClose} fullWidth maxWidth={false} PaperProps={{ sx: { width: "min(1120px, 96vw)", maxWidth: "96vw" } }}>
      <DialogTitle sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1, pr: 1 }}>
        <Box>
          <Typography sx={{ fontSize: 12, fontWeight: 800, letterSpacing: 0.4, color: C.muted, textTransform: "uppercase" }}>Gone · WhatsApp load flow</Typography>
          <Typography sx={{ fontWeight: 900, color: C.ink, lineHeight: 1.25 }}>{popup?.title || "Gone"}</Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="Close gone orders">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ overflowX: "auto" }}>
        {popup ? (
          <>
            <Typography variant="body2" color={C.muted} fontWeight={700} mb={1.25}>
              Gone {fmt(popup.gone)} (this Sunday onward) · to orders {fmt(popup.toOrders)}
              {n(popup.destroyed) ? ` · destroyed ${fmt(popup.destroyed)}` : ""}
              {n(popup.otherGone) ? ` · earlier / unlinked out ${fmt(popup.otherGone)}` : ""}
              . Table total is every load listed; Gone on the board ignores Before Sunday rows. Dispatched = vehicle date; loaded = shed WhatsApp load.
            </Typography>
            <SortableTable
              columns={columns}
              rows={popup.rows}
              rowKey={(r) => r.key}
              defaultSort={{ key: "loadedAt", dir: "desc" }}
              maxHeight={420}
              showTotals
              emptyText="No order load is linked to this gone stock."
            />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function BatchDetail({ batch }) {
  const [panel, setPanel] = useState("entries")
  const [destroyLine, setDestroyLine] = useState(null)
  const reload = React.useContext(ReloadStock)
  // Entries that still hold plants first; finished (empty) entries are kept but sorted to the bottom by default.
  const lines = useMemo(() => batch.lines.slice().sort((a, b) => Number(b.remaining > 0) - Number(a.remaining > 0)), [batch.lines])
  const columns = useMemo(
    () => [
      ...entryColumns.map((column) =>
        column.key === "gone"
          ? { ...column, render: (r) => <GoneNum value={r.gone} scope={{ kind: "line", batch, line: r }} /> }
          : column
      ),
      {
        key: "destroy",
        label: "",
        sortable: false,
        align: "right",
        render: (r) =>
          n(r.physicalRemaining ?? r.remaining) > 0 ? (
            <Button
              size="small"
              color="error"
              startIcon={<DeleteOutlineIcon sx={{ fontSize: 16 }} />}
              onClick={() =>
                setDestroyLine({
                  batchId: batch.batchId,
                  secondaryInwardId: r.inwardId,
                  availableQuantity: n(r.physicalRemaining ?? r.remaining),
                  destroyedQuantity: n(r.destroyed),
                  batchNumber: batch.batchNumber,
                  size: r.size,
                  pollyhouse: batch.shed,
                })
              }
              sx={{ textTransform: "none", fontWeight: 800, py: 0 }}
            >
              Destroy
            </Button>
          ) : null,
      },
    ],
    [batch]
  )
  return (
    <Box sx={{ p: 1.5 }} onClick={(event) => event.stopPropagation()}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1} justifyContent="space-between" alignItems={{ md: "center" }} mb={1}>
        <Tabs
          value={panel}
          onChange={(_, value) => setPanel(value)}
          sx={{ minHeight: 34, "& .MuiTab-root": { minHeight: 34, textTransform: "none", fontWeight: 800, fontSize: 13 } }}
        >
          <Tab value="entries" label={`Entries (${batch.lines.length})`} />
          <Tab value="orders" label={`Orders (${batch.orders.length})`} />
        </Tabs>
        <ReadySchedule schedule={batch.schedule} dense />
      </Stack>
      {panel === "entries" ? (
        <SortableTable columns={columns} rows={lines} rowKey={(r) => r.inwardId} maxHeight={320} showTotals emptyText="No lagwad entries for this batch." />
      ) : (
        <>
          <SortableTable
            columns={orderColumns}
            rows={batch.orders}
            rowKey={(r) => r.orderId}
            defaultSort={{ key: "loadedAt", dir: "desc" }}
            maxHeight={320}
            showTotals
            emptyText="No order has taken plants from this batch in this shed yet."
          />
          {n(batch.otherGone) > 0 ? (
            <Typography variant="caption" color={C.muted} display="block" mt={0.75}>
              {fmt(batch.otherGone)} more plants are gone without an order link (mortality, transfers or manual adjustments)
              {n(batch.destroyed) > 0 ? `; ${fmt(batch.destroyed)} were recorded as destroyed` : ""}.
            </Typography>
          ) : null}
        </>
      )}
      <DestroyPlantsDialog
        line={destroyLine}
        open={Boolean(destroyLine)}
        onClose={() => setDestroyLine(null)}
        onDone={reload}
      />
    </Box>
  )
}

/* ───────────────────────── batch table (used in the shed panel and the "All batches" view) ───────────────────────── */

function BatchTable({ batches, showShed = false, showReturned = false, maxHeight }) {
  const [openKey, setOpenKey] = useState("")

  const columns = useMemo(() => {
    const list = []
    if (showShed) list.push({ key: "shed", label: "Shed", minWidth: 110, sortValue: (r) => r.shed, render: (r) => <b>{r.shed}</b> })
    list.push(
      {
        key: "batchNumber",
        label: "Batch",
        minWidth: 120,
        sortValue: (r) => r.batchNumber || "",
        render: (r) => {
          const labels = [...new Set((r.lines || []).filter((line) => n(line.remaining) > 0 && line.label).map((line) => line.label))]
          return (
            <Stack direction="row" spacing={0.75} alignItems="baseline" sx={{ whiteSpace: "nowrap" }}>
              <b>{r.batchNumber || "Batch"}</b>
              {labels.length ? (
                <Typography component="span" sx={{ fontSize: 12, color: C.muted, fontWeight: 700 }}>
                  {labels.join(" · ")}
                </Typography>
              ) : null}
            </Stack>
          )
        },
      },
      {
        key: "plant",
        label: "Plant · subtype",
        minWidth: 170,
        sortValue: (r) => `${r.plantName || ""} ${r.subtypeName || ""}`,
        render: (r) => [r.plantName, r.subtypeName].filter(Boolean).join(" · ") || "—",
      },
      { key: "sowed", label: "Sowed", numeric: true, render: (r) => <Num value={r.sowed} color={C.sowed} />, total: (rows) => fmt(sumOf(rows, "sowed")) },
      ...(showReturned ? [returnedCol] : []),
      { key: "gone", label: "Gone", numeric: true, render: (r) => <GoneNum value={r.gone} scope={{ kind: "batch", batch: r }} />, total: (rows) => fmt(sumOf(rows, "gone")) },
      { key: "toOrders", label: "To orders", numeric: true, render: (r) => <Num value={r.toOrders} color={C.orders} />, total: (rows) => fmt(sumOf(rows, "toOrders")) },
      destroyedCol,
      { key: "remaining", label: "Remaining", numeric: true, render: (r) => <Num value={r.remaining} color={C.remaining} />, total: (rows) => fmt(sumOf(rows, "remaining")) },
      {
        key: "current",
        label: "Current (ready)",
        numeric: true,
        bg: C.currentBg,
        render: (r) => <Num value={r.current} color={C.current} />,
        total: (rows) => fmt(sumOf(rows, "current")),
      },
      mortalityCol,
      {
        key: "expected",
        label: "Expected",
        numeric: true,
        bg: C.expectedBg,
        render: (r) => <Num value={r.expected} color={C.expected} />,
        total: (rows) => fmt(sumOf(rows, "expected")),
      },
      { key: "nextReady", label: "Next ready", minWidth: 150, sortValue: (r) => r.nextReadyDay, render: (r) => <NextReady item={r.nextReady} /> },
      { key: "flow", label: "Flow", sortValue: (r) => (n(r.sowed) ? n(r.remaining) / n(r.sowed) : null), render: (r) => <FlowBar row={r} /> }
    )
    return list
  }, [showShed, showReturned])

  return (
    <SortableTable
      columns={columns}
      rows={batches}
      rowKey={(r) => r.batchId}
      defaultSort={{ key: "remaining", dir: "desc" }}
      expandedKey={openKey}
      onRowClick={(row) => setOpenKey((prev) => (prev === row.batchId ? "" : row.batchId))}
      renderExpanded={(row) => <BatchDetail batch={row} />}
      showTotals
      maxHeight={maxHeight}
      emptyText="No batches match this view."
    />
  )
}

/* ───────────────────────── export ───────────────────────── */

function batchSheets(batches, withShed) {
  const shedCol = withShed ? ["Shed"] : []
  const shedVal = (b) => (withShed ? [b.shed] : [])
  return [
    {
      title: "Batches",
      headers: [...shedCol, "Batch", "Plant", "Subtype", "Sowed", "Returned", "Gone", "To orders", "Destroyed", "Other gone", "Remaining", "Current (ready)", "Expected", "Next ready"],
      rows: batches.map((b) => [
        ...shedVal(b),
        b.batchNumber,
        b.plantName,
        b.subtypeName,
        b.sowed,
        n(b.returned),
        b.gone,
        b.toOrders,
        n(b.destroyed),
        n(b.otherGone),
        b.remaining,
        b.current,
        b.expected,
        nextReadyText(b.nextReady),
      ]),
    },
    {
      title: "Entries (lagwad lines)",
      headers: [...shedCol, "Batch", "Size", "Returned line", "Cavity", "Lagwad date", "Ready on", "Status", "Sowed", "Gone", "Destroyed", "Remaining", "Current (ready)", "Expected"],
      rows: batches.flatMap((b) =>
        b.lines.map((l) => [
          ...shedVal(b),
          batchTitle(b),
          l.size,
          l.isReturn ? "Yes" : "",
          l.cavity,
          formatDate(l.lagwadDate),
          formatDate(l.readyDate),
          l.ready ? "Ready" : l.daysToReady == null ? "Date not set" : `Ready ${relDays(l.daysToReady)}`,
          l.sowed,
          l.gone,
          n(l.destroyed),
          l.remaining,
          l.current,
          l.expected,
        ])
      ),
    },
    {
      title: "Orders served",
      headers: [...shedCol, "Batch", "Order", "Farmer", "Mobile", "Plants", "Dispatched", "Loaded"],
      rows: batches.flatMap((b) =>
        (b.loads && b.loads.length ? b.loads : b.orders).map((o) => [
          ...shedVal(b),
          batchTitle(b),
          o.orderNumber ?? o.orderId,
          o.farmerName,
          o.farmerMobile,
          o.plants,
          formatDateTime(o.dispatchedAt),
          formatDateTime(o.loadedAt || o.lastAt),
        ])
      ),
    },
  ]
}

const SHED_EXPORT_HEADERS = ["Shed", "Sowed", "Returned", "Gone", "To orders", "Destroyed", "Other gone", "Remaining", "Current (ready)", "Expected", "Next ready"]

const shedExportRow = (s) => [
  s.shed,
  s.sowed,
  n(s.returned),
  s.gone,
  s.toOrders,
  n(s.destroyed),
  n(s.otherGone),
  s.remaining,
  s.current,
  s.expected,
  nextReadyText(s.nextReady),
]

/* ───────────────────────── shed side panel ───────────────────────── */

function ShedDrawer({ shed, filter, showReturned = false, onClose }) {
  const [batchSearch, setBatchSearch] = useState("")
  const openGone = React.useContext(OpenGone)
  const shedKey = shed ? shed.shed : ""

  useEffect(() => {
    setBatchSearch("")
  }, [shedKey])

  const batches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase()
    return (shed ? shed.batches : []).filter((batch) => batchVisible(batch, filter) && (!q || matchesSearch(batch, q)))
  }, [shed, filter, batchSearch])

  const getExportSheets = () => [
    {
      title: `Shed ${shed.shed}`,
      headers: SHED_EXPORT_HEADERS,
      rows: [shedExportRow(shed)],
    },
    ...batchSheets(batches, false),
  ]

  return (
    <Drawer anchor="right" open={Boolean(shed)} onClose={onClose} PaperProps={{ sx: { width: { xs: "100%", md: "min(1180px, 96vw)" }, bgcolor: "#f8fafc" } }}>
      {shed ? (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
          <Box sx={{ p: 2, bgcolor: "#fff", borderBottom: `1px solid ${C.line}` }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
              <Stack direction="row" spacing={1.25} alignItems="center">
                <Box sx={{ width: 40, height: 40, borderRadius: 2, bgcolor: C.currentBg, color: C.remaining, display: "grid", placeItems: "center" }}>
                  <WarehouseOutlinedIcon />
                </Box>
                <Box>
                  <Typography variant="overline" fontWeight={800} color={C.muted} lineHeight={1}>
                    Shed
                  </Typography>
                  <Typography variant="h6" fontWeight={900} color={C.ink} lineHeight={1.2}>
                    {shed.shed}
                  </Typography>
                </Box>
              </Stack>
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <DrawerExportButton getSheets={getExportSheets} fileName={`shed-stock-${shed.shed}`} />
                <IconButton onClick={onClose} aria-label="Close">
                  <CloseIcon />
                </IconButton>
              </Stack>
            </Stack>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(4, 1fr)" }, gap: 1, mt: 1.5 }}>
              <Tile label="Sowed" value={shed.sowed} color={C.sowed} />
              <Tile
                label="Gone"
                value={shed.gone}
                color={C.gone}
                hint="Click to see orders, dispatch date and load date."
                onClick={n(shed.gone) && openGone ? () => openGone({ kind: "shed", shed }) : undefined}
              />
              <Tile label="To orders" value={shed.toOrders} color={C.orders} />
              <Tile label="Destroyed" value={shed.destroyed} color={C.destroyed} hint={n(shed.returned) > 0 ? `Returned from vehicles: ${fmt(shed.returned)}` : undefined} />
              <Tile label="Remaining" value={shed.remaining} color={C.remaining} hint="Sellable left: Expected − out (not ready). Ready lines: 90% of physical." />
              <Tile label="Current" value={shed.current} color={C.current} hint="Ready now — sellable after slot sync." />
              <Tile
                label="Mortality"
                value={shed.expectedMortality}
                color={C.muted}
                hint="Not ready: 10% of lagwad sowed on each line. Ready: 10% reserve on remaining."
              />
              <Tile
                label="Expected"
                value={shed.expected}
                color={C.expected}
                hint="Not ready: 90% of lagwad sowed (fixed). Ready: 0. Gets ready below uses 90% of remaining."
              />
            </Box>
            <Box mt={1.25}>
              <ReadySchedule schedule={shed.schedule} />
            </Box>
          </Box>

          <Box sx={{ p: 2, pb: 1 }}>
            <Stack direction="row" spacing={1.5} alignItems="center" justifyContent="space-between">
              <TextField
                size="small"
                placeholder="Search batch, plant, subtype"
                value={batchSearch}
                onChange={(event) => setBatchSearch(event.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                }}
                sx={{ width: 300, bgcolor: "#fff", borderRadius: 2 }}
              />
              <Typography variant="caption" color={C.muted} fontWeight={700}>
                {batches.length} batch{batches.length === 1 ? "" : "es"} · click a batch for its entries, ready dates and orders
              </Typography>
            </Stack>
          </Box>

          <Box sx={{ px: 2, pb: 2, flex: 1, minHeight: 0, overflow: "auto" }}>
            <BatchTable batches={batches} showReturned={showReturned} />
          </Box>
        </Box>
      ) : null}
    </Drawer>
  )
}

/* ───────────────────────── the tab ───────────────────────── */

export default function SowingShedStockTab() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [data, setData] = useState({ totals: null, sheds: [], today: "", generatedAt: "" })
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("stock")
  const [view, setView] = useState("shed")
  const [selectedName, setSelectedName] = useState("")
  const [gonePopup, setGonePopup] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const instance = NetworkManager(API.sowing.GET_CAPACITY_SHED_STOCK)
      const res = await instance.request({}, {})
      if (!res?.data?.success) throw new Error(res?.data?.message || "Could not load shed stock")
      setData({
        totals: res.data.totals || null,
        sheds: enrichData(res.data.sheds || [], res.data.today),
        today: res.data.today || "",
        generatedAt: res.data.generatedAt || "",
      })
    } catch (err) {
      setData({ totals: null, sheds: [], today: "", generatedAt: "" })
      setError(err?.response?.data?.message || err?.message || "Could not load shed stock")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const q = search.trim().toLowerCase()

  const shedRows = useMemo(
    () =>
      data.sheds.filter((shed) => {
        if (!shedVisible(shed, filter)) return false
        if (!q) return true
        return shed.shed.toLowerCase().includes(q) || shed.batches.some((batch) => batchVisible(batch, filter) && matchesSearch(batch, q))
      }),
    [data.sheds, filter, q]
  )

  const hasReturns = n(data.totals?.returned) > 0

  const batchRows = useMemo(() => shedRows.flatMap((shed) => shed.batches.filter((batch) => batchVisible(batch, filter) && (!q || shed.shed.toLowerCase().includes(q) || matchesSearch(batch, q)))), [shedRows, filter, q])

  const shedColumns = useMemo(
    () => [
      {
        key: "shed",
        label: "Shed",
        minWidth: 160,
        sortValue: (r) => r.shed,
        render: (r) => (
          <Stack direction="row" spacing={0.75} alignItems="center">
            <WarehouseOutlinedIcon sx={{ fontSize: 17, color: C.remaining }} />
            <b>{r.shed}</b>
          </Stack>
        ),
      },
      {
        key: "batches",
        label: "Batches",
        numeric: true,
        sortValue: (r) => (filter === "all" ? r.batchCount : r.activeBatchCount),
        render: (r) => <Num value={filter === "all" ? r.batchCount : r.activeBatchCount} color={C.ink} />,
        total: (rows) => fmt(rows.reduce((total, row) => total + n(filter === "all" ? row.batchCount : row.activeBatchCount), 0)),
      },
      { key: "sowed", label: "Sowed", numeric: true, render: (r) => <Num value={r.sowed} color={C.sowed} />, total: (rows) => fmt(sumOf(rows, "sowed")) },
      ...(hasReturns ? [returnedCol] : []),
      { key: "gone", label: "Gone", numeric: true, render: (r) => <GoneNum value={r.gone} scope={{ kind: "shed", shed: r }} />, total: (rows) => fmt(sumOf(rows, "gone")) },
      { key: "toOrders", label: "To orders", numeric: true, render: (r) => <Num value={r.toOrders} color={C.orders} />, total: (rows) => fmt(sumOf(rows, "toOrders")) },
      destroyedCol,
      { key: "remaining", label: "Remaining", numeric: true, render: (r) => <Num value={r.remaining} color={C.remaining} />, total: (rows) => fmt(sumOf(rows, "remaining")) },
      {
        key: "current",
        label: "Current (ready)",
        numeric: true,
        bg: C.currentBg,
        render: (r) => <Num value={r.current} color={C.current} />,
        total: (rows) => fmt(sumOf(rows, "current")),
      },
      mortalityCol,
      {
        key: "expected",
        label: "Expected",
        numeric: true,
        bg: C.expectedBg,
        render: (r) => <Num value={r.expected} color={C.expected} />,
        total: (rows) => fmt(sumOf(rows, "expected")),
      },
      { key: "nextReady", label: "Next ready", minWidth: 150, sortValue: (r) => r.nextReadyDay, render: (r) => <NextReady item={r.nextReady} /> },
      { key: "flow", label: "Flow", sortValue: (r) => (n(r.sowed) ? n(r.remaining) / n(r.sowed) : null), render: (r) => <FlowBar row={r} /> },
    ],
    [filter, hasReturns]
  )

  const selected = useMemo(() => data.sheds.find((shed) => shed.shed === selectedName) || null, [data.sheds, selectedName])
  const openGone = useCallback((scope) => setGonePopup(buildGonePopup(scope, data)), [data])

  const getExportSheets = () => [
    {
      title: "Sheds",
      headers: SHED_EXPORT_HEADERS,
      rows: shedRows.map(shedExportRow),
    },
    ...batchSheets(batchRows, true),
  ]

  return (
    <ReloadStock.Provider value={load}>
      <OpenGone.Provider value={openGone}>
      <Box sx={{ minHeight: "calc(100vh - 88px)", bgcolor: "#f4f7fb", mx: { xs: -1, md: -2 }, px: { xs: 1.5, md: 2.5 }, py: 2 }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "flex-end" }} justifyContent="space-between" mb={2}>
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: 800, letterSpacing: 0.6, color: C.muted, textTransform: "uppercase" }}>Sowing</Typography>
            <Typography sx={{ fontSize: 28, fontWeight: 900, color: C.ink, lineHeight: 1.15 }}>Shed-wise stock</Typography>
            <Typography variant="body2" color={C.muted} fontWeight={700} mt={0.4}>
              Shed stock: Current = ready sellable; Expected = not-ready sellable; Mortality = 10% reserve; Remaining = Current + Mortality + Expected (not-ready).
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center">
            {data.today ? <Chip size="small" label={`Today ${formatDate(data.today)}`} sx={{ fontWeight: 800, bgcolor: "#fff", border: `1px solid ${C.line}` }} /> : null}
            {data.generatedAt ? <Chip size="small" label={`Updated ${formatDateTime(data.generatedAt)}`} sx={{ fontWeight: 800, bgcolor: "#fff", border: `1px solid ${C.line}` }} /> : null}
          </Stack>
        </Stack>
        <SummaryStrip totals={data.totals} onGoneClick={() => openGone({ kind: "all" })} />

        <Stack direction={{ xs: "column", lg: "row" }} spacing={1.25} alignItems={{ lg: "center" }} justifyContent="space-between" mb={1.5}>
          <Stack direction="row" spacing={1.25} flexWrap="wrap" useFlexGap alignItems="center">
            <ToggleButtonGroup
              exclusive
              size="small"
              value={view}
              onChange={(_, value) => value && setView(value)}
              sx={{
                bgcolor: "#fff",
                "& .MuiToggleButton-root": { textTransform: "none", fontWeight: 800, px: 1.75, color: C.muted },
                "& .Mui-selected": { bgcolor: "#0f172a !important", color: "#fff !important" },
              }}
            >
              {VIEWS.map((item) => (
                <ToggleButton key={item.value} value={item.value}>
                  {item.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={filter}
              onChange={(_, value) => value && setFilter(value)}
              sx={{
                bgcolor: "#fff",
                "& .MuiToggleButton-root": { textTransform: "none", fontWeight: 800, px: 1.5, color: C.muted },
                "& .Mui-selected": { bgcolor: `${C.currentBg} !important`, color: "#166534 !important" },
              }}
            >
              {FILTERS.map((item) => (
                <ToggleButton key={item.value} value={item.value}>
                  {item.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>

          <Stack direction="row" spacing={1} alignItems="center">
            <TextField
              size="small"
              placeholder="Search shed, batch, plant"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
              sx={{ minWidth: 240, bgcolor: "#fff", borderRadius: 2 }}
            />
            <DrawerExportButton getSheets={getExportSheets} fileName="shed-wise-stock" disabled={loading || !shedRows.length} />
            <Tooltip title="Refresh">
              <span>
                <IconButton onClick={load} disabled={loading} aria-label="Refresh shed stock" sx={{ bgcolor: "#fff", border: `1px solid ${C.line}` }}>
                  <RefreshIcon />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </Stack>

        <Stack direction={{ xs: "column", md: "row" }} spacing={2} justifyContent="space-between" mb={1.25}>
          <Legend />
          <Typography variant="caption" color={C.muted} fontWeight={700}>
            <b style={{ color: C.current }}>Current</b> = ready now (same as slot Actual ready) ·{" "}
            <b style={{ color: C.expected }}>Expected</b> = not ready only (90% sellable) · ready lines = 0 ·{" "}
            <b style={{ color: C.muted }}>Mortality</b> = 10% reserve ·{" "}
            <b style={{ color: C.gone }}>Gone</b> = out from this Sunday (IST); older loads marked Before Sunday ·{" "}
            {view === "shed" ? "click a shed to open its batches" : "click a batch for its entries, ready dates and orders"} · click Gone for orders, dispatch date and load date · click a column to sort
          </Typography>
        </Stack>

        {error ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        ) : null}

        {loading ? (
          <Box display="flex" justifyContent="center" py={8}>
            <CircularProgress size={28} />
          </Box>
        ) : null}

        {!loading && !error ? (
          view === "shed" ? (
            <SortableTable
              columns={shedColumns}
              rows={shedRows}
              rowKey={(r) => r.shed}
              defaultSort={{ key: "remaining", dir: "desc" }}
              onRowClick={(row) => setSelectedName(row.shed)}
              showTotals
              maxHeight="calc(100vh - 430px)"
              emptyText="No sheds match this view."
            />
          ) : (
            <BatchTable batches={batchRows} showShed showReturned={hasReturns} maxHeight="calc(100vh - 430px)" />
          )
        ) : null}

        <ShedDrawer shed={selected} filter={filter} showReturned={hasReturns} onClose={() => setSelectedName("")} />
        <GoneOrdersDialog popup={gonePopup} onClose={() => setGonePopup(null)} />
      </Box>
      </OpenGone.Provider>
    </ReloadStock.Provider>
  )
}
