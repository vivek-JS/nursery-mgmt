import React from "react"
import moment from "moment"

const inr = (n) => (n == null || n === "" ? "—" : `₹${Number(n).toLocaleString("en-IN")}`)

/**
 * Shown when Check bank finds open statement lines but not one exact UTR.
 * The accountant picks the line. That pick is what gets saved.
 */
export function BankCheckConfirmModal({ payment, message, candidates, busyId, onClose, onConfirm }) {
  if (!payment) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-background border border-border rounded-md shadow-lg w-full max-w-2xl max-h-[80vh] flex flex-col">
        <div className="px-4 py-3 border-b border-border">
          <h2 className="text-sm font-semibold">Which bank line is this payment?</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Order {payment.orderId} · {inr(payment.paidAmount)} · {payment.modeOfPayment || "—"}
          </p>
          {message && <p className="text-xs mt-2">{message}</p>}
        </div>
        <div className="overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Amount</th>
                <th>UTR / Txn</th>
                <th>Narration</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(candidates || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-muted-foreground py-6">
                    No open bank line shares this reference or amount.
                  </td>
                </tr>
              ) : (
                candidates.map((line) => (
                  <tr key={line.statementLineId}>
                    <td>{line.txnDate ? moment(line.txnDate).format("DD-MM-YYYY") : "—"}</td>
                    <td className="tabular">
                      {inr(line.amount)}
                      {!line.amountMatches && (
                        <div className="text-[11px] text-amber-800">Amount differs</div>
                      )}
                    </td>
                    <td>{line.utr || line.transactionId || "—"}</td>
                    <td className="max-w-[16rem] truncate" title={line.narration}>
                      {line.narration || "—"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="text-[11px] font-semibold px-2 py-1 rounded-sm border border-teal-600/40 text-teal-800 hover:bg-teal-500/10 disabled:opacity-50"
                        disabled={busyId === line.statementLineId}
                        onClick={() => onConfirm(line)}
                      >
                        {busyId === line.statementLineId ? "…" : "Use this line"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-border flex justify-end">
          <button type="button" className="btn-secondary text-xs" onClick={onClose} disabled={Boolean(busyId)}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
