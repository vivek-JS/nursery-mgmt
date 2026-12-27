import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { formatRupee, formatDateDDMMYYYY, decToNumber } from "./counterFormat";
import StatusBadge from "./components/StatusBadge";
import { cardSx, fieldSx, outlineBtnSx, pageCanvasSx, primaryBtnSx, tableBodyCellSx, tableHeadCellSx } from "./counterUi";

const CAN_RECEIVE = new Set(["CONFIRMED", "SENT", "PART_RECEIVED"]);
const CAN_EDIT = new Set(["DRAFT", "CONFIRMED", "PENDING_APPROVAL", "SENT"]);

function toDateInput(d) {
  if (!d) return "";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function Step({ n, title, done, active }) {
  return (
    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
      <Box
        sx={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 700,
          fontSize: 13,
          bgcolor: done || active ? COUNTER.primary : COUNTER.surfaceHigh,
          color: done || active ? COUNTER.onPrimary : COUNTER.ink,
          flexShrink: 0,
        }}
      >
        {n}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700, fontSize: 13 }}>{title}</Typography>
        <Typography sx={{ fontSize: 12, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
          {done ? "Done" : active ? "Now" : "Later"}
        </Typography>
      </Box>
    </Stack>
  );
}

export default function CounterPurchaseOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [po, setPo] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [receiving, setReceiving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [invoiceNo, setInvoiceNo] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [lines, setLines] = useState([]);

  const applyPo = (row) => {
    setPo(row);
    setInvoiceNo(row.invoiceNo || "");
    setDeliveryDate(toDateInput(row.deliveryDate || row.expectedDate));
    setLines(
      (row.lines || []).map((l) => ({
        itemId: l.itemId,
        itemName: l.itemName,
        qty: String(decToNumber(l.qty) || ""),
        pack: l.pack || "",
        rate: String(decToNumber(l.rate) || ""),
        expiry: toDateInput(l.expiry),
        batchNo: l.batchNo || "",
      }))
    );
  };

  useEffect(() => {
    let cancel = false;
    (async () => {
      setLoading(true);
      try {
        const res = await axiosInstance.get(`/ram-agri-input/purchase-orders/${id}`);
        if (cancel) return;
        if (res.data?.success) applyPo(res.data.data);
        else setError(res.data?.message || "Failed to load purchase order");
      } catch (e) {
        if (!cancel) setError(e.response?.data?.message || "Failed to load purchase order");
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [id]);

  const receiveGoods = async () => {
    setError("");
    setReceiving(true);
    try {
      const res = await axiosInstance.post(
        `/ram-agri-input/purchase-orders/${id}/receive`,
        {},
        { headers: { "Idempotency-Key": crypto.randomUUID() } }
      );
      const next = res.data?.data?.order;
      if (next) applyPo(next);
      else {
        const again = await axiosInstance.get(`/ram-agri-input/purchase-orders/${id}`);
        if (again.data?.success) applyPo(again.data.data);
      }
      setConfirmOpen(false);
    } catch (e) {
      setError(e.response?.data?.message || "Goods received failed");
    } finally {
      setReceiving(false);
    }
  };

  const saveEdit = async () => {
    setError("");
    setSaving(true);
    try {
      const res = await axiosInstance.patch(`/ram-agri-input/purchase-orders/${id}`, {
        supplierId: po.supplierId?._id || po.supplierId,
        party: po.supplierName || po.supplierId?.name,
        invoiceNo: invoiceNo.trim(),
        deliveryDate,
        lines: lines.map((l) => ({
          itemId: l.itemId,
          name: l.itemName,
          qty: l.qty,
          unit: l.pack,
          rate: l.rate,
          expiry: l.expiry,
          batchNo: String(l.batchNo || "").trim(),
        })),
      });
      const next = res.data?.data?.order;
      if (next) applyPo(next);
      setEditing(false);
    } catch (e) {
      setError(e.response?.data?.message || "Edit failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
        <CircularProgress sx={{ color: COUNTER.primary }} />
      </Box>
    );
  }

  if (!po) {
    return (
      <Stack spacing={2}>
        <Alert severity="error">{error || "Purchase order not found"}</Alert>
        <Button onClick={() => navigate("/u/ram-agri-input/counter/purchase-orders")} sx={{ alignSelf: "flex-start", fontWeight: 700 }}>
          Back to list
        </Button>
      </Stack>
    );
  }

  const canReceive = CAN_RECEIVE.has(po.status) && !po.stockPosted;
  const canEdit = CAN_EDIT.has(po.status) && !po.stockPosted;
  const history = [...(po.editHistory || [])].reverse();
  const posted = Boolean(po.stockPosted);

  return (
    <Box sx={pageCanvasSx}>
      <Stack spacing={2.5}>
        <Button onClick={() => navigate("/u/ram-agri-input/counter/purchase-orders")} sx={{ alignSelf: "flex-start", fontWeight: 700 }}>
          Back to list
        </Button>
        {error && <Alert severity="error">{error}</Alert>}

        <Box sx={{ ...cardSx, p: { xs: 2, md: 2.75 } }}>
          <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={2}>
            <Box>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                <Typography sx={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.4px" }}>{po.no}</Typography>
                <StatusBadge status={po.status} />
              </Stack>
              <Typography sx={{ fontSize: 15, fontWeight: 600, mt: 0.75 }}>
                {po.supplierName || po.supplierId?.name} · Invoice {po.invoiceNo}
              </Typography>
              <Typography sx={{ fontSize: 13, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.4 }}>
                Delivery {formatDateDDMMYYYY(po.deliveryDate || po.expectedDate)} · {po.source || "web"} · v{po.version || 1}
              </Typography>
            </Box>
            <Stack alignItems={{ xs: "flex-start", md: "flex-end" }} spacing={1.25}>
              <Typography sx={{ fontSize: 26, fontWeight: 700 }}>{formatRupee(po.total)}</Typography>
              <Stack direction="row" spacing={1}>
                {canEdit && !editing && (
                  <Button variant="outlined" onClick={() => setEditing(true)} sx={{ ...outlineBtnSx, minHeight: 44 }}>
                    Edit
                  </Button>
                )}
                {canReceive && (
                  <Button variant="contained" disabled={receiving || editing} onClick={() => setConfirmOpen(true)} sx={primaryBtnSx}>
                    Goods received
                  </Button>
                )}
              </Stack>
            </Stack>
          </Stack>
        </Box>

        <Box
          sx={{
            ...cardSx,
            p: 2,
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1fr" },
            gap: 2,
          }}
        >
          <Step n={1} title="PO saved" done />
          <Step n={2} title="Goods received" done={posted} active={!posted} />
          <Step n={3} title="Stock + ledger" done={posted && po.accountsPosted} active={posted && !po.accountsPosted} />
        </Box>

        {editing ? (
          <Box sx={{ ...cardSx, p: 2.5 }}>
            <Typography sx={{ fontWeight: 700, mb: 1.5 }}>Edit purchase order</Typography>
            <Grid container spacing={1.5} sx={{ mb: 2 }}>
              <Grid item xs={12} md={4}>
                <TextField fullWidth size="small" label="Invoice number" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} sx={fieldSx} />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  size="small"
                  type="date"
                  label="Delivery date"
                  InputLabelProps={{ shrink: true }}
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  sx={fieldSx}
                />
              </Grid>
            </Grid>
            <Stack spacing={1.5}>
              {lines.map((line, idx) => (
                <Grid container spacing={1.25} key={`${line.itemId}-${idx}`}>
                  <Grid item xs={12} md={3}>
                    <TextField fullWidth size="small" label="Item" value={line.itemName} disabled sx={fieldSx} />
                  </Grid>
                  <Grid item xs={6} md={1.5}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Qty"
                      value={line.qty}
                      onChange={(e) => setLines((rows) => rows.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)))}
                      sx={fieldSx}
                    />
                  </Grid>
                  <Grid item xs={6} md={1.5}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Rate"
                      value={line.rate}
                      onChange={(e) => setLines((rows) => rows.map((r, i) => (i === idx ? { ...r, rate: e.target.value } : r)))}
                      sx={fieldSx}
                    />
                  </Grid>
                  <Grid item xs={6} md={2.5}>
                    <TextField
                      fullWidth
                      size="small"
                      type="date"
                      label="Expiry"
                      InputLabelProps={{ shrink: true }}
                      value={line.expiry}
                      onChange={(e) => setLines((rows) => rows.map((r, i) => (i === idx ? { ...r, expiry: e.target.value } : r)))}
                      sx={fieldSx}
                    />
                  </Grid>
                  <Grid item xs={6} md={3.5}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Batch no."
                      placeholder="Auto if blank"
                      value={line.batchNo}
                      onChange={(e) => setLines((rows) => rows.map((r, i) => (i === idx ? { ...r, batchNo: e.target.value } : r)))}
                      sx={fieldSx}
                    />
                  </Grid>
                </Grid>
              ))}
            </Stack>
            <Stack direction="row" spacing={1.25} sx={{ mt: 2 }}>
              <Button
                onClick={() => {
                  setEditing(false);
                  applyPo(po);
                }}
                sx={{ fontWeight: 700 }}
              >
                Cancel
              </Button>
              <Button variant="contained" disabled={saving} onClick={saveEdit} sx={primaryBtnSx}>
                {saving ? "Saving…" : "Save edit"}
              </Button>
            </Stack>
          </Box>
        ) : (
          <Box sx={{ ...cardSx }}>
            <Typography sx={{ fontWeight: 700, px: 2, pt: 2 }}>Lines & batches</Typography>
            <Table size="medium">
              <TableHead>
                <TableRow>
                  {["Item", "Qty", "Pack", "Rate", "Expiry", "Batch", "Amount"].map((h) => (
                    <TableCell key={h} sx={tableHeadCellSx}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {(po.lines || []).map((l) => (
                  <TableRow key={l._id || `${l.itemName}-${l.expiry}-${l.batchNo}`}>
                    <TableCell sx={{ ...tableBodyCellSx, fontWeight: 700 }}>{l.itemName}</TableCell>
                    <TableCell sx={tableBodyCellSx}>{decToNumber(l.qty)}</TableCell>
                    <TableCell sx={tableBodyCellSx}>{l.pack}</TableCell>
                    <TableCell sx={tableBodyCellSx}>{formatRupee(l.rate)}</TableCell>
                    <TableCell sx={tableBodyCellSx}>{formatDateDDMMYYYY(l.expiry)}</TableCell>
                    <TableCell sx={{ ...tableBodyCellSx, fontWeight: 700 }}>{l.batchNo || "AUTO on receive"}</TableCell>
                    <TableCell sx={tableBodyCellSx}>{formatRupee(l.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}

        <Box sx={{ ...cardSx, p: 2.5 }}>
          <Typography sx={{ fontWeight: 700, mb: 1.5 }}>Order edit history</Typography>
          {history.length === 0 ? (
            <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant }}>No history yet.</Typography>
          ) : (
            <Stack spacing={0}>
              {history.map((h, i) => (
                <Stack
                  key={`${h.action}-${h.version}-${i}`}
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1.5}
                  sx={{ py: 1.25, borderTop: i === 0 ? 0 : `1px solid ${COUNTER.lineVariant}` }}
                >
                  <Typography sx={{ fontWeight: 700, minWidth: 88 }}>{h.action}</Typography>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, color: COUNTER.onSurfaceVariant, minWidth: 180 }}>
                    {h.at ? new Date(h.at).toLocaleString("en-IN") : "—"} · v{h.version || "—"}
                  </Typography>
                  <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{h.note || "—"}</Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </Box>
      </Stack>

      <Dialog open={confirmOpen} onClose={() => !receiving && setConfirmOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 700, fontFamily: COUNTER.fontFamily }}>Confirm goods received</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontWeight: 600, mb: 1.5, fontFamily: COUNTER.fontFamily }}>
            This posts batch stock and the supplier ledger. After receive, this PO cannot be edited.
          </Typography>
          <Stack spacing={0.75}>
            {(po.lines || []).map((l) => (
              <Typography key={l._id || l.itemName} sx={{ fontWeight: 600, fontSize: 14, fontFamily: COUNTER.fontFamily }}>
                {l.itemName} · {decToNumber(l.qty)} {l.pack} · batch {l.batchNo || "AUTO"}
              </Typography>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmOpen(false)} disabled={receiving} sx={{ fontWeight: 700 }}>
            Cancel
          </Button>
          <Button variant="contained" disabled={receiving} onClick={receiveGoods} sx={primaryBtnSx}>
            {receiving ? "Receiving…" : "Post goods received"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
