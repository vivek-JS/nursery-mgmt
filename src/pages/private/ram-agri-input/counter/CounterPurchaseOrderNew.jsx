import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Grid,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import AddIcon from "@mui/icons-material/Add";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { useNavigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { formatRupee } from "./counterFormat";
import { cardSx, fieldSx, outlineBtnSx, pageCanvasSx, primaryBtnSx, stickyFooterSx } from "./counterUi";

const emptyLine = () => ({
  item: null,
  qty: "",
  pack: "",
  rate: "",
  expiry: "",
  batchNo: "",
  ocrName: "",
  matchKind: "",
  suggestions: [],
  availableQty: null,
});

function lineAmount(line) {
  const qty = Number(line.qty);
  const rate = Number(line.rate);
  if (!(qty > 0) || !(rate > 0)) return 0;
  return qty * rate;
}

function matchLabel(kind) {
  if (kind === "exact") return "Matched";
  if (kind === "close") return "Close match";
  if (kind === "ambiguous") return "Pick item";
  if (kind === "none") return "Not in catalog";
  return "";
}

function matchColor(kind) {
  if (kind === "exact") return { bg: COUNTER.primaryContainer, fg: COUNTER.onPrimaryContainer };
  if (kind === "close" || kind === "ambiguous") return { bg: COUNTER.warnContainer, fg: COUNTER.onWarnContainer };
  if (kind === "none") return { bg: COUNTER.errorContainer, fg: COUNTER.block };
  return { bg: COUNTER.surfaceHigh, fg: COUNTER.ink };
}

export default function CounterPurchaseOrderNew() {
  const navigate = useNavigate();
  const fileRef = useRef(null);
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
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrNote, setOcrNote] = useState("");
  const [invoiceFile, setInvoiceFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [supplierHint, setSupplierHint] = useState("");
  const [supplierSuggestions, setSupplierSuggestions] = useState([]);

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

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const setLine = (idx, patch) => {
    setLines((rows) => rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const rememberItems = (rows) => {
    setItems((prev) => {
      const map = new Map(prev.map((item) => [String(item._id), item]));
      for (const row of rows || []) {
        if (row?._id) map.set(String(row._id), row);
      }
      return [...map.values()];
    });
  };

  const applyOcr = (data) => {
    if (data.supplier) {
      setMerchant(data.supplier);
      setMerchants((prev) => {
        if (prev.some((p) => String(p._id) === String(data.supplier._id))) return prev;
        return [data.supplier, ...prev];
      });
      setSupplierHint(
        data.supplierMatchKind === "close"
          ? `Close match: ${data.supplierName} → ${data.supplier.name}`
          : `Matched merchant: ${data.supplier.name}`
      );
    } else if (data.supplierName) {
      setMerchant(null);
      setMerchantQ(data.supplierName);
      setSupplierHint(`Bill merchant: ${data.supplierName}. Pick the catalog merchant.`);
    } else {
      setSupplierHint("");
    }
    setSupplierSuggestions(data.supplierSuggestions || []);
    if (data.invoiceNo) setInvoiceNo(data.invoiceNo);
    if (data.deliveryDate) setDeliveryDate(data.deliveryDate);
    const nextLines = (data.lines || []).map((row) => ({
      item: row.item || null,
      qty: row.qty === "" || row.qty == null ? "" : String(row.qty),
      pack: row.pack || row.item?.packs?.[0]?.name || row.unit || "",
      rate: row.rate === "" || row.rate == null ? "" : String(row.rate),
      expiry: row.expiry || "",
      batchNo: row.batchNo || "",
      ocrName: row.ocrName || "",
      matchKind: row.matchKind || (row.item ? "close" : "none"),
      suggestions: row.suggestions || [],
      availableQty: row.item ? row.availableQty : null,
    }));
    setLines(nextLines.length ? nextLines : [emptyLine()]);
    rememberItems([
      ...(data.lines || []).map((row) => row.item).filter(Boolean),
      ...(data.lines || []).flatMap((row) => (row.suggestions || []).map((s) => s.item).filter(Boolean)),
    ]);
    const unmatched = data.unmatched || 0;
    const close = data.close || 0;
    setOcrNote(
      unmatched
        ? `Read ${nextLines.length} bill lines. ${unmatched} need a catalog item. Saving still does not add stock.`
        : close
          ? `Read ${nextLines.length} bill lines. Check close matches before save. Saving still does not add stock.`
          : `Read ${nextLines.length} bill lines and matched catalog items. Saving still does not add stock.`
    );
  };

  const onInvoiceFile = async (file) => {
    if (!file) return;
    setError("");
    setOcrNote("");
    setInvoiceFile(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(file.type.startsWith("image/") ? URL.createObjectURL(file) : "");
    setOcrBusy(true);
    try {
      const body = new FormData();
      body.append("invoice", file);
      const res = await axiosInstance.post("/ram-agri-input/purchase-orders/read-invoice", body);
      if (!res.data?.success) throw new Error(res.data?.message || "Could not read invoice");
      applyOcr(res.data.data || {});
    } catch (e) {
      setError(e.response?.data?.message || e.message || "Could not read invoice");
    } finally {
      setOcrBusy(false);
    }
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
            Upload the merchant invoice. OCR fills the bill and close-matches Ram Agri catalog items. Saving does not add stock.
          </Typography>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        {ocrNote && <Alert severity="success">{ocrNote}</Alert>}

        <Box sx={{ ...cardSx, p: { xs: 2, md: 2.5 } }}>
          <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary, letterSpacing: 0.5, mb: 1.5 }}>
            0 · INVOICE PHOTO OR PDF
          </Typography>
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems={{ md: "center" }}>
            <Box
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                onInvoiceFile(e.dataTransfer.files?.[0]);
              }}
              sx={{
                flex: 1,
                border: `1.5px dashed ${COUNTER.primary}`,
                borderRadius: "12px",
                bgcolor: COUNTER.surfaceLow,
                p: 2,
                minHeight: 112,
                display: "flex",
                alignItems: "center",
                gap: 2,
              }}
            >
              {previewUrl ? (
                <Box
                  component="img"
                  src={previewUrl}
                  alt="Invoice preview"
                  sx={{ width: 84, height: 84, objectFit: "cover", borderRadius: "8px", border: `1px solid ${COUNTER.line}` }}
                />
              ) : (
                <Box
                  sx={{
                    width: 84,
                    height: 84,
                    borderRadius: "8px",
                    bgcolor: COUNTER.primaryContainer,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <UploadFileIcon sx={{ color: COUNTER.primary }} />
                </Box>
              )}
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography sx={{ fontWeight: 700 }}>Drop invoice here</Typography>
                <Typography sx={{ fontSize: 13, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
                  JPG, PNG, WEBP, or PDF. We read merchant, invoice, qty, rate, and match catalog stock.
                </Typography>
                {invoiceFile && (
                  <Typography sx={{ fontSize: 12, fontWeight: 700, mt: 0.5 }}>{invoiceFile.name}</Typography>
                )}
              </Box>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                hidden
                onChange={(e) => onInvoiceFile(e.target.files?.[0])}
              />
              <Button
                variant="contained"
                disabled={ocrBusy}
                onClick={() => fileRef.current?.click()}
                sx={{ ...primaryBtnSx, whiteSpace: "nowrap" }}
              >
                {ocrBusy ? "Reading…" : "Upload invoice"}
              </Button>
            </Box>
            {ocrBusy && <CircularProgress size={28} sx={{ color: COUNTER.primary }} />}
          </Stack>
        </Box>

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1.6fr) minmax(280px, 0.8fr)" }, gap: 2, alignItems: "start" }}>
          <Stack spacing={2}>
            <Box sx={{ ...cardSx, p: { xs: 2, md: 2.5 } }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary, letterSpacing: 0.5, mb: 1.5 }}>
                1 · MERCHANT & BILL
              </Typography>
              {supplierHint && (
                <Alert severity={merchant ? "success" : "warning"} sx={{ mb: 1.5, fontWeight: 600 }}>
                  {supplierHint}
                </Alert>
              )}
              {!merchant && supplierSuggestions.length > 0 && (
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
                  {supplierSuggestions.map((row) =>
                    row.party ? (
                      <Chip
                        key={row.party._id}
                        label={`${row.party.name}${row.party.village ? ` · ${row.party.village}` : ""}`}
                        onClick={() => {
                          setMerchant(row.party);
                          setSupplierHint(`Selected merchant: ${row.party.name}`);
                        }}
                        sx={{ fontWeight: 700 }}
                      />
                    ) : null
                  )}
                </Stack>
              )}
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Autocomplete
                    options={merchants}
                    value={merchant}
                    onChange={(_, v) => setMerchant(v)}
                    onInputChange={(_, v) => setMerchantQ(v)}
                    getOptionLabel={(o) => (o ? `${o.name}${o.village ? ` · ${o.village}` : ""}` : "")}
                    isOptionEqualToValue={(a, b) => String(a._id) === String(b._id)}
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
                {lines.map((line, idx) => {
                  const tone = matchColor(line.matchKind);
                  return (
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
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography sx={{ fontWeight: 700, fontSize: 13 }}>Line {idx + 1}</Typography>
                          {line.ocrName && (
                            <Typography sx={{ fontSize: 12, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
                              Bill: {line.ocrName}
                            </Typography>
                          )}
                          {line.matchKind && (
                            <Chip
                              size="small"
                              label={matchLabel(line.matchKind)}
                              sx={{ fontWeight: 700, bgcolor: tone.bg, color: tone.fg }}
                            />
                          )}
                          {line.availableQty != null && line.item && (
                            <Chip size="small" label={`Stock ${line.availableQty}`} sx={{ fontWeight: 700 }} />
                          )}
                        </Stack>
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
                      {!line.item && line.suggestions?.length > 0 && (
                        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                          {line.suggestions.map((row) =>
                            row.item ? (
                              <Chip
                                key={row.item._id}
                                label={`${row.item.name} (${row.item.code}) · stock ${row.item.availableQty ?? 0}`}
                                onClick={() => {
                                  rememberItems([row.item]);
                                  setLine(idx, {
                                    item: row.item,
                                    pack: row.item.packs?.[0]?.name || row.item.baseUom || line.pack,
                                    matchKind: "close",
                                    availableQty: row.item.availableQty ?? 0,
                                  });
                                }}
                                sx={{ fontWeight: 700 }}
                              />
                            ) : null
                          )}
                        </Stack>
                      )}
                      <Grid container spacing={1.25}>
                        <Grid item xs={12} md={4}>
                          <Autocomplete
                            options={items}
                            value={line.item}
                            onChange={(_, v) =>
                              setLine(idx, {
                                item: v,
                                pack: v?.packs?.[0]?.name || v?.baseUom || "",
                                matchKind: v ? "exact" : line.ocrName ? "none" : "",
                                availableQty: v?.availableQty ?? line.availableQty,
                              })
                            }
                            onInputChange={(_, v) => setItemQ(v)}
                            getOptionLabel={(o) => (o ? `${o.name} (${o.code})` : "")}
                            isOptionEqualToValue={(a, b) => String(a._id) === String(b._id)}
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
                  );
                })}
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
                    {l.availableQty != null ? ` · stock ${l.availableQty}` : ""}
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
