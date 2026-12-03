import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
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
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import GroupsIcon from "@mui/icons-material/Groups";
import { API, NetworkManager } from "network/core";

const POLL_MS = 25000;

const MOTHI_HEADER_RE =
  /मोठ[ीी]\s*मुले\s*(?:व|&|आणि)?\s*मश[ीी]न|mothi\s*mule(?:\s*(?:and|&|v)?\s*machin\w*)?/i;
const GAD_HEADER_RE = /^\s*(?:गड|secondary|सेकंडरी)(?=$|[\s\-–:=.])/im;

/** Re-detect category from raw WhatsApp text (fixes old/mis-tagged pending rows). */
function categoryFromRaw(raw, fallback = "") {
  const text = String(raw || "");
  if (MOTHI_HEADER_RE.test(text)) return "mothi_mule_machine";
  if (GAD_HEADER_RE.test(text)) return "gad";
  return fallback || "";
}

export default function WhatsAppPendingVillageAttendanceDialog({ refreshToken = 0, onApproved }) {
  const [records, setRecords] = useState([]);
  const [shades, setShades] = useState([]);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadPending = useCallback(async () => {
    try {
      const res = await NetworkManager(API.PLANT_OUTWARD.GET_PENDING_VILLAGE_ATTENDANCE).request();
      const data = res?.data || res || {};
      setRecords(Array.isArray(data.pending) ? data.pending : []);
      if (Array.isArray(data.shades)) setShades(data.shades);
    } catch {
      /* silent poll */
    }
  }, []);

  useEffect(() => {
    loadPending();
    const t = setInterval(loadPending, POLL_MS);
    return () => clearInterval(t);
  }, [loadPending, refreshToken]);

  const active = records[0] || null;

  useEffect(() => {
    if (!active) {
      setDraft(null);
      setError("");
      return;
    }
    const fromRaw = categoryFromRaw(active.rawMessage, "");
    let category = fromRaw || active.category || "";
    if (!category && active.section === "secondary") category = "gad";
    const isMothi = category === "mothi_mule_machine";

    let totalLadies = active.totalLadies ?? 0;
    let totalGents = active.totalGents ?? 0;
    let totalMule = active.totalMule ?? active.totalGents ?? 0;
    let machineLadies = active.machineLadies ?? 0;

    // Repair double-counted mothi rows that were saved as ladies+gents before the fix.
    if (isMothi) {
      const villageSum = (active.villages || []).reduce(
        (s, v) => s + (Number(v.count) || 0),
        0
      );
      if (!totalMule || (totalLadies > 0 && totalLadies === totalGents && totalLadies === villageSum)) {
        totalMule = Math.max(Number(active.totalMule) || 0, villageSum, Number(active.totalGents) || 0);
      }
      machineLadies = Number(active.machineLadies) || 0;
      totalLadies = machineLadies;
      totalGents = totalMule;
    }

    setDraft({
      date: active.date || new Date().toISOString().slice(0, 10),
      section: isMothi ? "machine" : active.section || "secondary",
      category,
      gadName: active.gadName || "",
      totalLadies,
      totalGents,
      totalMule,
      machineLadies,
      villages: (active.villages || []).map((v) => ({
        villageName: v.villageName || "",
        count: Number(v.count) || 0,
      })),
    });
    setError("");
  }, [active?._id]);

  if (!active || !draft) return null;

  const isMothi = draft.category === "mothi_mule_machine";
  const isGad = draft.category === "gad" || (!isMothi && draft.section === "secondary");

  const updateVillage = (idx, patch) => {
    setDraft((prev) => {
      const next = [...prev.villages];
      next[idx] = { ...next[idx], ...patch };
      const sum = next.reduce((s, v) => s + (Number(v.count) || 0), 0);
      if (prev.category === "mothi_mule_machine") {
        return { ...prev, villages: next, totalMule: sum, totalGents: sum };
      }
      return { ...prev, villages: next, totalLadies: sum };
    });
  };

  const removeVillage = (idx) => {
    setDraft((prev) => {
      const next = prev.villages.filter((_, i) => i !== idx);
      const sum = next.reduce((s, v) => s + (Number(v.count) || 0), 0);
      if (prev.category === "mothi_mule_machine") {
        return { ...prev, villages: next, totalMule: sum, totalGents: sum };
      }
      return { ...prev, villages: next, totalLadies: sum };
    });
  };

  const handleApprove = async () => {
    setBusy(true);
    setError("");
    try {
      const payload = {
        ...draft,
        section: isMothi ? "machine" : draft.section || "secondary",
        category: isMothi ? "mothi_mule_machine" : isGad ? "gad" : draft.category || "",
        totalGents: isMothi ? draft.totalMule : draft.totalGents,
        totalMule: isMothi || isGad ? (isMothi ? draft.totalMule : draft.totalGents) : draft.totalMule,
      };
      const res = await NetworkManager(API.PLANT_OUTWARD.APPROVE_VILLAGE_ATTENDANCE).request(
        payload,
        [active._id]
      );
      if (res?.data?.success === false) {
        setError(res?.data?.message || "Approve failed");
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
      await NetworkManager(API.PLANT_OUTWARD.REJECT_VILLAGE_ATTENDANCE).request(
        { reason: "Discarded" },
        [active._id]
      );
      await loadPending();
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || "Discard failed");
    } finally {
      setBusy(false);
    }
  };

  const totalWorkers = isMothi
    ? (Number(draft.totalMule) || 0) + (Number(draft.machineLadies) || 0)
    : (Number(draft.totalLadies) || 0) + (Number(draft.totalGents) || 0);

  return (
    <Dialog open disableEscapeKeyDown onClose={() => {}} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ bgcolor: "#eff6ff", borderBottom: "1px solid #bfdbfe" }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
            <GroupsIcon sx={{ color: "#2563eb" }} />
            <Typography fontWeight={800}>Gad Village Attendance — Approval</Typography>
            {isMothi ? (
              <Chip size="small" color="secondary" label="मोठी मुले व मशीन" />
            ) : isGad ? (
              <Chip size="small" color="warning" label="गड" />
            ) : null}
            <Chip size="small" color="primary" label={`${records.length} pending`} />
          </Stack>
          <Typography variant="subtitle2" fontWeight={700} color="primary.dark">
            Total: {totalWorkers}
          </Typography>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          {isMothi ? (
            <Alert severity="info">
              Category: मोठी मुले व मशीन — Gad / Shed is not required.
            </Alert>
          ) : isGad ? (
            <Alert severity="info">
              Category: गड — Gad / Shed is optional.
            </Alert>
          ) : null}

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
            <TextField
              size="small"
              type="date"
              label="Date"
              InputLabelProps={{ shrink: true }}
              value={draft.date}
              onChange={(e) => setDraft((p) => ({ ...p, date: e.target.value }))}
            />
            <TextField
              select
              size="small"
              label="Section"
              value={isMothi ? "machine" : draft.section || "secondary"}
              onChange={(e) =>
                setDraft((p) => {
                  const nextSection = e.target.value;
                  if (nextSection === "machine") {
                    return {
                      ...p,
                      section: "machine",
                      category: "mothi_mule_machine",
                    };
                  }
                  return {
                    ...p,
                    section: nextSection,
                    category:
                      nextSection === "secondary"
                        ? "gad"
                        : p.category === "mothi_mule_machine"
                          ? ""
                          : p.category || "",
                  };
                })
              }
              sx={{ minWidth: 170 }}
            >
              <MenuItem value="primary">Primary (प्रायमरी)</MenuItem>
              <MenuItem value="secondary">Secondary (गड)</MenuItem>
              <MenuItem value="machine">मशीन (Machine)</MenuItem>
            </TextField>
            {!isMothi ? (
              <TextField
                select
                size="small"
                label="Gad / Shed"
                value={draft.gadName}
                onChange={(e) => setDraft((p) => ({ ...p, gadName: e.target.value }))}
                sx={{ flex: 1, minWidth: 180 }}
              >
                <MenuItem value="">-- Optional --</MenuItem>
                {shades.map((s) => (
                  <MenuItem key={s._id} value={s.name}>{s.name}</MenuItem>
                ))}
              </TextField>
            ) : null}
          </Stack>

          <Stack spacing={1}>
            {draft.villages.map((v, idx) => (
              <Stack key={idx} direction="row" spacing={1} alignItems="center">
                <TextField
                  size="small"
                  label="Village"
                  value={v.villageName}
                  onChange={(e) => updateVillage(idx, { villageName: e.target.value })}
                  sx={{ flex: 1 }}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Count"
                  value={v.count}
                  onChange={(e) => updateVillage(idx, { count: Number(e.target.value) || 0 })}
                  sx={{ width: 100 }}
                />
                <IconButton size="small" color="error" onClick={() => removeVillage(idx)}>
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Stack>
            ))}
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={() => setDraft((p) => ({ ...p, villages: [...p.villages, { villageName: "", count: 0 }] }))}
              sx={{ alignSelf: "flex-start", textTransform: "none" }}
            >
              Add village
            </Button>
          </Stack>

          <Stack direction="row" spacing={1.5}>
            {isMothi ? (
              <>
                <TextField
                  size="small"
                  type="number"
                  label="एकूण मुले"
                  value={draft.totalMule}
                  onChange={(e) => {
                    const n = Number(e.target.value) || 0;
                    setDraft((p) => ({ ...p, totalMule: n, totalGents: n }));
                  }}
                />
                <TextField
                  size="small"
                  type="number"
                  label="मशीन लेडीज"
                  value={draft.machineLadies}
                  onChange={(e) => {
                    const n = Number(e.target.value) || 0;
                    setDraft((p) => ({ ...p, machineLadies: n, totalLadies: n }));
                  }}
                />
              </>
            ) : (
              <>
                <TextField
                  size="small"
                  type="number"
                  label="Total Ladies (लेडीस)"
                  value={draft.totalLadies}
                  onChange={(e) => setDraft((p) => ({ ...p, totalLadies: Number(e.target.value) || 0 }))}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Total Gents (मुले)"
                  value={draft.totalGents}
                  onChange={(e) => setDraft((p) => ({ ...p, totalGents: Number(e.target.value) || 0 }))}
                />
              </>
            )}
          </Stack>

          <Box sx={{ bgcolor: "#f8fafc", p: 1, borderRadius: 1.5, border: "1px solid #e2e8f0" }}>
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "pre-wrap" }}>
              {active.rawMessage}
            </Typography>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5, justifyContent: "space-between" }}>
        <Button color="error" disabled={busy} onClick={handleReject} sx={{ textTransform: "none", fontWeight: 700 }}>
          Discard
        </Button>
        <Button
          variant="contained"
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <CheckCircleIcon />}
          disabled={busy}
          onClick={handleApprove}
          sx={{ textTransform: "none", fontWeight: 800 }}
        >
          {busy ? "Saving..." : "Approve Attendance"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
