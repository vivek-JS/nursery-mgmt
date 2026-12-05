import React, { useState } from "react"
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import SowBatchDestroyDialog from "./SowBatchDestroyDialog"
import { fmtDay, fmtNum } from "./sowingEntryMeta"
import { useIsOfficeAdmin, useIsSuperAdmin } from "utils/roleUtils"

const btn = {
  minWidth: 0,
  px: 0.7,
  py: 0,
  fontSize: 10.5,
  fontWeight: 800,
  lineHeight: 1.6,
  textTransform: "none",
  borderRadius: 99,
}

export default function LeftoverSowingActions({ row, remaining, old, onDone }) {
  const canChange = useIsSuperAdmin() || useIsOfficeAdmin()
  const [mode, setMode] = useState("")
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [qty, setQty] = useState("")
  const [destroyBatch, setDestroyBatch] = useState(null)
  const [moveOpen, setMoveOpen] = useState(false)
  const [moveChoice, setMoveChoice] = useState("mix")
  const [moveTarget, setMoveTarget] = useState("")
  const [movePreview, setMovePreview] = useState(null)
  const [moveQty, setMoveQty] = useState("")
  const [moveLoading, setMoveLoading] = useState(false)
  const [moveSaving, setMoveSaving] = useState(false)

  const cap = Math.max(0, Math.floor(Number(preview?.remaining ?? remaining) || 0))
  const value = Math.floor(Number(qty) || 0)
  const invalid = value < 1 || value > cap
  const next = preview?.next || null

  const close = () => {
    if (saving) return
    setMode("")
    setPreview(null)
  }

  const open = async (nextMode) => {
    setMode(nextMode)
    setPreview(null)
    setLoading(true)
    try {
      const res = await NetworkManager(API.sowing.GET_SOWING_LEFTOVER).request({}, {
        pathParams: [String(row._id)],
      })
      if (res?.data?.success === false) throw new Error(res?.data?.message || "Could not load")
      const data = res?.data || {}
      setPreview(data)
      setQty(String(Math.max(0, Math.floor(Number(data.remaining) || 0))))
      if (nextMode === "destroy") {
        const batch = data.batch
        if (batch?.slotId && batch?.batchId && Number(batch.plantsLeft) > 0) {
          setDestroyBatch({
            slotId: batch.slotId,
            batchId: batch.batchId,
            plantsLeft: batch.plantsLeft,
            plantsSowed: batch.plantsSowed,
            destroyedPlants: batch.destroyedPlants,
            requestNumber: batch.requestNumber || row.requestNumber,
            sowingDate: batch.sowingDate || row.sowingDate,
            shedName: batch.shedName || "",
          })
          setMode("")
        } else {
          setMode("destroy-missing")
        }
      }
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Could not load")
      setMode("")
    } finally {
      setLoading(false)
    }
  }

  const save = async () => {
    if (invalid) return
    if (mode === "transfer" && !next) return
    setSaving(true)
    try {
      const route =
        mode === "transfer" ? API.sowing.TRANSFER_SOWING_REMAINING : API.sowing.MARK_SOWING_SELLABLE
      const res = await NetworkManager(route).request({ plants: value }, { pathParams: [String(row._id)] })
      if (res?.data?.success === false) throw new Error(res?.data?.message || "Could not save")
      Toast.success(res?.data?.message || "Saved")
      setMode("")
      setPreview(null)
      onDone?.()
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Could not save")
    } finally {
      setSaving(false)
    }
  }

  const moveCap = Math.max(0, Math.floor(Number(movePreview?.remaining ?? remaining) || 0))
  const moveValue = Math.floor(Number(moveQty) || 0)
  const moveInvalid = moveChoice !== "keep" && (moveValue < 1 || moveValue > moveCap)
  const later = Array.isArray(movePreview?.later) ? movePreview.later : []

  const closeMove = () => {
    if (moveSaving) return
    setMoveOpen(false)
  }

  const openMove = async () => {
    setMoveOpen(true)
    setMoveChoice("mix")
    setMoveTarget("")
    setMovePreview(null)
    setMoveLoading(true)
    try {
      const res = await NetworkManager(API.sowing.GET_SOWING_LEFTOVER).request({}, {
        pathParams: [String(row._id)],
      })
      if (res?.data?.success === false) throw new Error(res?.data?.message || "Could not load")
      const data = res?.data || {}
      setMovePreview(data)
      setMoveQty(String(Math.max(0, Math.floor(Number(data.remaining) || 0))))
      const first = Array.isArray(data.later) ? data.later[0] : null
      setMoveTarget(first?._id ? String(first._id) : "")
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Could not load")
      setMoveOpen(false)
    } finally {
      setMoveLoading(false)
    }
  }

  const saveMove = async () => {
    if (moveChoice === "keep") {
      setMoveOpen(false)
      return
    }
    if (moveInvalid) return
    if (moveChoice === "later" && !moveTarget) return
    setMoveSaving(true)
    try {
      const route =
        moveChoice === "mix" ? API.sowing.MIX_SOWING_REMAINDER : API.sowing.TRANSFER_SOWING_REMAINING
      const body =
        moveChoice === "mix" ? { plants: moveValue } : { plants: moveValue, targetEntryId: moveTarget }
      const res = await NetworkManager(route).request(body, { pathParams: [String(row._id)] })
      if (res?.data?.success === false) throw new Error(res?.data?.message || "Could not save")
      Toast.success(res?.data?.message || "Saved")
      setMoveOpen(false)
      onDone?.()
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Could not save")
    } finally {
      setMoveSaving(false)
    }
  }

  if (remaining == null) return "—"

  const moved = row.latestTransfer?.direction === "out" ? row.latestTransfer : null

  return (
    <>
      <Stack alignItems="flex-end" spacing={0.35} onClick={(event) => event.stopPropagation()}>
        <span>{fmtNum(remaining)}</span>
        {moved?.otherRequestNumber ? (
          <Typography variant="caption" sx={{ color: "#64748b", fontWeight: 700, lineHeight: 1.2 }}>
            {fmtNum(moved.plants)} to {moved.otherRequestNumber}
          </Typography>
        ) : null}
        {canChange && remaining > 0 && !old ? (
          <Stack direction="row" spacing={0.4} flexWrap="wrap" justifyContent="flex-end">
            <Button size="small" color="error" variant="outlined" sx={btn} onClick={() => open("destroy")}>
              Destroy
            </Button>
            <Button size="small" variant="outlined" sx={{ ...btn, color: "#0f766e", borderColor: "#99f6e4" }} onClick={openMove}>
              Move leftover
            </Button>
            <Button size="small" variant="outlined" sx={{ ...btn, color: "#3730a3", borderColor: "#c7d2fe" }} onClick={() => open("transfer")}>
              Transfer
            </Button>
            <Button size="small" color="warning" variant="outlined" sx={btn} onClick={() => open("sellable")}>
              Sellable
            </Button>
          </Stack>
        ) : null}
      </Stack>

      <SowBatchDestroyDialog
        batch={destroyBatch}
        open={Boolean(destroyBatch)}
        onClose={() => setDestroyBatch(null)}
        onDone={() => {
          setDestroyBatch(null)
          onDone?.()
        }}
      />

      <Dialog open={moveOpen} onClose={closeMove} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Move leftover</DialogTitle>
        <DialogContent>
          {moveLoading ? (
            <Typography variant="body2" color="text.secondary">
              Loading…
            </Typography>
          ) : (
            <Stack spacing={1.25}>
              <Typography variant="body2" color="text.secondary">
                {fmtNum(moveCap)} plants are still here
                {row.requestNumber ? ` on ${row.requestNumber}` : ""}.
              </Typography>
              <TextField
                autoFocus
                fullWidth
                size="small"
                type="number"
                label="How many plants?"
                value={moveQty}
                onChange={(event) => setMoveQty(event.target.value)}
                error={moveQty !== "" && moveInvalid}
                helperText={moveQty !== "" && moveValue > moveCap ? `Max ${fmtNum(moveCap)}` : " "}
                inputProps={{ min: 1, max: moveCap }}
                disabled={moveChoice === "keep"}
              />
              <RadioGroup value={moveChoice} onChange={(event) => setMoveChoice(event.target.value)}>
                <FormControlLabel value="mix" control={<Radio size="small" />} label="Mix sowing" />
                <FormControlLabel value="keep" control={<Radio size="small" />} label="Keep here" />
                <FormControlLabel value="later" control={<Radio size="small" />} label="Move to a later sowing" />
              </RadioGroup>
              {moveChoice === "later" ? (
                later.length ? (
                  <RadioGroup value={moveTarget} onChange={(event) => setMoveTarget(event.target.value)}>
                    {later.map((item) => (
                      <FormControlLabel
                        key={item._id}
                        value={String(item._id)}
                        control={<Radio size="small" />}
                        label={`${item.requestNumber || "Sowing"} · ready ${fmtDay(item.plantReadyDate)}`}
                      />
                    ))}
                  </RadioGroup>
                ) : (
                  <Alert severity="warning">No later sowing of this variety.</Alert>
                )
              ) : null}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={closeMove} disabled={moveSaving} sx={{ color: "#64748b" }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={
              moveSaving ||
              moveLoading ||
              moveInvalid ||
              (moveChoice === "later" && !moveTarget)
            }
            onClick={saveMove}
            sx={{ bgcolor: "#0f766e", boxShadow: "none" }}
          >
            {moveSaving ? "Saving…" : moveChoice === "keep" ? "Keep here" : "Move"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(mode)} onClose={close} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>
          {mode === "transfer" ? "Transfer to the next sowing" : mode === "sellable" ? "Mark sellable" : "Destroy plants"}
        </DialogTitle>
        <DialogContent>
          {loading ? (
            <Typography variant="body2" color="text.secondary">
              Loading…
            </Typography>
          ) : mode === "destroy-missing" ? (
            <Alert severity="info">
              {preview?.batch
                ? "No plants left to destroy on this slot."
                : "This sowing is not on a slot, so these plants cannot be destroyed here."}
            </Alert>
          ) : mode === "transfer" ? (
            <Stack spacing={1.25}>
              <Typography variant="body2" color="text.secondary">
                {fmtNum(cap)} plants are still here
                {row.requestNumber ? ` on ${row.requestNumber}` : ""}.
              </Typography>
              {next ? (
                <Alert severity="info" icon={false} sx={{ py: 0.75 }}>
                  <Typography fontWeight={800}>
                    {next.plantName || row.plantName} · {next.subtypeName || row.subtypeName}
                  </Typography>
                  <Typography variant="body2">
                    {next.requestNumber || "Next sowing"} · ready {fmtDay(next.plantReadyDate)} · excess{" "}
                    {fmtNum(next.excessPlants)}
                  </Typography>
                </Alert>
              ) : (
                <Alert severity="warning">No later sowing of this variety. Nothing will be saved.</Alert>
              )}
              <TextField
                autoFocus
                fullWidth
                size="small"
                type="number"
                label="Plants to transfer"
                value={qty}
                onChange={(event) => setQty(event.target.value)}
                error={qty !== "" && invalid}
                helperText={qty !== "" && value > cap ? `Max ${fmtNum(cap)}` : "They become sellable excess. An order can cover them. No extra mortality."}
                inputProps={{ min: 1, max: cap }}
              />
            </Stack>
          ) : (
            <Stack spacing={1.25}>
              <Typography variant="body2" color="text.secondary">
                {fmtNum(cap)} plants stay on this sowing. Mortality does not change. The excess an order can cover goes up.
              </Typography>
              <TextField
                autoFocus
                fullWidth
                size="small"
                type="number"
                label="Plants to mark sellable"
                value={qty}
                onChange={(event) => setQty(event.target.value)}
                error={qty !== "" && invalid}
                helperText={qty !== "" && value > cap ? `Max ${fmtNum(cap)}` : " "}
                inputProps={{ min: 1, max: cap }}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={close} disabled={saving} sx={{ color: "#64748b" }}>
            Cancel
          </Button>
          {mode === "transfer" || mode === "sellable" ? (
            <Button
              variant="contained"
              disabled={saving || loading || invalid || (mode === "transfer" && !next)}
              onClick={save}
              sx={{ bgcolor: mode === "sellable" ? "#c2410c" : "#3730a3", boxShadow: "none" }}
            >
              {saving ? "Saving…" : mode === "transfer" ? "Transfer" : "Mark sellable"}
            </Button>
          ) : null}
        </DialogActions>
      </Dialog>
    </>
  )
}
