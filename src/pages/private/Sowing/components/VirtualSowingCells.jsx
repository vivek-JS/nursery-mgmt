import React from "react"
import {
  Box,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import { fmtDay, fmtNum } from "./sowingEntryMeta"

export const VIRTUAL_COLS = [
  { id: "virtualOut", label: "V. Out", align: "right" },
  { id: "virtualRemaining", label: "V. Rem", align: "right" },
  { id: "virtualCover", label: "V. Cover", align: "right" },
  { id: "virtualExcess", label: "V. Excess", align: "right" },
]

export function VirtualSowingCells({ row, cellSx, onOpenVirtual }) {
  const hasVirtual = row?.virtualRemaining != null || row?.virtualOut != null
  if (!hasVirtual) {
    return (
      <>
        <TableCell sx={{ ...cellSx, color: "#94a3b8" }} align="right">—</TableCell>
        <TableCell sx={{ ...cellSx, color: "#94a3b8" }} align="right">—</TableCell>
        <TableCell sx={{ ...cellSx, color: "#94a3b8" }} align="right">—</TableCell>
        <TableCell sx={{ ...cellSx, color: "#94a3b8" }} align="right">—</TableCell>
      </>
    )
  }

  const vOut = Number(row.virtualOut) || 0
  const vRem = Number(row.virtualRemaining) || 0
  const vCover = Number(row.virtualCover) || 0
  const vExcess = Number(row.virtualExcess) || 0
  const outOrders = Array.isArray(row.virtualOutOrders) ? row.virtualOutOrders : []
  const coverOrders = Array.isArray(row.virtualCoverOrders) ? row.virtualCoverOrders : []

  return (
    <>
      <TableCell
        sx={{
          ...cellSx,
          fontWeight: 900,
          bgcolor: "#f0fdfa",
          color: vOut > 0 ? "#0f766e" : "#94a3b8",
          cursor: outOrders.length ? "pointer" : "default",
          textDecoration: outOrders.length ? "underline" : "none",
          textUnderlineOffset: "2px",
        }}
        align="right"
        onClick={(event) => {
          event.stopPropagation()
          if (outOrders.length) onOpenVirtual({ kind: "out", row, orders: outOrders })
        }}
      >
        {vOut > 0 ? fmtNum(vOut) : "—"}
      </TableCell>
      <TableCell
        sx={{ ...cellSx, fontWeight: 900, bgcolor: "#f0fdfa", color: "#115e59" }}
        align="right"
      >
        {fmtNum(vRem)}
      </TableCell>
      <TableCell
        sx={{
          ...cellSx,
          fontWeight: 900,
          bgcolor: "#ecfdf5",
          color: vCover > 0 ? "#047857" : "#94a3b8",
          cursor: coverOrders.length ? "pointer" : "default",
          textDecoration: coverOrders.length ? "underline" : "none",
          textUnderlineOffset: "2px",
        }}
        align="right"
        onClick={(event) => {
          event.stopPropagation()
          if (coverOrders.length) onOpenVirtual({ kind: "cover", row, orders: coverOrders })
        }}
      >
        {vCover > 0 ? `${fmtNum(vCover)} (${coverOrders.length})` : "—"}
      </TableCell>
      <TableCell
        sx={{
          ...cellSx,
          fontWeight: 900,
          bgcolor: "#ecfdf5",
          color: vExcess > 0 ? "#065f46" : "#94a3b8",
        }}
        align="right"
      >
        {vExcess > 0 ? fmtNum(vExcess) : "—"}
      </TableCell>
    </>
  )
}

export function VirtualOrdersDialog({ state, onClose }) {
  const open = Boolean(state)
  const orders = state?.orders || []
  const total = orders.reduce((sum, o) => sum + (Number(o.plants) || 0), 0)
  const isOut = state?.kind === "out"

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Box>
            <Typography fontWeight={900} fontSize={16}>
              {isOut ? "Virtual Out orders" : "Virtual Cover orders"}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {state?.row?.sowingName || state?.row?.requestNumber || "Sowing"} · Total {fmtNum(total)} plants
            </Typography>
          </Box>
          <IconButton size="small" onClick={onClose}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 800 }}>Order #</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Farmer</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Delivery</TableCell>
              <TableCell sx={{ fontWeight: 800 }} align="right">Plants</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {orders.map((o, i) => (
              <TableRow key={`${o.orderId || o.orderNumber}-${i}`}>
                <TableCell sx={{ fontWeight: 700 }}>#{o.orderNumber || "—"}</TableCell>
                <TableCell>{o.farmerName || "—"}</TableCell>
                <TableCell>{o.deliveryDate ? fmtDay(o.deliveryDate) : "—"}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 800 }}>
                  {fmtNum(o.plants)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DialogContent>
    </Dialog>
  )
}
