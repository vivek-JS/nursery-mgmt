import React, { useCallback, useEffect, useState } from "react"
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

function fmtQty(n) {
  return Number(n || 0).toLocaleString("en-IN")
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

export default function WhatsAppCompletedLoadsPage() {
  const [rows, setRows] = useState([])
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [source, setSource] = useState("whatsapp")
  const [edit, setEdit] = useState(null)
  const [nextQty, setNextQty] = useState("")
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const inst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_COMPLETED_LOADS)
      const res = await inst.request({}, { source, days: 14 })
      const data = res?.data?.data || res?.data || {}
      setRows(Array.isArray(data.rows) ? data.rows : [])
      setLogs(Array.isArray(data.logs) ? data.logs : [])
    } catch (err) {
      Toast.error(err?.message || "Could not load WhatsApp entries")
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [source])

  useEffect(() => {
    load()
  }, [load])

  const openEdit = (row) => {
    setEdit(row)
    setNextQty(String(row.plants))
  }

  const saveQty = async (qty) => {
    if (!edit) return
    const next = Math.floor(Number(qty))
    if (!Number.isFinite(next) || next < 0) {
      Toast.error("Quantity must be 0 or more")
      return
    }
    if (next > edit.plants) {
      Toast.error(`This line has ${fmtQty(edit.plants)}. A higher number is a new load.`)
      return
    }
    setSaving(true)
    try {
      const inst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_COMPLETED_LOAD_EDIT)
      await inst.request({
        dispatchId: edit.dispatchId,
        secondaryOutwardId: edit.secondaryOutwardId,
        nextQty: next,
      })
      Toast.success(next === 0 ? "Load removed and stock returned" : "Quantity updated")
      setEdit(null)
      load()
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Edit failed")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Box className="p-4">
      <Stack direction="row" alignItems="center" justifyContent="space-between" className="mb-3">
        <Box>
          <Typography variant="h5" fontWeight={700}>
            WhatsApp loads
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Successful vehicle loads from the last 14 days. Lower the quantity or remove the line.
            Removing unloads the plants with the same checks as the shed.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          {[
            ["whatsapp", "WhatsApp"],
            ["all", "All loads"],
          ].map(([id, label]) => (
            <Chip
              key={id}
              label={label}
              color={source === id ? "success" : "default"}
              onClick={() => setSource(id)}
              clickable
            />
          ))}
          <Button size="small" onClick={load}>
            Refresh
          </Button>
        </Stack>
      </Stack>
      <Paper sx={{ borderRadius: 2, overflow: "hidden" }}>
        {loading ? (
          <Box className="p-8 flex justify-center">
            <CircularProgress size={28} />
          </Box>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>Vehicle</TableCell>
                <TableCell>Plant</TableCell>
                <TableCell>From</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell>Status</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Typography className="p-6 text-center text-slate-500">No completed loads</Typography>
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell>{fmtWhen(row.loadedAt)}</TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={700}>
                      TID {row.transportId || "—"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {[row.vehicleNumber, row.driverName].filter(Boolean).join(" · ") || "—"}
                    </Typography>
                  </TableCell>
                  <TableCell>{row.plant || "—"}</TableCell>
                  <TableCell>
                    {[row.shed, row.batchNumber, row.sowingDate].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell align="right">{fmtQty(row.plants)}</TableCell>
                  <TableCell>
                    <Chip size="small" label={row.transportStatus || "—"} />
                  </TableCell>
                  <TableCell align="right">
                    <Button size="small" onClick={() => openEdit(row)}>
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>

      <Typography variant="h6" fontWeight={700} className="mt-4 mb-1">
        Stock log
      </Typography>
      <Typography variant="body2" color="text.secondary" className="mb-2">
        A vehicle decrease puts that many plants back into stock. A vehicle increase takes them off excess and releases that excess.
      </Typography>
      <Paper sx={{ borderRadius: 2, overflow: "hidden", mb: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>When</TableCell>
              <TableCell>What</TableCell>
              <TableCell>Where</TableCell>
              <TableCell align="right">Qty</TableCell>
              <TableCell align="right">Stock</TableCell>
              <TableCell align="right">Excess</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6}>No stock moves in this period.</TableCell>
              </TableRow>
            ) : (
              logs.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{fmtWhen(row.at)}</TableCell>
                  <TableCell>{row.action}</TableCell>
                  <TableCell>
                    {[row.transportId ? `TID ${row.transportId}` : "", row.label].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell align="right">{fmtQty(row.qty)}</TableCell>
                  <TableCell align="right">{row.stockChange ? fmtQty(row.stockChange) : "—"}</TableCell>
                  <TableCell align="right">{row.excessChange ? fmtQty(row.excessChange) : "—"}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Paper>

      <Dialog open={Boolean(edit)} onClose={() => !saving && setEdit(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 700 }}>
          TID {edit?.transportId || "—"}
          <Typography variant="body2" color="text.secondary">
            {fmtWhen(edit?.loadedAt)}
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={1.25} sx={{ pt: 0.5 }}>
            <Typography variant="body2">
              {[edit?.vehicleNumber, edit?.driverName].filter(Boolean).join(" · ")}
            </Typography>
            <Typography variant="body2" fontWeight={700}>
              {edit?.plant || "Plant"}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {[edit?.shed, edit?.batchNumber, edit?.sowingDate].filter(Boolean).join(" · ") || "—"}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Loaded {fmtQty(edit?.plants)} · {edit?.transportStatus || "—"}
            </Typography>
            <TextField
              label="Correct quantity"
              type="number"
              value={nextQty}
              onChange={(event) => setNextQty(event.target.value)}
              inputProps={{ min: 0, max: edit?.plants || 0 }}
              helperText="Same or less than what is on the vehicle. The difference goes back into stock. 0 removes the line."
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="error" disabled={saving} onClick={() => saveQty(0)}>
            Remove load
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
