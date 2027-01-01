import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import moment from "moment"
import { NetworkManager, API } from "network/core"
import { isApiErrorResponse } from "network/core/responseParser"
import { Toast } from "helpers/toasts/toastHelper"
import BulkPaymentEntryDialog from "components/Modals/BulkPaymentEntryDialog"

const PAGE_SIZE = 50

const fmtAmount = (n) => (n == null || n === "" ? "—" : Number(n).toLocaleString("en-IN"))

const iciciTxnParts = (entry) => {
  const raw = String(entry?.rawResponse?.TXNDATE ?? entry?.rawResponse?.txnDate ?? "").trim()
  const m = raw.match(/^(\d{1,2}-\d{1,2}-\d{4})(?:\s+(\d{1,2}:\d{2}(?::\d{2})?))?/)
  if (m) return { date: m[1], time: m[2] || "" }
  if (entry?.txnDate) {
    const mo = moment(entry.txnDate).utcOffset(330)
    return { date: mo.format("DD-MM-YYYY"), time: mo.format("HH:mm") }
  }
  return { date: "—", time: "" }
}

const ymdIst = (value) => {
  if (!value) return moment().utcOffset(330).format("YYYY-MM-DD")
  return moment(value).utcOffset(330).format("YYYY-MM-DD")
}

const fmtDay = (value) => {
  if (!value) return "—"
  return moment(value).utcOffset(330).format("D MMM")
}

const fmtTime = (entry) => {
  const { time } = iciciTxnParts(entry)
  return time ? time.slice(0, 5) : ""
}

const fmtWhen = (entry) => {
  const day = fmtDay(entry?.txnDate)
  const time = fmtTime(entry)
  return time ? `${day} · ${time}` : day
}

const lineRef = (row) => row?.utr || row?.referenceNumber || row?.transactionId || row?.chequeNumber || "—"

const groupByDay = (rows) => {
  const groups = []
  for (const row of rows) {
    const key = ymdIst(row.txnDate)
    const last = groups[groups.length - 1]
    if (!last || last.key !== key) {
      groups.push({ key, label: fmtDay(row.txnDate), rows: [row] })
    } else {
      last.rows.push(row)
    }
  }
  return groups
}

export function BankReconciliationLive({ selectedOrg = "ram-biotech", canEnterReceipt = false }) {
  const [view, setView] = useState("credits")
  const [unverifiedOnly, setUnverifiedOnly] = useState(true)
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [openCount, setOpenCount] = useState(0)
  const [suspenseCount, setSuspenseCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [fetching, setFetching] = useState(false)
  const [autoVerifying, setAutoVerifying] = useState(false)
  const [lastSyncAt, setLastSyncAt] = useState(null)
  const [clearingId, setClearingId] = useState(null)
  const [remarkById, setRemarkById] = useState({})
  const [busyClearId, setBusyClearId] = useState(null)
  const [receiptLine, setReceiptLine] = useState(null)
  const [suspenseLine, setSuspenseLine] = useState(null)
  const [suspenseRemark, setSuspenseRemark] = useState("")
  const [busySuspense, setBusySuspense] = useState(false)
  const [suspenseOpen, setSuspenseOpen] = useState(false)
  const [suspenseRows, setSuspenseRows] = useState([])
  const [suspenseLoading, setSuspenseLoading] = useState(false)

  const apiError = (e, fallback) => e?.response?.data?.message || e?.message || e?.error || fallback

  const assertOk = (res, fallback) => {
    if (isApiErrorResponse(res) || res?.success === false) {
      throw new Error(apiError(res, fallback))
    }
    return res
  }

  const rowsRef = useRef([])
  rowsRef.current = rows

  const loadRows = useCallback(
    async ({ append = false } = {}) => {
      setLoading(!append)
      try {
        const skip = append ? rowsRef.current.length : 0
        const res = assertOk(
          await NetworkManager(API.BANKING.GET_OPEN_STATEMENT).request(
            {},
            { view, unverifiedOnly, limit: PAGE_SIZE, skip },
            { silent: true }
          ),
          "Failed to load statement"
        )
        const body = res?.data ?? {}
        const page = Array.isArray(body.data) ? body.data : []
        setRows((prev) => (append ? [...prev, ...page] : page))
        setTotal(Number(body.total ?? 0))
        setHasMore(Boolean(body.hasMore))
        setOpenCount(view === "all" ? Number(body.leftoverAll ?? 0) : Number(body.leftoverCredits ?? 0))
        setSuspenseCount(Number(body.suspenseCount ?? 0))
        if (body.lastSyncAt) setLastSyncAt(body.lastSyncAt)
      } catch (e) {
        Toast.error(apiError(e, "Failed to load statement"))
        if (!append) {
          setRows([])
          setTotal(0)
          setHasMore(false)
        }
      } finally {
        setLoading(false)
      }
    },
    [view, unverifiedOnly]
  )

  const loadSuspense = useCallback(async () => {
    setSuspenseLoading(true)
    try {
      const res = assertOk(
        await NetworkManager(API.BANKING.GET_OPEN_STATEMENT).request(
          {},
          { view: "suspense", unverifiedOnly: true, limit: 200, skip: 0 },
          { silent: true }
        ),
        "Failed to load suspense"
      )
      const body = res?.data ?? {}
      setSuspenseRows(Array.isArray(body.data) ? body.data : [])
      setSuspenseCount(Number(body.suspenseCount ?? 0))
    } catch (e) {
      Toast.error(apiError(e, "Failed to load suspense"))
      setSuspenseRows([])
    } finally {
      setSuspenseLoading(false)
    }
  }, [])

  const fetchToday = useCallback(async () => {
    setFetching(true)
    try {
      const res = assertOk(
        await NetworkManager(API.BANKING.POST_FETCH_TODAY_STATEMENT).request({}, undefined, { silent: true }),
        "Could not fetch today's statement"
      )
      const body = res?.data ?? {}
      Toast.success(body.message || "Today's statement fetched")
      await loadRows()
    } catch (e) {
      Toast.error(apiError(e, "Could not fetch today's statement"))
    } finally {
      setFetching(false)
    }
  }, [loadRows])

  const autoVerify = useCallback(async () => {
    setAutoVerifying(true)
    try {
      const res = assertOk(
        await NetworkManager(API.BANKING.POST_AUTO_VERIFY_STATEMENT).request({}, undefined, { silent: true }),
        "Could not auto verify"
      )
      const body = res?.data ?? {}
      Toast.success(body.message || "Auto verify finished")
      await loadRows()
    } catch (e) {
      Toast.error(apiError(e, "Could not auto verify"))
    } finally {
      setAutoVerifying(false)
    }
  }, [loadRows])

  useEffect(() => {
    void loadRows()
  }, [loadRows])

  useEffect(() => {
    void fetchToday()
  }, [])

  const receiptPrefill = useMemo(() => {
    if (!receiptLine) return null
    return {
      amount: Math.abs(Number(receiptLine.amount) || 0),
      date: ymdIst(receiptLine.txnDate),
      ref: lineRef(receiptLine) === "—" ? "" : lineRef(receiptLine),
    }
  }, [receiptLine])
  const [heldPrefill, setHeldPrefill] = useState(null)
  useEffect(() => {
    if (receiptPrefill) setHeldPrefill(receiptPrefill)
  }, [receiptPrefill])

  const groups = useMemo(() => groupByDay(rows), [rows])

  const handleClear = async (row) => {
    const remark = String(remarkById[row._id] || "").trim()
    if (!remark) {
      Toast.error("Remark is required to clear this entry")
      return
    }
    setBusyClearId(row._id)
    try {
      assertOk(
        await NetworkManager(API.BANKING.POST_CLEAR_STATEMENT_LINE).request(
          { remark },
          { pathParams: [String(row._id)] },
          { silent: true }
        ),
        "Could not clear this entry"
      )
      Toast.success("Entry cleared")
      setClearingId(null)
      setRemarkById((prev) => {
        const next = { ...prev }
        delete next[row._id]
        return next
      })
      await loadRows()
      if (suspenseOpen) await loadSuspense()
    } catch (e) {
      Toast.error(apiError(e, "Could not clear this entry"))
    } finally {
      setBusyClearId(null)
    }
  }

  const handleSuspense = async () => {
    if (!suspenseLine) return
    const remark = String(suspenseRemark || "").trim()
    if (!remark) {
      Toast.error("Remark is required to mark suspense")
      return
    }
    setBusySuspense(true)
    try {
      assertOk(
        await NetworkManager(API.BANKING.POST_SUSPENSE_STATEMENT_LINE).request(
          { remark },
          { pathParams: [String(suspenseLine._id)] },
          { silent: true }
        ),
        "Could not mark suspense"
      )
      Toast.success("Entry parked in suspense")
      setSuspenseLine(null)
      setSuspenseRemark("")
      await loadRows()
      if (suspenseOpen) await loadSuspense()
    } catch (e) {
      Toast.error(apiError(e, "Could not mark suspense"))
    } finally {
      setBusySuspense(false)
    }
  }

  const handleReceiptSaved = async (saved) => {
    if (!receiptLine) return
    try {
      assertOk(
        await NetworkManager(API.BANKING.POST_CLAIM_STATEMENT_LINE).request(
          {
            paymentId: saved?._id,
            utr: (receiptPrefill || heldPrefill)?.ref,
            amount: (receiptPrefill || heldPrefill)?.amount,
          },
          { pathParams: [String(receiptLine._id)] },
          { silent: true }
        ),
        "Receipt saved, but the bank line could not be marked matched"
      )
    } catch (e) {
      Toast.error(apiError(e, "Receipt saved, but the bank line could not be marked matched"))
    } finally {
      setReceiptLine(null)
      await loadRows()
      if (suspenseOpen) await loadSuspense()
    }
  }

  const openSuspenseQueue = async () => {
    setSuspenseOpen(true)
    await loadSuspense()
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-emerald-900/10 bg-white shadow-[0_18px_40px_-28px_rgba(6,78,59,0.45)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900/10 bg-[linear-gradient(120deg,#f3fbf6_0%,#ffffff_48%,#fff8ee_100%)] px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rounded-full bg-emerald-800 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-900 disabled:opacity-50"
            onClick={fetchToday}
            disabled={fetching || autoVerifying}
          >
            {fetching ? "…" : "Fetch today"}
          </button>
          <button
            type="button"
            className="rounded-full border border-emerald-800/20 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50"
            onClick={autoVerify}
            disabled={autoVerifying || fetching}
          >
            {autoVerifying ? "…" : "Auto verify"}
          </button>
          <button
            type="button"
            className="rounded-full border border-amber-700/20 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
            onClick={openSuspenseQueue}
          >
            Suspense {suspenseCount}
          </button>
          <span className="text-[11px] text-slate-500">
            {lastSyncAt ? `Last sync ${moment(lastSyncAt).utcOffset(330).format("D MMM HH:mm")}` : "Not synced yet"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5">
            {[
              { id: "credits", label: "Credits" },
              { id: "all", label: "All entries" },
              { id: "suspense", label: "Suspense" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setView(opt.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  view === opt.id ? "bg-emerald-800 text-white shadow-sm" : "text-slate-500"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer select-none items-center gap-1.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              className="rounded border-slate-300"
              checked={unverifiedOnly}
              onChange={(e) => setUnverifiedOnly(e.target.checked)}
            />
            Only unverified
          </label>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{openCount} open</span>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <p className="px-4 py-10 text-sm text-slate-500">Loading…</p>
      ) : (
        <div className="max-h-[min(68vh,720px)] overflow-auto">
          <table className="w-full min-w-[920px] table-fixed border-separate border-spacing-0 text-sm">
            <thead className="sticky top-0 z-[2]">
              <tr className="bg-slate-50/95 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 backdrop-blur">
                <th className="w-[8.5rem] px-4 py-3">When</th>
                <th className="px-3 py-3">Narration</th>
                <th className="w-[9.5rem] px-3 py-3">Ref</th>
                <th className="w-[7.5rem] px-3 py-3 text-right">Amount</th>
                <th className="w-[11rem] px-3 py-3">Remark</th>
                <th className="w-[13.5rem] px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    {view === "suspense"
                      ? "No suspense entries"
                      : unverifiedOnly
                        ? view === "credits"
                          ? "No open credit entries"
                          : "No unverified statement entries"
                        : view === "credits"
                          ? "No credit entries"
                          : "No statement entries"}
                  </td>
                </tr>
              ) : (
                groups.map((group) => (
                  <React.Fragment key={group.key}>
                    <tr>
                      <td colSpan={6} className="border-y border-emerald-900/5 bg-emerald-50/70 px-4 py-2">
                        <span className="inline-flex items-center gap-2">
                          <span className="text-sm font-bold text-emerald-950">{group.label}</span>
                          <span className="text-[11px] font-medium text-emerald-800/70">
                            {group.rows.length} {group.rows.length === 1 ? "entry" : "entries"}
                          </span>
                        </span>
                      </td>
                    </tr>
                    {group.rows.map((row) => {
                      const credit = Number(row.amount) > 0
                      const verified = Boolean(row.verified)
                      const suspense = Boolean(row.suspense)
                      const narration = row.narration || "—"
                      return (
                        <tr
                          key={String(row._id)}
                          className={
                            verified
                              ? "bg-emerald-50/30 text-slate-500"
                              : suspense
                                ? "bg-amber-50/70"
                                : "hover:bg-slate-50"
                          }
                        >
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold tabular-nums text-slate-600">
                            {fmtWhen(row)}
                          </td>
                          <td className="px-3 py-3">
                            <div className="group relative">
                              <div className="truncate text-[13px] text-slate-800 group-hover:whitespace-normal group-hover:break-words">
                                {narration}
                              </div>
                            </div>
                          </td>
                          <td className="truncate px-3 py-3 font-mono text-[11px] text-slate-600" title={lineRef(row)}>
                            {lineRef(row)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                                credit ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"
                              }`}
                            >
                              {credit ? "+" : "−"}₹{fmtAmount(Math.abs(Number(row.amount) || 0))}
                            </span>
                          </td>
                          <td className="max-w-[12rem] px-3 py-3 text-xs text-slate-500">
                            {verified ? row.clearRemark || "Verified" : suspense ? row.clearRemark || "Suspense" : "—"}
                          </td>
                          <td className="px-4 py-3">
                            {verified ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                Verified
                              </span>
                            ) : clearingId === row._id ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  className="w-36 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                                  placeholder="Remark"
                                  value={remarkById[row._id] || ""}
                                  onChange={(e) => setRemarkById((prev) => ({ ...prev, [row._id]: e.target.value }))}
                                />
                                <button
                                  type="button"
                                  className="rounded-full bg-teal-700 px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                                  disabled={busyClearId === row._id}
                                  onClick={() => handleClear(row)}
                                >
                                  {busyClearId === row._id ? "…" : "Save"}
                                </button>
                                <button type="button" className="text-[11px] text-slate-500" onClick={() => setClearingId(null)}>
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {credit && canEnterReceipt ? (
                                  <button
                                    type="button"
                                    className="rounded-full bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-900"
                                    onClick={() => setReceiptLine(row)}
                                  >
                                    Enter receipt
                                  </button>
                                ) : null}
                                {!suspense ? (
                                  <button
                                    type="button"
                                    className="rounded-full border border-amber-700/30 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                                    onClick={() => {
                                      setSuspenseLine(row)
                                      setSuspenseRemark("")
                                    }}
                                  >
                                    Suspense
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                    In suspense
                                  </span>
                                )}
                                <button
                                  type="button"
                                  className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                                  onClick={() => setClearingId(row._id)}
                                >
                                  Clear
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
          {hasMore ? (
            <div className="flex justify-center py-3">
              <button type="button" className="text-[11px] font-semibold text-slate-500 underline" onClick={() => loadRows({ append: true })}>
                Load more
              </button>
            </div>
          ) : rows.length > 0 ? (
            <p className="py-3 text-center text-[11px] text-slate-500">
              {rows.length.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}
            </p>
          ) : null}
        </div>
      )}

      {suspenseLine ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/40 p-4" onClick={() => setSuspenseLine(null)}>
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-amber-50 px-5 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-800">Suspense</p>
              <p className="mt-1 text-lg font-bold text-slate-900">Park this bank entry</p>
              <p className="mt-1 text-sm text-slate-600">
                {fmtWhen(suspenseLine)} · {lineRef(suspenseLine)} · ₹{fmtAmount(Math.abs(Number(suspenseLine.amount) || 0))}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="mb-3 text-sm text-slate-600">{suspenseLine.narration || "No narration"}</p>
              <label className="block text-xs font-semibold text-slate-600">
                Why is this in suspense?
                <input
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  value={suspenseRemark}
                  onChange={(e) => setSuspenseRemark(e.target.value)}
                  placeholder="Remark"
                  autoFocus
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <button type="button" className="rounded-full px-3 py-1.5 text-sm text-slate-500" onClick={() => setSuspenseLine(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="rounded-full bg-amber-700 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                disabled={busySuspense}
                onClick={handleSuspense}
              >
                {busySuspense ? "…" : "Mark suspense"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {suspenseOpen ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4" onClick={() => setSuspenseOpen(false)}>
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-800">Suspense</p>
                <p className="text-lg font-bold text-slate-900">{suspenseCount} parked {suspenseCount === 1 ? "entry" : "entries"}</p>
                <p className="text-sm text-slate-500">Enter a receipt to take a line out of suspense.</p>
              </div>
              <button type="button" className="text-sm text-slate-500" onClick={() => setSuspenseOpen(false)}>
                Close
              </button>
            </div>
            <div className="overflow-auto px-5 py-3">
              {suspenseLoading ? (
                <p className="py-8 text-center text-sm text-slate-500">Loading…</p>
              ) : suspenseRows.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">Nothing in suspense.</p>
              ) : (
                suspenseRows.map((row) => (
                  <div key={String(row._id)} className="mb-2 rounded-xl border border-amber-100 bg-amber-50/50 px-3 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-500">{fmtWhen(row)}</p>
                        <p className="truncate text-sm font-semibold text-slate-900">{row.narration || "—"}</p>
                        <p className="font-mono text-[11px] text-slate-500">{lineRef(row)}</p>
                        <p className="mt-1 text-xs text-amber-900">{row.clearRemark || "Suspense"}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold text-emerald-900">₹{fmtAmount(Math.abs(Number(row.amount) || 0))}</p>
                        {canEnterReceipt && Number(row.amount) > 0 ? (
                          <button
                            type="button"
                            className="mt-2 rounded-full bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white"
                            onClick={() => setReceiptLine(row)}
                          >
                            Enter receipt
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      <BulkPaymentEntryDialog
        open={Boolean(receiptLine)}
        onClose={() => setReceiptLine(null)}
        mode={selectedOrg === "ram-agri" ? "agri" : "plant"}
        prefill={receiptPrefill || heldPrefill}
        requireReceiptPhoto={false}
        onSuccess={handleReceiptSaved}
      />
    </div>
  )
}
