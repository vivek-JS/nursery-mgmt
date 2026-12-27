import React, { useEffect, useMemo, useState } from "react";
import { Box, CircularProgress, InputAdornment, Stack, TextField, Typography } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { formatDateDDMMYYYY, decToNumber } from "./counterFormat";
import { cardSx, fieldSx, pageCanvasSx, sectionTitleSx } from "./counterUi";

function daysUntil(d) {
  if (!d) return null;
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  return Math.ceil((dt.getTime() - Date.now()) / 86400000);
}

export default function CounterStock() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await axiosInstance.get("/ram-agri-input/stock", { params: { q } });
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

  const totals = useMemo(() => {
    let items = 0;
    let lots = 0;
    let qty = 0;
    for (const row of rows) {
      if ((row.availableQty || 0) > 0) items += 1;
      lots += (row.batches || []).length;
      qty += Number(row.availableQty || 0);
    }
    return { items, lots, qty };
  }, [rows]);

  return (
    <Box sx={pageCanvasSx}>
      <Stack spacing={2.5}>
        <Box>
          <Typography sx={sectionTitleSx}>Stock</Typography>
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.5 }}>
            Batch-wise on-hand from the central stock ledger. Goods received, opening stock, and sell reserve post here. PO save does not.
          </Typography>
        </Box>

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr 1fr" }, gap: 1.5 }}>
          {[
            ["Items with stock", totals.items],
            ["Open lots", totals.lots],
            ["Total qty", totals.qty],
          ].map(([label, value]) => (
            <Box key={label} sx={{ ...cardSx, p: 2 }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.onSurfaceVariant, textTransform: "uppercase" }}>{label}</Typography>
              <Typography sx={{ fontSize: 28, fontWeight: 700, mt: 0.4, fontVariantNumeric: "tabular-nums" }}>{loading ? "…" : value}</Typography>
            </Box>
          ))}
        </Box>

        <TextField
          size="small"
          placeholder="Search item code or name…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          sx={{ maxWidth: 400, ...fieldSx }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" sx={{ color: COUNTER.onSurfaceVariant }} />
              </InputAdornment>
            ),
          }}
        />

        {loading ? (
          <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
            <CircularProgress size={36} sx={{ color: COUNTER.primary }} />
          </Box>
        ) : rows.length === 0 ? (
          <Box sx={{ ...cardSx, p: 5, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 700 }}>No stock rows</Typography>
            <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.5 }}>
              Receive a purchase order or post opening stock to create lots.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={1.5}>
            {rows.map((row) => {
              const batches = row.batches || [];
              return (
                <Box key={String(row.item._id)} sx={{ ...cardSx, p: 2 }}>
                  <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1} sx={{ mb: 1.5 }}>
                    <Box>
                      <Typography sx={{ fontWeight: 700, fontSize: 16 }}>{row.item.name}</Typography>
                      <Typography sx={{ fontSize: 13, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>{row.item.code}</Typography>
                    </Box>
                    <Typography sx={{ fontWeight: 700, fontSize: 20, fontVariantNumeric: "tabular-nums" }}>
                      {row.availableQty || 0}
                      <Typography component="span" sx={{ ml: 0.75, fontSize: 13, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
                        on hand
                      </Typography>
                    </Typography>
                  </Stack>
                  {batches.length === 0 ? (
                    <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant }}>No lots yet.</Typography>
                  ) : (
                    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 1 }}>
                      {batches.map((b) => {
                        const left = daysUntil(b.expiry);
                        const soon = left != null && left <= 30;
                        return (
                          <Box
                            key={String(b._id)}
                            sx={{
                              border: `1px solid ${soon ? COUNTER.warn : COUNTER.lineVariant}`,
                              bgcolor: soon ? COUNTER.warnContainer : COUNTER.surfaceLow,
                              borderRadius: "10px",
                              p: 1.25,
                            }}
                          >
                            <Stack direction="row" justifyContent="space-between" spacing={1}>
                              <Typography sx={{ fontWeight: 700, fontSize: 13 }}>{b.lotNo}</Typography>
                              <Typography sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{decToNumber(b.availableQty)}</Typography>
                            </Stack>
                            <Typography sx={{ fontSize: 12, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.35 }}>
                              Expiry {b.expiry ? formatDateDDMMYYYY(b.expiry) : "—"}
                              {soon ? ` · ${left}d left` : ""}
                            </Typography>
                          </Box>
                        );
                      })}
                    </Box>
                  )}
                </Box>
              );
            })}
          </Stack>
        )}
      </Stack>
    </Box>
  );
}
