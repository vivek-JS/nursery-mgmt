import React from "react"
import { Button } from "@mui/material"
import WhatsAppIcon from "@mui/icons-material/WhatsApp"
import OpenInFullIcon from "@mui/icons-material/OpenInFull"

/** Corner restore control shown while a WhatsApp approval dialog is minimized. */
export default function WhatsAppPendingMinimizedChip({ label, top = 16, onRestore }) {
  return (
    <Button
      variant="contained"
      disableElevation
      startIcon={<WhatsAppIcon />}
      endIcon={<OpenInFullIcon />}
      onClick={onRestore}
      aria-label={`Restore ${label}`}
      sx={{
        position: "fixed",
        top,
        right: 16,
        zIndex: 200000,
        fontWeight: 800,
        textTransform: "none",
        bgcolor: "#16a34a",
        boxShadow: 4,
        "&:hover": { bgcolor: "#15803d" },
      }}
    >
      {label}
    </Button>
  )
}
