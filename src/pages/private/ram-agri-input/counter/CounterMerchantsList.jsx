import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { formatRupee } from "./counterFormat";
import StatusBadge from "./components/StatusBadge";
import { canApproveRamAgriParty } from "./counterPermissions";
import { useUserData } from "utils/roleUtils";
import { useCounterLayout } from "./CounterLayout";

const STATUS_TABS = [
  { label: "All", value: "" },
  { label: "Pending", value: "PENDING" },
  { label: "Active", value: "ACTIVE" },
  { label: "Blocked", value: "BLOCKED" },
  { label: "Rejected", value: "REJECTED" },
];

export default function CounterMerchantsList() {
  const user = useUserData();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { reloadPending } = useCounterLayout() || {};
  const status = searchParams.get("status") || "";
  const qParam = searchParams.get("q") || "";
  const [q, setQ] = useState(qParam);
  const [role, setRole] = useState("");
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const canApprove = canApproveRamAgriParty(user);

  useEffect(() => {
    setQ(qParam);
  }, [qParam]);

  useEffect(() => {
    const t = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      const trimmed = q.trim();
      if (trimmed) next.set("q", trimmed);
      else next.delete("q");
      if (trimmed !== (qParam || "")) setSearchParams(next, { replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [q, qParam, searchParams, setSearchParams]);

  useEffect(() => {
    let cancel = false;
    (async () => {
      setLoading(true);
      try {
        const params = { page: 1, limit: 100 };
        if (status) params.status = status;
        if (qParam) params.q = qParam;
        if (role) params.role = role;
        const res = await axiosInstance.get("/ram-agri-input/parties", { params });
        if (!cancel && res.data?.success) {
          setRows(res.data.data.parties || []);
          setTotal(res.data.data.total || 0);
        }
      } catch {
        if (!cancel) {
          setRows([]);
          setTotal(0);
        }
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [status, qParam, role]);

  const setStatus = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set("status", value);
    else next.delete("status");
    setSearchParams(next);
  };

  const tabCounts = useMemo(() => ({ shown: rows.length, total }), [rows.length, total]);

  const quickApprove = async (e, partyId) => {
    e.stopPropagation();
    if (!canApprove) return;
    try {
      await axiosInstance.post(`/ram-agri-input/parties/${partyId}/approve`, {});
      reloadPending?.();
      const res = await axiosInstance.get("/ram-agri-input/parties", {
        params: { page: 1, limit: 100, status: status || undefined, q: qParam || undefined, role: role || undefined },
      });
      if (res.data?.success) setRows(res.data.data.parties || []);
    } catch {
      /* toast optional */
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center">
        {STATUS_TABS.map((tab) => {
          const active = status === tab.value;
          return (
            <Button
              key={tab.label}
              onClick={() => setStatus(tab.value)}
              sx={{
                fontWeight: 700,
                borderRadius: 999,
                px: 2,
                bgcolor: active ? COUNTER.primaryContainer : COUNTER.surfaceLow,
                color: active ? COUNTER.primary : COUNTER.ink,
                border: `1px solid ${active ? COUNTER.primary : COUNTER.line}`,
              }}
            >
              {tab.label}
            </Button>
          );
        })}
        <Typography sx={{ ml: "auto", fontSize: 13, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
          {tabCounts.total} merchants
        </Typography>
      </Stack>

      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <TextField
          size="small"
          placeholder="Search name, mobile, village, code…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          fullWidth
          sx={{ maxWidth: 420 }}
          InputProps={{ sx: { fontWeight: 500, bgcolor: COUNTER.surfaceLow } }}
        />
        <TextField
          size="small"
          select
          SelectProps={{ native: true }}
          label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          sx={{ minWidth: 140 }}
        >
          <option value="">All roles</option>
          <option value="BUYER">Buyer</option>
          <option value="SUPPLIER">Supplier</option>
        </TextField>
      </Stack>

      {loading ? (
        <CircularProgress size={28} sx={{ color: COUNTER.primary }} />
      ) : (
        <Box sx={{ border: `1px solid ${COUNTER.line}`, borderRadius: "12px", overflow: "hidden" }}>
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: COUNTER.surfaceLow }}>
                  {["Code", "Name", "Village", "Mobile", "Roles", "Credit (approved)", "Status", ""].map((h) => (
                    <TableCell key={h || "act"} sx={{ fontWeight: 700, fontSize: 12, color: COUNTER.onSurfaceVariant }}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} sx={{ py: 4 }}>
                      <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
                        No merchants in this view.
                      </Typography>
                      <Button
                        sx={{ mt: 1, fontWeight: 700, color: COUNTER.primary }}
                        onClick={() => navigate("/u/ram-agri-input/counter/merchants/new")}
                      >
                        New merchant
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((p) => (
                    <TableRow
                      key={p._id}
                      hover
                      sx={{ cursor: "pointer" }}
                      onClick={() => navigate(`/u/ram-agri-input/counter/merchants/${p._id}`)}
                    >
                      <TableCell sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{p.code}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{p.name}</TableCell>
                      <TableCell sx={{ color: COUNTER.onSurfaceVariant }}>{p.village || "—"}</TableCell>
                      <TableCell sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{p.phone}</TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: 13 }}>{(p.partyRoles || []).join(", ") || "—"}</TableCell>
                      <TableCell sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                        {p.raiCredit?.approved != null ? formatRupee(p.raiCredit.approved) : "—"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={p.partyStatus} />
                      </TableCell>
                      <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                        {p.partyStatus === "PENDING" && (
                          <Button
                            size="small"
                            disabled={!canApprove}
                            title={!canApprove ? "Admin approval only" : "Approve with requested limit"}
                            onClick={(e) => quickApprove(e, p._id)}
                            sx={{ fontWeight: 700, mr: 0.5 }}
                          >
                            Approve
                          </Button>
                        )}
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => navigate(`/u/ram-agri-input/counter/merchants/${p._id}`)}
                          sx={{ fontWeight: 700, borderColor: COUNTER.line, color: COUNTER.primary }}
                        >
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Box>
        </Box>
      )}
    </Stack>
  );
}