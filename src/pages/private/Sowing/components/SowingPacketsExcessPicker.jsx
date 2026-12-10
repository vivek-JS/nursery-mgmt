import React, { useEffect, useMemo, useState } from "react"
import {
  Box,
  Button,
  Chip,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import { API, NetworkManager } from "network/core"

function isWatermelon(name) {
  return /watermelon|टरबूज/i.test(String(name || ""))
}

function plantsPerPkt(st) {
  const tpp = Number(st?.tentativePlantsPerPacket)
  if (Number.isFinite(tpp) && tpp > 0) return tpp
  const cf = Number(st?.conversionFactor)
  if (Number.isFinite(cf) && cf > 1) return cf
  return 1000
}

function fmtPlants(n) {
  return Math.round(Number(n) || 0).toLocaleString("en-IN")
}

function normalizeSubtype(st) {
  const subtypeId = String(st?.subtypeId || st?._id || "")
  const subtypeName = String(st?.subtypeName || st?.name || "").trim()
  if (!subtypeId || !subtypeName) return null
  return {
    subtypeId,
    subtypeName,
    conversionFactor: plantsPerPkt(st),
  }
}

function normalizePlants(raw) {
  const list = Array.isArray(raw) ? raw : []
  const byPlant = new Map()
  for (const row of list) {
    const plantId = String(row?.plantId || row?._id || "")
    const plantName = String(row?.plantName || row?.name || "").trim()
    if (!plantId || !plantName) continue
    if (!byPlant.has(plantId)) {
      byPlant.set(plantId, { plantId, plantName, subtypes: [] })
    }
    const entry = byPlant.get(plantId)
    if (Array.isArray(row?.subtypes)) {
      for (const st of row.subtypes) {
        const normalized = normalizeSubtype(st)
        if (
          normalized &&
          !entry.subtypes.some((x) => x.subtypeId === normalized.subtypeId)
        ) {
          entry.subtypes.push(normalized)
        }
      }
    } else if (row?.subtypeId && row?.subtypeName) {
      const normalized = normalizeSubtype(row)
      if (
        normalized &&
        !entry.subtypes.some((x) => x.subtypeId === normalized.subtypeId)
      ) {
        entry.subtypes.push(normalized)
      }
    }
  }
  return [...byPlant.values()]
    .filter((p) => p.subtypes.length > 0)
    .sort((a, b) => a.plantName.localeCompare(b.plantName))
}

export default function SowingPacketsExcessPicker({
  open,
  items = [],
  onChange,
  lang = "mr",
}) {
  const [plants, setPlants] = useState([])
  const [plantId, setPlantId] = useState("")
  const [subtypeId, setSubtypeId] = useState("")
  const [packets, setPackets] = useState("")

  useEffect(() => {
    if (!open) return
    let active = true
    ;(async () => {
      try {
        const res = await NetworkManager(
          API.sowing.GET_EXCESSIVE_AVAILABLE_PLANTS
        ).request()
        const raw = res?.data?.data ?? res?.data ?? []
        const normalized = normalizePlants(raw)
        if (!active) return
        setPlants(normalized)
        const def =
          normalized.find((p) => isWatermelon(p.plantName)) || normalized[0]
        if (def) {
          setPlantId((prev) => prev || def.plantId)
        }
      } catch {
        /* ignore fetch error */
      }
    })()
    return () => {
      active = false
    }
  }, [open])

  const selectedPlant = useMemo(
    () => plants.find((p) => p.plantId === plantId) || null,
    [plants, plantId]
  )

  const subtypes = selectedPlant?.subtypes || []

  useEffect(() => {
    if (!subtypes.length) {
      setSubtypeId("")
      return
    }
    if (!subtypes.some((s) => s.subtypeId === subtypeId)) {
      setSubtypeId(subtypes[0].subtypeId)
    }
  }, [subtypes, subtypeId])

  const selectedSubtype = useMemo(
    () => subtypes.find((s) => s.subtypeId === subtypeId) || null,
    [subtypes, subtypeId]
  )
  const cf = plantsPerPkt(selectedSubtype)
  const previewPlants =
    Number(packets) > 0 ? Math.round(Number(packets) * cf) : 0

  const handleAdd = () => {
    const pkt = Number(packets)
    if (!selectedPlant || !subtypeId || !Number.isFinite(pkt) || pkt <= 0) return
    const sub = subtypes.find((s) => s.subtypeId === subtypeId)
    if (!sub) return
    const factor = plantsPerPkt(sub)
    const key = `${selectedPlant.plantId}::${sub.subtypeId}`
    const next = [...items]
    const idx = next.findIndex((x) => x.key === key)
    if (idx >= 0) {
      const packetsTotal = next[idx].packets + pkt
      next[idx] = {
        ...next[idx],
        packets: packetsTotal,
        conversionFactor: factor,
        plants: Math.round(packetsTotal * factor),
      }
    } else {
      next.push({
        key,
        plantId: selectedPlant.plantId,
        plantName: selectedPlant.plantName,
        subtypeId: sub.subtypeId,
        subtypeName: sub.subtypeName,
        packets: pkt,
        conversionFactor: factor,
        plants: Math.round(pkt * factor),
      })
    }
    onChange?.(next)
    setPackets("")
  }

  const handleRemove = (key) => {
    onChange?.(items.filter((x) => x.key !== key))
  }

  return (
    <Box
      sx={{
        mb: 1.5,
        p: 1.25,
        borderRadius: 1.5,
        bgcolor: "#fefce8",
        border: "1px solid #fde047",
      }}
    >
      <Typography variant="caption" fontWeight={800} color="#854d0e" display="block" sx={{ mb: 1 }}>
        {lang === "mr"
          ? "अतिरिक्त लागवड (Excess Sowing) — पॅकेट्स जोडा"
          : "Excess Sowing — add plant, variety & packets"}
      </Typography>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems="center">
        <TextField
          select
          size="small"
          label={lang === "mr" ? "पीक" : "Plant"}
          value={plantId}
          onChange={(e) => setPlantId(e.target.value)}
          sx={{ minWidth: 150, flex: 1 }}
        >
          {plants.map((p) => (
            <MenuItem key={p.plantId} value={p.plantId}>
              {p.plantName}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label={lang === "mr" ? "वाण" : "Variety"}
          value={subtypeId}
          onChange={(e) => setSubtypeId(e.target.value)}
          disabled={!subtypes.length}
          sx={{ minWidth: 160, flex: 1 }}
        >
          {subtypes.map((s) => (
            <MenuItem key={s.subtypeId} value={s.subtypeId}>
              {s.subtypeName}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          type="number"
          label={lang === "mr" ? "पॅकेट्स" : "Packets"}
          value={packets}
          onChange={(e) => setPackets(e.target.value)}
          inputProps={{ min: 0.5, step: 0.5 }}
          helperText={
            previewPlants > 0
              ? lang === "mr"
                ? `≈ ${fmtPlants(previewPlants)} रोपे`
                : `≈ ${fmtPlants(previewPlants)} plants`
              : selectedSubtype
                ? `1 pkt = ${fmtPlants(cf)}`
                : " "
          }
          FormHelperTextProps={{ sx: { m: 0, mt: 0.25, fontWeight: 700, color: "#854d0e" } }}
          sx={{ width: 130 }}
        />
        <Button
          size="small"
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleAdd}
          disabled={!plantId || !subtypeId || !(Number(packets) > 0)}
          sx={{ bgcolor: "#ca8a04", "&:hover": { bgcolor: "#a16207" }, whiteSpace: "nowrap" }}
        >
          {lang === "mr" ? "जोडा" : "Add"}
        </Button>
      </Stack>
      {items.length > 0 && (
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
          {items.map((item) => {
            const plants =
              item.plants ??
              Math.round(
                Number(item.packets) * (Number(item.conversionFactor) || 1000)
              )
            return (
              <Chip
                key={item.key}
                size="small"
                color="warning"
                variant="outlined"
                label={`${item.plantName} / ${item.subtypeName} · ${item.packets} pkt · ${fmtPlants(plants)} plants`}
                onDelete={() => handleRemove(item.key)}
              />
            )
          })}
        </Stack>
      )}
    </Box>
  )
}
