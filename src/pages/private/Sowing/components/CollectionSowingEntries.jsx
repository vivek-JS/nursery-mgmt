import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControlLabel,
  IconButton,
  Switch,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import SearchIcon from "@mui/icons-material/Search"
import RefreshIcon from "@mui/icons-material/Refresh"
import EditSowEntryDialog from "./EditSowEntryDialog"
import ReceiveSelectedDialog, {
  CompleteButton,
  CompleteReceiveDialog,
  isPendingEntry,
  ReceivedButton,
} from "./ReceiveSelectedDialog"
import { NetworkManager, API } from "network/core"
import SowEntryCoverOrders, { SowEntryDispatchOrders } from "./SowEntryCoverOrders"
import SowingEntryDetailDrawer from "./SowingEntryDetailDrawer"
import CompletedSowingEntriesGrid from "./CompletedSowingEntriesGrid"
import { printCompletionPdf } from "./sowingEntryPrint"
import { fetchAllSowingEntries, useAppendedOldSowings } from "./fetchAllSowingEntries"
import { complementaryPairs } from "../../order/complementarySubtype"

function pairChoiceId(pair) {
  const key = String(pair?.booked?.label || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "")
  if (key === "pandurang") return "pandurang-gh15"
  if (key === "taiwan") return "taiwan-ghtaiwan"
  return `pair-${pair.booked.value}`
}

function subtypeChoices(subtypes, pairs) {
  if (!pairs?.length) return subtypes
  const hide = new Set(pairs.flatMap((pair) => [pair.booked.value, pair.ready.value]))
  return [
    ...pairs.map((pair) => ({
      _id: pairChoiceId(pair),
      name: `${pair.booked.label} + ${pair.ready.label}`,
    })),
    ...subtypes.filter((row) => !hide.has(String(row._id))),
  ]
}

function inPair(row, pair) {
  if (!pair) return true
  const id = String(row?.subtypeId || "")
  return id === pair.booked.value || id === pair.ready.value
}

const SORT_KEY = "sowDate"
const SORT_DIR = "desc"
const CROP_CHIPS = [
  { id: "watermelon", label: "Watermelon" },
  { id: "papaya", label: "Papaya" },
  { id: "muskmelon", label: "Muskmelon" },
]

function cropPlant(plants, id) {
  return (
    plants.find((plant) => String(plant?.name || "").toLowerCase().replace(/[\s_-]+/g, "") === id) || null
  )
}

export default function CollectionSowingEntries({ refreshToken = 0 }) {
  const [q, setQ] = useState("")
  const [qDebounced, setQDebounced] = useState("")
  const [sowFrom, setSowFrom] = useState("")
  const [sowTo, setSowTo] = useState("")
  const [plants, setPlants] = useState([])
  const [plantId, setPlantId] = useState("")
  const [subtypeId, setSubtypeId] = useState("")
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [showOld, setShowOld] = useState(false)
  const [error, setError] = useState("")
  const [detail, setDetail] = useState(null)
  const [editRow, setEditRow] = useState(null)
  const [picked, setPicked] = useState({})
  const [receiveOpen, setReceiveOpen] = useState(false)
  const [completeOpen, setCompleteOpen] = useState(false)
  const [coverPop, setCoverPop] = useState(null)
  const [outPop, setOutPop] = useState(null)
  const [sortKey, setSortKey] = useState(SORT_KEY)
  const [sortDir, setSortDir] = useState(SORT_DIR)
  const seq = useRef(0)
  const cache = useRef(new Map())
  const openToken = useRef(0)
  const scrollRef = useRef(null)
  const sentinelRef = useRef(null)

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 350)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    let alive = true
    NetworkManager(API.plantCms.GET_PLANTS)
      .request()
      .then((res) => {
        const body = res?.data
        const list = body?.data || (Array.isArray(body) ? body : [])
        if (!alive || !Array.isArray(list)) return
        setPlants([...list].sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""))))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const selectedPlant = useMemo(
    () => plants.find((p) => String(p._id) === String(plantId)) || null,
    [plants, plantId]
  )
  const subtypes = useMemo(
    () =>
      [...(selectedPlant?.subtypes || [])].sort((a, b) =>
        String(a.name || "").localeCompare(String(b.name || ""))
      ),
    [selectedPlant]
  )
  const pairs = useMemo(() => complementaryPairs(subtypes), [subtypes])
  const subtypeOptions = useMemo(() => subtypeChoices(subtypes, pairs), [subtypes, pairs])
  const activePair = pairs.find((pair) => pairChoiceId(pair) === subtypeId) || null
  const apiSubtypeId = activePair ? "" : subtypeId
  const selectedSubtype = subtypeOptions.find((s) => String(s._id) === String(subtypeId)) || null

  const fetchEntry = async (row, { fresh = false } = {}) => {
    const id = String(row?._id || "")
    if (!id) return row
    if (!fresh && cache.current.has(id)) return cache.current.get(id)
    const res = await NetworkManager(API.sowing.GET_SOWING_ENTRY).request({}, { pathParams: [id] })
    const item = res?.data?.item
    if (!res?.data?.success || !item) throw new Error(res?.data?.message || "Failed to load entry")
    cache.current.set(id, item)
    return item
  }

  const openDetail = async (row) => {
    const token = ++openToken.current
    setCoverPop(null)
    setDetail({ ...row, linkedOrders: [], ordersLoading: true })
    try {
      const item = await fetchEntry(row)
      if (token !== openToken.current) return
      setDetail(item)
    } catch (err) {
      if (token !== openToken.current) return
      setError(err?.message || "Failed to load linked orders")
    }
  }

  const load = useCallback(async () => {
    const id = ++seq.current
    setLoading(true)
    setItems([])
    setError("")
    try {
      const rows = await fetchAllSowingEntries({
        sort: sortKey,
        dir: sortDir,
        ...(qDebounced ? { q: qDebounced } : {}),
        ...(sowFrom ? { sowFrom } : {}),
        ...(sowTo ? { sowTo } : {}),
        ...(plantId ? { plantId } : {}),
        ...(plantId && apiSubtypeId ? { subtypeId: apiSubtypeId } : {}),
      })
      if (id !== seq.current) return
      const shown = activePair ? rows.filter((row) => inPair(row, activePair)) : rows
      setItems(shown)
      setTotal(shown.length)
    } catch (err) {
      if (id !== seq.current) return
      setItems([])
      setTotal(0)
      setError(err?.response?.data?.message || err?.message || "Failed to load sowing entries")
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [qDebounced, sowFrom, sowTo, plantId, apiSubtypeId, activePair, sortKey, sortDir])

  const { oldRows, oldLoading } = useAppendedOldSowings(
    showOld,
    { refreshToken, sortKey, sortDir, q: qDebounced, sowFrom, sowTo, plantId, subtypeId: apiSubtypeId },
    setError
  )

  useEffect(() => {
    load()
  }, [load, refreshToken])

  const visibleOld = activePair ? oldRows.filter((row) => inPair(row, activePair)) : oldRows
  const tableRows = showOld ? items.concat(visibleOld) : items

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"))
    } else {
      setSortKey(key)
      setSortDir("desc")
    }
  }

  return (
    <Box
      sx={{
        mt: 0,
        borderRadius: 3,
        border: "1px solid #c7d2fe",
        overflow: "hidden",
        bgcolor: "#fff",
      }}
    >
      <Box sx={{ px: 2, py: 1.5, bgcolor: "#312e81", color: "#fff" }}>
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
          <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap">
            <Box>
              <Typography fontWeight={900}>Sowing entries · new</Typography>
              <Typography variant="caption" sx={{ opacity: 0.9 }}>
                {total} current · click a row for orders
                {showOld ? ` · ${oldLoading ? "loading old…" : `${visibleOld.length} old`}` : ""}
              </Typography>
            </Box>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={showOld}
                  onChange={(_, on) => setShowOld(on)}
                  sx={{ "& .MuiSwitch-switchBase.Mui-checked": { color: "#fecaca" }, "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": { bgcolor: "#991b1b" } }}
                />
              }
              label="Old"
              sx={{ color: "#fff", m: 0, "& .MuiFormControlLabel-label": { fontWeight: 800 } }}
            />
          </Stack>
          <Stack direction="row" spacing={1} alignItems="center">
            <TextField
              size="small"
              placeholder="Request number"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              sx={{
                minWidth: 200,
                bgcolor: "rgba(255,255,255,0.95)",
                borderRadius: 1.5,
                "& .MuiOutlinedInput-notchedOutline": { border: "none" },
              }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
            <IconButton
              onClick={() => {
                cache.current.clear()
                load()
              }}
              sx={{ color: "#fff" }}
              size="small"
            >
              <RefreshIcon />
            </IconButton>
          </Stack>
        </Stack>
      </Box>
      <Box sx={{ p: 1.5 }}>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.25 }}>
          {CROP_CHIPS.map((crop) => {
            const plant = cropPlant(plants, crop.id)
            const active = Boolean(plant && String(plantId) === String(plant._id))
            return (
              <Chip
                key={crop.id}
                label={crop.label}
                clickable
                disabled={!plant}
                onClick={() => {
                  if (!plant) return
                  setPlantId(active ? "" : plant._id)
                  setSubtypeId("")
                }}
                sx={{
                  fontWeight: 800,
                  bgcolor: active ? "#0f766e" : "#f0fdfa",
                  color: active ? "#fff" : "#115e59",
                  border: "1px solid",
                  borderColor: active ? "#0f766e" : "#99f6e4",
                  "&:hover": { bgcolor: active ? "#115e59" : "#ccfbf1" },
                }}
              />
            )
          })}
          <TextField
            size="small"
            type="date"
            label="Sow from"
            value={sowFrom}
            onChange={(e) => setSowFrom(e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{ width: 150 }}
          />
          <TextField
            size="small"
            type="date"
            label="Sow to"
            value={sowTo}
            onChange={(e) => setSowTo(e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{ width: 150 }}
          />
          <Autocomplete
            size="small"
            options={plants}
            value={selectedPlant}
            onChange={(_, plant) => {
              setPlantId(plant?._id || "")
              setSubtypeId("")
            }}
            getOptionLabel={(plant) => plant?.name || ""}
            isOptionEqualToValue={(a, b) => String(a._id) === String(b._id)}
            renderInput={(params) => <TextField {...params} label="Plant" />}
            sx={{ width: 190 }}
          />
          <Autocomplete
            size="small"
            options={subtypeOptions}
            value={selectedSubtype}
            onChange={(_, subtype) => setSubtypeId(subtype?._id || "")}
            getOptionLabel={(subtype) => subtype?.name || ""}
            isOptionEqualToValue={(a, b) => String(a._id) === String(b._id)}
            disabled={!selectedPlant}
            renderInput={(params) => <TextField {...params} label="Subtype" />}
            sx={{ width: 210 }}
          />
          <Button
            size="small"
            onClick={() => {
              setSowFrom("")
              setSowTo("")
              setPlantId("")
              setSubtypeId("")
              setQ("")
            }}
            sx={{ textTransform: "none" }}
          >
            Clear filters
          </Button>
          <ReceivedButton
            disabled={!items.some((row) => picked[String(row._id)] && isPendingEntry(row))}
            onClick={() => setReceiveOpen(true)}
          />
          <CompleteButton
            disabled={!items.some((row) => picked[String(row._id)] && isPendingEntry(row))}
            onClick={() => setCompleteOpen(true)}
          />
        </Stack>
        {error ? (
          <Alert severity="error" sx={{ mb: 1 }}>
            {error}
          </Alert>
        ) : null}
        {loading ? (
          <Box display="flex" justifyContent="center" py={4}>
            <CircularProgress size={28} />
          </Box>
        ) : items.length === 0 && visibleOld.length === 0 ? (
          <Alert severity="info">
            {oldLoading ? "Loading old sowings…" : "No sowing entries in the new collection."}
          </Alert>
        ) : (
          <CompletedSowingEntriesGrid
            bedExcess
            scrollRef={scrollRef}
            sentinelRef={sentinelRef}
            rows={tableRows}
            itemsLength={tableRows.length}
            total={tableRows.length}
            hasMore={false}
            loadingMore={oldLoading}
            sortKey={sortKey}
            sortDir={sortDir}
            onToggleSort={toggleSort}
            onOpenDetail={openDetail}
            onOpenOut={async ({ row, title, sowingId, sowDate }) => {
              setDetail(null)
              setCoverPop(null)
              const token = ++openToken.current
              setOutPop({
                title: title || row?.requestNumber || row?.sowingName || "",
                sowingId: sowingId || row?.requestNumber || "",
                sowDate: sowDate || row?.sowingDate || null,
                plantName: row?.plantName || "",
                subtypeName: row?.subtypeName || "",
                orders: [],
                loading: true,
              })
              try {
                const item = await fetchEntry(row, { fresh: true })
                if (token !== openToken.current) return
                setOutPop({
                  title: item.requestNumber || item.sowingName || title || "",
                  sowingId: item.requestNumber || sowingId || "",
                  sowDate: item.sowingDate || sowDate || null,
                  plantName: item.plantName || row?.plantName || "",
                  subtypeName: item.subtypeName || row?.subtypeName || "",
                  orders: item.dispatchedOrders || [],
                  loading: false,
                })
              } catch (err) {
                if (token !== openToken.current) return
                setOutPop((prev) => (prev ? { ...prev, loading: false, orders: [] } : prev))
                setError(err?.message || "Failed to load out orders")
              }
            }}
            onOpenCover={async ({ orders, title, sowingId, sowDate, row }) => {
              setDetail(null)
              const existing = Array.isArray(orders) ? orders : []
              if (existing.length) {
                setCoverPop({
                  title: title || row?.requestNumber || "",
                  sowingId: sowingId || row?.requestNumber || "",
                  sowDate: sowDate || row?.sowingDate || null,
                  orders: existing,
                  loading: false,
                })
                return
              }
              const token = ++openToken.current
              setCoverPop({
                title: title || row?.requestNumber || "",
                sowingId: sowingId || row?.requestNumber || "",
                sowDate: sowDate || row?.sowingDate || null,
                orders: [],
                loading: true,
              })
              try {
                const item = await fetchEntry(row || { requestNumber: sowingId })
                if (token !== openToken.current) return
                setCoverPop({
                  title: item.requestNumber || title || "",
                  sowingId: item.requestNumber || sowingId || "",
                  sowDate: item.sowingDate || sowDate || null,
                  orders: item.linkedOrders || [],
                  loading: false,
                })
              } catch (err) {
                if (token !== openToken.current) return
                setCoverPop((prev) => (prev ? { ...prev, loading: false } : prev))
                setError(err?.message || "Failed to load cover orders")
              }
            }}
            onOpenLog={(row) => openDetail(row)}
            onEdit={setEditRow}
            onMortalityDone={() => {
              cache.current.clear()
              load()
            }}
            onIrrelevantDone={() => {
              cache.current.clear()
              load()
            }}
          />
        )}
      </Box>
      {detail ? (
        <SowingEntryDetailDrawer
          detail={detail}
          readOnly
          onClose={() => {
            openToken.current += 1
            setDetail(null)
          }}
          onPrint={printCompletionPdf}
        />
      ) : null}
      <ReceiveSelectedDialog
        open={receiveOpen}
        rows={items.filter((row) => picked[String(row._id)] && isPendingEntry(row))}
        onClose={() => setReceiveOpen(false)}
        onDone={(saved, keepOpen) => {
          setPicked((prev) => {
            const next = { ...prev }
            for (const id of saved || []) delete next[id]
            return next
          })
          cache.current.clear()
          if (!keepOpen) setReceiveOpen(false)
          load()
        }}
      />
      <CompleteReceiveDialog
        open={completeOpen}
        rows={items.filter((row) => picked[String(row._id)] && isPendingEntry(row))}
        onClose={() => setCompleteOpen(false)}
        onDone={(saved, keepOpen) => {
          setPicked((prev) => {
            const next = { ...prev }
            for (const id of saved || []) delete next[id]
            return next
          })
          cache.current.clear()
          if (!keepOpen) setCompleteOpen(false)
          load()
        }}
      />
      <EditSowEntryDialog
        open={Boolean(editRow)}
        row={editRow}
        onClose={() => setEditRow(null)}
        onDone={() => {
          cache.current.clear()
          setEditRow(null)
          setDetail(null)
          load()
        }}
      />
      <SowEntryDispatchOrders
        open={Boolean(outPop)}
        loading={Boolean(outPop?.loading)}
        title={outPop?.title}
        sowingId={outPop?.sowingId || ""}
        sowDate={outPop?.sowDate || null}
        plantName={outPop?.plantName || ""}
        subtypeName={outPop?.subtypeName || ""}
        orders={outPop?.orders || []}
        onClose={() => {
          openToken.current += 1
          setOutPop(null)
        }}
      />
      <SowEntryCoverOrders
        open={Boolean(coverPop)}
        loading={Boolean(coverPop?.loading)}
        title={coverPop?.title}
        sowingId={coverPop?.sowingId || ""}
        sowDate={coverPop?.sowDate || null}
        orders={coverPop?.orders || []}
        onClose={() => {
          openToken.current += 1
          setCoverPop(null)
        }}
      />
    </Box>
  )
}
