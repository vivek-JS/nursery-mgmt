import React, { useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControl,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from "@mui/material"
import SearchIcon from "@mui/icons-material/Search"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import CollectionExcessPopup from "../../order/CollectionExcessPopup"
import MortalityCoverDialog from "./MortalityCoverDialog"

const IST = "Asia/Kolkata"
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const PLANT_COLORS = ["#0f766e", "#1d4ed8", "#7c3aed", "#b45309", "#be123c", "#0e7490", "#166534", "#9a3412"]

function plantColor(name) {
  let hash = 0
  const text = String(name || "")
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0
  return PLANT_COLORS[hash % PLANT_COLORS.length]
}

function fmtDay(value) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-IN", {
    timeZone: IST,
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function fmtSow(value) {
  const match = String(value || "").match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (!match) return value || "—"
  return `${match[1]} ${MONTHS[Number(match[2]) - 1] || match[2]} ${match[3]}`
}

function lateMeta(days) {
  if (days == null) return { label: "No date", bg: "#e2e8f0", color: "#334155", row: "#f8fafc" }
  if (days < 0) return { label: `${Math.abs(days)}d late`, bg: "#fecaca", color: "#991b1b", row: "#fff1f2" }
  if (days === 0) return { label: "Sow today", bg: "#fde68a", color: "#92400e", row: "#fffbeb" }
  return { label: `in ${days}d`, bg: "#bbf7d0", color: "#166534", row: "#f0fdf4" }
}

function fmtNum(n) {
  return (Number(n) || 0).toLocaleString("en-IN")
}

function bookingDateRaw(row) {
  return row?.bookingDate ?? row?.orderBookingDate ?? row?.createdAt ?? null
}

const SOW_DAY_OPTIONS = [
  { id: "all", label: "All" },
  { id: -3, label: "−3d" },
  { id: -2, label: "−2d" },
  { id: -1, label: "−1d" },
  { id: 0, label: "Today" },
  { id: 1, label: "+1d" },
  { id: 2, label: "+2d" },
  { id: 3, label: "+3d" },
]
const COVER_WINDOW_DAYS = 3

const COLUMNS = [
  { id: "orderNumber", label: "Order", numeric: true },
  { id: "farmerName", label: "Farmer" },
  { id: "plantName", label: "Variety" },
  { id: "subtypeName", label: "Subtype" },
  { id: "remainingPlants", label: "Plants", numeric: true, align: "right" },
  { id: "status", label: "Sow" },
  { id: "bookingDate", label: "Book date", minWidth: 108 },
  { id: "deliveryDate", label: "Delivery" },
  { id: "daysUntilSow", label: "Sow date" },
  { id: "daysUntilSow", label: "Late", sortId: "late" },
  { id: "cover", label: "Cover", sortId: "cover" },
]

function compareRows(a, b, key, dir) {
  const sign = dir === "desc" ? -1 : 1
  const av = a[key]
  const bv = b[key]
  const field = key === "late" ? "daysUntilSow" : key
  const left = key === "late" ? a.daysUntilSow : av
  const right = key === "late" ? b.daysUntilSow : bv
  if (field === "daysUntilSow") {
    return ((left ?? 99999) - (right ?? 99999)) * sign
  }
  if (key === "remainingPlants" || key === "orderNumber") {
    return ((Number(av) || 0) - (Number(bv) || 0)) * sign
  }
  if (key === "deliveryDate" || key === "bookingDate") {
    return (new Date(av || 0).getTime() - new Date(bv || 0).getTime()) * sign
  }
  return String(av || "").localeCompare(String(bv || ""), "en", { sensitivity: "base" }) * sign
}

function Stat({ label, value, bg, color }) {
  return (
    <Box sx={{ px: 1.5, py: 1, borderRadius: 2, bgcolor: bg, minWidth: 108 }}>
      <Typography fontSize="0.68rem" fontWeight={700} color={color} letterSpacing={0.3}>
        {label}
      </Typography>
      <Typography fontSize="1.25rem" fontWeight={800} color={color} lineHeight={1.15}>
        {fmtNum(value)}
      </Typography>
    </Box>
  )
}

export default function UnsownSowBoard({ refreshToken = 0 }) {
  const [rows, setRows] = useState([])
  const [plantCatalog, setPlantCatalog] = useState([])
  const [counts, setCounts] = useState({ need: 0, partial: 0, progress: 0, late: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [plantId, setPlantId] = useState("all")
  const [subtypeId, setSubtypeId] = useState("all")
  const [status, setStatus] = useState("all")
  const [search, setSearch] = useState("")
  const [sortKey, setSortKey] = useState("daysUntilSow")
  const [sortDir, setSortDir] = useState("asc")
  const [sowWindow, setSowWindow] = useState("all")
  const [cover, setCover] = useState({
    open: false,
    row: null,
    preview: null,
    need: 0,
    saving: false,
    checkingId: "",
  })
  const [mortalityRow, setMortalityRow] = useState(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        setError("")
        const instance = NetworkManager(API.sowing.GET_UNSOWN_SOW_BOARD)
        const res = await instance.request()
        if (cancelled) return
        if (!res?.success) {
          setRows([])
          setPlantCatalog([])
          setError(res?.message || "Could not load not-sown orders.")
          return
        }
        const body = res?.data && typeof res.data === "object" ? res.data : {}
        const list = Array.isArray(body.data)
          ? body.data
          : Array.isArray(body)
            ? body
            : []
        setRows(list)
        setPlantCatalog(Array.isArray(body.plants) ? body.plants : [])
        setCounts(body.counts || { need: 0, partial: 0, progress: 0, late: 0 })
      } catch {
        if (!cancelled) {
          setRows([])
          setPlantCatalog([])
          setError("Could not load not-sown orders.")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [refreshToken])

  // Prefer full CMS catalog from API; fall back to subtypes present on open rows.
  const plants = useMemo(() => {
    if (plantCatalog.length) {
      return plantCatalog.map((plant) => ({
        id: plant.id,
        name: plant.name,
        subtypes: (plant.subtypes || []).map((sub) => ({
          id: sub.id,
          name: sub.name,
          openOrders: Number(sub.openOrders) || 0,
        })),
      }))
    }
    const map = new Map()
    rows.forEach((row) => {
      if (!map.has(row.plantId)) map.set(row.plantId, { id: row.plantId, name: row.plantName, subtypes: new Map() })
      if (row.subtypeId) {
        const plant = map.get(row.plantId)
        const prev = plant.subtypes.get(row.subtypeId) || { name: row.subtypeName, openOrders: 0 }
        plant.subtypes.set(row.subtypeId, {
          name: row.subtypeName || prev.name,
          openOrders: prev.openOrders + 1,
        })
      }
    })
    return [...map.values()]
      .map((plant) => ({
        ...plant,
        subtypes: [...plant.subtypes.entries()]
          .map(([id, meta]) => ({ id, name: meta.name, openOrders: meta.openOrders }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [plantCatalog, rows])

  const subtypes = useMemo(() => {
    if (plantId === "all") {
      const map = new Map()
      plants.forEach((plant) =>
        plant.subtypes.forEach((sub) => {
          const prev = map.get(sub.id)
          map.set(sub.id, {
            id: sub.id,
            name: sub.name,
            openOrders: (prev?.openOrders || 0) + (Number(sub.openOrders) || 0),
          })
        })
      )
      return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
    }
    return plants.find((plant) => plant.id === plantId)?.subtypes || []
  }, [plants, plantId])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = rows.filter((row) => {
      if (plantId !== "all" && row.plantId !== plantId) return false
      if (subtypeId !== "all" && row.subtypeId !== subtypeId) return false
      if (status !== "all" && row.status !== status) return false
      if (sowWindow !== "all" && row.daysUntilSow !== sowWindow) return false
      if (!q) return true
      return (
        String(row.orderNumber || "").includes(q) ||
        String(row.farmerName || "").toLowerCase().includes(q) ||
        String(row.plantName || "").toLowerCase().includes(q) ||
        String(row.subtypeName || "").toLowerCase().includes(q)
      )
    })
    filtered.sort((a, b) => compareRows(a, b, sortKey, sortDir))
    return filtered
  }, [rows, plantId, subtypeId, status, sowWindow, search, sortKey, sortDir])

  const visibleLate = visible.filter((row) => row.daysUntilSow != null && row.daysUntilSow < 0).length

  const openCover = async (row) => {
    const need = Math.max(0, Number(row.remainingPlants) || 0)
    if (!row?.orderId || !row.deliveryDate || need <= 0) {
      Toast.error("This order has no plants left to cover")
      return
    }
    setCover({ open: true, row, preview: null, need, saving: false, checkingId: "" })
  }

  const closeCover = () => {
    if (cover.saving) return
    setCover({ open: false, row: null, preview: null, need: 0, saving: false, checkingId: "" })
  }

  const finishCovered = (row) => {
    setRows((prev) => prev.filter((item) => item.orderId !== row.orderId))
    setCounts((prev) => ({
      need: prev.need - (row.status === "need" ? 1 : 0),
      partial: prev.partial - (row.status === "partial" ? 1 : 0),
      progress: prev.progress - (row.status === "progress" ? 1 : 0),
      late: prev.late - (row.daysUntilSow != null && row.daysUntilSow < 0 ? 1 : 0),
    }))
  }

  const handleCover = async (picks, _rowPicks, windowDays, pastWindowDays, allSowings) => {
    const row = cover.row
    if (!row || !picks?.length) return
    setCover((prev) => ({ ...prev, saving: true }))
    try {
      const instance = NetworkManager(API.sowing.COVER_ORDER_FROM_ENTRIES)
      const res = await instance.request(
        {
          picks: picks.map((pick) => ({ entryId: pick.entryId, plants: pick.plants })),
          windowDays: windowDays || 15,
          pastWindowDays: pastWindowDays || 3,
          ...(allSowings ? { allSowings: true } : {}),
        },
        [row.orderId]
      )
      if (!res?.success) throw new Error(res?.message || "Cover failed")
      Toast.success(res.message || `Order #${row.orderNumber} covered from excess`)
      finishCovered(row)
      setCover({ open: false, row: null, preview: null, need: 0, saving: false, checkingId: "" })
    } catch (err) {
      Toast.error(err?.message || "Cover failed")
      setCover((prev) => ({ ...prev, saving: false }))
    }
  }

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"))
      return
    }
    setSortKey(key)
    setSortDir(key === "daysUntilSow" ? "asc" : "asc")
  }

  return (
    <Box>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.25} alignItems={{ md: "center" }} mb={2}>
        <Box flex={1}>
          <Typography fontWeight={800} fontSize="1.05rem" color="#0f766e">
            Not sown orders
          </Typography>
          <Typography variant="caption" color="text.secondary" fontWeight={600}>
            Need sow / partial / in progress (accepted through dispatch process, not dispatched) · cover from excess, or finish a partial from its sowing mortality
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Stat label="NEED SOW" value={counts.need} bg="#ffe4e6" color="#9f1239" />
          <Stat label="PARTIAL" value={counts.partial} bg="#fef3c7" color="#92400e" />
          <Stat label="IN PROGRESS" value={counts.progress} bg="#dbeafe" color="#1d4ed8" />
          <Stat label="LATE" value={counts.late} bg="#fee2e2" color="#991b1b" />
          <Stat label="SHOWING" value={visible.length} bg="#ccfbf1" color="#115e59" />
        </Stack>
      </Stack>

      <Stack direction={{ xs: "column", md: "row" }} spacing={1.25} mb={1.5}>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel>Variety</InputLabel>
          <Select
            label="Variety"
            value={plantId}
            onChange={(e) => {
              setPlantId(e.target.value)
              setSubtypeId("all")
            }}
          >
            <MenuItem value="all">All varieties</MenuItem>
            {plants.map((plant) => (
              <MenuItem key={plant.id} value={plant.id}>
                {plant.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel>Subtype</InputLabel>
          <Select label="Subtype" value={subtypeId} onChange={(e) => setSubtypeId(e.target.value)}>
            <MenuItem value="all">All subtypes</MenuItem>
            {subtypes.map((sub) => (
              <MenuItem key={sub.id} value={sub.id}>
                {sub.name}
                {Number(sub.openOrders) > 0 ? ` · ${sub.openOrders}` : " · 0"}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Stack direction="row" spacing={0.75} alignItems="center">
          {[
            ["all", "All"],
            ["need", "Need sow"],
            ["partial", "Partial"],
            ["progress", "In progress"],
          ].map(([id, label]) => (
            <Chip
              key={id}
              label={label}
              size="small"
              onClick={() => setStatus(id)}
              sx={{
                fontWeight: 800,
                bgcolor:
                  status === id
                    ? id === "partial"
                      ? "#b45309"
                      : id === "need"
                        ? "#be123c"
                        : id === "progress"
                          ? "#1d4ed8"
                          : "#0f766e"
                    : "#f1f5f9",
                color: status === id ? "#fff" : "#334155",
              }}
            />
          ))}
        </Stack>
        <TextField
          size="small"
          placeholder="Order, farmer, variety"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 220, ml: { md: "auto" } }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
        />
      </Stack>

      <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap mb={1.5}>
        <Typography variant="caption" fontWeight={800} color="text.secondary">
          Sow date
        </Typography>
        {SOW_DAY_OPTIONS.map((opt) => {
          const selected = sowWindow === opt.id
          return (
            <Chip
              key={String(opt.id)}
              size="small"
              label={opt.label}
              onClick={() => setSowWindow(opt.id)}
              sx={{
                fontWeight: 800,
                bgcolor: selected ? "#0f766e" : "#fff",
                color: selected ? "#fff" : "#134e4a",
                border: "1px solid",
                borderColor: selected ? "#0f766e" : "#99f6e4",
              }}
            />
          )
        })}
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          {error}
        </Alert>
      )}

      <TableContainer
        sx={{
          borderRadius: 2,
          border: "1px solid #e2e8f0",
          maxHeight: "calc(100vh - 280px)",
          overflowX: "auto",
        }}
      >
        <Table stickyHeader size="small" sx={{ minWidth: 1180 }}>
          <TableHead>
            <TableRow>
              {COLUMNS.map((col) => {
                const key = col.sortId || col.id
                return (
                  <TableCell
                    key={`${col.id}-${col.label}`}
                    align={col.align || "left"}
                    sortDirection={sortKey === key ? sortDir : false}
                    sx={{
                      bgcolor: "#0f766e",
                      color: "#fff",
                      fontWeight: 800,
                      whiteSpace: "nowrap",
                      ...(col.minWidth ? { minWidth: col.minWidth } : null),
                    }}
                  >
                    <TableSortLabel
                      active={sortKey === key}
                      direction={sortKey === key ? sortDir : "asc"}
                      onClick={() => toggleSort(key)}
                      sx={{
                        color: "#fff !important",
                        "& .MuiTableSortLabel-icon": { color: "#fff !important" },
                      }}
                    >
                      {col.label}
                    </TableSortLabel>
                  </TableCell>
                )
              })}
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={11} align="center" sx={{ py: 6 }}>
                  <CircularProgress size={28} />
                </TableCell>
              </TableRow>
            )}
            {!loading && visible.length === 0 && (
              <TableRow>
                <TableCell colSpan={11} align="center" sx={{ py: 5, color: "text.secondary", fontWeight: 700 }}>
                  No not-sown, partial, or in-progress orders for this filter.
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              visible.map((row) => {
                const late = lateMeta(row.daysUntilSow)
                const color = plantColor(row.plantName)
                return (
                  <TableRow key={row.orderId} hover sx={{ bgcolor: late.row }}>
                    <TableCell sx={{ fontWeight: 800 }}>#{row.orderNumber}</TableCell>
                    <TableCell sx={{ fontWeight: 700, maxWidth: 180 }}>{row.farmerName || "—"}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={row.plantName || "—"}
                        sx={{ bgcolor: color, color: "#fff", fontWeight: 800, height: 22 }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, color: "#334155" }}>{row.subtypeName || "—"}</TableCell>
                    <TableCell align="right">
                      <Typography fontWeight={800} fontSize="0.85rem">
                        {fmtNum(row.remainingPlants)}
                      </Typography>
                      {row.status === "partial" && (
                        <Typography fontSize="0.68rem" color="#92400e" fontWeight={700}>
                          {fmtNum(row.coveredPlants)} held
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={
                          row.status === "progress" ? "In progress" : row.status === "partial" ? "Partial sow" : "Need sow"
                        }
                        sx={{
                          height: 22,
                          fontWeight: 800,
                          bgcolor:
                            row.status === "progress" ? "#1d4ed8" : row.status === "partial" ? "#f59e0b" : "#e11d48",
                          color: "#fff",
                        }}
                      />
                      {row.status === "progress" && row.requestNumber ? (
                        <Typography fontSize="0.68rem" color="#1d4ed8" fontWeight={700} mt={0.25}>
                          {row.requestNumber}
                        </Typography>
                      ) : null}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: "nowrap", minWidth: 108 }}>
                      {fmtDay(bookingDateRaw(row))}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>{fmtDay(row.deliveryDate)}</TableCell>
                    <TableCell sx={{ fontWeight: 800, whiteSpace: "nowrap", color: "#0f172a" }}>
                      {fmtSow(row.sowByDate)}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={late.label}
                        sx={{ height: 22, fontWeight: 800, bgcolor: late.bg, color: late.color }}
                      />
                    </TableCell>
                    <TableCell>
                      {row.status === "progress" ? (
                        <Typography fontSize="0.75rem" fontWeight={800} color="#1d4ed8">
                          Sowing now
                        </Typography>
                      ) : (
                        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Button
                            size="small"
                            variant="contained"
                            disabled={cover.checkingId === row.orderId || cover.saving}
                            onClick={() => openCover(row)}
                            sx={{
                              textTransform: "none",
                              fontWeight: 800,
                              whiteSpace: "nowrap",
                              bgcolor: "#b45309",
                              "&:hover": { bgcolor: "#92400e" },
                            }}
                          >
                            {cover.checkingId === row.orderId ? "Checking…" : "Cover from excess"}
                          </Button>
                          {row.status === "partial" ? (
                            <Button
                              size="small"
                              variant="contained"
                              disableElevation
                              onClick={() => setMortalityRow(row)}
                              sx={{
                                textTransform: "none",
                                fontWeight: 800,
                                whiteSpace: "nowrap",
                                bgcolor: "#9f1239",
                                "&:hover": { bgcolor: "#881337" },
                              }}
                            >
                              Cover from mortality
                            </Button>
                          ) : null}
                        </Stack>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
          </TableBody>
        </Table>
      </TableContainer>
      {!loading && visibleLate > 0 && (
        <Typography variant="caption" color="#991b1b" fontWeight={700} display="block" mt={1}>
          {fmtNum(visibleLate)} of these orders are past their sow date.
        </Typography>
      )}
      <MortalityCoverDialog
        open={Boolean(mortalityRow)}
        row={mortalityRow}
        onClose={() => setMortalityRow(null)}
        onDone={(row) => {
          finishCovered(row)
          setMortalityRow(null)
        }}
      />
      <CollectionExcessPopup
        open={cover.open}
        onClose={closeCover}
        saving={cover.saving}
        need={cover.need}
        onCover={handleCover}
        onSow={() => {
          closeCover()
          Toast.info(`Order #${cover.row?.orderNumber || ""}: new sowing needs to be created`)
        }}
        query={{
          plantId: cover.row?.plantId,
          subtypeId: cover.row?.subtypeId,
          deliveryDate: cover.row?.deliveryDate,
          plantName: cover.row?.plantName || "",
        }}
      />
    </Box>
  )
}
