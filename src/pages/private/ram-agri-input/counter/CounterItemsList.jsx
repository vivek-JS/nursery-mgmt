import React, { useEffect, useState } from "react";
import { Box, CircularProgress, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import axiosInstance from "services/axiosConfig";

export default function CounterItemsList() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    (async () => {
      setLoading(true);
      try {
        const res = await axiosInstance.get("/ram-agri-input/items", { params: { q } });
        if (!cancel && res.data?.success) setRows(res.data.data.rows || []);
      } catch {
        if (!cancel) setRows([]);
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [q]);

  return (
    <Stack spacing={2}>
      <Typography variant="h6" fontWeight={800}>
        Items
      </Typography>
      <TextField size="small" label="Search" value={q} onChange={(e) => setQ(e.target.value)} sx={{ maxWidth: 320 }} />
      {loading ? (
        <CircularProgress size={28} />
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Code</TableCell>
                <TableCell>Name</TableCell>
                <TableCell>Category</TableCell>
                <TableCell>UOM</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((it) => (
                <TableRow key={it._id}>
                  <TableCell>{it.code}</TableCell>
                  <TableCell>{it.name}</TableCell>
                  <TableCell>{it.category}</TableCell>
                  <TableCell>{it.baseUom}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Stack>
  );
}