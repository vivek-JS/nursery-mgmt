import React, { useEffect, useMemo, useState } from "react"
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { addDaysToYmd, fmtNum, todayYmd } from "./directSowUtils"

function fmtDayShort(ymd) {
  const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return String(ymd || "")
  return `${Number(m[3])}/${Number(m[2])}/${m[1].slice(-2)}`
}

/** Office komb WhatsApp slip. */
function formatKombWhatsAppMessage({ sowDate, plantName, subtypeName, plants, readyDays }) {
  const crop = [plantName, subtypeName].filter(Boolean).join(" ")
  const lines = [
    `दिनांक –${fmtDayShort(sowDate)}`,
    `कोंब निघाली - ${fmtNum(plants)}${crop ? ` ${crop}` : ""}`,
  ]
  const days = Math.max(0, Number(readyDays) || 0)
  if (days > 0) lines.push(`तयार दिवस - ${days}`)
  return lines.join("\n")
}

async function copyText(text) {
  if (!text) return false
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  return false
}

let rowKey = 1
const nextKey = () => {
  rowKey += 1
  return rowKey
}

function subtypesOf(plant) {
  return Array.isArray(plant?.subtypes) ? plant.subtypes : []
}

function readyDaysOf(plant, subtypeId) {
  const sub = subtypesOf(plant).find((s) => String(s._id) === String(subtypeId))
  const days = Math.max(0, Number(sub?.plantReadyDays) || 0)
  return days ? String(days) : ""
}

function blankKombRow(plantId = "") {
  return { key: nextKey(), plantId, subtypeId: "", komb: "" }
}

export default function KombExcessSowForm({ kind, plants, sowDate, onSowed }) {
  const komb = kind === "komb"
  const [rows, setRows] = useState(() => [blankKombRow()])
  const [readyDays, setReadyDays] = useState("30")
  const [shed, setShed] = useState("Office")
  const [saving, setSaving] = useState(false)

  const [plantId, setPlantId] = useState("")
  const [entries, setEntries] = useState([])
  const [entriesLoading, setEntriesLoading] = useState(false)
  const [entryId, setEntryId] = useState("")
  const [qty, setQty] = useState("")
  const [mode, setMode] = useState("new")
  const [readyNow, setReadyNow] = useState(false)
  const [excessDays, setExcessDays] = useState("")

  const plant = plants.find((p) => String(p._id) === String(plantId))
  const entry = entries.find((row) => String(row._id) === String(entryId))

  useEffect(() => {
    if (komb) return undefined
    if (!plantId) {
      setEntries([])
      setEntryId("")
      return undefined
    }
    let cancelled = false
    setEntriesLoading(true)
    NetworkManager(API.sowing.GET_SOWING_ENTRIES)
      .request({}, { plantId, limit: 40, dir: "desc" })
      .then((res) => {
        if (cancelled) return
        const items = Array.isArray(res?.data?.items) ? res.data.items : []
        setEntries(items)
        setEntryId(items[0]?._id ? String(items[0]._id) : "")
      })
      .catch(() => {
        if (!cancelled) setEntries([])
      })
      .finally(() => {
        if (!cancelled) setEntriesLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [komb, plantId])

  useEffect(() => {
    if (komb || !entry) return
    setExcessDays(readyDaysOf(plant, entry.subtypeId))
  }, [komb, entry, plant])

  const sowDay = sowDate || todayYmd()
  const kombReady = useMemo(() => addDaysToYmd(sowDay, Number(readyDays) || 0), [sowDay, readyDays])

  const patchRow = (key, patch) => {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  const saveKomb = async () => {
    const filled = rows.filter((row) => row.plantId && row.subtypeId && Number(row.komb) > 0)
    if (!filled.length) {
      Toast.error("Add a variety and the number of komb")
      return
    }
    const days = Math.max(0, Number(readyDays) || 0)
    setSaving(true)
    try {
      for (const row of filled) {
        const res = await NetworkManager(API.sowing.SUBMIT_ADMIN_DIRECT_SOW).request({
          kind: "komb",
          plantId: row.plantId,
          subtypeId: row.subtypeId,
          plantsSowed: Math.floor(Number(row.komb)),
          sowDate: sowDay,
          date: sowDay,
          plantReadyDays: days,
          readyDate: addDaysToYmd(sowDay, days),
          shedName: shed || "Office",
          notes: "Komb",
        })
        if (!res?.data?.success) {
          Toast.error(res?.data?.message || "Could not save komb")
          return
        }
      }
      const total = filled.reduce((sum, row) => sum + Math.floor(Number(row.komb) || 0), 0)
      const waLines = filled.map((row) => {
        const p = plants.find((x) => String(x._id) === String(row.plantId))
        const sub = subtypesOf(p).find((s) => String(s._id) === String(row.subtypeId))
        return formatKombWhatsAppMessage({
          sowDate: sowDay,
          plantName: p?.name || "",
          subtypeName: sub?.name || "",
          plants: Math.floor(Number(row.komb) || 0),
          readyDays: days,
        })
      })
      const waText = waLines.join("\n\n")
      const copied = await copyText(waText)
      Toast.success(
        copied
          ? `${fmtNum(total)} komb saved · WhatsApp text copied`
          : `${fmtNum(total)} komb saved`
      )
      setRows([blankKombRow(filled[0].plantId)])
      onSowed?.()
    } catch (e) {
      Toast.error(e?.response?.data?.message || e?.message || "Could not save komb")
    } finally {
      setSaving(false)
    }
  }

  const saveExcess = async () => {
    const count = Math.floor(Number(qty) || 0)
    if (!entry || count <= 0) {
      Toast.error("Choose a sowing and enter how many plants are still there")
      return
    }
    const days = Math.max(0, Number(excessDays) || 0)
    const payload = {
      kind: "excess",
      plantsSowed: count,
      sowDate: sowDay,
      date: sowDay,
      shedName: shed || "Office",
      readyNow,
      notes: "Excess",
    }
    if (mode === "update") {
      payload.updateEntryId = entry._id
    } else {
      payload.plantId = entry.plantId
      payload.subtypeId = entry.subtypeId
      payload.sourceEntryId = entry._id
      if (!readyNow) {
        payload.plantReadyDays = days
        payload.readyDate = addDaysToYmd(sowDay, days)
      }
    }
    setSaving(true)
    try {
      const res = await NetworkManager(API.sowing.SUBMIT_ADMIN_DIRECT_SOW).request(payload)
      if (!res?.data?.success) {
        Toast.error(res?.data?.message || "Could not save excess")
        return
      }
      Toast.success(mode === "update" ? "Sowing updated" : "Excess entry saved")
      setQty("")
      onSowed?.()
    } catch (e) {
      Toast.error(e?.response?.data?.message || e?.message || "Could not save excess")
    } finally {
      setSaving(false)
    }
  }

  if (komb) {
    return (
      <Stack spacing={1.5}>
        <Typography fontWeight={800}>Komb</Typography>
        <Typography variant="body2" color="text.secondary">
          Labour says komb arrived. Enter the number of komb for each variety. Ready in {readyDays || 0} days
          {kombReady ? ` · ${kombReady}` : ""}.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <TextField
            label="Ready days"
            size="small"
            type="number"
            value={readyDays}
            onChange={(e) => setReadyDays(e.target.value)}
            sx={{ width: 140 }}
          />
          <TextField
            label="Shed"
            size="small"
            value={shed}
            onChange={(e) => setShed(e.target.value)}
            sx={{ width: 160 }}
          />
        </Stack>
        {rows.map((row) => {
          return (
            <Stack key={row.key} direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField
                select
                label="Variety"
                size="small"
                value={row.subtypeId ? `${row.plantId}|${row.subtypeId}` : ""}
                onChange={(e) => {
                  const [nextPlant, nextSub] = String(e.target.value).split("|")
                  patchRow(row.key, { plantId: nextPlant || "", subtypeId: nextSub || "" })
                }}
                sx={{ minWidth: 220, flex: 1 }}
              >
                {plants.flatMap((p) =>
                  subtypesOf(p).map((sub) => (
                    <MenuItem key={String(sub._id)} value={`${p._id}|${sub._id}`}>
                      {p.name} · {sub.name}
                    </MenuItem>
                  ))
                )}
              </TextField>
              <TextField
                label="Number of komb"
                size="small"
                type="number"
                value={row.komb}
                onChange={(e) => patchRow(row.key, { komb: e.target.value })}
                sx={{ width: 180 }}
              />
              {rows.length > 1 ? (
                <Button color="inherit" onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}>
                  Remove
                </Button>
              ) : null}
            </Stack>
          )
        })}
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" onClick={() => setRows((prev) => [...prev, blankKombRow()])}>
            Add variety
          </Button>
          <Button variant="contained" disableElevation disabled={saving} onClick={saveKomb}>
            {saving ? "Saving…" : "Sow komb"}
          </Button>
        </Stack>
      </Stack>
    )
  }

  return (
    <Stack spacing={1.5}>
      <Typography fontWeight={800}>Excess</Typography>
      <Typography variant="body2" color="text.secondary">
        Plants still left from a sowing. Mortality is not added. Add a new entry, or add them onto that sowing.
      </Typography>
      <TextField
        select
        label="Plant"
        size="small"
        value={plantId}
        onChange={(e) => setPlantId(e.target.value)}
        sx={{ maxWidth: 320 }}
      >
        {plants.map((p) => (
          <MenuItem key={String(p._id)} value={String(p._id)}>
            {p.name}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        label="Sowing"
        size="small"
        value={entryId}
        onChange={(e) => setEntryId(e.target.value)}
        disabled={!plantId || entriesLoading}
        helperText={entriesLoading ? "Loading sowings…" : entries.length ? "" : "No sowings for this plant"}
        sx={{ maxWidth: 480 }}
      >
        {entries.map((row) => (
          <MenuItem key={String(row._id)} value={String(row._id)}>
            {row.requestNumber || "Sowing"} · {row.subtypeName || "variety"} · {fmtNum(row.sowedQuantity)} ·{" "}
            {row.sowingDate || ""}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        label="Plants still there"
        size="small"
        type="number"
        value={qty}
        onChange={(e) => setQty(e.target.value)}
        sx={{ width: 200 }}
      />
      <Stack direction="row" spacing={1}>
        <Button variant={mode === "new" ? "contained" : "outlined"} disableElevation onClick={() => setMode("new")}>
          New entry
        </Button>
        <Button
          variant={mode === "update" ? "contained" : "outlined"}
          disableElevation
          onClick={() => setMode("update")}
        >
          Update sowing
        </Button>
      </Stack>
      <FormControlLabel
        control={<Checkbox checked={readyNow} onChange={(e) => setReadyNow(e.target.checked)} />}
        label="Ready today"
      />
      {mode === "new" && !readyNow ? (
        <TextField
          label="Ready days"
          size="small"
          type="number"
          value={excessDays}
          onChange={(e) => setExcessDays(e.target.value)}
          sx={{ width: 140 }}
        />
      ) : null}
      <Box>
        <Button variant="contained" disableElevation disabled={saving} onClick={saveExcess}>
          {saving ? "Saving…" : mode === "update" ? "Update sowing" : "Save excess"}
        </Button>
      </Box>
    </Stack>
  )
}
