import React, { useState } from "react"
import { Pencil } from "lucide-react"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { useHasPaymentAccess } from "utils/roleUtils"

function canCorrect({ paymentStatus, bankVerificationStatus, modeOfPayment, isWallet, isDiscount, correctedOnce }) {
  if (correctedOnce) return false
  if (paymentStatus !== "PENDING") return false
  if (bankVerificationStatus === "BANK_VERIFIED") return false
  if (isWallet || isDiscount) return false
  const mode = String(modeOfPayment || "")
  if (mode === "Discount" || mode.toLowerCase() === "cash" || mode === "Wallet") return false
  return true
}

/**
 * One pencil. Accountant or super admin only. The API refuses a second change
 * and any payment that is already bank-checked.
 */
export function UtrCorrectionButton({
  source,
  orderMongoId,
  paymentId,
  currentUtr,
  paymentStatus,
  bankVerificationStatus,
  modeOfPayment,
  isWallet,
  isDiscount,
  correctedOnce,
  onCorrected,
}) {
  const canEdit = useHasPaymentAccess()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState("")
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  const visible =
    canEdit &&
    !done &&
    (source === "order" || source === "agriSales") &&
    orderMongoId &&
    paymentId &&
    canCorrect({
      paymentStatus,
      bankVerificationStatus,
      modeOfPayment,
      isWallet,
      isDiscount,
      correctedOnce,
    })

  const save = async () => {
    const next = value.trim()
    if (next.length < 6) {
      Toast.error("Enter the UTR or transaction id")
      return
    }
    setBusy(true)
    try {
      const res = await NetworkManager(API.BANKING.POST_CORRECT_UTR).request({
        source,
        orderMongoId: String(orderMongoId),
        paymentId: String(paymentId),
        utrNumber: next,
      })
      const data = res?.data?.data ?? {}
      Toast.success(res?.data?.message || "UTR corrected")
      setDone(true)
      setOpen(false)
      onCorrected?.(data.utrNumber || next)
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Could not correct the UTR")
    } finally {
      setBusy(false)
    }
  }

  if (!visible) {
    return correctedOnce || done ? (
      <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">Edited</span>
    ) : null
  }

  return (
    <>
      <button
        type="button"
        title="Correct this UTR once. The previous value is kept."
        className="inline-flex items-center justify-center rounded border border-amber-700/40 p-1 text-amber-900 hover:bg-amber-50"
        onClick={(event) => {
          event.stopPropagation()
          setValue(currentUtr || "")
          setOpen(true)
        }}
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !busy && setOpen(false)}>
          <div
            className="w-full max-w-sm rounded-md border border-border bg-background p-4 shadow-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-sm font-semibold">Correct UTR</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              One change, and only while this payment is still pending and not bank-checked. The previous UTR is stored.
            </p>
            {currentUtr ? (
              <p className="mt-2 text-xs">
                Current: <span className="font-mono">{currentUtr}</span>
              </p>
            ) : null}
            <input
              className="mt-3 w-full rounded border border-border px-2 py-1.5 text-sm"
              value={value}
              maxLength={40}
              autoFocus
              onChange={(event) => setValue(event.target.value)}
              placeholder="New UTR or transaction id"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" className="text-xs px-2 py-1" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="text-xs font-semibold px-2 py-1 rounded border border-amber-700 text-amber-950 disabled:opacity-50"
                disabled={busy}
                onClick={save}
              >
                {busy ? "Saving…" : "Save correction"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
