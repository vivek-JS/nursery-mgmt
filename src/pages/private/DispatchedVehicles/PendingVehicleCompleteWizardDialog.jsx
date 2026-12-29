import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from "@mui/material";
import RemoveIcon from "@mui/icons-material/Remove";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import WhatsAppPendingMinimizedChip from "components/WhatsAppPendingMinimizedChip";
import { summarizeDispatchRow } from "./dispatchVehiclesUtils";
import { markFocusDaySessionComplete } from "./pendingVehicleCompleteQueue";

function formatFocusDayLabel(focusDay) {
  if (!focusDay) return "—";
  const d = new Date(`${focusDay}T12:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return focusDay;
  return d.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}

function VehicleSummaryCard({ dispatch, highlight }) {
  const row = useMemo(() => summarizeDispatchRow(dispatch), [dispatch]);
  return (
    <Box
      sx={{
        p: 2,
        borderRadius: 2,
        border: "1px solid",
        borderColor: highlight ? "#16a34a" : "#e2e8f0",
        bgcolor: highlight ? "#f0fdf4" : "#f8fafc",
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
        <div>
          <Typography variant="subtitle1" fontWeight={800}>
            Transport #{row.transportId}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {row.dispatchDateLabel}
            {row.dispatchTimeLabel ? ` · ${row.dispatchTimeLabel}` : ""}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {row.vehicleLabel} · {row.driverName}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {row.orderCount} order{row.orderCount === 1 ? "" : "s"} · {row.plantTotal.toLocaleString()}{" "}
            plants
          </Typography>
        </div>
        <Chip size="small" label={row.status} sx={{ fontWeight: 700 }} />
      </Stack>
    </Box>
  );
}

export default function PendingVehicleCompleteWizardDialog({
  open,
  onClose,
  focusDay,
  queue = [],
  loading = false,
  error = "",
  includePending = false,
  onIncludePendingChange,
  onRefresh,
  onCompleteVehicle,
  isSuperAdmin = false,
  isOfficeAdmin = false,
}) {
  const [tab, setTab] = useState("step");
  const [stepIndex, setStepIndex] = useState(0);
  const [minimized, setMinimized] = useState(false);

  const pendingCount = queue.length;
  const canMinimize = isSuperAdmin;
  const officeLocked = isOfficeAdmin && !isSuperAdmin && pendingCount > 0;

  const focusLabel = useMemo(() => formatFocusDayLabel(focusDay), [focusDay]);
  const activeDispatch = queue[stepIndex] || queue[0] || null;

  useEffect(() => {
    if (!open) {
      setMinimized(false);
      setStepIndex(0);
      setTab("step");
    }
  }, [open, focusDay]);

  useEffect(() => {
    if (stepIndex >= queue.length && queue.length > 0) {
      setStepIndex(Math.max(0, queue.length - 1));
    }
  }, [queue.length, stepIndex]);

  useEffect(() => {
    if (open && pendingCount === 0 && focusDay) {
      markFocusDaySessionComplete(focusDay);
    }
  }, [open, pendingCount, focusDay]);

  const handleDialogClose = useCallback(
    (_, reason) => {
      if (officeLocked) return;
      if (reason === "backdropClick" || reason === "escapeKeyDown") return;
      onClose?.();
    },
    [officeLocked, onClose]
  );

  const tryClose = useCallback(() => {
    if (officeLocked) return;
    onClose?.();
  }, [officeLocked, onClose]);

  if (!open) return null;

  if (minimized && canMinimize) {
    return (
      <WhatsAppPendingMinimizedChip
        label={`बाकी गाड्या Complete · ${pendingCount || "✓"}`}
        top={56}
        onRestore={() => setMinimized(false)}
      />
    );
  }

  return (
    <Dialog
      open={open}
      onClose={handleDialogClose}
      disableEscapeKeyDown={officeLocked}
      maxWidth="md"
      fullWidth
      sx={{ zIndex: 190000 }}
    >
      <DialogTitle sx={{ bgcolor: "#ecfdf5", borderBottom: "1px solid #a7f3d0", py: 1.5 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <LocalShippingIcon sx={{ color: "#16a34a" }} />
            <Typography variant="h6" fontWeight={800} color="#065f46">
              {focusLabel} tarikh chi gadi — Complete
            </Typography>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            {pendingCount > 0 ? (
              <Chip
                size="small"
                color="warning"
                label={`${pendingCount} बाकी`}
                sx={{ fontWeight: 700 }}
              />
            ) : (
              <Chip size="small" color="success" label="सर्व पूर्ण" sx={{ fontWeight: 700 }} />
            )}
            {canMinimize ? (
              <Tooltip title="Minimize">
                <IconButton
                  size="small"
                  aria-label="Minimize pending vehicles"
                  onClick={() => setMinimized(true)}
                  sx={{ color: "#065f46" }}
                >
                  <RemoveIcon />
                </IconButton>
              </Tooltip>
            ) : null}
          </Stack>
        </Stack>
      </DialogTitle>

      <DialogContent sx={{ pt: 2 }}>
        <Stack spacing={2}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          {officeLocked ? (
            <Alert severity="info">
              Office Admin: या तारखेच्या सर्व गाड्या Complete करेपर्यंत हा विंडो बंद करता येणार नाही.
            </Alert>
          ) : null}

          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={includePending}
                onChange={(e) => onIncludePendingChange?.(e.target.checked)}
              />
            }
            label="Loading (PENDING) गाड्या देखील दाखवा"
          />

          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress size={32} />
            </Box>
          ) : pendingCount === 0 ? (
            <Alert severity="success">या तारखेच्या सर्व गाड्या पूर्ण.</Alert>
          ) : (
            <>
              <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth">
                <Tab value="step" label="एक-एक (Step)" />
                <Tab value="all" label={`सर्व यादी (${pendingCount})`} />
              </Tabs>

              {tab === "step" && activeDispatch ? (
                <Stack spacing={2}>
                  <Typography variant="body2" color="text.secondary" fontWeight={600}>
                    {stepIndex + 1} / {pendingCount}
                  </Typography>
                  <VehicleSummaryCard dispatch={activeDispatch} highlight />
                </Stack>
              ) : null}

              {tab === "all" ? (
                <Stack spacing={1.5} sx={{ maxHeight: 360, overflowY: "auto" }}>
                  {queue.map((dispatch, idx) => (
                    <Box key={String(dispatch._id)}>
                      <VehicleSummaryCard dispatch={dispatch} highlight={idx === stepIndex} />
                      <Button
                        size="small"
                        variant="outlined"
                        sx={{ mt: 0.5 }}
                        onClick={() => {
                          setStepIndex(idx);
                          setTab("step");
                        }}
                      >
                        येथून सुरू करा
                      </Button>
                    </Box>
                  ))}
                </Stack>
              ) : null}
            </>
          )}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2, flexWrap: "wrap", gap: 1 }}>
        <Button onClick={() => void onRefresh?.()} disabled={loading}>
          Refresh
        </Button>
        {pendingCount > 0 && activeDispatch ? (
          <Button
            variant="contained"
            color="success"
            onClick={() => onCompleteVehicle?.(activeDispatch)}
            sx={{ fontWeight: 800 }}
          >
            Complete this vehicle
          </Button>
        ) : null}
        {pendingCount > 0 && tab === "step" && stepIndex < pendingCount - 1 ? (
          <Button onClick={() => setStepIndex((i) => Math.min(pendingCount - 1, i + 1))}>
            Skip to next
          </Button>
        ) : null}
        {!officeLocked ? (
          <Button onClick={tryClose} color="inherit">
            Close
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}