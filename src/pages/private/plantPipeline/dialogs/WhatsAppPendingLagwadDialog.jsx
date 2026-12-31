import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import RemoveIcon from "@mui/icons-material/Remove";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import WhatsAppPendingMinimizedChip from "components/WhatsAppPendingMinimizedChip";
import { API, NetworkManager } from "network/core";
import { useIsOfficeAdmin, useIsSuperAdmin } from "utils/roleUtils";

const POLL_MS = 20000;
/** Dialog uses a high z-index so menus/poppers must sit above it. */
const OVERLAY_Z = 200000;
const MENU_Z = OVERLAY_Z + 1;

const selectMenuProps = {
  sx: { zIndex: MENU_Z },
  PaperProps: { sx: { maxHeight: 320 } },
};

/** Mirror backend normalize so jammed codes like 12RB match RB_12. */
function batchNumbersMatch(a, b) {
  const norm = (raw) => {
    let s = String(raw || "")
      .replace(/मिक्स/g, " mix ")
      .trim()
      .toUpperCase();
    if (/^\d{2,6}$/.test(s)) s = `RB ${s}`;
    s = s.replace(/([A-Z]+)(\d+)/g, "$1 $2").replace(/(\d+)([A-Z]+)/g, "$1 $2");
    const parts = s.split(/[^A-Z0-9]+/).filter(Boolean);
    return {
      compact: parts.join(""),
      tokens: [...parts].sort().join("|"),
    };
  };
  const na = norm(a);
  const nb = norm(b);
  if (!na.compact || !nb.compact) return false;
  return na.compact === nb.compact || na.tokens === nb.tokens;
}

function findMatchingBatch(batches, batchNumber) {
  const q = String(batchNumber || "").trim();
  if (!q || !Array.isArray(batches)) return null;
  return batches.find((b) => batchNumbersMatch(b.batchNumber, q)) || null;
}

/** Upcoming lagwad expected plants: 90% of the plants on the slip, 10% mortality. */
function lagwadExpected(qty) {
  const total = Math.max(0, Math.floor(Number(qty) || 0));
  const expectedPlants = Math.floor((total * 90) / 100);
  return { expectedPlants, expectedMortality: total - expectedPlants };
}

function rowPlants(row) {
  return (row?.sizeSplit?.R1 || 0) + (row?.sizeSplit?.R2 || 0) + (row?.sizeSplit?.R3 || 0);
}

function readySbKindLabel(row) {
  const fromLabel = String(row?.inwardLabel || "").trim();
  if (fromLabel) return fromLabel;
  const k = String(row?.readyUnloadKind || "").toLowerCase();
  if (k === "cup") return "Cup";
  if (k === "ellipot" || k === "ellepot") return "Ellipot";
  return "";
}

/** Each size is saved as its own lagwad line, so expected is split per size. */
function rowExpectedOf(row, { readySbUnload = false } = {}) {
  if (readySbUnload) {
    const total = rowPlants(row);
    return { expectedPlants: total, expectedMortality: 0 };
  }
  return ["R1", "R2", "R3"].reduce(
    (sum, code) => {
      const split = lagwadExpected(row?.sizeSplit?.[code] || 0);
      return {
        expectedPlants: sum.expectedPlants + split.expectedPlants,
        expectedMortality: sum.expectedMortality + split.expectedMortality,
      };
    },
    { expectedPlants: 0, expectedMortality: 0 }
  );
}

export default function WhatsAppPendingLagwadDialog({ refreshToken = 0, onApproved }) {
  const isOfficeAdmin = useIsOfficeAdmin();
  const isSuperAdmin = useIsSuperAdmin();
  const canReview = isOfficeAdmin || isSuperAdmin;
  const [slips, setSlips] = useState([]);
  const [plants, setPlants] = useState([]);
  const [batches, setBatches] = useState([]);
  const [shades, setShades] = useState([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [creatingBatchIdx, setCreatingBatchIdx] = useState(null);
  const [error, setError] = useState("");
  const [minimized, setMinimized] = useState(false);

  const loadPending = useCallback(async () => {
    try {
      const res = await NetworkManager(API.PLANT_OUTWARD.GET_WHATSAPP_PENDING_LAGWAD).request();
      const data = res?.data || res || {};
      const list = Array.isArray(data.pending) ? data.pending : [];
      setSlips(list);
      if (Array.isArray(data.plants)) setPlants(data.plants);
      if (Array.isArray(data.batches)) setBatches(data.batches);
      if (Array.isArray(data.shades)) setShades(data.shades);
      setActiveIdx((i) => (i >= list.length ? 0 : i));
    } catch {
      /* silent poll */
    }
  }, []);

  useEffect(() => {
    if (!canReview) return undefined;
    loadPending();
    const t = setInterval(loadPending, POLL_MS);
    const onBump = () => loadPending();
    window.addEventListener("whatsapp-pending-refresh", onBump);
    return () => {
      clearInterval(t);
      window.removeEventListener("whatsapp-pending-refresh", onBump);
    };
  }, [loadPending, refreshToken, canReview]);

  const activeSlip = slips[activeIdx] || null;

  useEffect(() => {
    if (!activeSlip) setMinimized(false);
  }, [activeSlip]);

  useEffect(() => {
    if (!activeSlip) {
      setDraft(null);
      setError("");
      return;
    }
    setDraft({
      inwardDate: activeSlip.inwardDate || new Date().toISOString().slice(0, 10),
      laboursLadies: activeSlip.laboursLadies ?? 0,
      laboursGents: activeSlip.laboursGents ?? 0,
      items: (activeSlip.items || []).map((it) => {
        const matched = it.batchId ? null : findMatchingBatch(batches, it.batchNumber);
        return {
          ...it,
          batchId: it.batchId || matched?._id || null,
          batchNumber: matched?.batchNumber || it.batchNumber || "",
          batchFound: Boolean(it.batchId || matched),
          recordError: matched ? "" : it.recordError,
          sizeSplit: {
            R1: Number(it.sizeSplit?.R1) || 0,
            R2: Number(it.sizeSplit?.R2) || 0,
            R3: Number(it.sizeSplit?.R3) || 0,
          },
          cavity: it.cavity || 104,
        };
      }),
    });
    setError("");
    // batches omitted on purpose — slip change only; rematch effect covers late batch load
  }, [activeSlip?._id]);

  // Auto-link jammed codes like "12RB" → existing "RB_12" once batches load.
  useEffect(() => {
    if (!batches.length) return;
    setDraft((prev) => {
      if (!prev?.items?.length) return prev;
      let changed = false;
      const items = prev.items.map((it) => {
        if (it.batchId) return it;
        const matched = findMatchingBatch(batches, it.batchNumber);
        if (!matched) return it;
        changed = true;
        return {
          ...it,
          batchId: matched._id,
          batchNumber: matched.batchNumber,
          batchFound: true,
          recordError: "",
        };
      });
      return changed ? { ...prev, items } : prev;
    });
  }, [batches]);

  if (!canReview || !activeSlip || !draft) return null;

  if (minimized) {
    return (
      <WhatsAppPendingMinimizedChip
        label={`Lagwad approval · ${slips.length}`}
        top={68}
        onRestore={() => setMinimized(false)}
      />
    );
  }

  const updateItem = (idx, patch) => {
    setDraft((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, items: next };
    });
  };

  const updateSplit = (idx, code, val) => {
    const n = Math.max(0, parseInt(String(val || "").replace(/[^\d]/g, ""), 10) || 0);
    setDraft((prev) => {
      const next = [...prev.items];
      const sp = { ...(next[idx].sizeSplit || { R1: 0, R2: 0, R3: 0 }), [code]: n };
      next[idx] = { ...next[idx], sizeSplit: sp, totalPlants: sp.R1 + sp.R2 + sp.R3 };
      return { ...prev, items: next };
    });
  };

  const handleCreateBatch = async (idx) => {
    const row = draft.items[idx];
    const batchNumber = String(row?.batchNumber || "").trim();
    if (!batchNumber) {
      setError("Enter a batch number before creating batch");
      return;
    }
    setCreatingBatchIdx(idx);
    setError("");
    try {
      const res = await NetworkManager(API.BATCH.CREATE_BATCH).request({
        batchNumber,
        dateAdded: draft.inwardDate || new Date().toISOString().slice(0, 10),
        ...(row.plantId ? { plantCmsId: row.plantId } : {}),
        ...(row.subtypeId ? { plantSubtypeId: row.subtypeId } : {}),
      });
      const created = res?.data?.data || res?.data?.batch || res?.data || null;
      const newId = created?._id || created?.id;
      if (!newId) {
        setError(res?.data?.message || "Batch creation did not return an ID");
        return;
      }
      const newBatch = {
        _id: newId,
        batchNumber: created.batchNumber || batchNumber,
        plantCmsId: created.plantCmsId || row.plantId || null,
        plantSubtypeId: created.plantSubtypeId || row.subtypeId || null,
      };
      setBatches((prev) => [newBatch, ...prev]);
      setDraft((prev) => ({
        ...prev,
        items: prev.items.map((it, i) =>
          i === idx || String(it.batchNumber || "").trim().toUpperCase() === batchNumber.toUpperCase()
            ? { ...it, batchId: newId, batchNumber: newBatch.batchNumber, batchFound: true, recordError: "" }
            : it
        ),
      }));
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || "Failed to create batch");
    } finally {
      setCreatingBatchIdx(null);
    }
  };

  const handleApprove = async () => {
    const missing = draft.items.find((it) => !it.batchId && (it.sizeSplit.R1 + it.sizeSplit.R2 + it.sizeSplit.R3) > 0);
    if (missing) {
      setError(`Batch "${missing.batchNumber || "missing"}" not found — click Create Batch or pick an existing batch first.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await NetworkManager(API.PLANT_OUTWARD.APPROVE_WHATSAPP_PENDING_LAGWAD).request(
        draft,
        [activeSlip._id]
      );
      const data = res?.data || res || {};
      if (data?.success === false) {
        setError(data?.message || "Approve failed");
        return;
      }
      await loadPending();
      onApproved?.();
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || "Approve failed");
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    setError("");
    try {
      await NetworkManager(API.PLANT_OUTWARD.REJECT_WHATSAPP_PENDING_LAGWAD).request(
        { reason: "Discarded from Plant Pipeline" },
        [activeSlip._id]
      );
      await loadPending();
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || "Discard failed");
    } finally {
      setBusy(false);
    }
  };

  const isReadySbUnload = activeSlip?.slipKind === "ready_sb_unload";

  const grandTotal = draft.items.reduce((s, it) => s + rowPlants(it), 0);
  const grandExpected = draft.items.reduce((s, it) => {
    const split = rowExpectedOf(it, { readySbUnload: isReadySbUnload });
    return {
      expectedPlants: s.expectedPlants + split.expectedPlants,
      expectedMortality: s.expectedMortality + split.expectedMortality,
    };
  }, { expectedPlants: 0, expectedMortality: 0 });

  return (
    <Dialog
      open
      disableEscapeKeyDown
      onClose={() => {}}
      maxWidth="md"
      fullWidth
      sx={{ zIndex: OVERLAY_Z }}
    >
      <DialogTitle sx={{ bgcolor: "#ecfdf5", borderBottom: "1px solid #a7f3d0" }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Stack direction="row" alignItems="center" spacing={1}>
            <WhatsAppIcon sx={{ color: "#16a34a" }} />
            <Typography fontWeight={800}>WhatsApp Lagwad — Approval Required</Typography>
            <Chip size="small" color="success" label={`${activeIdx + 1} of ${slips.length}`} />
            {activeSlip?.slipKind === "ready_sb_unload" ? (
              <Chip size="small" color="info" variant="outlined" label="Ready SB unload" />
            ) : null}
          </Stack>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Stack alignItems="flex-end" spacing={0}>
              <Typography variant="subtitle2" fontWeight={700} color="success.dark">
                Total: {grandTotal.toLocaleString("en-IN")} plants
              </Typography>
              <Typography variant="caption" fontWeight={700} color="success.dark">
                {isReadySbUnload ? (
                  <>Ready stock {grandExpected.expectedPlants.toLocaleString("en-IN")} (0% mortality)</>
                ) : (
                  <>
                    Expected {grandExpected.expectedPlants.toLocaleString("en-IN")} · Exp. mortality{" "}
                    {grandExpected.expectedMortality.toLocaleString("en-IN")}
                  </>
                )}
              </Typography>
            </Stack>
            <Tooltip title="Minimize">
              <IconButton
                size="small"
                aria-label="Minimize lagwad approval"
                onClick={() => setMinimized(true)}
                sx={{ color: "#065f46" }}
              >
                <RemoveIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error ? <Alert severity="error">{error}</Alert> : null}

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField
              size="small"
              type="date"
              label="Lagwad Date"
              InputLabelProps={{ shrink: true }}
              value={draft.inwardDate}
              onChange={(e) => setDraft((p) => ({ ...p, inwardDate: e.target.value }))}
            />
            <TextField
              size="small"
              type="number"
              label="Ladies"
              value={draft.laboursLadies}
              onChange={(e) => setDraft((p) => ({ ...p, laboursLadies: Number(e.target.value) || 0 }))}
              sx={{ width: 110 }}
            />
            <TextField
              size="small"
              type="number"
              label="Gents"
              value={draft.laboursGents}
              onChange={(e) => setDraft((p) => ({ ...p, laboursGents: Number(e.target.value) || 0 }))}
              sx={{ width: 110 }}
            />
          </Stack>

          {draft.items.map((row, idx) => {
            const plantObj = plants.find((p) => String(p._id) === String(row.plantId));
            const subtypes = plantObj?.subtypes || [];
            const rowTotal = rowPlants(row);
            const kindLabel = readySbKindLabel(row);
            const rowExpected = rowExpectedOf(row, { readySbUnload: isReadySbUnload });
            const unloadNote =
              String(row.readyUnloadNote || "").trim() ||
              (kindLabel && rowTotal > 0
                ? `${kindLabel} ${rowTotal.toLocaleString("en-IN")}`
                : "");
            return (
              <Paper key={row._id || idx} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <Stack spacing={1.25}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
                    <Typography fontWeight={700}>
                      Row {idx + 1}: {row.rawShed || row.pollyhouse || "Shed"} — {rowTotal.toLocaleString("en-IN")} plants
                      {kindLabel ? ` · ${kindLabel}` : ""}
                    </Typography>
                    <Stack direction="row" spacing={1}>
                      {isReadySbUnload && kindLabel ? (
                        <Chip size="small" color="info" variant="filled" label={`Lagwad label: ${kindLabel}`} />
                      ) : null}
                      {row.defaultedToBananaG9 ? (
                        <Chip size="small" color="info" label="Defaulted to Banana G9" />
                      ) : null}
                      {!row.batchId ? (
                        <Chip size="small" color="warning" icon={<WarningAmberIcon />} label="Batch not found" />
                      ) : (
                        <Chip size="small" color="success" label={`Batch ${row.batchNumber}`} />
                      )}
                    </Stack>
                  </Stack>

                  {isReadySbUnload && (unloadNote || kindLabel) ? (
                    <Alert severity="info" sx={{ py: 0.75 }}>
                      <Typography variant="body2" fontWeight={700}>
                        Ready SB गाडी खाली
                        {unloadNote ? ` · ${unloadNote}` : kindLabel ? ` · ${kindLabel}` : ""}
                      </Typography>
                      {kindLabel ? (
                        <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 0.25 }}>
                          Inward stock label «{kindLabel}» — use on load/dispatch (e.g. {row.batchNumber || "SB"} {kindLabel}{" "}
                          {rowTotal > 0 ? rowTotal.toLocaleString("en-IN") : "qty"}).
                        </Typography>
                      ) : null}
                    </Alert>
                  ) : null}

                  {!row.batchId ? (
                    <Alert
                      severity="warning"
                      action={
                        <Button
                          size="small"
                          variant="contained"
                          color="warning"
                          startIcon={creatingBatchIdx === idx ? <CircularProgress size={14} color="inherit" /> : <AddCircleOutlineIcon />}
                          disabled={creatingBatchIdx !== null}
                          onClick={() => handleCreateBatch(idx)}
                          sx={{ textTransform: "none", fontWeight: 700 }}
                        >
                          Create Batch
                        </Button>
                      }
                    >
                      Batch <strong>{row.batchNumber || "(empty)"}</strong> not found — create batch first or pick an existing batch below.
                    </Alert>
                  ) : null}

                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
                    <TextField
                      select
                      size="small"
                      label="Shed / Gad"
                      value={row.pollyhouse || ""}
                      onChange={(e) => updateItem(idx, { pollyhouse: e.target.value })}
                      SelectProps={{ MenuProps: selectMenuProps }}
                      sx={{ minWidth: 180, flex: 1 }}
                    >
                      {shades.map((s) => (
                        <MenuItem key={s._id} value={s.name}>{s.name}</MenuItem>
                      ))}
                      {row.pollyhouse && !shades.some((s) => s.name === row.pollyhouse) ? (
                        <MenuItem value={row.pollyhouse}>{row.pollyhouse}</MenuItem>
                      ) : null}
                    </TextField>

                    <Autocomplete
                      size="small"
                      options={batches}
                      value={batches.find((b) => String(b._id) === String(row.batchId)) || null}
                      onChange={(_, b) => {
                        const patch = {
                          batchId: b?._id || null,
                          batchNumber: b?.batchNumber || row.batchNumber || "",
                          batchFound: Boolean(b),
                          recordError: b ? "" : row.recordError,
                        };
                        if (b?.plantCmsId) {
                          const p = plants.find((x) => String(x._id) === String(b.plantCmsId));
                          const st = (p?.subtypes || []).find(
                            (x) => String(x._id) === String(b.plantSubtypeId)
                          );
                          Object.assign(patch, {
                            plantId: b.plantCmsId,
                            plantName: p?.name || row.plantName || "",
                            subtypeId: b.plantSubtypeId || st?._id || null,
                            subtypeName: st?.name || row.subtypeName || "",
                            defaultedToBananaG9: false,
                          });
                        }
                        updateItem(idx, patch);
                      }}
                      getOptionLabel={(b) => String(b?.batchNumber || "")}
                      isOptionEqualToValue={(a, b) => String(a?._id) === String(b?._id)}
                      noOptionsText="No matching batch"
                      openOnFocus
                      autoHighlight
                      slotProps={{ popper: { sx: { zIndex: MENU_Z } } }}
                      sx={{ minWidth: 180, flex: 1.2 }}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Batch"
                          placeholder="Search existing batch"
                          error={!row.batchId}
                          helperText={!row.batchId ? "Pick existing or create new" : undefined}
                        />
                      )}
                    />

                    {!row.batchId ? (
                      <TextField
                        size="small"
                        label="New Batch No."
                        value={row.batchNumber || ""}
                        onChange={(e) => updateItem(idx, { batchNumber: e.target.value })}
                        error
                        sx={{ width: 150 }}
                      />
                    ) : null}
                  </Stack>

                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
                    <TextField
                      select
                      size="small"
                      label="Plant"
                      value={row.plantId || ""}
                      onChange={(e) => {
                        const p = plants.find((x) => String(x._id) === String(e.target.value));
                        updateItem(idx, {
                          plantId: p?._id || null,
                          plantName: p?.name || "",
                          subtypeId: p?.subtypes?.[0]?._id || null,
                          subtypeName: p?.subtypes?.[0]?.name || "",
                          defaultedToBananaG9: false,
                        });
                      }}
                      SelectProps={{ MenuProps: selectMenuProps }}
                      sx={{ minWidth: 140, flex: 1 }}
                    >
                      {plants.map((p) => (
                        <MenuItem key={p._id} value={p._id}>{p.name}</MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      select
                      size="small"
                      label="Subtype"
                      value={row.subtypeId || ""}
                      onChange={(e) => {
                        const st = subtypes.find((x) => String(x._id) === String(e.target.value));
                        updateItem(idx, { subtypeId: st?._id || null, subtypeName: st?.name || "" });
                      }}
                      SelectProps={{ MenuProps: selectMenuProps }}
                      sx={{ minWidth: 140, flex: 1 }}
                    >
                      {subtypes.map((st) => (
                        <MenuItem key={st._id} value={st._id}>{st.name}</MenuItem>
                      ))}
                    </TextField>
                    <TextField size="small" label="R1" type="number" value={row.sizeSplit?.R1 ?? 0} onChange={(e) => updateSplit(idx, "R1", e.target.value)} sx={{ width: 100 }} />
                    <TextField size="small" label="R2" type="number" value={row.sizeSplit?.R2 ?? 0} onChange={(e) => updateSplit(idx, "R2", e.target.value)} sx={{ width: 100 }} />
                    <TextField size="small" label="R3" type="number" value={row.sizeSplit?.R3 ?? 0} onChange={(e) => updateSplit(idx, "R3", e.target.value)} sx={{ width: 100 }} />
                    <TextField size="small" label="Cavity" type="number" value={row.cavity ?? 104} onChange={(e) => updateItem(idx, { cavity: Number(e.target.value) || 104 })} sx={{ width: 90 }} />
                  </Stack>
                  <Typography variant="body2" fontWeight={700} color="success.dark">
                    {isReadySbUnload ? (
                      <>
                        Ready plants {rowExpected.expectedPlants.toLocaleString("en-IN")} · Mortality 0 (bypass
                        readiness)
                      </>
                    ) : (
                      <>
                        Expected plants {rowExpected.expectedPlants.toLocaleString("en-IN")} · Exp. mortality{" "}
                        {rowExpected.expectedMortality.toLocaleString("en-IN")}
                      </>
                    )}
                  </Typography>
                  {isReadySbUnload ? null : ["R1", "R2", "R3"].some((code) => (row.sizeSplit?.[code] || 0) > 0) ? (
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      {["R1", "R2", "R3"].map((code) => {
                        const qty = row.sizeSplit?.[code] || 0;
                        if (qty < 1) return null;
                        const split = lagwadExpected(qty);
                        return (
                          <Chip
                            key={code}
                            size="small"
                            label={`${code} expected ${split.expectedPlants.toLocaleString("en-IN")} · mortality ${split.expectedMortality.toLocaleString("en-IN")}`}
                          />
                        );
                      })}
                    </Stack>
                  ) : null}
                </Stack>
              </Paper>
            );
          })}

          <Box sx={{ bgcolor: "#f8fafc", p: 1.25, borderRadius: 1.5, border: "1px solid #e2e8f0" }}>
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "pre-wrap" }}>
              {activeSlip.rawMessage}
            </Typography>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5, justifyContent: "space-between" }}>
        <Button
          color="error"
          startIcon={<DeleteOutlineIcon />}
          disabled={busy}
          onClick={handleReject}
          sx={{ textTransform: "none", fontWeight: 700 }}
        >
          Discard
        </Button>
        <Button
          variant="contained"
          color="success"
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <CheckCircleIcon />}
          disabled={busy}
          onClick={handleApprove}
          sx={{ textTransform: "none", fontWeight: 800 }}
        >
          {busy ? "Saving..." : "Approve & Record Lagwad"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
