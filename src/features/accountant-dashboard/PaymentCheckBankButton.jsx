import React, { useState } from "react"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { BankCheckConfirmModal } from "./BankCheckConfirmModal"

function hasBankRef(payment) {
  return Boolean(
    String(payment?.utrNumber || "").trim() ||
      String(payment?.transactionId || "").trim() ||
      String(payment?.chequeNumber || "").trim()
  )
}

export function canCheckPaymentWithBank(payment) {
  if (!payment?._id) return false
  if (payment.isWalletPayment || payment.isDiscount) return false
  if (String(payment.modeOfPayment || "") === "Discount") return false
  if (String(payment.modeOfPayment || "").toLowerCase() === "cash") return false
  return hasBankRef(payment)
}

const apiError = (err, fallback) =>
  err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback

/**
 * Match one saved payment against stored statement lines.
 * An exact UTR and amount verifies it. Anything else asks which open line to use.
 */
export function PaymentCheckBankButton({ source, orderMongoId, orderId, payment, onVerified }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [ask, setAsk] = useState(null)
  const [confirmBusyId, setConfirmBusyId] = useState(null)

  const visible =
    !done &&
    (source === "order" || source === "agriSales") &&
    orderMongoId &&
    canCheckPaymentWithBank(payment)

  const paymentId = payment?._id ? String(payment._id) : ""

  const markVerified = (message) => {
    Toast.success(message || "Payment verified by bank")
    setAsk(null)
    setDone(true)
    onVerified?.(paymentId)
  }

  const handleCheck = async (event) => {
    event?.stopPropagation?.()
    if (!visible || busy) return
    setBusy(true)
    try {
      const res = await NetworkManager(API.BANKING.POST_VERIFY_PAYMENT).request({
        source,
        orderMongoId: String(orderMongoId),
        paymentId,
      })
      const data = res?.data?.data ?? {}
      if (data.result === "NEEDS_CONFIRMATION") {
        setAsk({ message: data.message, candidates: data.candidates || [] })
        return
      }
      if (data.result === "VERIFIED") {
        markVerified(data.message)
        return
      }
      Toast.info(data.message || "Not on the bank statement")
    } catch (err) {
      Toast.error(apiError(err, "Bank check failed"))
    } finally {
      setBusy(false)
    }
  }

  const handleConfirm = async (line) => {
    setConfirmBusyId(line.statementLineId)
    try {
      const res = await NetworkManager(API.BANKING.POST_CONFIRM_PAYMENT).request({
        source,
        orderMongoId: String(orderMongoId),
        paymentId,
        statementLineId: line.statementLineId,
      })
      const data = res?.data?.data ?? {}
      if (data.result !== "VERIFIED") {
        Toast.error(data.message || "Could not match that line")
        return
      }
      markVerified(data.message || "Matched the selected bank line")
    } catch (err) {
      Toast.error(apiError(err, "Could not match that line"))
    } finally {
      setConfirmBusyId(null)
    }
  }

  if (!visible) return null

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={handleCheck}
        title="Check this payment against the bank statement"
        className="text-[11px] font-semibold px-2 py-1 rounded-sm border border-indigo-600 text-indigo-800 hover:bg-indigo-50 disabled:opacity-50"
      >
        {busy ? "Checking…" : "Check bank"}
      </button>
      {ask ? (
        <BankCheckConfirmModal
          payment={{
            orderId,
            paidAmount: payment.paidAmount,
            modeOfPayment: payment.modeOfPayment,
          }}
          message={ask.message}
          candidates={ask.candidates}
          busyId={confirmBusyId}
          onClose={() => {
            if (!confirmBusyId) setAsk(null)
          }}
          onConfirm={handleConfirm}
        />
      ) : null}
    </>
  )
}
