import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { formatRupee, decToNumber, formatDateDDMMYYYY, partyStatusOf } from "./counterFormat";
import StatusBadge from "./components/StatusBadge";
import { canApproveRamAgriParty } from "./counterPermissions";
import { useUserData } from "utils/roleUtils";
import { useCounterLayout } from "./CounterLayout";
import { cardSx, pageCanvasSx, primaryBtnSx } from "./counterUi";

export default function CounterMerchantDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useUserData();
  const { reloadPending } = useCounterLayout() || {};
  const canApprove = canApproveRamAgriParty(user);

  const [party, setParty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(0);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null);
  const [approveLimit, setApproveLimit] = useState("");
  const [approveDays, setApproveDays] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axiosInstance.get(`/ram-agri-input/parties/${id}`);
      if (res.data?.success) {
        const p = res.data.data;
        setParty(p);
        setApproveLimit(String(decToNumber(p.raiCredit?.requested) || ""));
        setApproveDays(String(p.raiCredit?.days ?? 30));
      }
    } catch (e) {
      setError(e.response?.data?.message || "Failed to load merchant");
      setParty(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const runAction = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      setDialog(null);
      setReason("");
      reloadPending?.();
      await load();
    } catch (e) {
      setError(e.response?.data?.message || "Action failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
        <CircularProgress sx={{ color: COUNTER.primary }} />
      </Box>
    );
  }

  if (!party) {
    return (
      <Stack spacing={2}>
        <Alert severity="error">{error || "Merchant not found"}</Alert>
        <Button onClick={() => navigate("/u/ram-agri-input/counter/merchants")} sx={{ alignSelf: "flex-start", fontWeight: 700 }}>
          Back to list
        </Button>
      </Stack>
    );
  }

  const status = partyStatusOf(party);
  const pendingApproval = status === "PENDING";
  const approveDisabledReason = !canApprove
    ? "Admin only"
    : !pendingApproval
      ? `Merchant is ${status}`
      : undefined;

  return (
    <Box sx={pageCanvasSx}>
    <Stack spacing={2.5}>
      {(status === "BLOCKED" || status === "REJECTED") && party.partyRejectReason && (
        <Alert severity="error" sx={{ fontWeight: 600 }}>
          {party.partyRejectReason}
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}

      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ md: "flex-start" }}
        spacing={2}
        sx={{ ...cardSx, p: 2.5 }}
      >
        <Box>
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
            <Typography sx={{ fontSize: 22, fontWeight: 700 }}>{party.name}</Typography>
            <StatusBadge status={status} />
          </Stack>
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.5 }}>
            {party.code} · {(party.partyRoles || []).join(" / ") || "—"}
          </Typography>
          <Typography sx={{ fontSize: 15, fontWeight: 500, mt: 0.5 }}>
            {party.village || "—"} · {party.phone}
            {party.firm ? ` · ${party.firm}` : ""}
          </Typography>
        </Box>
        <Stack direction="row" flexWrap="wrap" gap={1}>
          <Button
            variant="contained"
            disabled={!canApprove || !pendingApproval}
            title={approveDisabledReason}
            onClick={() => setDialog("approve")}
            sx={primaryBtnSx}
          >
            Approve
          </Button>
          <Button
            variant="outlined"
            color="warning"
            disabled={!canApprove || !pendingApproval}
            title={approveDisabledReason}
            onClick={() => setDialog("reject")}
            sx={{ fontWeight: 700 }}
          >
            Reject
          </Button>
          <Button
            variant="outlined"
            color="error"
            disabled={!canApprove || status === "BLOCKED"}
            onClick={() => setDialog("block")}
            sx={{ fontWeight: 700 }}
          >
            Block
          </Button>
        </Stack>
      </Stack>

      <Box sx={{ ...cardSx, p: 0 }}>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: `1px solid ${COUNTER.line}` }}>
        <Tab label="Profile" sx={{ fontWeight: 700, textTransform: "none" }} />
        <Tab label="Credit & bank" sx={{ fontWeight: 700, textTransform: "none" }} />
        <Tab label="Licences" sx={{ fontWeight: 700, textTransform: "none" }} />
      </Tabs>

      {tab === 0 && (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, p: 2.5 }}>
          <Field label="Party type" value={party.partyType} />
          <Field label="GSTIN" value={party.gstin || "—"} />
          <Field label="Taluka" value={party.taluka || "—"} />
          <Field label="District" value={party.district || "—"} />
          <Field label="Email" value={party.email || "—"} />
        </Box>
      )}

      {tab === 1 && (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, p: 2.5 }}>
          <Field label="Requested limit" value={formatRupee(party.raiCredit?.requested)} />
          <Field label="Approved limit" value={formatRupee(party.raiCredit?.approved)} />
          <Field label="Credit days" value={party.raiCredit?.days ?? "—"} />
          <Field label="Bank account" value={party.raiBank?.last4 ? `•••• ${party.raiBank.last4}` : "—"} />
          <Field label="IFSC" value={party.raiBank?.ifsc || "—"} />
        </Box>
      )}

      {tab === 2 && (
        <Stack spacing={1} sx={{ p: 2.5 }}>
          {(party.licences || []).length === 0 ? (
            <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant }}>No licences on file.</Typography>
          ) : (
            party.licences.map((lic, i) => (
              <Box key={i} sx={{ p: 2, border: `1px solid ${COUNTER.line}`, borderRadius: 2 }}>
                <Typography sx={{ fontWeight: 700 }}>{lic.kind}</Typography>
                <Typography sx={{ fontWeight: 600 }}>No. {lic.no}</Typography>
                <Typography sx={{ fontSize: 13, color: COUNTER.onSurfaceVariant }}>Valid till {formatDateDDMMYYYY(lic.validTill)}</Typography>
              </Box>
            ))
          )}
        </Stack>
      )}
      </Box>

      <Dialog open={dialog === "approve"} onClose={() => setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 700 }}>Approve merchant</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="Approved credit limit (₹)"
              value={approveLimit}
              onChange={(e) => setApproveLimit(e.target.value)}
              fullWidth
            />
            <TextField label="Credit days" value={approveDays} onChange={(e) => setApproveDays(e.target.value)} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={busy}
            onClick={() =>
              runAction(() =>
                axiosInstance.post(`/ram-agri-input/parties/${id}/approve`, {
                  approvedLimit: approveLimit,
                  creditDays: approveDays,
                })
              )
            }
            sx={{ bgcolor: COUNTER.primary, fontWeight: 700 }}
          >
            Confirm approve
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === "reject"} onClose={() => setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 700 }}>Reject merchant</DialogTitle>
        <DialogContent>
          <TextField
            label="Reason (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            multiline
            minRows={3}
            fullWidth
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Cancel</Button>
          <Button
            color="warning"
            variant="contained"
            disabled={busy || !reason.trim()}
            onClick={() => runAction(() => axiosInstance.post(`/ram-agri-input/parties/${id}/reject`, { reason: reason.trim() }))}
            sx={{ fontWeight: 700 }}
          >
            Reject
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === "block"} onClose={() => setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 700 }}>Block / blacklist</DialogTitle>
        <DialogContent>
          <TextField
            label="Reason (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            multiline
            minRows={3}
            fullWidth
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            disabled={busy || !reason.trim()}
            onClick={() => runAction(() => axiosInstance.post(`/ram-agri-input/parties/${id}/block`, { reason: reason.trim() }))}
            sx={{ fontWeight: 700 }}
          >
            Block
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
    </Box>
  );
}

function Field({ label, value }) {
  return (
    <Box sx={{ p: 2, borderRadius: "10px", border: `1px solid ${COUNTER.line}`, bgcolor: COUNTER.surface, boxShadow: "0 1px 2px rgba(28,36,32,0.04)" }}>
      <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.onSurfaceVariant, textTransform: "uppercase", letterSpacing: 0.4 }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: 16, fontWeight: 600, mt: 0.5 }}>{value}</Typography>
    </Box>
  );
}