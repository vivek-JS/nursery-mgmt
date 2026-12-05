import React, { useState } from "react"
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { useIsSuperAdmin } from "utils/roleUtils"

const fmt = (n) => Math.max(0, Math.floor(Number(n) || 0)).toLocaleString("en-IN")

/** Super admin. Moves some of this batch's mortality hold-back into excess. */
export default function SowBatchMortalityButton({
  slotId,
  batchId,
  mortality,
  released,
  irrelevant,
  onDone,
}) {
  const isSuperAdmin = useIsSuperAdmin()
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [qty, setQty] = useState("")
  const held = Math.max(0, Math.floor(Number(mortality) || 0))
  if (!isSuperAdmin || !slotId || !batchId || irrelevant || released || held <= 0) return null

  const close = () => {
    if (busy) return
    setOpen(false)
  }

  const openDialog = (event) => {
    event?.stopPropagation?.()
    setQty(String(held))
    setOpen(true)
  }

  const submit = async () => {
    const plants = Math.floor(Number(String(qty).replace(/,/g, "").trim()))
    if (!Number.isFinite(plants) || plants <= 0) {
      Toast.error("Enter how many plants to move")
      return
    }
    if (plants > held) {
      Toast.error(`You can move up to ${fmt(held)}`)
      return
    }
    setBusy(true)
    try {
      const instance = NetworkManager(API.sowing.RELEASE_SOW_BATCH_MORTALITY)
      const res = await instance.request({ slotId, batchId, plants })
      if (res?.data?.success === false) throw new Error(res?.data?.message || "Could not save")
      const moved = Math.floor(Number(res?.data?.mortalityReleased) || plants)
      Toast.success(`Moved ${fmt(moved)} into excess`)
      setOpen(false)
      onDone?.()
    } catch (e) {
      Toast.error(e?.response?.data?.message || e?.message || "Could not save")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Tooltip title={`Transfer mortality into excess · up to ${fmt(held)}`}>
        <span>
          <IconButton
            size="small"
            disabled={busy}
            onClick={openDialog}
            aria-label="Move mortality to excess"
            sx={{ p: 0.35, color: "#15803d" }}
          >
            <AddIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </span>
      </Tooltip>
      <Dialog open={open} onClose={close} maxWidth="xs" fullWidth onClick={(e) => e.stopPropagation()}>
        <DialogTitle sx={{ fontWeight: 800, pb: 0.5 }}>Move mortality into excess</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Those plants will be counted as excess. Up to {fmt(held)} can move. The rest stays mortality.
          </Typography>
          <TextField
            autoFocus
            fullWidth
            size="small"
            type="number"
            label="How many should move"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            inputProps={{ min: 1, max: held, step: 1 }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                submit()
              }
            }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={close} disabled={busy} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={submit} disabled={busy} sx={{ bgcolor: "#15803d" }}>
            Transfer
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
