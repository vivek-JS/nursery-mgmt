import React, { useState } from "react"
import { Chip, IconButton, Tooltip } from "@mui/material"
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline"
import RestoreFromTrashIcon from "@mui/icons-material/RestoreFromTrash"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { useIsSuperAdmin } from "utils/roleUtils"

export function IrrelevantChip({ irrelevant }) {
  if (!irrelevant) return null
  return (
    <Chip
      size="small"
      label="Old"
      sx={{ height: 18, fontWeight: 800, fontSize: 10, bgcolor: "#fee2e2", color: "#991b1b" }}
    />
  )
}

/** Super admin only. Trash on the new sowing list marks that document old. */
export function SowingEntryOldButton({ entryId, isIrrelevant, onDone }) {
  const isSuperAdmin = useIsSuperAdmin()
  const [busy, setBusy] = useState(false)
  if (!isSuperAdmin || !entryId) return null

  const next = !isIrrelevant
  const submit = async (event) => {
    event?.stopPropagation?.()
    setBusy(true)
    try {
      const instance = NetworkManager(API.sowing.SET_SOWING_ENTRY_IRRELEVANT)
      const res = await instance.request({ isIrrelevant: next }, { pathParams: [String(entryId)] })
      if (res?.data?.success === false) throw new Error(res?.data?.message || "Could not save")
      Toast.success(next ? "Marked old" : "Restored entry")
      onDone?.(next)
    } catch (e) {
      Toast.error(e?.response?.data?.message || e?.message || "Could not save")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Tooltip title={next ? "Delete / mark old" : "Restore entry"}>
      <span>
        <IconButton
          size="small"
          color="error"
          disabled={busy}
          onClick={submit}
          aria-label={next ? "Mark old" : "Restore entry"}
          sx={{ p: 0.25 }}
        >
          {next ? (
            <DeleteOutlineIcon sx={{ fontSize: 18 }} />
          ) : (
            <RestoreFromTrashIcon sx={{ fontSize: 18 }} />
          )}
        </IconButton>
      </span>
    </Tooltip>
  )
}

/** Super admin only. Trash marks a sowing entry old so its excess is not counted. */
export default function SowBatchIrrelevantButton({ slotId, batchId, isIrrelevant, onDone }) {
  const isSuperAdmin = useIsSuperAdmin()
  const [busy, setBusy] = useState(false)
  if (!isSuperAdmin || !slotId || !batchId) return null

  const next = !isIrrelevant
  const submit = async (event) => {
    event?.stopPropagation?.()
    setBusy(true)
    try {
      const instance = NetworkManager(API.sowing.SET_SOW_BATCH_IRRELEVANT)
      const res = await instance.request({ slotId, batchId, isIrrelevant: next })
      if (res?.data?.success === false) throw new Error(res?.data?.message || "Could not save")
      Toast.success(next ? "Marked old" : "Restored entry")
      onDone?.(next)
    } catch (e) {
      Toast.error(e?.response?.data?.message || e?.message || "Could not save")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Tooltip title={next ? "Delete / mark old" : "Restore entry"}>
      <span>
        <IconButton
          size="small"
          color="error"
          disabled={busy}
          onClick={submit}
          aria-label={next ? "Mark old" : "Restore entry"}
          sx={{ p: 0.25 }}
        >
          {next ? (
            <DeleteOutlineIcon sx={{ fontSize: 18 }} />
          ) : (
            <RestoreFromTrashIcon sx={{ fontSize: 18 }} />
          )}
        </IconButton>
      </span>
    </Tooltip>
  )
}
