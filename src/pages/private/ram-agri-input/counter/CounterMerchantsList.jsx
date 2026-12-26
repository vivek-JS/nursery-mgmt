import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  MenuItem,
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
import { formatRupee, partyStatusOf } from "./counterFormat";
import StatusBadge from "./components/StatusBadge";
import CounterTableCard from "./components/CounterTableCard";
import { canApproveRamAgriParty } from "./counterPermissions";
import { useUserData } from "utils/roleUtils";
import { useCounterLayout } from "./CounterLayout";
import { fieldSx, outlineBtnSx, pageCanvasSx, primaryBtnSx, tableBodyCellSx, tableHeadCellSx } from "./counterUi";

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

  const totalLabel = useMemo(() => `${total} merchant${total === 1 ? "" : "s"}`, [total]);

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
      /* noop */
    }
  };

  return (
    <Box sx={pageCanvasSx}>
      <Stack spacing={2.5}>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: COUNTER.onSurfaceVariant }}>{totalLabel}</Typography>

        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.25}
          sx={{ p: 2, ...fieldSx, bgcolor: COUNTER.surface, borderRadius: "12px", border: `1px solid ${COUNTER.line}` }}
        >
          <TextField
            size="small"
            fullWidth
            placeholder="Search name, mobile, village, code…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            sx={{ maxWidth: { sm: 420 }, ...fieldSx }}
          />
          <TextField
            size="small"
            select
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            sx={{ minWidth: 160, ...fieldSx }}
          >
            <MenuItem value="">All roles</MenuItem>
            <MenuItem value="BUYER">Buyer</MenuItem>
            <MenuItem value="SUPPLIER">Supplier</MenuItem>
          </TextField>
        </Stack>

        {loading ? (
          <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
            <CircularProgress size={36} sx={{ color: COUNTER.primary }} />
          </Box>
        ) : (
          <CounterTableCard>
            <Table size="medium">
              <TableHead>
                <TableRow>
                  {["Code", "Name", "Village", "Mobile", "Roles", "Credit", "Status", ""].map((h) => (
                    <TableCell key={h || "a"} sx={tableHeadCellSx} align={h === "" ? "right" : "left"}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} sx={{ py: 6, textAlign: "center" }}>
                      <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant, mb: 2 }}>No merchants in this view.</Typography>
                      <Button variant="contained" onClick={() => navigate("/u/ram-agri-input/counter/merchants/new")} sx={primaryBtnSx}>
                        New merchant
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((p) => (
                    <TableRow
                      key={p._id}
                      hover
                      sx={{ cursor: "pointer", "&:last-child td": { borderBottom: 0 } }}
                      onClick={() => navigate(`/u/ram-agri-input/counter/merchants/${p._id}`)}
                    >
                      <TableCell sx={{ ...tableBodyCellSx, fontVariantNumeric: "tabular-nums" }}>{p.code}</TableCell>
                      <TableCell sx={{ ...tableBodyCellSx, fontWeight: 700 }}>{p.name}</TableCell>
                      <TableCell sx={{ ...tableBodyCellSx, color: COUNTER.onSurfaceVariant }}>{p.village || "—"}</TableCell>
                      <TableCell sx={{ ...tableBodyCellSx, fontVariantNumeric: "tabular-nums" }}>{p.phone}</TableCell>
                      <TableCell sx={{ ...tableBodyCellSx, fontSize: 13 }}>{(p.partyRoles || []).join(" · ") || "—"}</TableCell>
                      <TableCell sx={{ ...tableBodyCellSx, fontVariantNumeric: "tabular-nums" }}>
                        {p.raiCredit?.approved != null ? formatRupee(p.raiCredit.approved) : "—"}
                      </TableCell>
                      <TableCell sx={tableBodyCellSx}>
                        <StatusBadge status={partyStatusOf(p)} />
                      </TableCell>
                      <TableCell align="right" sx={tableBodyCellSx} onClick={(e) => e.stopPropagation()}>
                        {partyStatusOf(p) === "PENDING" && (
                          <Button size="small" disabled={!canApprove} title={!canApprove ? "Admin only" : ""} onClick={(e) => quickApprove(e, p._id)} sx={{ fontWeight: 700, mr: 0.5 }}>
                            Approve
                          </Button>
                        )}
                        <Button size="small" variant="outlined" onClick={() => navigate(`/u/ram-agri-input/counter/merchants/${p._id}`)} sx={outlineBtnSx}>
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CounterTableCard>
        )}
      </Stack>
    </Box>
  );
}