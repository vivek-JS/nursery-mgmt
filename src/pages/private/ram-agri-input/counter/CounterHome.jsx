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
import PendingActionsIcon from "@mui/icons-material/PendingActions";
import PauseCircleOutlineIcon from "@mui/icons-material/PauseCircleOutline";
import DraftsOutlinedIcon from "@mui/icons-material/DraftsOutlined";
import EventBusyOutlinedIcon from "@mui/icons-material/EventBusyOutlined";
import { useNavigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";
import { formatRupee, formatDateDDMMYYYY } from "./counterFormat";
import StatusBadge from "./components/StatusBadge";
import CounterTableCard from "./components/CounterTableCard";
import { cardSx, outlineBtnSx, pageCanvasSx, primaryBtnSx, sectionTitleSx, SHADOW, tableBodyCellSx, tableHeadCellSx } from "./counterUi";
import { canApproveRamAgriParty } from "./counterPermissions";
import { useUserData } from "utils/roleUtils";

function WorkCard({ title, count, href, actionLabel, live, phase, Icon }) {
  const navigate = useNavigate();
  const disabled = Boolean(phase);
  return (
    <Box
      component={disabled ? "div" : "button"}
      type={disabled ? undefined : "button"}
      onClick={disabled ? undefined : () => navigate(href)}
      sx={{
        ...cardSx,
        textAlign: "left",
        width: "100%",
        height: "100%",
        p: 2.25,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.88 : 1,
        transition: "transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease",
        "&:hover": disabled
          ? {}
          : {
              transform: "translateY(-2px)",
              boxShadow: SHADOW.lift,
              borderColor: COUNTER.primary,
            },
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={2}>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: "10px",
            bgcolor: disabled ? COUNTER.surfaceHigh : COUNTER.primaryContainer,
            color: COUNTER.primary,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {Icon ? <Icon fontSize="small" /> : <PendingActionsIcon fontSize="small" />}
        </Box>
        {live && (
          <Box
            sx={{
              fontSize: 11,
              fontWeight: 700,
              px: 1,
              py: 0.35,
              borderRadius: 999,
              bgcolor: COUNTER.warnContainer,
              color: COUNTER.onWarnContainer,
              border: `1px solid ${COUNTER.line}`,
            }}
          >
            Action needed
          </Box>
        )}
        {phase && (
          <Box sx={{ fontSize: 11, fontWeight: 700, px: 1, py: 0.35, borderRadius: 999, bgcolor: COUNTER.surfaceLow, color: COUNTER.onSurfaceVariant }}>
            {phase}
          </Box>
        )}
      </Stack>
      <Typography sx={{ fontWeight: 700, fontSize: 15, mb: 1.5, lineHeight: 1.35 }}>{title}</Typography>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end">
        <Typography sx={{ fontSize: 32, fontWeight: 700, fontVariantNumeric: "tabular-nums", letterSpacing: "-1px" }}>
          {count}
        </Typography>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: disabled ? COUNTER.onSurfaceVariant : COUNTER.primary }}>
          {disabled ? "Coming soon" : actionLabel}
        </Typography>
      </Stack>
    </Box>
  );
}

export default function CounterHome() {
  const navigate = useNavigate();
  const user = useUserData();
  const canAddItem = canApproveRamAgriParty(user);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [pendingRows, setPendingRows] = useState([]);
  const [receiveTotal, setReceiveTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    (async () => {
      setLoading(true);
      try {
        const [partyRes, poRes] = await Promise.all([
          axiosInstance.get("/ram-agri-input/parties", {
            params: { status: "PENDING", limit: 5, page: 1 },
          }),
          axiosInstance.get("/ram-agri-input/purchase-orders", { params: { awaitingReceive: 1, limit: 1 } }),
        ]);
        if (!cancel && partyRes.data?.success) {
          setPendingTotal(partyRes.data.data.total || 0);
          setPendingRows(partyRes.data.data.parties || []);
        }
        if (!cancel && poRes.data?.success) setReceiveTotal(poRes.data.data.total || 0);
      } catch {
        if (!cancel) {
          setPendingTotal(0);
          setPendingRows([]);
          setReceiveTotal(0);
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
    <Box sx={pageCanvasSx}>
      <Stack spacing={3.5}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
          <Box>
            <Typography sx={sectionTitleSx}>Today&apos;s work queues</Typography>
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.5 }}>
              Onboard merchants, save purchase orders, then receive goods into batch stock.
            </Typography>
          </Box>
          <Typography sx={{ fontSize: 14, fontWeight: 700, color: COUNTER.onSurfaceVariant, fontVariantNumeric: "tabular-nums" }}>
            {today}
          </Typography>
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
            actionLabel="Review →"
            live={pendingTotal > 0}
            Icon={PendingActionsIcon}
          />
          <WorkCard title="Orders on hold" count={0} phase="Phase 4" Icon={PauseCircleOutlineIcon} />
          <WorkCard title="My saved drafts" count={0} href="/u/ram-agri-input/counter" actionLabel="Resume →" Icon={DraftsOutlinedIcon} />
          <WorkCard
            title="Waiting goods received"
            count={loading ? "…" : receiveTotal}
            href="/u/ram-agri-input/counter/purchase-orders?queue=receive"
            actionLabel="Receive →"
            live={receiveTotal > 0}
            Icon={EventBusyOutlinedIcon}
          />
        </Box>

        <Box>
          <Typography sx={{ ...sectionTitleSx, mb: 1.5 }}>Quick actions</Typography>
          <Stack direction="row" flexWrap="wrap" gap={1.25}>
            <Button variant="contained" startIcon={<PersonAddIcon />} onClick={() => navigate("/u/ram-agri-input/counter/merchants/new")} sx={primaryBtnSx}>
              New merchant
            </Button>
            <Button variant="contained" disabled sx={{ ...primaryBtnSx, bgcolor: COUNTER.surfaceHigh, color: COUNTER.onSurfaceVariant }}>
              Sell order (Ph 4)
            </Button>
            <Button variant="contained" onClick={() => navigate("/u/ram-agri-input/counter/purchase-orders/new")} sx={primaryBtnSx}>
              Purchase order
            </Button>
            <Button variant="outlined" startIcon={<Inventory2OutlinedIcon />} onClick={() => navigate("/u/ram-agri-input/counter/items")} sx={{ ...outlineBtnSx, minHeight: 44, px: 2 }}>
              Items & prices
            </Button>
            {canAddItem && (
              <Button variant="outlined" onClick={() => navigate("/u/ram-agri-input/counter/items/new")} sx={{ ...outlineBtnSx, minHeight: 44, px: 2 }}>
                New product
              </Button>
            )}
          </Stack>
        </Box>

        <CounterTableCard
          title="Merchants waiting for approval"
          action={
            <Button onClick={() => navigate("/u/ram-agri-input/counter/merchants?status=PENDING")} sx={{ fontWeight: 700, color: COUNTER.primary }}>
              View all ({pendingTotal})
            </Button>
          }
        >
          {loading ? (
            <Box sx={{ p: 4, display: "flex", justifyContent: "center" }}>
              <CircularProgress size={32} sx={{ color: COUNTER.primary }} />
            </Box>
          ) : pendingRows.length === 0 ? (
            <Box sx={{ p: 4, textAlign: "center" }}>
              <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
                No pending merchants yet.
              </Typography>
              <Button sx={{ mt: 2, ...primaryBtnSx }} onClick={() => navigate("/u/ram-agri-input/counter/merchants/new")}>
                New merchant
              </Button>
            </Box>
          ) : (
            <Table size="medium">
              <TableHead>
                <TableRow>
                  {["Code", "Merchant", "Village", "Requested limit", "Status", "Action"].map((h) => (
                    <TableCell key={h} sx={tableHeadCellSx} align={h === "Action" ? "right" : "left"}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {pendingRows.map((p) => (
                  <TableRow key={p._id} hover sx={{ "&:last-child td": { borderBottom: 0 } }}>
                    <TableCell sx={{ ...tableBodyCellSx, fontVariantNumeric: "tabular-nums" }}>{p.code}</TableCell>
                    <TableCell sx={{ ...tableBodyCellSx, fontWeight: 700 }}>{p.name}</TableCell>
                    <TableCell sx={{ ...tableBodyCellSx, color: COUNTER.onSurfaceVariant }}>{p.village || "—"}</TableCell>
                    <TableCell sx={{ ...tableBodyCellSx, fontVariantNumeric: "tabular-nums" }}>{formatRupee(p.raiCredit?.requested)}</TableCell>
                    <TableCell sx={tableBodyCellSx}>
                      <StatusBadge status={p.partyStatus} />
                    </TableCell>
                    <TableCell align="right" sx={tableBodyCellSx}>
                      <Button
                        variant="outlined"
                        onClick={() => navigate(`/u/ram-agri-input/counter/merchants/${p._id}`)}
                        sx={outlineBtnSx}
                      >
                        Review
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CounterTableCard>
      </Stack>
    </Box>
  );
}