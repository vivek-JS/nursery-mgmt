import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Grid,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import AddIcon from "@mui/icons-material/Add";
import { useNavigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { formatRupee } from "./counterFormat";
import { cardSx, fieldSx, outlineBtnSx, pageCanvasSx, primaryBtnSx, stickyFooterSx } from "./counterUi";

const emptyLine = () => ({ item: null, qty: "", pack: "", rate: "", expiry: "", batchNo: "" });

function lineAmount(line) {
  const qty = Number(line.qty);
  const rate = Number(line.rate);
  if (!(qty > 0) || !(rate > 0)) return 0;
  return qty * rate;
}

export default function CounterPurchaseOrderNew() {
  const navigate = useNavigate();
  const [merchantQ, setMerchantQ] = useState("");
  const [merchants, setMerchants] = useState([]);
  const [merchant, setMerchant] = useState(null);
  const [invoiceNo, setInvoiceNo] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [itemQ, setItemQ] = useState("");
  const [items, setItems] = useState([]);
  const [lines, setLines] = useState([emptyLine()]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await axiosInstance.get("/ram-agri-input/parties", {
          params: { role: "SUPPLIER", status: "ACTIVE", q: merchantQ, limit: 20 },
        });
        if (res.data?.success) setMerchants(res.data.data.parties || []);
      } catch {
        setMerchants([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [merchantQ]);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await axiosInstance.get("/ram-agri-input/items", { params: { q: itemQ, limit: 30 } });
        if (res.data?.success) setItems(res.data.data.rows || []);
      } catch {
        setItems([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [itemQ]);

  const setLine = (idx, patch) => {
    setLines((rows) => rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const total = useMemo(() => lines.reduce((s, l) => s + lineAmount(l), 0), [lines]);

  const missing = useMemo(() => {
    if (!merchant) return "Select merchant";
    if (!invoiceNo.trim()) return "Invoice number required";
    if (!deliveryDate) return "Delivery date required";
    if (!lines.length) return "Add at least one item";
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.item) return `Item ${i + 1}: select item`;
      if (!(Number(l.qty) > 0)) return `Item ${i + 1}: qty required`;
      if (!(Number(l.rate) > 0)) return `Item ${i + 1}: rate required`;
      if (!l.expiry) return `Item ${i + 1}: expiry required`;
    }
    return "";
  }, [merchant, invoiceNo, deliveryDate, lines]);

  const submit = async () => {
    setError("");
    setSaving(true);
    try {
      const payload = {
        supplierId: merchant._id,
        party: merchant.name,
        invoiceNo: invoiceNo.trim(),
        deliveryDate,
        lines: lines.map((l) => ({
          itemId: l.item._id,
          name: l.item.name,
          qty: l.qty,
          unit: l.pack || l.item.packs?.[0]?.name || l.item.baseUom,
          rate: l.rate,
          expiry: l.expiry,
          batchNo: String(l.batchNo || "").trim(),
        })),
      };
      const res = await axiosInstance.post("/ram-agri-input/purchase-orders", payload, {
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      const id = res.data?.data?.order?._id;
      if (id) navigate(`/u/ram-agri-input/counter/purchase-orders/${id}`);
      else navigate("/u/ram-agri-input/counter/purchase-orders");
    } catch (e) {
      setError(e.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ ...pageCanvasSx, maxWidth: 1180, mx: "auto", pb: 12 }}>
      <Stack spacing={2.5}>
        <Box>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>New purchase order</Typography>
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.5 }}>
            Merchant, invoice, delivery, items, rate, expiry, and optional batch. Blank batch becomes AUTO-date-PO-line. Saving does not add stock.
          </Typography>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1.6fr) minmax(280px, 0.8fr)" }, gap: 2, alignItems: "start" }}>
          <Stack spacing={2}>
            <Box sx={{ ...cardSx, p: { xs: 2, md: 2.5 } }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary, letterSpacing: 0.5, mb: 1.5 }}>
                1 · MERCHANT & BILL
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Autocomplete
                    options={merchants}
                    value={merchant}
                    onChange={(_, v) => setMerchant(v)}
                    onInputChange={(_, v) => setMerchantQ(v)}
                    getOptionLabel={(o) => (o ? `${o.name}${o.village ? ` · ${o.village}` : ""}` : "")}
                    isOptionEqualToValue={(a, b) => a._id === b._id}
                    renderInput={(params) => <TextField {...params} label="Merchant name" size="small" sx={fieldSx} />}
                  />
                </Grid>
                <Grid item xs={12} md={3}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Invoice number"
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    sx={fieldSx}
                  />
                </Grid>
                <Grid item xs={12} md={3}>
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
            </Box>

            <Box sx={{ ...cardSx, p: { xs: 2, md: 2.5 } }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary, letterSpacing: 0.5 }}>
                  2 · ITEMS
                </Typography>
                <Button startIcon={<AddIcon />} onClick={() => setLines((rows) => [...rows, emptyLine()])} sx={{ fontWeight: 700 }}>
                  Add item
                </Button>
              </Stack>
              <Stack spacing={1.5}>
                {lines.map((line, idx) => (
                  <Box
                    key={idx}
                    sx={{
                      border: `1px solid ${COUNTER.lineVariant}`,
                      borderRadius: "12px",
                      p: 1.5,
                      bgcolor: COUNTER.surfaceLow,
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                      <Typography sx={{ fontWeight: 700, fontSize: 13 }}>Line {idx + 1}</Typography>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography sx={{ fontWeight: 700, fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
                          {lineAmount(line) ? formatRupee(lineAmount(line)) : "—"}
                        </Typography>
                        <IconButton
                          disabled={lines.length === 1}
                          onClick={() => setLines((rows) => rows.filter((_, i) => i !== idx))}
                          aria-label="Remove item"
                          size="small"
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    </Stack>
                    <Grid container spacing={1.25}>
                      <Grid item xs={12} md={4}>
                        <Autocomplete
                          options={items}
                          value={line.item}
                          onChange={(_, v) => setLine(idx, { item: v, pack: v?.packs?.[0]?.name || v?.baseUom || "" })}
                          onInputChange={(_, v) => setItemQ(v)}
                          getOptionLabel={(o) => (o ? `${o.name} (${o.code})` : "")}
                          isOptionEqualToValue={(a, b) => a._id === b._id}
                          renderInput={(params) => <TextField {...params} label="Item" size="small" sx={fieldSx} />}
                        />
                      </Grid>
                      <Grid item xs={6} md={2}>
                        <TextField fullWidth size="small" label="Qty" value={line.qty} onChange={(e) => setLine(idx, { qty: e.target.value })} sx={fieldSx} />
                      </Grid>
                      <Grid item xs={6} md={2}>
                        <TextField fullWidth size="small" label="Pack" value={line.pack} onChange={(e) => setLine(idx, { pack: e.target.value })} sx={fieldSx} />
                      </Grid>
                      <Grid item xs={6} md={2}>
                        <TextField fullWidth size="small" label="Rate" value={line.rate} onChange={(e) => setLine(idx, { rate: e.target.value })} sx={fieldSx} />
                      </Grid>
                      <Grid item xs={6} md={2}>
                        <TextField
                          fullWidth
                          size="small"
                          type="date"
                          label="Expiry"
                          InputLabelProps={{ shrink: true }}
                          value={line.expiry}
                          onChange={(e) => setLine(idx, { expiry: e.target.value })}
                          sx={fieldSx}
                        />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Batch no."
                          placeholder="Auto if blank"
                          value={line.batchNo}
                          onChange={(e) => setLine(idx, { batchNo: e.target.value })}
                          helperText={line.batchNo.trim() ? "Used as stock lot on goods received" : "Blank → AUTO-date-PO-line"}
                          sx={fieldSx}
                        />
                      </Grid>
                    </Grid>
                  </Box>
                ))}
              </Stack>
            </Box>
          </Stack>

          <Box sx={{ ...cardSx, p: 2.5, position: { lg: "sticky" }, top: 112 }}>
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary, letterSpacing: 0.5, mb: 1.5 }}>
              3 · REVIEW
            </Typography>
            <Stack spacing={1.1}>
              <Typography sx={{ fontWeight: 700 }}>{merchant?.name || "Merchant not selected"}</Typography>
              <Typography sx={{ fontSize: 13, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
                Invoice {invoiceNo || "—"} · Delivery {deliveryDate || "—"}
              </Typography>
              {lines.filter((l) => l.item).map((l, i) => (
                <Box key={i} sx={{ py: 0.75, borderTop: `1px solid ${COUNTER.lineVariant}` }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{l.item.name}</Typography>
                  <Typography sx={{ fontSize: 12, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
                    {l.qty || "—"} {l.pack} · ₹{l.rate || "—"} · exp {l.expiry || "—"}
                    {l.batchNo ? ` · ${l.batchNo}` : " · auto batch"}
                  </Typography>
                </Box>
              ))}
              <Box sx={{ pt: 1, borderTop: `1px solid ${COUNTER.line}` }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.onSurfaceVariant }}>PO total</Typography>
                <Typography sx={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.6px" }}>{formatRupee(total)}</Typography>
              </Box>
              <Alert severity="info" sx={{ fontWeight: 600 }}>
                Save creates the PO only. Goods received later posts batch stock and the supplier ledger.
              </Alert>
              {missing && (
                <Typography sx={{ fontSize: 13, fontWeight: 700, color: COUNTER.warn }}>{missing}</Typography>
              )}
            </Stack>
          </Box>
        </Box>
      </Stack>

      <Box sx={{ ...stickyFooterSx, display: "flex", justifyContent: "center" }}>
        <Stack direction="row" spacing={1.25} sx={{ width: "100%", maxWidth: 1180 }}>
          <Button onClick={() => navigate("/u/ram-agri-input/counter/purchase-orders")} sx={{ fontWeight: 700 }}>
            Back
          </Button>
          <Button variant="outlined" onClick={() => navigate("/u/ram-agri-input/counter/purchase-orders")} sx={{ ...outlineBtnSx, minHeight: 44 }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={saving || Boolean(missing)}
            title={missing}
            sx={{ ...primaryBtnSx, ml: "auto" }}
            onClick={submit}
          >
            {saving ? "Saving…" : "Save purchase order"}
          </Button>
        </Stack>
      </Box>
    </Box>
  );
}
