import React from "react"
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material"

/** How far the existing sowing sits from the new delivery date. Negative offset is late. */
export function ownSowDelayText(offsetDays) {
  const n = Math.round(Number(offsetDays) || 0)
  const days = Math.abs(n)
  if (n < 0) return { en: `${days} days delayed`, mr: `${days} दिवस उशिरा` }
  if (n > 0) return { en: `ready ${days} days before this date`, mr: `या तारखेच्या ${days} दिवस आधी तयार` }
  return { en: "ready on this date", mr: "या तारखेला तयार" }
}

/**
 * Date change while a new sowing can still be grown.
 * Keep the sowing already on the order, or free it and sow again.
 */
export default function OwnSowingDateChoice({ open, offsetDays = 0, onKeep, onRelease, onClose }) {
  const delay = ownSowDelayText(offsetDays)
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 900, pb: 0.5 }}>
        This date can still take a new sowing
        <Typography component="div" fontWeight={800} fontSize="0.9rem" color="text.secondary">
          या तारखेला नवीन पेरणी होऊ शकते
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Typography fontWeight={800} sx={{ mb: 1.5 }}>
          The sowing already on this order is {delay.en}.
          <br />
          या order ची पेरणी {delay.mr}.
        </Typography>
        <Stack spacing={1}>
          <Button variant="contained" color="success" onClick={onKeep} sx={{ fontWeight: 900, textTransform: "none" }}>
            मागचीच sowing वापरा — {delay.mr}
          </Button>
          <Button variant="outlined" color="warning" onClick={onRelease} sx={{ fontWeight: 900, textTransform: "none" }}>
            नवीन sowing करा आणि मागची sowing मोकलून द्या
          </Button>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ textTransform: "none" }}>
          Cancel
        </Button>
      </DialogActions>
    </Dialog>
  )
}
