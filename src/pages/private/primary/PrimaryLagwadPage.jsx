import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import SearchIcon from "@mui/icons-material/Search"
import RefreshIcon from "@mui/icons-material/Refresh"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import PrimaryLagwadEditDialog from "./PrimaryLagwadEditDialog"

const SIZE_TONE = {
  R1: { bg: "#e7f6ee", fg: "#146c43" },
  R2: { bg: "#e6f4f3", fg: "#0f5f5a" },
  R3: { bg: "#fbf3e4", fg: "#8a4b08" },
}

const FILTERS = [
  { id: "all", label: "All" },
  { id: "primary", label: "At primary" },
  { id: "sent", label: "On the way" },
  { id: "secondary", label: "At secondary" },
]

const COL_TINT = {
  batch: "#f7fee7",
  size: "#ffffff",
  sowDate: "#ecfdf5",
  readyDate: "#eef2ff",
  trays: "#eff6ff",
  sown: "#fffbeb",
  still: "#f0fdfa",
  canGo: "#eef2ff",
  secondary: "#fff7ed",
}

const cellSx = {
  borderRight: "1px solid #d1fae5",
  borderBottom: "1px solid #e2e8f0",
  fontSize: 12.5,
  py: 0.85,
  px: 1.15,
  whiteSpace: "nowrap",
  color: "#134e4a",
}

const headSx = {
  ...cellSx,
  fontWeight: 800,
  letterSpacing: 0.2,
  color: "#ecfeff",
  bgcolor: "#0f766e",
  borderBottom: "2px solid #115e59",
  borderRight: "1px solid rgba(255,255,255,0.12)",
}

function fmt(n) {
  return Math.floor(Number(n) || 0).toLocaleString("en-IN")
}

function fmtTray(n) {
  const value = Number(n) || 0
  if (Number.isInteger(value)) return value.toLocaleString("en-IN")
  return value.toLocaleString("en-IN", { maximumFractionDigits: 2 })
}

function fmtDay(value) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
}

function stampOf(id) {
  const n = parseInt(String(id || "").slice(0, 8), 16)
  return Number.isFinite(n) ? n : 0
}

function stageOf(row) {
  if ((row.secondaryPlants || 0) > 0) return "secondary"
  if ((row.plantsSent || 0) > 0) return "sent"
  return "primary"
}

function secondaryOf(row) {
  const stage = stageOf(row)
  const text =
    row.secondaryPlants > 0
      ? `${fmt(row.secondaryPlants)} in`
      : row.plantsSent > 0
        ? `${fmt(row.plantsSent)} sent`
        : "Waiting"
  const hint = row.secondaryShed
    ? row.secondaryShed
    : row.acknowledged
      ? "Accepted, not inward yet"
      : stage === "sent"
        ? "Waiting for secondary"
        : "Not sent"
  return { stage, text, hint }
}

function groupEntries(rows) {
  const sorted = [...rows].sort((a, b) => String(b.id).localeCompare(String(a.id)))
  const groups = []
  for (const row of sorted) {
    const last = groups[groups.length - 1]
    const sameSlip =
      last &&
      last.batchId === row.batchId &&
      last.shed === (row.shed || "") &&
      last.sowDay === fmtDay(row.sowDate) &&
      Math.abs(last.stamp - stampOf(row.id)) <= 30 &&
      !last.rows.some((item) => item.size === row.size)
    if (sameSlip) {
      last.rows.push(row)
      continue
    }
    groups.push({
      key: row.id,
      batchId: row.batchId,
      stamp: stampOf(row.id),
      shed: row.shed || "",
      sowDay: fmtDay(row.sowDate),
      batchNumber: row.batchNumber,
      plant: row.plant,
      subtype: row.subtype,
      sowDate: row.sowDate,
      readyDate: row.readyDate,
      supervisorName: row.supervisorName,
      laboursLadies: row.laboursLadies,
      laboursGents: row.laboursGents,
      rows: [row],
    })
  }
  for (const group of groups) {
    group.rows.sort((a, b) => String(a.size).localeCompare(String(b.size)))
    group.bottles = group.rows.reduce((sum, row) => sum + (row.bottlesUsed || 0), 0)
    group.trays = group.rows.reduce((sum, row) => sum + (Number(row.trays) || (row.bottlesUsed || 0) / 30), 0)
    group.plants = group.rows.reduce((sum, row) => sum + (row.expectedPlants || 0), 0)
    group.still = group.rows.reduce((sum, row) => sum + (row.plantsNotSent || 0), 0)
    group.canGo = group.rows.reduce((sum, row) => sum + (row.dispatchablePlants || 0), 0)
    group.sent = group.rows.reduce((sum, row) => sum + (row.plantsSent || 0), 0)
    group.secondary = group.rows.reduce((sum, row) => sum + (row.secondaryPlants || 0), 0)
  }
  return groups
}

function Step({ index, label, active }) {
  return (
    <Stack direction="row" spacing={0.75} alignItems="center">
      <Box
        sx={{
          width: 18,
          height: 18,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          fontSize: 11,
          fontWeight: 800,
          color: active ? "#fff" : "#8a9288",
          bgcolor: active ? "#1f7a4d" : "#e6e8e3",
        }}
      >
        {index}
      </Box>
      <Typography variant="caption" fontWeight={700} color={active ? "#1f7a4d" : "text.secondary"}>
        {label}
      </Typography>
    </Stack>
  )
}

export default function PrimaryLagwadPage() {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("all")
  const [editing, setEditing] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const inst = NetworkManager(API.PLANT_OUTWARD.PRIMARY_LAGWAD)
      const res = await inst.request()
      const data = res?.data?.data || res?.data || {}
      setEntries(Array.isArray(data.entries) ? data.entries : [])
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Could not load primary lagwad")
      setEntries([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return entries.filter((row) => {
      if (filter !== "all" && stageOf(row) !== filter) return false
      if (!q) return true
      return [row.batchNumber, row.plant, row.subtype, row.shed, row.size, row.supervisorName]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    })
  }, [entries, query, filter])

  const groups = useMemo(() => groupEntries(filtered), [filtered])
  const allGroups = useMemo(() => groupEntries(entries), [entries])
  const groupByRowId = useMemo(() => {
    const map = new Map()
    for (const group of allGroups) {
      for (const row of group.rows) map.set(row.id, group)
    }
    return map
  }, [allGroups])

  const totals = useMemo(
    () => ({
      slips: groups.length,
      bottles: filtered.reduce((sum, row) => sum + (row.bottlesUsed || 0), 0),
      plants: filtered.reduce((sum, row) => sum + (row.expectedPlants || 0), 0),
      still: filtered.reduce((sum, row) => sum + (row.plantsNotSent || 0), 0),
    }),
    [filtered, groups.length]
  )

  const tableRows = useMemo(
    () =>
      groups.flatMap((group) =>
        group.rows.map((row, index) => ({
          row,
          group,
          first: index === 0,
          span: group.rows.length,
        }))
      ),
    [groups]
  )

  return (
    <Box sx={{ minHeight: "100%", bgcolor: "#f3f6f0", px: { xs: 1.5, md: 3 }, py: { xs: 2, md: 3 } }}>
      <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={2} sx={{ mb: 2.5 }}>
        <Box>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.75 }}>
            <Step index="1" label="Lab" active />
            <Box sx={{ width: 18, height: 2, bgcolor: "#c9d5c8" }} />
            <Step index="2" label="Primary" active />
            <Box sx={{ width: 18, height: 2, bgcolor: "#c9d5c8" }} />
            <Step index="3" label="Secondary" active={totals.still < totals.plants} />
          </Stack>
          <Typography variant="h4" fontWeight={800} letterSpacing={-0.4}>
            Primary lagwad
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 560, mt: 0.5 }}>
            One row is one size. R1, R2, and R3 of the same sowing stay together. Bottles leave the lab, plants sit at primary, then move to secondary.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} alignItems="center">
          <TextField
            size="small"
            placeholder="Batch, plant, or shed"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            sx={{ minWidth: 220, bgcolor: "#fff", borderRadius: 2 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
          />
          <Button
            onClick={load}
            startIcon={<RefreshIcon />}
            sx={{ textTransform: "none", fontWeight: 700, color: "#1f7a4d" }}
          >
            Refresh
          </Button>
        </Stack>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
          gap: 1.25,
          mb: 2,
        }}
      >
        {[
          ["Sowings", fmt(totals.slips), "slips"],
          ["From lab", fmt(totals.bottles), "bottles"],
          ["Sown", fmt(totals.plants), "plants"],
          ["Still at primary", fmt(totals.still), "can be sent"],
        ].map(([label, value, hint]) => (
          <Box key={label} sx={{ bgcolor: "#fff", borderRadius: 3, px: 2, py: 1.5, border: "1px solid #e4ebe3" }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              {label}
            </Typography>
            <Typography variant="h5" fontWeight={800} letterSpacing={-0.4}>
              {value}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {hint}
            </Typography>
          </Box>
        ))}
      </Box>

      <Stack direction="row" spacing={0.75} sx={{ mb: 2 }}>
        {FILTERS.map((item) => (
          <Chip
            key={item.id}
            label={item.label}
            clickable
            onClick={() => setFilter(item.id)}
            sx={{
              fontWeight: 700,
              bgcolor: filter === item.id ? "#1f7a4d" : "#fff",
              color: filter === item.id ? "#fff" : "#3d4a40",
              border: "1px solid",
              borderColor: filter === item.id ? "#1f7a4d" : "#e4ebe3",
            }}
          />
        ))}
      </Stack>

      {loading ? (
        <Box sx={{ py: 8, display: "flex", justifyContent: "center" }}>
          <CircularProgress size={28} sx={{ color: "#1f7a4d" }} />
        </Box>
      ) : tableRows.length === 0 ? (
        <Box sx={{ bgcolor: "#fff", borderRadius: 3, p: 4, border: "1px dashed #d5dfd4", textAlign: "center" }}>
          <Typography fontWeight={800}>No primary lagwad yet</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            A WhatsApp lagwad slip for your number shows up here as soon as it is saved.
          </Typography>
        </Box>
      ) : (
        <TableContainer
          sx={{
            maxHeight: "68vh",
            borderRadius: 2,
            border: "1px solid #99f6e4",
            boxShadow: "inset 0 0 0 1px rgba(15,118,110,0.06)",
            background: "linear-gradient(180deg, #f0fdfa 0%, #ffffff 80px)",
          }}
        >
          <Table size="small" stickyHeader sx={{ minWidth: 1080, borderCollapse: "separate", borderSpacing: 0 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={headSx}>Batch</TableCell>
                <TableCell sx={headSx}>Size</TableCell>
                <TableCell sx={headSx}>Sow date</TableCell>
                <TableCell sx={headSx}>Ready date</TableCell>
                <TableCell sx={headSx} align="right">
                  Trays / bottles
                </TableCell>
                <TableCell sx={headSx} align="right">
                  Sown
                </TableCell>
                <TableCell sx={headSx} align="right">
                  Still here
                </TableCell>
                <TableCell sx={headSx} align="right">
                  Can go
                </TableCell>
                <TableCell sx={headSx}>Secondary</TableCell>
                <TableCell sx={{ ...headSx, width: 56 }} align="center" />
              </TableRow>
            </TableHead>
            <TableBody>
              {tableRows.map(({ row, group, first, span }, idx) => {
                const secondary = secondaryOf(row)
                const tone = SIZE_TONE[row.size] || SIZE_TONE.R1
                const plant = [group.plant, group.subtype].filter(Boolean).join(" · ")
                return (
                  <TableRow
                    key={row.id}
                    hover
                    sx={{
                      bgcolor: idx % 2 === 0 ? "#ffffff" : "#f0fdfa",
                      "&:hover": { bgcolor: "#ccfbf1" },
                    }}
                  >
                    {first ? (
                      <TableCell
                        rowSpan={span}
                        sx={{
                          ...cellSx,
                          bgcolor: COL_TINT.batch,
                          fontWeight: 800,
                          verticalAlign: "top",
                          whiteSpace: "normal",
                          minWidth: 180,
                        }}
                      >
                        <Typography sx={{ fontWeight: 800, fontSize: 13, color: "#134e4a", lineHeight: 1.25 }}>
                          {group.batchNumber || "Batch"}
                        </Typography>
                        <Typography sx={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>
                          {plant || "—"}
                        </Typography>
                        <Typography sx={{ fontSize: 11, color: "#64748b", mt: 0.35 }}>
                          {[group.shed, group.supervisorName].filter(Boolean).join(" · ") || "—"}
                        </Typography>
                      </TableCell>
                    ) : null}
                    <TableCell sx={{ ...cellSx, bgcolor: COL_TINT.size }}>
                      <Box
                        sx={{
                          display: "inline-flex",
                          px: 0.9,
                          py: 0.15,
                          borderRadius: 1,
                          fontWeight: 800,
                          fontSize: 12,
                          bgcolor: tone.bg,
                          color: tone.fg,
                        }}
                      >
                        {row.size || "—"}
                      </Box>
                    </TableCell>
                    <TableCell sx={{ ...cellSx, bgcolor: COL_TINT.sowDate, fontWeight: 800, color: "#047857" }}>
                      {fmtDay(row.sowDate)}
                    </TableCell>
                    <TableCell sx={{ ...cellSx, bgcolor: COL_TINT.readyDate, fontWeight: 800, color: "#3730a3" }}>
                      {fmtDay(row.readyDate)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        ...cellSx,
                        bgcolor: COL_TINT.trays,
                        fontWeight: 800,
                        color: "#1d4ed8",
                        fontFamily: "ui-monospace, Menlo, monospace",
                        fontSize: 12,
                      }}
                    >
                      {fmtTray(row.trays || (row.bottlesUsed || 0) / 30)} / {fmt(row.bottlesUsed)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ ...cellSx, bgcolor: COL_TINT.sown, fontWeight: 900, color: "#b45309", fontVariantNumeric: "tabular-nums" }}
                    >
                      {fmt(row.expectedPlants)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ ...cellSx, bgcolor: COL_TINT.still, fontWeight: 900, color: "#0f766e", fontVariantNumeric: "tabular-nums" }}
                    >
                      {fmt(row.plantsNotSent)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ ...cellSx, bgcolor: COL_TINT.canGo, fontWeight: 900, color: "#3730a3", fontVariantNumeric: "tabular-nums" }}
                    >
                      {fmt(row.dispatchablePlants)}
                    </TableCell>
                    <TableCell sx={{ ...cellSx, bgcolor: COL_TINT.secondary, whiteSpace: "normal" }}>
                      <Typography
                        sx={{
                          fontWeight: 800,
                          fontSize: 12.5,
                          color: secondary.stage === "primary" ? "#b45309" : "#0f766e",
                        }}
                      >
                        {secondary.text}
                      </Typography>
                      <Typography sx={{ fontSize: 11, color: "#64748b" }}>{secondary.hint}</Typography>
                    </TableCell>
                    {first ? (
                      <TableCell
                        rowSpan={span}
                        align="center"
                        sx={{ ...cellSx, bgcolor: "#fff", verticalAlign: "middle", px: 0.25 }}
                      >
                        <Tooltip title="Edit lagwad">
                          <IconButton
                            size="small"
                            aria-label="Edit lagwad"
                            onClick={() => setEditing(groupByRowId.get(row.id) || group)}
                            sx={{ p: 0.25, color: "#0f766e" }}
                          >
                            <EditOutlinedIcon sx={{ fontSize: 18 }} />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    ) : null}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <PrimaryLagwadEditDialog
        group={editing}
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        onSaved={() => {
          Toast.success("Lagwad updated")
          load()
        }}
      />
    </Box>
  )
}
