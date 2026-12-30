import React, { useCallback, useEffect } from "react";
import {
  Alert,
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
import {
  formatFocusDayMarathiTitle,
  markFocusDaySessionComplete,
} from "./pendingVehicleCompleteQueue";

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
  chainStarted = false,
  onStartChain,
}) {
  const canMinimize = isSuperAdmin || isOfficeAdmin;
  const officeLocked = isOfficeAdmin && !isSuperAdmin && pendingCount > 0 && !minimized;
  const showIntroSlide = pendingCount > 0 && !chainStarted;
  const titleMarathi = formatFocusDayMarathiTitle(focusDay);
  const doneCount = Math.max(0, totalCount - pendingCount);
  const showProgress = chainStarted && totalCount > 0 && pendingCount > 0;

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

  if (minimized && canMinimize && open) {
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
      sx={{ zIndex: chainStarted && hideDuringComplete ? 190000 : 200500 }}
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
              {titleMarathi}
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
              सर्व गाड्या पूर्ण होईपर्यंत बंद करता येणार नाही.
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
                  {doneCount + 1} / {totalCount} — पूर्ण करण्याचा फॉर्म उघडला आहे
                </Typography>
              ) : showIntroSlide ? (
                <Typography variant="body2" fontWeight={600} color="text.secondary" sx={{ px: 1 }}>
                  पुढे जा दाबल्यावर एकेक गाडीचा पूर्ण फॉर्म उघडेल.
                </Typography>
              ) : null}
            </>
          )}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ justifyContent: "center", pb: 2, gap: 1, flexWrap: "wrap" }}>
        {showIntroSlide ? (
          <Button
            variant="contained"
            color="success"
            size="large"
            onClick={() => onStartChain?.()}
            sx={{ fontWeight: 900, px: 4 }}
          >
            पुढे जा
          </Button>
        ) : null}
        {!officeLocked && !showIntroSlide ? (
          <Button onClick={tryClose} color="inherit">
            बंद करा
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}