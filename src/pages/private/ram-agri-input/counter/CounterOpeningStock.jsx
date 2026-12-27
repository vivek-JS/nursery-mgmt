import React, { useState } from "react";
import { Alert, Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { Navigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { canOpeningStockDryRun } from "./counterPermissions";
import { useUserData } from "utils/roleUtils";
import CounterTableCard from "./components/CounterTableCard";
import { cardSx, fieldSx, pageCanvasSx, primaryBtnSx, sectionTitleSx, tableBodyCellSx, tableHeadCellSx } from "./counterUi";

export default function CounterOpeningStock() {
  const user = useUserData();
  const [csv, setCsv] = useState("itemCode,lotNo,expiry,qty\n");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState(false);

  if (!canOpeningStockDryRun(user)) {
    return <Navigate to="/u/ram-agri-input/counter" replace />;
  }

  const runDryRun = async () => {
    setLoading(true);
    setError("");
    setResult(null);
    setPosted(false);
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

  const runPost = async () => {
    setPosting(true);
    setError("");
    try {
      const res = await axiosInstance.post("/ram-agri-input/opening-stock/post", { csv });
      if (res.data?.success) {
        setResult(res.data.data);
        setPosted(true);
      } else setError(res.data?.message || "Post failed");
    } catch (e) {
      setError(e.response?.data?.message || "Post failed");
    } finally {
      setPosting(false);
    }
  };

  const errorLines = result?.errors || [];
  const okLines = result?.rows || result?.validated || [];
  const lines = [
    ...okLines.map((r) => ({ ...r, errors: [] })),
    ...errorLines.map((r) => ({ line: r.line, itemCode: "—", lotNo: "—", expiry: "—", qty: "—", errors: r.errors || [] })),
  ].sort((a, b) => (a.line || 0) - (b.line || 0));

  return (
    <Box sx={pageCanvasSx}>
      <Stack spacing={2.5} maxWidth={920}>
        <Box>
          <Typography sx={sectionTitleSx}>Opening stock</Typography>
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.5 }}>
            Paste CSV: <strong>itemCode, lotNo, expiry, qty</strong>. Validate first, then post through the central stock ledger.
          </Typography>
        </Box>
        <Box sx={{ ...cardSx, p: 2 }}>
          <TextField
            multiline
            minRows={10}
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            fullWidth
            sx={fieldSx}
            InputProps={{ sx: { fontFamily: "ui-monospace, monospace", fontSize: 13, fontWeight: 500 } }}
          />
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        {posted && <Alert severity="success">Opening stock posted to inventory.</Alert>}
        <Stack direction="row" spacing={1.25}>
          <Button variant="contained" disabled={loading || posting} onClick={runDryRun} sx={primaryBtnSx}>
            {loading ? "Validating…" : "Validate (dry-run)"}
          </Button>
          <Button
            variant="contained"
            disabled={posting || loading || !result?.postAllowed || posted}
            onClick={runPost}
            sx={primaryBtnSx}
          >
            {posting ? "Posting…" : "Post stock"}
          </Button>
        </Stack>
        {lines.length > 0 && (
          <CounterTableCard title="Results">
            <Table size="small">
              <TableHead>
                <TableRow>
                  {["Line", "Item", "Lot", "Expiry", "Qty", "Status"].map((h) => (
                    <TableCell key={h} sx={tableHeadCellSx}>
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
                      <TableCell sx={tableBodyCellSx}>{row.line ?? i + 1}</TableCell>
                      <TableCell sx={tableBodyCellSx}>{row.itemCode || "—"}</TableCell>
                      <TableCell sx={tableBodyCellSx}>{row.lotNo || "—"}</TableCell>
                      <TableCell sx={tableBodyCellSx}>{row.expiry || "—"}</TableCell>
                      <TableCell sx={{ ...tableBodyCellSx, fontVariantNumeric: "tabular-nums" }}>{row.qty ?? "—"}</TableCell>
                      <TableCell sx={{ ...tableBodyCellSx, color: ok ? COUNTER.primary : COUNTER.block, fontWeight: 700 }}>
                        {ok ? "OK" : errs.join("; ")}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CounterTableCard>
        )}
      </Stack>
    </Box>
  );
}