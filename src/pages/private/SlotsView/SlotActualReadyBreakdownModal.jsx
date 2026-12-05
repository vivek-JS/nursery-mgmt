import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  CircularProgress,
  Chip,
  Stack,
  Collapse,
  IconButton,
} from "@mui/material"
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown"
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight"
import { API, NetworkManager } from "network/core"
import { getActualReadyPlants } from "./slotMetrics"
import { useSlotReadySold } from "./useSlotReadySold"
import moment from "moment"

const fmt = (n) => (Number(n) || 0).toLocaleString()

/** Same number Capacity Shed Stock uses for Current when stock is synced. */
const readyFromLine = (ln) => {
  const synced = Math.max(0, Number(ln.slotStockSyncedPlants ?? ln.onSlotPlants) || 0)
  const avail = Math.max(0, Number(ln.availableQuantity) || 0)
  if (avail > 0 || ln.availableQuantity != null) return Math.min(synced, avail)
  return synced
}

/**
 * Shed → batches. Ready = plants still in shed (already net of dispatch).
 * Click batch → orders that took from this shed/batch (history only — not subtracted again).
 */
const SlotActualReadyBreakdownModal = ({ open, onClose, slot }) => {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [openBatch, setOpenBatch] = useState(null)

  const reload = useCallback(async () => {
    if (!slot?._id) return null
    setLoading(true)
    setError(null)
    try {
      const inst = NetworkManager(API.slots.GET_SLOT_SECONDARY_SHED_BREAKDOWN)
      const res = await inst.request({}, [slot._id])
      setData(res?.data?.data ?? res?.data ?? res)
    } catch (e) {
      console.error(e)
      setError("Could not load ready breakdown")
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [slot?._id])

  useEffect(() => {
    if (!open || !slot?._id) {
      setData(null)
      setError(null)
      setOpenBatch(null)
      return
    }
    void reload()
  }, [open, slot?._id, reload])

  const {
    loading: soldLoading,
    error: soldError,
    items: soldItems,
    dispatchedByBatchShed,
  } = useSlotReadySold(slot?._id, open)

  const syncedReady = getActualReadyPlants(slot)
  const period =
    slot?.startDay && slot?.endDay ? `${slot.startDay} – ${slot.endDay}` : "Slot"

  const ordersByBatchShed = useMemo(() => {
    const map = new Map()
    for (const ln of soldItems || []) {
      const batch = ln.batchNumber || "—"
      const shed = String(ln.pollyhouse || ln.metadata?.pollyhouse || "").trim() || "Unassigned"
      const key = `${batch}|${shed}`
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(ln)
    }
    return map
  }, [soldItems])

  const shedGroups = useMemo(() => {
    const map = new Map()
    for (const b of data?.batches || []) {
      const batchNumber = b.batchNumber || "—"
      for (const ln of b.lines || []) {
        const shed = String(ln.pollyhouse || "Unassigned").trim() || "Unassigned"
        const ready = readyFromLine(ln)
        if (!map.has(shed)) {
          map.set(shed, { shed, ready: 0, toOrders: 0, batches: new Map() })
        }
        const g = map.get(shed)
        if (!g.batches.has(batchNumber)) {
          const orderKey = `${batchNumber}|${shed}`
          const orders = ordersByBatchShed.get(orderKey) || []
          const toOrders =
            Number(dispatchedByBatchShed?.get(orderKey)) ||
            orders.reduce((s, o) => s + (Number(o.plantsAbs ?? o.plantsOut ?? o.ledgerPlants) || 0), 0)
          g.batches.set(batchNumber, {
            batchNumber,
            ready: 0,
            toOrders,
            orders,
            orderCount: new Set(orders.map((o) => o.orderMongoId || o.linkedOrderId || o.orderNumber).filter(Boolean)).size,
          })
        }
        const bg = g.batches.get(batchNumber)
        bg.ready += ready
        g.ready += ready
      }
    }

    for (const g of map.values()) {
      g.toOrders = [...g.batches.values()].reduce((s, b) => s + (b.toOrders || 0), 0)
      g.batchList = [...g.batches.values()].sort((a, b) => b.ready - a.ready || a.batchNumber.localeCompare(b.batchNumber))
    }

    return [...map.values()].sort((a, b) => b.ready - a.ready)
  }, [data, ordersByBatchShed, dispatchedByBatchShed])

  const toggleBatch = (shed, batchNumber) => {
    const key = `${shed}|${batchNumber}`
    setOpenBatch((prev) => (prev === key ? null : key))
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth onClick={(e) => e.stopPropagation()}>
      <DialogTitle sx={{ bgcolor: "#ecfeff", borderBottom: "1px solid #67e8f9", py: 1.5 }}>
        <Typography variant="subtitle1" fontWeight={800} color="#0e7490">
          Ready breakdown
        </Typography>
        <Typography variant="caption" color="text.secondary" display="block">
          {period} · same Current ready as Sowing Capacity shed stock
        </Typography>
        <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1 }}>
          <Chip
            size="small"
            label={`Ready ${fmt(syncedReady)}`}
            sx={{ fontWeight: 800, bgcolor: "#fff", color: "#0e7490", border: "1px solid #67e8f9" }}
          />
        </Stack>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 0 }}>
        {loading && !data ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
            <CircularProgress size={32} />
          </Box>
        ) : error ? (
          <Typography color="error" sx={{ p: 3 }}>
            {error}
          </Typography>
        ) : soldError ? (
          <Typography color="error" sx={{ p: 3 }}>
            {soldError}
          </Typography>
        ) : !shedGroups.length ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 3 }}>
            No shed stock on this slot yet.
          </Typography>
        ) : (
          <Box sx={{ p: 1.5 }}>
            {soldLoading ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
                Loading orders…
              </Typography>
            ) : null}

            {shedGroups.map((group) => (
              <Box
                key={group.shed}
                sx={{ mb: 1.5, borderRadius: 2, border: "1px solid #e2e8f0", overflow: "hidden", bgcolor: "#fff" }}
              >
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  sx={{ px: 1.5, py: 1, bgcolor: "#f0f9ff", borderBottom: "1px solid #e2e8f0" }}
                >
                  <Typography variant="body2" fontWeight={800}>
                    {group.shed}
                  </Typography>
                  <Chip
                    size="small"
                    label={`Ready ${fmt(group.ready)}`}
                    variant="outlined"
                    sx={{ fontSize: 10, fontWeight: 700, color: "#0e7490" }}
                  />
                </Stack>

                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, fontSize: 11, width: 36 }} />
                      <TableCell sx={{ fontWeight: 700, fontSize: 11 }}>Batch</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, color: "#0e7490" }}>
                        Ready
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11, color: "#b45309" }}>
                        To orders
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {group.batchList.map((batch) => {
                      const key = `${group.shed}|${batch.batchNumber}`
                      const isOpen = openBatch === key
                      const hasOrders = (batch.orders || []).length > 0 || batch.toOrders > 0
                      return (
                        <React.Fragment key={key}>
                          <TableRow
                            hover
                            onClick={() => hasOrders && toggleBatch(group.shed, batch.batchNumber)}
                            sx={{
                              cursor: hasOrders ? "pointer" : "default",
                              bgcolor: isOpen ? "#fffbeb" : undefined,
                            }}
                          >
                            <TableCell sx={{ py: 0.5, width: 36 }}>
                              {hasOrders ? (
                                <IconButton size="small" aria-label="Show orders">
                                  {isOpen ? (
                                    <KeyboardArrowDownIcon fontSize="small" />
                                  ) : (
                                    <KeyboardArrowRightIcon fontSize="small" />
                                  )}
                                </IconButton>
                              ) : null}
                            </TableCell>
                            <TableCell sx={{ fontSize: 13, fontWeight: 800 }}>{batch.batchNumber}</TableCell>
                            <TableCell
                              align="right"
                              sx={{ fontSize: 13, fontWeight: 700, color: "#0e7490", fontVariantNumeric: "tabular-nums" }}
                            >
                              {fmt(batch.ready)}
                            </TableCell>
                            <TableCell
                              align="right"
                              sx={{
                                fontSize: 13,
                                fontWeight: batch.toOrders > 0 ? 800 : 400,
                                color: batch.toOrders > 0 ? "#b45309" : "text.secondary",
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {batch.toOrders > 0 ? fmt(batch.toOrders) : "—"}
                            </TableCell>
                          </TableRow>

                          <TableRow>
                            <TableCell colSpan={4} sx={{ p: 0, border: 0 }}>
                              <Collapse in={isOpen} timeout="auto" unmountOnExit>
                                <Box sx={{ px: 1.5, py: 1, bgcolor: "#fffbeb", borderTop: "1px solid #fde68a" }}>
                                  <Typography
                                    variant="caption"
                                    fontWeight={800}
                                    color="#b45309"
                                    sx={{ display: "block", mb: 0.75 }}
                                  >
                                    Orders from {batch.batchNumber}
                                    {batch.orderCount ? ` · ${batch.orderCount}` : ""}
                                  </Typography>
                                  {!(batch.orders || []).length ? (
                                    <Typography variant="caption" color="text.secondary">
                                      No order lines for this shed/batch.
                                    </Typography>
                                  ) : (
                                    <Table size="small">
                                      <TableHead>
                                        <TableRow>
                                          <TableCell sx={{ fontWeight: 700, fontSize: 10 }}>Order</TableCell>
                                          <TableCell sx={{ fontWeight: 700, fontSize: 10 }}>Farmer</TableCell>
                                          <TableCell align="right" sx={{ fontWeight: 700, fontSize: 10 }}>
                                            Qty
                                          </TableCell>
                                          <TableCell sx={{ fontWeight: 700, fontSize: 10 }}>When</TableCell>
                                        </TableRow>
                                      </TableHead>
                                      <TableBody>
                                        {(batch.orders || []).map((ln) => {
                                          const qty =
                                            Number(ln.plantsOut ?? ln.ledgerPlants ?? ln.plantsAbs) || 0
                                          return (
                                            <TableRow
                                              key={
                                                ln.ledgerLineId ||
                                                `${ln.orderMongoId || ln.linkedOrderId}-${ln.createdAt}`
                                              }
                                              hover
                                            >
                                              <TableCell sx={{ fontSize: 12, fontWeight: 800 }}>
                                                {ln.orderNumber ? `#${ln.orderNumber}` : "—"}
                                              </TableCell>
                                              <TableCell sx={{ fontSize: 12 }}>{ln.farmerName || "—"}</TableCell>
                                              <TableCell
                                                align="right"
                                                sx={{
                                                  fontSize: 12,
                                                  fontWeight: 800,
                                                  color: "#b45309",
                                                  fontVariantNumeric: "tabular-nums",
                                                }}
                                              >
                                                {fmt(qty)}
                                              </TableCell>
                                              <TableCell sx={{ fontSize: 11 }}>
                                                {ln.createdAt && moment(ln.createdAt).isValid()
                                                  ? moment(ln.createdAt).format("D MMM YY HH:mm")
                                                  : "—"}
                                              </TableCell>
                                            </TableRow>
                                          )
                                        })}
                                      </TableBody>
                                    </Table>
                                  )}
                                </Box>
                              </Collapse>
                            </TableCell>
                          </TableRow>
                        </React.Fragment>
                      )
                    })}
                  </TableBody>
                </Table>
              </Box>
            ))}

            <Typography variant="caption" color="text.secondary" sx={{ display: "block", px: 0.5, pt: 0.5 }}>
              Ready is plants still in the shed (same as Capacity Current). To orders is history — already taken out of Ready.
            </Typography>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.5 }}>
        <Button onClick={() => void reload()} disabled={loading} sx={{ textTransform: "none" }}>
          Refresh
        </Button>
        <Button onClick={onClose} variant="contained" sx={{ bgcolor: "#0e7490", "&:hover": { bgcolor: "#155e75" } }}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default SlotActualReadyBreakdownModal
