import React, { useCallback, useEffect } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import RemoveIcon from "@mui/icons-material/Remove";
import WhatsAppPendingMinimizedChip from "components/WhatsAppPendingMinimizedChip";
import { markFocusDaySessionComplete } from "./pendingVehicleCompleteQueue";

export function formatFocusDayLabel(focusDay) {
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

export default function PendingVehicleCompleteWizardDialog({
  open,
  onClose,
  focusDay,
  pendingCount = 0,
  totalCount = 0,
  loading = false,
  error = "",
  isSuperAdmin = false,
  isOfficeAdmin = false,
  minimized = false,
  onMinimizedChange,
  hideDuringComplete = false,
}) {
  const canMinimize = isSuperAdmin;
  const officeLocked = isOfficeAdmin && !isSuperAdmin && pendingCount > 0;
  const focusLabel = formatFocusDayLabel(focusDay);
  const doneCount = Math.max(0, totalCount - pendingCount);
  const showProgress = totalCount > 0 && pendingCount > 0;

  useEffect(() => {
    if (open && pendingCount === 0 && totalCount > 0 && focusDay) {
      markFocusDaySessionComplete(focusDay);
    }
  }, [open, pendingCount, totalCount, focusDay]);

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
        label={`बाकी गाड्या · ${pendingCount || "✓"}`}
        top={56}
        onRestore={() => onMinimizedChange?.(false)}
      />
    );
  }

  if (hideDuringComplete) return null;

  return (
    <Dialog
      open={open}
      onClose={handleDialogClose}
      disableEscapeKeyDown={officeLocked}
      maxWidth="xs"
      fullWidth
      sx={{ zIndex: 190000 }}
    >
      <DialogContent sx={{ pt: 3, pb: 2, textAlign: "center" }}>
        <Stack spacing={2} alignItems="center">
          <Stack direction="row" alignItems="center" justifyContent="center" width="100%" spacing={0.5}>
            <Typography
              component="h2"
              sx={{
                flex: 1,
                fontWeight: 900,
                fontSize: "1.15rem",
                color: "#065f46",
                lineHeight: 1.3,
              }}
            >
              <Box component="span" sx={{ fontWeight: 900 }}>
                {focusLabel}
              </Box>{" "}
              tarikh chi gadi — Complete
            </Typography>
            {canMinimize ? (
              <Tooltip title="Minimize">
                <IconButton
                  size="small"
                  aria-label="Minimize"
                  onClick={() => onMinimizedChange?.(true)}
                  sx={{ color: "#065f46" }}
                >
                  <RemoveIcon />
                </IconButton>
              </Tooltip>
            ) : null}
          </Stack>

          {error ? (
            <Alert severity="error" sx={{ width: "100%", textAlign: "left" }}>
              {error}
            </Alert>
          ) : null}
          {officeLocked ? (
            <Alert severity="info" sx={{ width: "100%", textAlign: "left" }}>
              सर्व गाड्या Complete होईपर्यंत बंद करता येणार नाही.
            </Alert>
          ) : null}

          {loading ? (
            <CircularProgress size={36} sx={{ my: 2 }} />
          ) : pendingCount === 0 ? (
            <Typography variant="h5" fontWeight={800} color="success.main">
              {totalCount > 0 ? "सर्व पूर्ण ✓" : "या तारखेला बाकी गाडी नाही"}
            </Typography>
          ) : (
            <>
              <Typography variant="h2" fontWeight={900} color="#b45309" lineHeight={1}>
                {pendingCount}
              </Typography>
              <Typography variant="subtitle1" fontWeight={700} color="text.secondary">
                बाकी गाड्या
              </Typography>
              {showProgress ? (
                <Typography variant="body2" fontWeight={600} color="text.secondary">
                  {doneCount + 1} / {totalCount} — Complete form उघडले आहे
                </Typography>
              ) : null}
            </>
          )}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ justifyContent: "center", pb: 2 }}>
        {!officeLocked ? (
          <Button onClick={tryClose} color="inherit">
            Close
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}