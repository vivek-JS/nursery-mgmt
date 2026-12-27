import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import AddIcon from "@mui/icons-material/Add";
import { useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { formatRupee, formatDateDDMMYYYY, decToNumber } from "./counterFormat";
import StatusBadge from "./components/StatusBadge";
import CounterTableCard from "./components/CounterTableCard";
import {
  cardSx,
  fieldSx,
  outlineBtnSx,
  pageCanvasSx,
  pillTabSx,
  primaryBtnSx,
  sectionTitleSx,
  tableBodyCellSx,
  tableHeadCellSx,
} from "./counterUi";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "receive", label: "Waiting receive" },
  { id: "RECEIVED", label: "Received" },
  { id: "PENDING_APPROVAL", label: "Pending approval" },
];

function StatCard({ label, value, tone }) {
  const bg = tone === "warn" ? COUNTER.warnContainer : tone === "ok" ? COUNTER.primaryContainer : COUNTER.surface;
  return (
    <Box sx={{ ...cardSx, p: 2, bgcolor: bg, minWidth: 0 }}>
      <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.onSurfaceVariant, textTransform: "uppercase", letterSpacing: 0.4 }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: 28, fontWeight: 700, mt: 0.5, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.6px" }}>
        {value}
      </Typography>
    </Box>
  );
}

export default function CounterPurchaseOrdersList() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filter = params.get("queue") || params.get("status") || "all";
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [receiveCount, setReceiveCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const query = { q, limit: 100 };
        if (filter === "receive") query.awaitingReceive = 1;
        else if (filter !== "all") query.status = filter;
        const [listRes, waitRes] = await Promise.all([
          axiosInstance.get("/ram-agri-input/purchase-orders", { params: query }),
          axiosInstance.get("/ram-agri-input/purchase-orders", { params: { awaitingReceive: 1, limit: 1 } }),
        ]);
        if (cancel) return;
        if (listRes.data?.success) {
          setRows(listRes.data.data.rows || []);
          setTotal(listRes.data.data.total || 0);
        } else setRows([]);
        if (waitRes.data?.success) setReceiveCount(waitRes.data.data.total || 0);
      } catch {
        if (!cancel) {
          setRows([]);
          setTotal(0);
        }
      } finally {
        if (!cancel) setLoading(false);
      }
    }, 250);
    return () => {
      cancel = true;
      clearTimeout(t);
    };
  }, [q, filter]);

  const valueSum = useMemo(() => rows.reduce((s, po) => s + decToNumber(po.total), 0), [rows]);

  const setFilter = (id) => {
    const next = new URLSearchParams();
    if (id === "receive") next.set("queue", "receive");
    else if (id !== "all") next.set("status", id);
    setParams(next);
  };

  return (
    <Box sx={pageCanvasSx}>
      <Stack spacing={2.5}>
        <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={1.5} alignItems={{ md: "flex-end" }}>
          <Box>
            <Typography sx={sectionTitleSx}>Purchase orders</Typography>
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.5, maxWidth: 640 }}>
              Save the PO first. Stock and accounts post only after goods received. WhatsApp text or voice can create the PO and later mark receive.
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => navigate("/u/ram-agri-input/counter/purchase-orders/new")}
            sx={primaryBtnSx}
          >
            New purchase order
          </Button>
        </Stack>

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr 1fr" }, gap: 1.5 }}>
          <StatCard label="In this view" value={loading ? "…" : total} />
          <StatCard label="Waiting goods received" value={loading ? "…" : receiveCount} tone="warn" />
          <StatCard label="Value on screen" value={loading ? "…" : formatRupee(valueSum)} tone="ok" />
        </Box>

        <Stack direction={{ xs: "column", md: "row" }} spacing={1.25} alignItems={{ md: "center" }}>
          <TextField
            size="small"
            placeholder="Search PO, invoice, merchant…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            sx={{ maxWidth: 420, width: "100%", ...fieldSx }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" sx={{ color: COUNTER.onSurfaceVariant }} />
                </InputAdornment>
              ),
            }}
          />
          <Stack direction="row" flexWrap="wrap" gap={1}>
            {FILTERS.map((f) => {
              const active = filter === f.id || (f.id === "all" && !params.get("queue") && !params.get("status"));
              return (
                <Button key={f.id} onClick={() => setFilter(f.id)} sx={pillTabSx(active)}>
                  {f.label}
                  {f.id === "receive" && receiveCount ? ` (${receiveCount})` : ""}
                </Button>
              );
            })}
          </Stack>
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
                  {["PO", "Invoice", "Merchant", "Delivery", "Total", "Status", ""].map((h) => (
                    <TableCell key={h || "a"} sx={tableHeadCellSx} align={h === "" ? "right" : "left"}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} sx={{ py: 7, textAlign: "center" }}>
                      <Typography sx={{ fontWeight: 700, fontSize: 16 }}>No purchase orders in this view</Typography>
                      <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.75, mb: 2 }}>
                        Create one on web, or send PURCHASE on WhatsApp.
                      </Typography>
                      <Button variant="contained" onClick={() => navigate("/u/ram-agri-input/counter/purchase-orders/new")} sx={primaryBtnSx}>
                        New purchase order
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((po) => {
                    const waiting = !po.stockPosted && ["CONFIRMED", "SENT", "PART_RECEIVED"].includes(po.status);
                    return (
                      <TableRow
                        key={po._id}
                        hover
                        sx={{ cursor: "pointer", "&:last-child td": { borderBottom: 0 } }}
                        onClick={() => navigate(`/u/ram-agri-input/counter/purchase-orders/${po._id}`)}
                      >
                        <TableCell sx={{ ...tableBodyCellSx, fontWeight: 700 }}>{po.no}</TableCell>
                        <TableCell sx={tableBodyCellSx}>{po.invoiceNo || "—"}</TableCell>
                        <TableCell sx={tableBodyCellSx}>{po.supplierName || po.supplierId?.name || "—"}</TableCell>
                        <TableCell sx={tableBodyCellSx}>{formatDateDDMMYYYY(po.deliveryDate || po.expectedDate)}</TableCell>
                        <TableCell sx={{ ...tableBodyCellSx, fontVariantNumeric: "tabular-nums" }}>{formatRupee(po.total)}</TableCell>
                        <TableCell sx={tableBodyCellSx}>
                          <Stack direction="row" spacing={0.75} alignItems="center">
                            <StatusBadge status={po.status} />
                            {waiting && (
                              <Typography sx={{ fontSize: 11, fontWeight: 700, color: COUNTER.onWarnContainer }}>Receive</Typography>
                            )}
                          </Stack>
                        </TableCell>
                        <TableCell align="right" sx={tableBodyCellSx}>
                          <Button
                            size="small"
                            variant={waiting ? "contained" : "outlined"}
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/u/ram-agri-input/counter/purchase-orders/${po._id}`);
                            }}
                            sx={waiting ? { ...primaryBtnSx, minHeight: 36, py: 0.5, fontSize: 13 } : outlineBtnSx}
                          >
                            {waiting ? "Receive" : "Open"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CounterTableCard>
        )}
      </Stack>
    </Box>
  );
}
