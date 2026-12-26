import React, { useEffect, useState } from "react";
import { Box, CircularProgress, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";

export default function CounterItemsList() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await axiosInstance.get("/ram-agri-input/items", { params: { q } });
        if (!cancel && res.data?.success) setRows(res.data.data.rows || []);
      } catch {
        if (!cancel) setRows([]);
      } finally {
        if (!cancel) setLoading(false);
      }
    }, 250);
    return () => {
      cancel = true;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <Stack spacing={2}>
      <TextField
        size="small"
        placeholder="Search item code or name…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        sx={{ maxWidth: 360 }}
        InputProps={{ sx: { fontWeight: 500, bgcolor: COUNTER.surfaceLow } }}
      />
      {loading ? (
        <CircularProgress size={28} sx={{ color: COUNTER.primary }} />
      ) : (
        <Box sx={{ border: `1px solid ${COUNTER.line}`, borderRadius: "12px", overflow: "hidden" }}>
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: COUNTER.surfaceLow }}>
                  {["Code", "Name", "Category", "Base UOM"].map((h) => (
                    <TableCell key={h} sx={{ fontWeight: 700, fontSize: 12, color: COUNTER.onSurfaceVariant }}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} sx={{ py: 4 }}>
                      <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant }}>No items match.</Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((it) => (
                    <TableRow key={it._id} hover>
                      <TableCell sx={{ fontWeight: 700 }}>{it.code}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{it.name}</TableCell>
                      <TableCell sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant }}>{it.category}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{it.baseUom}</TableCell>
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