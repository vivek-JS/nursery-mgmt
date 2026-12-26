import React, { useEffect, useState } from "react";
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
  Typography,
} from "@mui/material";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import { useNavigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { formatRupee, formatDateDDMMYYYY } from "./counterFormat";
import StatusBadge from "./components/StatusBadge";

function WorkCard({ title, count, href, actionLabel, live, phase }) {
  const navigate = useNavigate();
  const disabled = Boolean(phase);
  return (
    <Box
      component={disabled ? "div" : "button"}
      type={disabled ? undefined : "button"}
      onClick={disabled ? undefined : () => navigate(href)}
      sx={{
        textAlign: "left",
        width: "100%",
        height: "100%",
        border: `1px solid ${COUNTER.line}`,
        borderRadius: "12px",
        bgcolor: disabled ? COUNTER.surfaceLow : COUNTER.surface,
        p: 2,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.85 : 1,
        transition: "border-color 0.1s ease",
        "&:hover": disabled ? {} : { borderColor: COUNTER.primary },
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1} mb={1.5}>
        <Typography sx={{ fontWeight: 700, fontSize: 15 }}>{title}</Typography>
        {live && (
          <Typography sx={{ fontSize: 11, fontWeight: 700, px: 1, py: 0.25, borderRadius: 1, border: `1px solid ${COUNTER.line}`, bgcolor: COUNTER.warnContainer, color: COUNTER.onWarnContainer }}>
            Action
          </Typography>
        )}
        {phase && (
          <Typography sx={{ fontSize: 11, fontWeight: 700, px: 1, py: 0.25, borderRadius: 1, border: `1px solid ${COUNTER.line}`, bgcolor: COUNTER.surface }}>
            {phase}
          </Typography>
        )}
      </Stack>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end">
        <Typography sx={{ fontSize: 28, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{count}</Typography>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: disabled ? COUNTER.onSurfaceVariant : COUNTER.primary }}>
          {disabled ? "Coming soon" : actionLabel}
        </Typography>
      </Stack>
    </Box>
  );
}

export default function CounterHome() {
  const navigate = useNavigate();
  const [pendingTotal, setPendingTotal] = useState(0);
  const [pendingRows, setPendingRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    (async () => {
      setLoading(true);
      try {
        const res = await axiosInstance.get("/ram-agri-input/parties", {
          params: { status: "PENDING", limit: 5, page: 1 },
        });
        if (!cancel && res.data?.success) {
          setPendingTotal(res.data.data.total || 0);
          setPendingRows(res.data.data.parties || []);
        }
      } catch {
        if (!cancel) {
          setPendingTotal(0);
          setPendingRows([]);
        }
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  const today = formatDateDDMMYYYY(new Date());

  return (
    <Stack spacing={3}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography sx={{ fontSize: 18, fontWeight: 700 }}>Today&apos;s work queues</Typography>
        <Typography sx={{ fontSize: 14, fontWeight: 600, color: COUNTER.onSurfaceVariant, fontVariantNumeric: "tabular-nums" }}>{today}</Typography>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr", xl: "repeat(4, 1fr)" },
          gap: 2,
        }}
      >
        <WorkCard
          title="Merchants awaiting approval"
          count={loading ? "…" : pendingTotal}
          href="/u/ram-agri-input/counter/merchants?status=PENDING"
          actionLabel="Review queue →"
          live={pendingTotal > 0}
        />
        <WorkCard title="Orders on hold" count={0} phase="Phase 4" />
        <WorkCard title="My saved drafts" count={0} href="/u/ram-agri-input/counter" actionLabel="Resume →" />
        <WorkCard title="POs past delivery date" count={0} phase="Phase 3" />
      </Box>

      <Box>
        <Typography sx={{ fontSize: 18, fontWeight: 700, mb: 1.5 }}>Quick actions</Typography>
        <Stack direction="row" flexWrap="wrap" gap={1.5}>
          <Button
            variant="contained"
            startIcon={<PersonAddIcon />}
            onClick={() => navigate("/u/ram-agri-input/counter/merchants/new")}
            sx={{ bgcolor: COUNTER.primary, fontWeight: 700, minHeight: 44, px: 2.5 }}
          >
            New merchant
          </Button>
          <Button variant="contained" disabled sx={{ bgcolor: COUNTER.surfaceHigh, color: COUNTER.onSurfaceVariant, fontWeight: 700, minHeight: 44 }}>
            Sell order (Phase 4)
          </Button>
          <Button variant="contained" disabled sx={{ bgcolor: COUNTER.surfaceHigh, color: COUNTER.onSurfaceVariant, fontWeight: 700, minHeight: 44 }}>
            Purchase order (Phase 3)
          </Button>
          <Button
            variant="outlined"
            startIcon={<Inventory2OutlinedIcon />}
            onClick={() => navigate("/u/ram-agri-input/counter/items")}
            sx={{ fontWeight: 700, borderColor: COUNTER.line, color: COUNTER.ink, minHeight: 44 }}
          >
            Items
          </Button>
        </Stack>
      </Box>

      <Box sx={{ border: `1px solid ${COUNTER.line}`, borderRadius: "12px", overflow: "hidden" }}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ px: 2, py: 1.5, bgcolor: COUNTER.surfaceLow, borderBottom: `1px solid ${COUNTER.line}` }}
        >
          <Typography sx={{ fontSize: 17, fontWeight: 700 }}>Merchants waiting for approval</Typography>
          <Button
            size="small"
            onClick={() => navigate("/u/ram-agri-input/counter/merchants?status=PENDING")}
            sx={{ fontWeight: 700, color: COUNTER.primary }}
          >
            View all ({pendingTotal})
          </Button>
        </Stack>
        {loading ? (
          <Box sx={{ p: 3, display: "flex", justifyContent: "center" }}>
            <CircularProgress size={28} sx={{ color: COUNTER.primary }} />
          </Box>
        ) : pendingRows.length === 0 ? (
          <Box sx={{ p: 3 }}>
            <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
              No pending merchants. Start with <strong>New merchant</strong>.
            </Typography>
          </Box>
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: COUNTER.surfaceLow }}>
                  {["Code", "Merchant", "Village", "Requested limit", "Status", "Action"].map((h) => (
                    <TableCell key={h} sx={{ fontWeight: 700, fontSize: 12, color: COUNTER.onSurfaceVariant }}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {pendingRows.map((p) => (
                  <TableRow key={p._id} hover>
                    <TableCell sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{p.code}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{p.name}</TableCell>
                    <TableCell sx={{ color: COUNTER.onSurfaceVariant }}>{p.village || "—"}</TableCell>
                    <TableCell sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{formatRupee(p.raiCredit?.requested)}</TableCell>
                    <TableCell>
                      <StatusBadge status={p.partyStatus} />
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => navigate(`/u/ram-agri-input/counter/merchants/${p._id}`)}
                        sx={{ fontWeight: 700, borderColor: COUNTER.line, color: COUNTER.primary }}
                      >
                        Review
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Box>
    </Stack>
  );
}