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
import ContentPasteGoIcon from "@mui/icons-material/ContentPasteGo";
import { API, NetworkManager } from "network/core";

export default function PasteLagwadMessageDialog({ open, onClose, onParsed }) {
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
      const res = await NetworkManager(API.PLANT_OUTWARD.PARSE_WHATSAPP_LAGWAD_MESSAGE).request({
        message: text,
      });
      const data = res?.data || res || {};
      if (data?.success === false) {
        setError(data?.message || "Could not parse lagwad message");
        return;
      }
      setMessage("");
      onClose?.();
      onParsed?.();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not parse lagwad message");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pr: 1 }}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <ContentPasteGoIcon sx={{ color: "#0f766e" }} />
          <Typography fontWeight={800}>Record Lagwad from Message</Typography>
        </Stack>
        <IconButton onClick={handleClose} disabled={submitting} aria-label="Close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Typography variant="body2" color="text.secondary">
            Paste a WhatsApp &quot;आजची लागवड&quot; message. It will resolve the batch &amp; sheds and open for approval.
          </Typography>
          <TextField
            multiline
            minRows={8}
            maxRows={16}
            fullWidth
            autoFocus
            placeholder={`आजची लागवड-29/11/26\nBatch Number- RB_1601\n1) पुरंदर\n  R1- 46144\n  R3- 18368\nGents-0\nLadies-28`}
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
          startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <ContentPasteGoIcon />}
          sx={{ fontWeight: 800, textTransform: "none", bgcolor: "#0f766e", "&:hover": { bgcolor: "#115e59" } }}
        >
          {submitting ? "Parsing..." : "Parse & Open Approval"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
