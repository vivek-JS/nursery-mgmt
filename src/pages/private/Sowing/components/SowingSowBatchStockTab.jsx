import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material"
import SearchIcon from "@mui/icons-material/Search"
import WhatsAppIcon from "@mui/icons-material/WhatsApp"
import { NetworkManager, API } from "network/core"
import SowBatchStockTable from "./SowBatchStockTable"
import SowBatchOrderDrawer from "./SowBatchOrderDrawer"
import SowBatchStockIntel from "./SowBatchStockIntel"
import ExcessWhatsAppDialog from "./ExcessWhatsAppDialog"

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN")

export default function SowingSowBatchStockTab({ refreshToken = 0 }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [items, setItems] = useState([])
  const [gaps, setGaps] = useState(null)
  const [summary, setSummary] = useState(null)
  const [plants, setPlants] = useState([])
  const [plantId, setPlantId] = useState("")
  const [subtypeId, setSubtypeId] = useState("")
  const [q, setQ] = useState("")
  const [qDebounced, setQDebounced] = useState("")
  const [shed, setShed] = useState("")
  const [stock, setStock] = useState("remaining")
  const [ready, setReady] = useState("all")
  const [orderCtx, setOrderCtx] = useState(null)
  const [excessOpen, setExcessOpen] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 300)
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
        setPlants(
          list
            .filter((p) => p?.sowingAllowed)
            .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
        )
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
  const selectedSubtype = subtypes.find((s) => String(s._id) === String(subtypeId)) || null

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const instance = NetworkManager(API.sowing.GET_SOW_BATCH_STOCK)
      const res = await instance.request(
        {},
        {
          stock,
          ready,
          ...(plantId ? { plantId } : {}),
          ...(plantId && subtypeId ? { subtypeId } : {}),
          ...(shed.trim() ? { shed: shed.trim() } : {}),
          ...(qDebounced ? { q: qDebounced } : {}),
        }
      )
      if (!res?.data?.success) throw new Error(res?.data?.message || "Failed to load stock")
      setItems(res.data.items || [])
      setSummary(res.data.summary || null)
      try {
        const board = await NetworkManager(API.sowing.GET_UNSOWN_SOW_BOARD).request()
        const body = board?.data || {}
        const gapRows = Array.isArray(body.data) ? body.data : []
        setGaps(
          gapRows.filter((row) => {
            if (plantId && String(row.plantId) !== String(plantId)) return false
            if (subtypeId && String(row.subtypeId) !== String(subtypeId)) return false
            return true
          })
        )
      } catch {
        setGaps(null)
      }
    } catch (e) {
      setItems([])
      setGaps(null)
      setSummary(null)
      setError(e?.message || "Failed to load stock")
    } finally {
      setLoading(false)
    }
  }, [stock, ready, plantId, subtypeId, shed, qDebounced])

  useEffect(() => {
    load()
  }, [load, refreshToken])

  const sheds = useMemo(() => {
    const set = new Set(items.map((r) => r.shedName).filter(Boolean))
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [items])

  return (
    <Box>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} mb={1.5} flexWrap="wrap" useFlexGap>
        <TextField
          size="small"
          placeholder="Search plant, request, order #"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ fontSize: 18, color: "#64748b" }} />
              </InputAdornment>
            ),
          }}
          sx={{ minWidth: 240 }}
        />
        <Autocomplete
          size="small"
          options={plants}
          value={selectedPlant}
          onChange={(_, p) => {
            setPlantId(p?._id || "")
            setSubtypeId("")
          }}
          getOptionLabel={(p) => p?.name || ""}
          isOptionEqualToValue={(a, b) => String(a._id) === String(b._id)}
          renderInput={(params) => <TextField {...params} label="Plant" />}
          sx={{ width: 190 }}
        />
        <Autocomplete
          size="small"
          options={subtypes}
          value={selectedSubtype}
          onChange={(_, s) => setSubtypeId(s?._id || "")}
          getOptionLabel={(s) => s?.name || ""}
          isOptionEqualToValue={(a, b) => String(a._id) === String(b._id)}
          disabled={!selectedPlant}
          renderInput={(params) => <TextField {...params} label="Variety" />}
          sx={{ width: 190 }}
        />
        <TextField
          size="small"
          label="Shed"
          value={shed}
          onChange={(e) => setShed(e.target.value)}
          placeholder={sheds.length ? sheds[0] : ""}
          sx={{ width: 150 }}
        />
        <ToggleButtonGroup
          exclusive
          size="small"
          value={stock}
          onChange={(_, v) => v && setStock(v)}
        >
          <ToggleButton value="remaining" sx={{ textTransform: "none", fontWeight: 800 }}>
            With excess
          </ToggleButton>
          <ToggleButton value="all" sx={{ textTransform: "none", fontWeight: 800 }}>
            All batches
          </ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup exclusive size="small" value={ready} onChange={(_, v) => v && setReady(v)}>
          <ToggleButton value="all" sx={{ textTransform: "none", fontWeight: 800 }}>
            Any ready
          </ToggleButton>
          <ToggleButton value="now" sx={{ textTransform: "none", fontWeight: 800 }}>
            Ready now
          </ToggleButton>
          <ToggleButton value="later" sx={{ textTransform: "none", fontWeight: 800 }}>
            Not ready
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      <SowBatchStockIntel plantId={plantId} subtypeId={subtypeId} />

      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
        {summary ? (
          <Typography variant="body2" fontWeight={700} color="text.secondary">
            {fmt(summary.batches)} batches · excess {fmt(summary.excess)}
          </Typography>
        ) : (
          <Box />
        )}
        <Button
          size="small"
          variant="outlined"
          startIcon={<WhatsAppIcon />}
          onClick={() => setExcessOpen(true)}
          sx={{ textTransform: "none", fontWeight: 800, color: "#15803d", borderColor: "#86efac" }}
        >
          Excess
        </Button>
      </Stack>

      {error ? (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          {error}
        </Alert>
      ) : null}

      {loading ? (
        <Box display="flex" justifyContent="center" py={6}>
          <CircularProgress size={28} />
        </Box>
      ) : (
        <SowBatchStockTable
          rows={items}
          gaps={gaps}
          onIrrelevantChange={load}
          onOpenOrder={(order, batch) =>
            setOrderCtx({
              orderMongoId: order._id,
              orderNumber: order.orderId,
              plantId: batch.plantId,
              subtypeId: batch.subtypeId,
              plantName: batch.plantName,
              subtypeName: batch.subtypeName,
            })
          }
        />
      )}

      <ExcessWhatsAppDialog open={excessOpen} onClose={() => setExcessOpen(false)} items={items} />

      <SowBatchOrderDrawer
        open={Boolean(orderCtx)}
        onClose={() => setOrderCtx(null)}
        {...(orderCtx || {})}
      />
    </Box>
  )
}
