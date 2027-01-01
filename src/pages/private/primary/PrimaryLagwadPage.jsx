import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import SearchIcon from "@mui/icons-material/Search"
import RefreshIcon from "@mui/icons-material/Refresh"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import PrimaryLagwadEditDialog from "./PrimaryLagwadEditDialog"

const SIZE_TONE = {
  R1: { bg: "#e7f6ee", fg: "#146c43", bar: "#1f8a4c" },
  R2: { bg: "#e6f4f3", fg: "#0f5f5a", bar: "#0f766e" },
  R3: { bg: "#fbf3e4", fg: "#8a4b08", bar: "#c47a12" },
}

const FILTERS = [
  { id: "all", label: "All" },
  { id: "primary", label: "At primary" },
  { id: "sent", label: "On the way" },
  { id: "secondary", label: "At secondary" },
]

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
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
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

function groupEntries(rows) {
  const sorted = [...rows].sort((a, b) => stampOf(b.id) - stampOf(a.id) || String(a.size).localeCompare(String(b.size)))
  const groups = []
  for (const row of sorted) {
    const stamp = stampOf(row.id)
    const last = groups[groups.length - 1]
    const sameSlip =
      last &&
      last.batchId === row.batchId &&
      last.shed === (row.shed || "") &&
      last.sowDay === fmtDay(row.sowDate) &&
      Math.abs(last.stamp - stamp) <= 30
    if (sameSlip) {
      last.rows.push(row)
      continue
    }
    groups.push({
      key: row.id,
      batchId: row.batchId,
      stamp,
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

const TABLE_COLS = { xs: "1fr", md: "72px 1.15fr 1fr 1.2fr 1.15fr" }

function SizeRow({ row }) {
  const tone = SIZE_TONE[row.size] || SIZE_TONE.R1
  const stage = stageOf(row)
  const secondaryText =
    row.secondaryPlants > 0
      ? `${fmt(row.secondaryPlants)} in`
      : row.plantsSent > 0
        ? `${fmt(row.plantsSent)} sent`
        : "Waiting"
  const secondaryHint = row.secondaryShed
    ? row.secondaryShed
    : row.acknowledged
      ? "Accepted, not inward yet"
      : stage === "sent"
        ? "Waiting for secondary"
        : "Not sent"
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: TABLE_COLS,
        gap: { xs: 1.25, md: 1.5 },
        alignItems: "center",
        px: { xs: 1.5, md: 2 },
        py: 1.35,
        borderTop: "1px solid #eef1ea",
        bgcolor: "#fff",
        "&:hover": { bgcolor: "#fbfcf9" },
      }}
    >
      <Box
        sx={{
          width: 52,
          height: 34,
          borderRadius: 2,
          display: "grid",
          placeItems: "center",
          fontWeight: 800,
          fontSize: 13,
          color: tone.fg,
          bgcolor: tone.bg,
          borderLeft: `3px solid ${tone.bar}`,
        }}
      >
        {row.size || "—"}
      </Box>
      <Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: { md: "none" }, fontWeight: 700 }}>
          Lab
        </Typography>
        <Typography fontWeight={800} fontSize={16} letterSpacing={-0.2}>
          {fmtTray(row.trays || (row.bottlesUsed || 0) / 30)}
          <Typography component="span" color="text.secondary" fontWeight={700}>
            {" "}
            / {fmt(row.bottlesUsed)}
          </Typography>
        </Typography>
        <Typography variant="caption" color="text.secondary">
          trays / bottles
        </Typography>
      </Box>
      <Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: { md: "none" }, fontWeight: 700 }}>
          Sown
        </Typography>
        <Typography fontWeight={800} fontSize={16} letterSpacing={-0.2}>
          {fmt(row.expectedPlants)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          plants
        </Typography>
      </Box>
      <Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: { md: "none" }, fontWeight: 700 }}>
          Still here
        </Typography>
        <Typography fontWeight={800} fontSize={16} letterSpacing={-0.2} color="#1f7a4d">
          {fmt(row.plantsNotSent)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          can go {fmt(row.dispatchablePlants)}
        </Typography>
      </Box>
      <Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: { md: "none" }, fontWeight: 700 }}>
          Secondary
        </Typography>
        <Chip
          size="small"
          label={secondaryText}
          sx={{
            fontWeight: 800,
            height: 24,
            bgcolor: stage === "primary" ? "#f4f1e6" : "#e7f6ee",
            color: stage === "primary" ? "#8a5a10" : "#146c43",
          }}
        />
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.35 }}>
          {secondaryHint}
        </Typography>
      </Box>
    </Box>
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

  const totals = useMemo(
    () => ({
      slips: groups.length,
      bottles: filtered.reduce((sum, row) => sum + (row.bottlesUsed || 0), 0),
      plants: filtered.reduce((sum, row) => sum + (row.expectedPlants || 0), 0),
      still: filtered.reduce((sum, row) => sum + (row.plantsNotSent || 0), 0),
    }),
    [filtered, groups.length]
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
            One card is one sowing. R1, R2, and R3 stay together. Bottles leave the lab, plants sit at primary, then move to secondary.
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
      ) : groups.length === 0 ? (
        <Box sx={{ bgcolor: "#fff", borderRadius: 3, p: 4, border: "1px dashed #d5dfd4", textAlign: "center" }}>
          <Typography fontWeight={800}>No primary lagwad yet</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            A WhatsApp lagwad slip for your number shows up here as soon as it is saved.
          </Typography>
        </Box>
      ) : (
        groups.map((group) => {
          const reachedSecondary = group.sent > 0 || group.secondary > 0
          const title = [group.plant, group.subtype].filter(Boolean).join(" · ")
          return (
            <Box
              key={group.key}
              sx={{
                mb: 1.5,
                bgcolor: "#fff",
                borderRadius: 3,
                border: "1px solid #e4ebe3",
                overflow: "hidden",
                boxShadow: "0 10px 28px rgba(31, 60, 40, 0.05)",
              }}
            >
              <Box sx={{ px: 2, pt: 1.75, pb: 1.35, background: "linear-gradient(180deg, #f7fbf6 0%, #fff 100%)" }}>
                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1.25}>
                  <Box>
                    <Stack direction="row" spacing={1} alignItems="baseline">
                      <Typography variant="h5" fontWeight={800} letterSpacing={-0.5}>
                        {group.batchNumber || "Batch"}
                      </Typography>
                      <Typography color="text.secondary" fontWeight={600}>
                        {title}
                      </Typography>
                    </Stack>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                      <Chip size="small" label={`Sown ${fmtDay(group.sowDate)}`} sx={{ fontWeight: 700, bgcolor: "#fff", border: "1px solid #e4ebe3" }} />
                      {group.readyDate ? (
                        <Chip size="small" label={`Ready ${fmtDay(group.readyDate)}`} sx={{ fontWeight: 700, bgcolor: "#fff", border: "1px solid #e4ebe3" }} />
                      ) : null}
                      {(group.laboursLadies || group.laboursGents) ? (
                        <Chip
                          size="small"
                          label={`${fmt(group.laboursLadies)} ladies · ${fmt(group.laboursGents)} gents`}
                          sx={{ fontWeight: 700, bgcolor: "#fff", border: "1px solid #e4ebe3" }}
                        />
                      ) : null}
                      {group.bottles ? (
                        <Chip
                          size="small"
                          label={`Tray ${fmtTray(group.trays)}/${fmt(group.bottles)}`}
                          sx={{ fontWeight: 700, bgcolor: "#fff", border: "1px solid #e4ebe3" }}
                        />
                      ) : null}
                      {group.supervisorName ? (
                        <Chip size="small" label={group.supervisorName} sx={{ fontWeight: 700, bgcolor: "#fff", border: "1px solid #e4ebe3" }} />
                      ) : null}
                    </Stack>
                  </Box>
                  <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                    {group.shed ? (
                      <Chip size="small" label={group.shed} sx={{ fontWeight: 700, bgcolor: "#eef6ea", color: "#1f7a4d" }} />
                    ) : null}
                    <Chip
                      size="small"
                      label={reachedSecondary ? "Moving to secondary" : "At primary"}
                      sx={{
                        fontWeight: 700,
                        bgcolor: reachedSecondary ? "#e7f6ee" : "#f4f1e6",
                        color: reachedSecondary ? "#146c43" : "#8a5a10",
                      }}
                    />
                    <Button
                      size="small"
                      startIcon={<EditOutlinedIcon />}
                      onClick={() => setEditing(group)}
                      sx={{
                        textTransform: "none",
                        fontWeight: 800,
                        color: "#1f7a4d",
                        border: "1px solid #cfe0cc",
                        borderRadius: 1.5,
                        px: 1.25,
                        bgcolor: "#fff",
                      }}
                    >
                      Edit
                    </Button>
                  </Stack>
                </Stack>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.25 }}>
                  <Step index="1" label="Lab" active />
                  <Box sx={{ width: 22, height: 2, bgcolor: "#1f7a4d" }} />
                  <Step index="2" label="Primary" active />
                  <Box sx={{ width: 22, height: 2, bgcolor: reachedSecondary ? "#1f7a4d" : "#e6e8e3" }} />
                  <Step index="3" label="Secondary" active={reachedSecondary} />
                </Stack>
              </Box>
              <Box
                sx={{
                  display: { xs: "none", md: "grid" },
                  gridTemplateColumns: TABLE_COLS.md,
                  gap: 1.5,
                  px: 2,
                  py: 0.9,
                  bgcolor: "#f4f8f2",
                  color: "#5f6d62",
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: 0.3,
                  textTransform: "uppercase",
                }}
              >
                <span>Size</span>
                <span>Lab</span>
                <span>Sown</span>
                <span>Still here</span>
                <span>Secondary</span>
              </Box>
              {group.rows.map((row) => (
                <SizeRow key={row.id} row={row} />
              ))}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr 1fr", md: TABLE_COLS.md },
                  gap: 1.5,
                  px: 2,
                  py: 1.1,
                  bgcolor: "#f7faf6",
                  borderTop: "1px solid #e4ebe3",
                }}
              >
                <Typography variant="caption" fontWeight={800} color="#5f6d62" sx={{ display: { xs: "none", md: "block" } }}>
                  Total
                </Typography>
                <Typography fontWeight={800}>{fmtTray(group.trays)} / {fmt(group.bottles)}</Typography>
                <Typography fontWeight={800}>{fmt(group.plants)}</Typography>
                <Typography fontWeight={800} color="#1f7a4d">{fmt(group.still)}</Typography>
                <Typography fontWeight={800} sx={{ display: { xs: "none", md: "block" } }}>
                  {group.secondary > 0 ? `${fmt(group.secondary)} in` : group.sent > 0 ? `${fmt(group.sent)} sent` : "Waiting"}
                </Typography>
              </Box>
            </Box>
          )
        })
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
