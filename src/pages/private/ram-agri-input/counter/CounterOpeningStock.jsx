import React, { useState } from "react";
import { Alert, Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { Navigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { canOpeningStockDryRun } from "./counterPermissions";
import { useUserData } from "utils/roleUtils";

export default function CounterOpeningStock() {
  const user = useUserData();
  if (!canOpeningStockDryRun(user)) {
    return <Navigate to="/u/ram-agri-input/counter" replace />;
  }

  const [csv, setCsv] = useState("itemCode,lotNo,expiry,qty\n");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const runDryRun = async () => {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await axiosInstance.post("/ram-agri-input/opening-stock/dry-run", { csv });
      if (res.data?.success) setResult(res.data.data);
      else setError(res.data?.message || "Validation failed");
    } catch (e) {
      setError(e.response?.data?.message || "Request failed");
    } finally {
      setLoading(false);
    }
  };

  const errorLines = result?.errors || [];
  const okLines = result?.rows || result?.validated || [];
  const lines = [
    ...okLines.map((r) => ({ ...r, errors: [] })),
    ...errorLines.map((r) => ({ line: r.line, itemCode: "—", lotNo: "—", expiry: "—", qty: "—", errors: r.errors || [] })),
  ].sort((a, b) => (a.line || 0) - (b.line || 0));

  return (
    <Stack spacing={2} maxWidth={900}>
      <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
        Paste CSV with columns: <strong>itemCode, lotNo, expiry, qty</strong>. Dry-run only — posting to stock is Phase 2.
      </Typography>
      <TextField
        multiline
        minRows={8}
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
        fullWidth
        InputProps={{ sx: { fontFamily: "monospace", fontSize: 13, bgcolor: COUNTER.surfaceLow } }}
      />
      {error && <Alert severity="error">{error}</Alert>}
      <Button
        variant="contained"
        disabled={loading}
        onClick={runDryRun}
        sx={{ alignSelf: "flex-start", bgcolor: COUNTER.primary, fontWeight: 700 }}
      >
        {loading ? "Validating…" : "Validate (dry-run)"}
      </Button>
      {lines.length > 0 && (
        <Box sx={{ border: `1px solid ${COUNTER.line}`, borderRadius: 2, overflow: "hidden" }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: COUNTER.surfaceLow }}>
                {["Line", "Item", "Lot", "Expiry", "Qty", "Status"].map((h) => (
                  <TableCell key={h} sx={{ fontWeight: 700 }}>
                    {h}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {lines.map((row, i) => {
                const errs = row.errors || [];
                const ok = errs.length === 0;
                return (
                  <TableRow key={i}>
                    <TableCell>{row.line ?? i + 1}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{row.itemCode || "—"}</TableCell>
                    <TableCell>{row.lotNo || "—"}</TableCell>
                    <TableCell>{row.expiry || "—"}</TableCell>
                    <TableCell sx={{ fontVariantNumeric: "tabular-nums" }}>{row.qty ?? "—"}</TableCell>
                    <TableCell sx={{ color: ok ? COUNTER.primary : COUNTER.block, fontWeight: 700 }}>
                      {ok ? "OK" : errs.join("; ")}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      )}
    </Stack>
  );
}