import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  Chip,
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
import { useNavigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";

function statusColor(s) {
  if (s === "ACTIVE") return COUNTER.primary;
  if (s === "PENDING") return COUNTER.warn;
  if (s === "BLOCKED" || s === "REJECTED") return COUNTER.block;
  return COUNTER.ink;
}

export default function CounterMerchantsList() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    (async () => {
      setLoading(true);
      try {
        const params = {};
        if (q) params.q = q;
        if (status) params.status = status;
        const res = await axiosInstance.get("/ram-agri-input/parties", { params });
        if (!cancel && res.data?.success) setRows(res.data.data.parties || []);
      } catch {
        if (!cancel) setRows([]);
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [q, status]);

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} justifyContent="space-between">
        <Typography variant="h6" fontWeight={800}>
          Merchants
        </Typography>
        <Button variant="contained" sx={{ bgcolor: COUNTER.primary }} onClick={() => navigate("new")}>
          New merchant
        </Button>
      </Stack>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <TextField size="small" label="Search name / mobile / village" value={q} onChange={(e) => setQ(e.target.value)} fullWidth />
        <TextField
          size="small"
          select
          SelectProps={{ native: true }}
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          sx={{ minWidth: 140 }}
        >
          <option value="">All</option>
          <option value="PENDING">PENDING</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="BLOCKED">BLOCKED</option>
        </TextField>
      </Stack>
      {loading ? (
        <CircularProgress size={28} />
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Code</TableCell>
                <TableCell>Name</TableCell>
                <TableCell>Village</TableCell>
                <TableCell>Mobile</TableCell>
                <TableCell>Roles</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Typography color="text.secondary">No parties yet. Add a merchant.</Typography>
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((p) => (
                  <TableRow key={p._id} hover>
                    <TableCell>{p.code}</TableCell>
                    <TableCell>{p.name}</TableCell>
                    <TableCell>{p.village || "—"}</TableCell>
                    <TableCell sx={{ fontVariantNumeric: "tabular-nums" }}>{p.phone}</TableCell>
                    <TableCell>{(p.partyRoles || []).join(", ")}</TableCell>
                    <TableCell>
                      <Chip size="small" label={p.partyStatus} sx={{ color: statusColor(p.partyStatus), fontWeight: 700 }} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Box>
      )}
    </Stack>
  );
}