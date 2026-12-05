import React, { useCallback, useEffect, useState } from "react"
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"

function fmtQty(n) {
  return Number(n || 0).toLocaleString("en-IN")
}

export default function UnlinkedShedLoadsPage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState("unlinked")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const inst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_UNLINKED_SHED_LOADS)
      const res = await inst.request({}, { status, limit: 100 })
      const data = res?.data?.data || res?.data || {}
      setRows(Array.isArray(data.rows) ? data.rows : [])
    } catch (err) {
      Toast.error(err?.message || "Failed to load unlinked entries")
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  const cancelRow = async (id) => {
    try {
      const inst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_UNLINKED_CANCEL)
      await inst.request({ reason: "Cancelled from office list" }, [id])
      Toast.success("Cancelled")
      load()
    } catch (err) {
      Toast.error(err?.message || "Cancel failed")
    }
  }

  return (
    <Box className="p-4">
      <Stack direction="row" alignItems="center" justifyContent="space-between" className="mb-3">
        <Typography variant="h5" fontWeight={700}>
          Unlinked shed loads (WhatsApp)
        </Typography>
        <Stack direction="row" spacing={1}>
          {["unlinked", "linked", "all"].map((s) => (
            <Chip
              key={s}
              label={s}
              color={status === s ? "primary" : "default"}
              onClick={() => setStatus(s)}
              clickable
            />
          ))}
          <Button size="small" onClick={load}>
            Refresh
          </Button>
        </Stack>
      </Stack>
      <Typography variant="body2" color="text.secondary" className="mb-3">
        Loads sent on WhatsApp without D / TID. Link them on Instant Add Order when billing.
      </Typography>
      <Paper>
        {loading ? (
          <Box className="p-8 flex justify-center">
            <CircularProgress size={28} />
          </Box>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Shed / batch</TableCell>
                <TableCell>Plant</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell>Photo</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Raw</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8}>
                    <Typography className="p-4 text-center text-slate-500">No entries</Typography>
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row._id} hover>
                  <TableCell>
                    {row.createdAt ? new Date(row.createdAt).toLocaleString("en-IN") : "—"}
                  </TableCell>
                  <TableCell>
                    {[row.shed, row.batchNumber || row.sowingDate].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell>
                    {[row.plant, row.variety].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell align="right">{fmtQty(row.qty)}</TableCell>
                  <TableCell>
                    {row.photoUrls?.[0] ? (
                      <a href={row.photoUrls[0]} target="_blank" rel="noreferrer">
                        <img
                          src={row.photoUrls[0]}
                          alt=""
                          style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 4 }}
                        />
                      </a>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={row.status} />
                    {row.publicOrderCode != null && (
                      <Typography variant="caption" display="block">
                        Order #{row.publicOrderCode}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" className="line-clamp-2 max-w-[220px]">
                      {row.rawMessage || "—"}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {row.status === "unlinked" && (
                      <Button size="small" color="inherit" onClick={() => cancelRow(row._id)}>
                        Cancel
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>
    </Box>
  )
}
