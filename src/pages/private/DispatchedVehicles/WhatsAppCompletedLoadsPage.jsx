import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"

const KIND = {
  load: { label: "Load", color: "success" },
  mortality: { label: "Mortality", color: "error" },
  excess: { label: "Excess", color: "info" },
  old: { label: "Move to old", color: "warning" },
  gap_minus: { label: "Decrease", color: "warning" },
  gap_add: { label: "Increase", color: "success" },
  edit: { label: "Edit", color: "default" },
  primary_receive: { label: "Primary receive", color: "success" },
  primary_lagwad: { label: "Primary lagwad", color: "info" },
  primary_dispatch: { label: "Primary dispatch", color: "warning" },
}

function fmtQty(n) {
  const value = Number(n || 0)
  if (!value) return "—"
  return value.toLocaleString("en-IN")
}

function fmtWhen(value) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function kindOf(action) {
  return KIND[action] || { label: action || "Move", color: "default" }
}

export default function WhatsAppCompletedLoadsPage() {
  const [rows, setRows] = useState([])
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState("all")
  const [edit, setEdit] = useState(null)
  const [nextQty, setNextQty] = useState("")
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const inst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_COMPLETED_LOADS)
      const res = await inst.request({}, { source: "whatsapp", days: 14 })
      const data = res?.data?.data || res?.data || {}
      setRows(Array.isArray(data.rows) ? data.rows : [])
      setLogs(Array.isArray(data.logs) ? data.logs : [])
    } catch (err) {
      Toast.error(err?.message || "Could not load WhatsApp activity")
      setRows([])
      setLogs([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const activity = useMemo(() => {
    const loads = rows.map((row) => ({
      key: `load-${row.id}`,
      kind: "load",
      at: row.loadedAt,
      title: `TID ${row.transportId || "—"}`,
      detail: [row.vehicleNumber, row.driverName, row.plant, row.shed, row.batchNumber, row.sowingDate]
        .filter(Boolean)
        .join(" · "),
      qty: row.plants,
      stock: null,
      excess: null,
      editable: true,
      source: row,
    }))
    const moves = logs.map((row) => ({
      key: `log-${row.id}`,
      kind: row.action,
      at: row.at,
      title: row.transportId ? `TID ${row.transportId}` : row.label || "Stock",
      detail: [row.transportId ? row.label : "", row.note].filter(Boolean).join(" · ") || row.label,
      qty: row.qty,
      stock: row.stockChange,
      excess: row.excessChange,
      editable: Boolean(row.editable),
      source: row,
    }))
    return [...loads, ...moves].sort((a, b) => String(b.at).localeCompare(String(a.at)))
  }, [rows, logs])

  const shown = activity.filter((row) => {
    if (filter === "loads") return row.kind === "load"
    if (filter === "stock") return row.kind !== "load"
    return true
  })

  const openEdit = (row) => {
    setEdit(row)
    setNextQty(String(row.qty || 0))
  }

  const saveQty = async (qty) => {
    if (!edit) return
    const next = Math.floor(Number(qty))
    if (!Number.isFinite(next) || next < 0) {
      Toast.error("Quantity must be 0 or more")
      return
    }
    if (edit.kind === "load" && next > edit.qty) {
      Toast.error(`This line has ${fmtQty(edit.qty)}. A higher number is a new load.`)
      return
    }
    setSaving(true)
    try {
      if (edit.kind === "load") {
        const inst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_COMPLETED_LOAD_EDIT)
        await inst.request({
          dispatchId: edit.source.dispatchId,
          secondaryOutwardId: edit.source.secondaryOutwardId,
          nextQty: next,
        })
        Toast.success(next === 0 ? "Load removed. Plants returned to stock." : "Quantity lowered. Difference returned to stock.")
      } else if (next === 0) {
        const inst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_STOCK_LOG_DELETE)
        await inst.request({ id: edit.source.id })
        Toast.success("Move reversed and removed")
      } else {
        const inst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_STOCK_LOG_EDIT)
        await inst.request({ id: edit.source.id, nextQty: next })
        Toast.success("Quantity updated and stock adjusted")
      }
      setEdit(null)
      load()
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Edit failed")
    } finally {
      setSaving(false)
    }
  }

  const loadEdit = edit?.kind === "load"
  const stockHelp = {
    load: "Lowering or deleting returns those plants to stock. A higher number is a new load.",
    mortality: "A lower number puts plants back into stock. A higher number destroys more. Delete restores all of them.",
    excess: "A higher number adds plants. A lower number, or Delete, takes them back off the sowing.",
    old: "A higher number moves more to Old. A lower number, or Delete, moves them back onto the original sowing.",
    gap_minus: "A higher number takes more off the vehicle into stock. A lower number, or Delete, puts them back on the vehicle.",
    edit: "A higher number takes more off the vehicle into stock. A lower number, or Delete, puts them back on the vehicle.",
    gap_add: "A higher number takes more from excess onto the vehicle. A lower number, or Delete, returns them to stock.",
    primary_receive: "Delete returns the bottles only when none of them have been sown. A different count has to be a new WhatsApp slip.",
    primary_lagwad: "A new plant count updates this size. Delete returns the bottles when none of these plants have been dispatched.",
    primary_dispatch: "A higher number sends more from this sowing. A lower number, or Delete, takes them back when secondary has not received them.",
  }[edit?.kind] || "Delete reverses this move and puts the plants back."

  return (
    <Box className="p-4" sx={{ background: "#f6f7f4", minHeight: "100%" }}>
      <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} justifyContent="space-between" spacing={1.5} className="mb-3">
        <Box>
          <Typography variant="h5" fontWeight={800}>
            WhatsApp activity
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Loads, mortality, excess, move-to-old, and vehicle increases or decreases from the last 14 days.
            Edit changes the quantity. Delete reverses the move: stock, excess, the Old sowing, and the vehicle all follow.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          {[
            ["all", "All"],
            ["loads", "Loads"],
            ["stock", "Stock"],
          ].map(([id, label]) => (
            <Chip
              key={id}
              label={label}
              color={filter === id ? "success" : "default"}
              onClick={() => setFilter(id)}
              clickable
            />
          ))}
          <Button size="small" onClick={load}>
            Refresh
          </Button>
        </Stack>
      </Stack>

      <Paper sx={{ borderRadius: 3, overflow: "hidden" }}>
        {loading ? (
          <Box className="p-8 flex justify-center">
            <CircularProgress size={28} />
          </Box>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Activity</TableCell>
                <TableCell>Where</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell align="right">Stock</TableCell>
                <TableCell align="right">Excess</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Typography className="p-6 text-center text-slate-500">No WhatsApp activity yet</Typography>
                  </TableCell>
                </TableRow>
              )}
              {shown.map((row) => {
                const kind = kindOf(row.kind)
                return (
                  <TableRow key={row.key} hover>
                    <TableCell>{fmtWhen(row.at)}</TableCell>
                    <TableCell>
                      <Chip size="small" color={kind.color} label={kind.label} />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={700}>
                        {row.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {row.detail || "—"}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{fmtQty(row.qty)}</TableCell>
                    <TableCell align="right">{fmtQty(row.stock)}</TableCell>
                    <TableCell align="right">{fmtQty(row.excess)}</TableCell>
                    <TableCell align="right">
                      {row.editable ? (
                        <Button size="small" variant="outlined" onClick={() => openEdit(row)}>
                          Edit
                        </Button>
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          —
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </Paper>

      <Dialog open={Boolean(edit)} onClose={() => !saving && setEdit(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800, pb: 0 }}>
          {kindOf(edit?.kind).label}
          <Typography variant="body2" color="text.secondary" fontWeight={500}>
            {edit?.title} · {fmtWhen(edit?.at)}
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={1.25} sx={{ pt: 1.5 }}>
            <Typography variant="body2" color="text.secondary">
              {edit?.detail || "—"}
            </Typography>
            <Typography variant="body2">
              Current quantity {fmtQty(edit?.qty)}
              {edit?.stock ? ` · stock ${fmtQty(edit.stock)}` : ""}
              {edit?.excess ? ` · excess ${fmtQty(edit.excess)}` : ""}
            </Typography>
            <TextField
              label="Correct quantity"
              type="number"
              value={nextQty}
              onChange={(event) => setNextQty(event.target.value)}
              inputProps={{ min: 0, max: loadEdit ? edit?.qty || 0 : undefined }}
              helperText={stockHelp}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="error" disabled={saving} onClick={() => saveQty(0)}>
            {loadEdit ? "Remove load" : "Delete"}
          </Button>
          <Box sx={{ flex: 1 }} />
          <Button disabled={saving} onClick={() => setEdit(null)}>
            Cancel
          </Button>
          <Button variant="contained" disabled={saving} onClick={() => saveQty(nextQty)}>
            {saving ? "Saving" : "Save"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
