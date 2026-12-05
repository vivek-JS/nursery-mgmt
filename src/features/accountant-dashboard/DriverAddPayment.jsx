import React, { useEffect, useState } from "react"
import CompactPaymentRow from "components/payments/CompactPaymentRow"
import { defaultPaymentDraft, paymentTxnOrUtrTrimmed } from "components/payments/paymentFormDefaults"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import {
  extractUpiFromReceiptImageUrl,
  mergeUpiOcrIntoPaymentState,
  buildRemarkWithReceiptPayee,
} from "utils/upiReceiptOcr"

const DRIVER_MODES = ["Cash", "UPI", "Cheque", "NEFT/RTGS"]

function mapMode(mode) {
  if (mode === "UPI") return "UPI"
  if (mode === "Cheque") return "CHEQUE"
  if (mode === "NEFT/RTGS") return "NEFT"
  return "CASH"
}

async function uploadReceiptFiles(files) {
  const uploaded = (
    await Promise.all(
      files.map(async (file) => {
        if (!file.type.startsWith("image/")) throw new Error("Please select image files only")
        if (file.size > 8 * 1024 * 1024) throw new Error("Max 8MB per image")
        const formData = new FormData()
        formData.append("media_key", file)
        formData.append("media_type", "IMAGE")
        formData.append("content_type", "multipart/form-data")
        const response = await NetworkManager(API.MEDIA.UPLOAD).request(formData)
        return response?.data?.data?.media_url || response?.data?.media_url
      })
    )
  ).filter(Boolean)
  if (!uploaded.length) throw new Error("Upload did not return a URL")
  return uploaded
}

/** Order-style add payment; amount is locked to remaining due. */
export function DriverAddPayment({ row, saving, onSubmit }) {
  const due = Number(row?.due) || 0
  const lockedAmount = String(due)
  const [draft, setDraft] = useState(() => ({ ...defaultPaymentDraft(), paidAmount: lockedAmount }))
  const [receiptBusy, setReceiptBusy] = useState(false)
  const [ocrBusy, setOcrBusy] = useState(false)

  useEffect(() => {
    setDraft({ ...defaultPaymentDraft(), paidAmount: lockedAmount })
  }, [row?.id, row?._id, lockedAmount])

  const patch = (next) => {
    setDraft((prev) => ({ ...prev, ...next, paidAmount: lockedAmount }))
  }

  const applyOcr = async (url, prev, overwrite = false) => {
    setOcrBusy(true)
    try {
      const ocr = await extractUpiFromReceiptImageUrl(url)
      if (ocr?.success && ocr?.data) {
        const merged = mergeUpiOcrIntoPaymentState(prev, ocr.data, { fillAmount: false, overwrite })
        Toast.success("Receipt scanned — verify payee, date, UTR")
        return { ...merged, paidAmount: lockedAmount }
      }
      Toast.error("Could not read receipt — enter details manually")
    } catch (err) {
      Toast.error(err?.message || "Could not read receipt")
    } finally {
      setOcrBusy(false)
    }
    return null
  }

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ""
    if (!files.length) return
    setReceiptBusy(true)
    try {
      const urls = await uploadReceiptFiles(files)
      Toast.success("Receipt uploaded")
      const nextPhotos = [...(draft.receiptPhoto || []), ...urls]
      patch({ receiptPhoto: nextPhotos })
      const merged = await applyOcr(urls[0], { ...draft, receiptPhoto: nextPhotos, paidAmount: lockedAmount })
      if (merged) patch(merged)
    } catch (err) {
      Toast.error(err?.message || "Failed to upload receipt")
    } finally {
      setReceiptBusy(false)
    }
  }

  const handleRescan = async () => {
    const url = draft.receiptPhoto?.[0]
    if (!url) return
    const merged = await applyOcr(url, draft, true)
    if (merged) patch(merged)
  }

  const handleSave = () => {
    if (!draft.modeOfPayment) {
      Toast.error("Select payment mode")
      return
    }
    if (draft.modeOfPayment === "UPI" && !paymentTxnOrUtrTrimmed(draft)) {
      Toast.error("UTR required for UPI")
      return
    }
    onSubmit({
      amount: due,
      receiptNumber: draft.chequeNumber || "",
      utrNumber: paymentTxnOrUtrTrimmed(draft),
      chequeNumber: draft.chequeNumber,
      bankName: draft.bankName,
      receiptPayeeName: draft.receiptPayeeName,
      receiptPhoto: draft.receiptPhoto || [],
      paidAt: draft.paymentDate ? `${draft.paymentDate}T12:00:00+05:30` : undefined,
      mode: mapMode(draft.modeOfPayment),
      note: buildRemarkWithReceiptPayee(draft.remark, draft.receiptPayeeName),
    })
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Add payment</h4>
        <span className="text-[11px] text-muted-foreground">Amount locked to due {`₹${due.toLocaleString("en-IN")}`}</span>
      </div>
      <CompactPaymentRow
        draft={draft}
        index={0}
        canRemove={false}
        showWallet={false}
        walletAvailable={0}
        balanceDue={due}
        amountLocked
        allowedModes={DRIVER_MODES}
        receiptBusy={receiptBusy}
        ocrBusy={ocrBusy}
        onChange={patch}
        onUploadReceipt={handleUpload}
        onRescanOcr={handleRescan}
      />
      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving || receiptBusy || ocrBusy || (draft.modeOfPayment === "UPI" && !paymentTxnOrUtrTrimmed(draft))}
          onClick={handleSave}
          className="btn-primary text-xs disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save payment"}
        </button>
      </div>
    </div>
  )
}
