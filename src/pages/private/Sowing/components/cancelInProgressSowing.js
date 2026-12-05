import { useCallback, useState } from "react"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"

function inProgressRequests(card) {
  const rows = [...(card?.activeRequests || []), card?.activeRequest, card?.pendingRequest]
  const seen = new Set()
  const out = []
  for (const row of rows) {
    if (!row?._id) continue
    const id = String(row._id)
    if (seen.has(id)) continue
    const status = row.status || ""
    const open =
      status === "issued" ||
      status === "processing" ||
      Boolean(row.sowingInProgress)
    if (!open || row.sowingCompleted) continue
    seen.add(id)
    out.push({ id, requestNumber: row.requestNumber || id })
  }
  return out
}

/** Cancel every issued request on an in-progress card and reverse stock + slot effects. */
export function useCancelInProgressSowing(reload) {
  const [cancellingKey, setCancellingKey] = useState("")

  const cancelCard = useCallback(
    async (card) => {
      const requests = inProgressRequests(card)
      if (!requests.length) {
        Toast.error("No in-progress request to cancel")
        return
      }
      const numbers = requests.map((row) => row.requestNumber).join(", ")
      const plant = [card?.plantName, card?.subtypeName].filter(Boolean).join(" · ")
      const ok = window.confirm(
        `Cancel ${numbers}${plant ? ` (${plant})` : ""}?\n\nIssued packets go back to stock and the sowing-in-progress entry is removed.`
      )
      if (!ok) return
      const key = `${card?.plantId || ""}-${card?.subtypeId || ""}`
      setCancellingKey(key)
      try {
        for (const row of requests) {
          const instance = NetworkManager(API.sowing.CANCEL_SOWING_AND_REVERT)
          const res = await instance.request(
            { reason: "Cancelled from sowing in progress — reverse stock and slot" },
            [row.id]
          )
          const msg = res?.message || res?.data?.message || ""
          const success = res?.success || res?.data?.success
          if (!success) throw new Error(msg || `Could not cancel ${row.requestNumber}`)
        }
        Toast.success(
          requests.length > 1
            ? `${numbers} cancelled. Stock returned.`
            : `${numbers} cancelled. Stock returned.`
        )
        await reload(true)
      } catch (err) {
        Toast.error(err?.message || "Cancel failed")
        await reload(true)
      } finally {
        setCancellingKey("")
      }
    },
    [reload]
  )

  return { cancellingKey, cancelCard }
}
