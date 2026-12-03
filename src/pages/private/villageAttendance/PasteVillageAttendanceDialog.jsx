import React, { useState } from "react";
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import GroupsIcon from "@mui/icons-material/Groups";
import { API, NetworkManager } from "network/core";

export default function PasteVillageAttendanceDialog({ open, onClose, onParsed }) {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleClose = () => {
    if (submitting) return;
    setError("");
    onClose?.();
  };

  const handleParse = async () => {
    const text = String(message || "").trim();
    if (!text || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await NetworkManager(API.PLANT_OUTWARD.PARSE_VILLAGE_ATTENDANCE_MESSAGE).request({
        message: text,
      });
      if (res?.data?.success === false) {
        setError(res?.data?.message || "Could not parse attendance message");
        return;
      }
      setMessage("");
      onClose?.();
      onParsed?.();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not parse attendance message");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pr: 1 }}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <GroupsIcon sx={{ color: "#2563eb" }} />
          <Typography fontWeight={800}>Record Village Attendance from Message</Typography>
        </Stack>
        <IconButton onClick={handleClose} disabled={submitting} aria-label="Close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <TextField
            multiline
            minRows={8}
            maxRows={16}
            fullWidth
            autoFocus
            placeholder={`नशिराबाद -04\nसुनसगाव - 17\nभुसावळ – 02\n\nएकूण – 46 लेडीस\nमुले=3`}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={handleClose} disabled={submitting}>Cancel</Button>
        <Button
          variant="contained"
          onClick={handleParse}
          disabled={!message.trim() || submitting}
          startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <GroupsIcon />}
          sx={{ fontWeight: 800, textTransform: "none" }}
        >
          {submitting ? "Parsing..." : "Parse & Open Approval"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
