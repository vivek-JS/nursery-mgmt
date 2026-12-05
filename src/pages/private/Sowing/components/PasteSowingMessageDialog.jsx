import React, { useState } from "react"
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
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import ContentPasteGoIcon from "@mui/icons-material/ContentPasteGo"
import { API, NetworkManager } from "network/core"

export default function PasteSowingMessageDialog({ open, onClose, onParsed }) {
  const [message, setMessage] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  const handleClose = () => {
    if (submitting) return
    setError("")
    onClose?.()
  }

  const handleParse = async () => {
    const text = String(message || "").trim()
    if (!text || submitting) return
    setSubmitting(true)
    setError("")
    try {
      const res = await NetworkManager(API.sowing.PARSE_WHATSAPP_SOWING_MESSAGE).request({
        message: text,
      })
      const data = res?.data || res || {}
      if (data?.success === false) {
        setError(data?.message || "Could not parse sowing message")
        return
      }
      setMessage("")
      onClose?.()
      onParsed?.()
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not parse sowing message")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pr: 1 }}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <ContentPasteGoIcon sx={{ color: "#0f766e" }} />
          <Typography fontWeight={800}>Record Sowing from Message</Typography>
        </Stack>
        <IconButton onClick={handleClose} disabled={submitting} aria-label="Close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Typography variant="body2" color="text.secondary">
            Paste a Marathi or English WhatsApp sowing slip (single or multi-date). It will be parsed,
            matched against open sowing requests, and opened for review &amp; approval.
          </Typography>
          <TextField
            multiline
            minRows={8}
            maxRows={16}
            fullWidth
            autoFocus
            placeholder={`दिनांक 23/11/26\n1) टरबूज- 8820 गणराज (8.5 pkt)\n\nलेडीज़- 8\nGents-03\nस्टार्ट टाइम-2:10\nस्टॉप टाइम -2:45\nआज टोटल 8820 सोईंग झाली`}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={handleClose} disabled={submitting}>
          Cancel
        </Button>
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
  )
}
