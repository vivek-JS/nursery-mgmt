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

const LINE = "1px solid #dce6da"

const thSx = {
  px: 1.5,
  py: 1.05,
  bgcolor: "#eef5eb",
  color: "#4f6154",
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: 0.4,
  textTransform: "uppercase",
  borderBottom: LINE,
  borderRight: LINE,
  whiteSpace: "nowrap",
  "&:last-of-type": { borderRight: 0 },
}

const tdSx = {
  px: 1.5,
  py: 1.05,
  borderBottom: LINE,
  borderRight: LINE,
  verticalAlign: "middle",
  fontVariantNumeric: "tabular-nums",
  "&:last-of-type": { borderRight: 0 },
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

function SizeBadge({ size }) {
  const tone = SIZE_TONE[size] || SIZE_TONE.R1
  return (
    <Box
      sx={{
        width: 44,
        height: 28,
        borderRadius: 1.25,
        display: "inline-grid",
        placeItems: "center",
        fontWeight: 800,
        fontSize: 12,
        color: tone.fg,
        bgcolor: tone.bg,
        borderLeft: `3px solid ${tone.bar}`,
      }}
    >
      {size || "—"}
    </Box>
  )
}

function Amount({ value, hint, color = "#163024", align = "right" }) {
  return (
    <Box sx={{ textAlign: align }}>
      <Typography sx={{ fontWeight: 800, fontSize: 15, letterSpacing: -0.2, color, fontVariantNumeric: "tabular-nums", lineHeight: 1.2 }}>
        {value}
      </Typography>
      {hint ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.15 }}>
          {hint}
        </Typography>
      ) : null}
    </Box>
  )
}

function MobileSizeCard({ row }) {
  const secondary = secondaryOf(row)
  return (
    <Box sx={{ px: 1.5, py: 1.25, borderTop: LINE }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
        <SizeBadge size={row.size} />
        <Chip
          size="small"
          label={secondary.text}
          sx={{
            fontWeight: 800,
            height: 22,
            bgcolor: secondary.stage === "primary" ? "#f4f1e6" : "#e7f6ee",
            color: secondary.stage === "primary" ? "#8a5a10" : "#146c43",
          }}
        />
      </Stack>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          border: LINE,
          borderRadius: 1.5,
          overflow: "hidden",
          "& > *": { px: 1.15, py: 0.9, borderRight: LINE, borderBottom: LINE },
          "& > *:nth-of-type(2n)": { borderRight: 0 },
          "& > *:nth-of-type(n+3)": { borderBottom: 0 },
        }}
      >
        <Amount
          align="left"
          value={`${fmtTray(row.trays || (row.bottlesUsed || 0) / 30)} / ${fmt(row.bottlesUsed)}`}
          hint="trays / bottles"
        />
        <Amount align="left" value={fmt(row.expectedPlants)} hint="sown" />
        <Amount align="left" color="#1f7a4d" value={fmt(row.plantsNotSent)} hint="still here" />
        <Amount align="left" value={fmt(row.dispatchablePlants)} hint="can go" />
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.85 }}>
        {secondary.hint}
      </Typography>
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
          const meta = [
            `Sown ${fmtDay(group.sowDate)}`,
            group.readyDate ? `Ready ${fmtDay(group.readyDate)}` : null,
            group.laboursLadies || group.laboursGents
              ? `${fmt(group.laboursLadies)} ladies · ${fmt(group.laboursGents)} gents`
              : null,
            group.bottles ? `${fmtTray(group.trays)} trays / ${fmt(group.bottles)} bottles` : null,
            group.supervisorName || null,
          ].filter(Boolean)
          return (
            <Box
              key={group.key}
              sx={{
                mb: 1.5,
                bgcolor: "#fff",
                borderRadius: 2.5,
                border: "1px solid #e4ebe3",
                overflow: "hidden",
                boxShadow: "0 8px 22px rgba(31, 60, 40, 0.04)",
              }}
            >
              <Stack
                direction={{ xs: "column", sm: "row" }}
                justifyContent="space-between"
                spacing={1.25}
                sx={{ px: 1.75, py: 1.35, bgcolor: "#f8fbf6", borderBottom: "1px solid #e4ebe3" }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Stack direction="row" spacing={1} alignItems="baseline">
                    <Typography sx={{ fontWeight: 800, fontSize: 20, letterSpacing: -0.4, color: "#163024" }}>
                      {group.batchNumber || "Batch"}
                    </Typography>
                    <Typography color="text.secondary" fontWeight={600} fontSize={14}>
                      {title}
                    </Typography>
                  </Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
                    {meta.join("  ·  ")}
                  </Typography>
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

              <Box sx={{ display: { xs: "block", md: "none" } }}>
                {group.rows.map((row) => (
                  <MobileSizeCard key={row.id} row={row} />
                ))}
                <Box sx={{ px: 1.5, py: 1.1, bgcolor: "#f4f8f2", borderTop: LINE }}>
                  <Typography fontWeight={800} fontSize={14}>
                    Total {fmtTray(group.trays)} / {fmt(group.bottles)} · {fmt(group.plants)} sown · {fmt(group.still)} still here
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ display: { xs: "none", md: "block" }, overflowX: "auto", px: 1.25, py: 1.15, bgcolor: "#fbfcf9" }}>
                <Box
                  component="table"
                  sx={{
                    width: "100%",
                    borderCollapse: "separate",
                    borderSpacing: 0,
                    tableLayout: "fixed",
                    border: LINE,
                    borderRadius: 1.5,
                    overflow: "hidden",
                    bgcolor: "#fff",
                  }}
                >
                  <Box component="colgroup">
                    <Box component="col" sx={{ width: 84 }} />
                    <Box component="col" sx={{ width: 168 }} />
                    <Box component="col" sx={{ width: 128 }} />
                    <Box component="col" sx={{ width: 128 }} />
                    <Box component="col" sx={{ width: 120 }} />
                    <Box component="col" />
                  </Box>
                  <Box component="thead">
                    <Box component="tr">
                      <Box component="th" sx={{ ...thSx, textAlign: "left" }}>
                        Size
                      </Box>
                      <Box component="th" sx={{ ...thSx, textAlign: "right" }}>
                        Trays / bottles
                      </Box>
                      <Box component="th" sx={{ ...thSx, textAlign: "right" }}>
                        Sown
                      </Box>
                      <Box component="th" sx={{ ...thSx, textAlign: "right" }}>
                        Still here
                      </Box>
                      <Box component="th" sx={{ ...thSx, textAlign: "right" }}>
                        Can go
                      </Box>
                      <Box component="th" sx={{ ...thSx, textAlign: "left", pl: 2 }}>
                        Secondary
                      </Box>
                    </Box>
                  </Box>
                  <Box component="tbody">
                    {group.rows.map((row, index) => {
                      const secondary = secondaryOf(row)
                      return (
                        <Box
                          component="tr"
                          key={row.id}
                          sx={{
                            bgcolor: index % 2 ? "#fbfcf9" : "#fff",
                            "&:hover": { bgcolor: "#f4f8f2" },
                          }}
                        >
                          <Box component="td" sx={tdSx}>
                            <SizeBadge size={row.size} />
                          </Box>
                          <Box component="td" sx={tdSx}>
                            <Amount value={`${fmtTray(row.trays || (row.bottlesUsed || 0) / 30)} / ${fmt(row.bottlesUsed)}`} />
                          </Box>
                          <Box component="td" sx={tdSx}>
                            <Amount value={fmt(row.expectedPlants)} />
                          </Box>
                          <Box component="td" sx={tdSx}>
                            <Amount color="#1f7a4d" value={fmt(row.plantsNotSent)} />
                          </Box>
                          <Box component="td" sx={tdSx}>
                            <Amount value={fmt(row.dispatchablePlants)} />
                          </Box>
                          <Box component="td" sx={{ ...tdSx, pl: 2 }}>
                            <Chip
                              size="small"
                              label={secondary.text}
                              sx={{
                                fontWeight: 800,
                                height: 22,
                                bgcolor: secondary.stage === "primary" ? "#f4f1e6" : "#e7f6ee",
                                color: secondary.stage === "primary" ? "#8a5a10" : "#146c43",
                              }}
                            />
                            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.35 }}>
                              {secondary.hint}
                            </Typography>
                          </Box>
                        </Box>
                      )
                    })}
                  </Box>
                  <Box component="tfoot">
                    <Box component="tr" sx={{ bgcolor: "#f4f8f2" }}>
                      <Box component="td" sx={{ ...tdSx, borderBottom: 0, borderTop: "2px solid #c9d8c6", fontWeight: 800, color: "#5c6b60", fontSize: 12 }}>
                        Total
                      </Box>
                      <Box component="td" sx={{ ...tdSx, borderBottom: 0, borderTop: "2px solid #c9d8c6" }}>
                        <Amount value={`${fmtTray(group.trays)} / ${fmt(group.bottles)}`} />
                      </Box>
                      <Box component="td" sx={{ ...tdSx, borderBottom: 0, borderTop: "2px solid #c9d8c6" }}>
                        <Amount value={fmt(group.plants)} />
                      </Box>
                      <Box component="td" sx={{ ...tdSx, borderBottom: 0, borderTop: "2px solid #c9d8c6" }}>
                        <Amount color="#1f7a4d" value={fmt(group.still)} />
                      </Box>
                      <Box component="td" sx={{ ...tdSx, borderBottom: 0, borderTop: "2px solid #c9d8c6" }}>
                        <Amount value={fmt(group.canGo)} />
                      </Box>
                      <Box component="td" sx={{ ...tdSx, borderBottom: 0, borderTop: "2px solid #c9d8c6", pl: 2 }}>
                        <Amount
                          align="left"
                          value={group.secondary > 0 ? `${fmt(group.secondary)} in` : group.sent > 0 ? `${fmt(group.sent)} sent` : "Waiting"}
                        />
                      </Box>
                    </Box>
                  </Box>
                </Box>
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
