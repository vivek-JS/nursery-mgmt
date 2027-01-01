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
  return time ? time.slice(0, 5) : "—"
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
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [fetching, setFetching] = useState(false)
  const [autoVerifying, setAutoVerifying] = useState(false)
  const [lastSyncAt, setLastSyncAt] = useState(null)
  const [clearingId, setClearingId] = useState(null)
  const [remarkById, setRemarkById] = useState({})
  const [busyClearId, setBusyClearId] = useState(null)
  const [receiptLine, setReceiptLine] = useState(null)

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
    } catch (e) {
      Toast.error(apiError(e, "Could not clear this entry"))
    } finally {
      setBusyClearId(null)
    }
  }

  const handleReceiptSaved = async (saved) => {
    if (!receiptLine) return
    try {
      assertOk(
        await NetworkManager(API.BANKING.POST_CLAIM_STATEMENT_LINE).request(
          {
            paymentId: saved?._id,
            utr: receiptPrefill?.ref,
            amount: receiptPrefill?.amount,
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
    }
  }

  return (
    <div className="erp-card overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-emerald-50/80 via-background to-amber-50/50">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primary text-xs" onClick={fetchToday} disabled={fetching || autoVerifying}>
            {fetching ? "…" : "Fetch today"}
          </button>
          <button
            type="button"
            className="text-xs font-semibold px-3 py-1.5 rounded-md border border-emerald-700/30 text-emerald-900 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50"
            onClick={autoVerify}
            disabled={autoVerifying || fetching}
          >
            {autoVerifying ? "…" : "Auto verify"}
          </button>
          <span className="text-[11px] text-muted-foreground">
            {lastSyncAt ? `Last sync ${moment(lastSyncAt).utcOffset(330).format("D MMM HH:mm")}` : "Not synced yet"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border overflow-hidden">
            {[
              { id: "credits", label: "Credits" },
              { id: "all", label: "All entries" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setView(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold ${
                  view === opt.id ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-border"
              checked={unverifiedOnly}
              onChange={(e) => setUnverifiedOnly(e.target.checked)}
            />
            Only unverified
          </label>
          <span className="text-[11px] text-muted-foreground">{openCount} open</span>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <p className="text-sm text-muted-foreground px-4 py-8">Loading…</p>
      ) : (
        <div className="overflow-auto max-h-[min(68vh,720px)]">
          <table className="data-table table-fixed min-w-[860px]">
            <thead className="sticky top-0 bg-card z-[2] shadow-sm">
              <tr>
                <th className="w-[4.5rem]">Time</th>
                <th>Narration</th>
                <th className="w-[9.5rem]">Ref</th>
                <th className="w-[7.5rem] text-right">Amount</th>
                <th className="w-[11rem]">Remark</th>
                <th className="w-[11rem]">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-muted-foreground py-10">
                    {unverifiedOnly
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
                      <td
                        colSpan={6}
                        className="!py-2 !px-4 bg-muted/70 border-y border-border text-[11px] font-bold tracking-wide text-foreground"
                      >
                        <span className="inline-flex items-center gap-2">
                          <span className="text-sm">{group.label}</span>
                          <span className="font-medium text-muted-foreground">
                            {group.rows.length} {group.rows.length === 1 ? "entry" : "entries"}
                          </span>
                        </span>
                      </td>
                    </tr>
                    {group.rows.map((row) => {
                      const credit = Number(row.amount) > 0
                      const verified = Boolean(row.verified)
                      const narration = row.narration || "—"
                      return (
                        <tr
                          key={String(row._id)}
                          className={verified ? "bg-emerald-50/40 text-muted-foreground" : "hover:bg-muted/30"}
                        >
                          <td className="whitespace-nowrap tabular text-xs text-muted-foreground">{fmtTime(row)}</td>
                          <td>
                            <div className="group relative">
                              <div className="truncate group-hover:whitespace-normal group-hover:overflow-visible group-hover:break-words">
                                {narration}
                              </div>
                            </div>
                          </td>
                          <td className="font-mono text-[11px] truncate" title={lineRef(row)}>{lineRef(row)}</td>
                          <td
                            className={`tabular text-right font-semibold whitespace-nowrap ${
                              credit ? "text-emerald-800" : "text-rose-800"
                            }`}
                          >
                            {credit ? "+" : "−"}₹{fmtAmount(Math.abs(Number(row.amount) || 0))}
                          </td>
                          <td className="max-w-[12rem] text-xs text-muted-foreground">
                            {verified ? row.clearRemark || "Verified" : "—"}
                          </td>
                          <td>
                            {verified ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                Verified
                              </span>
                            ) : clearingId === row._id ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  className="erp-input text-xs w-40"
                                  placeholder="Remark"
                                  value={remarkById[row._id] || ""}
                                  onChange={(e) =>
                                    setRemarkById((prev) => ({ ...prev, [row._id]: e.target.value }))
                                  }
                                />
                                <button
                                  type="button"
                                  className="text-[11px] font-semibold px-2 py-1 rounded-sm border border-teal-600/40 text-teal-800 disabled:opacity-50"
                                  disabled={busyClearId === row._id}
                                  onClick={() => handleClear(row)}
                                >
                                  {busyClearId === row._id ? "…" : "Save"}
                                </button>
                                <button
                                  type="button"
                                  className="text-[11px] text-muted-foreground"
                                  onClick={() => setClearingId(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {credit && canEnterReceipt ? (
                                  <button
                                    type="button"
                                    className="text-[11px] font-semibold px-2 py-1 rounded-sm border border-emerald-700/40 text-emerald-900 hover:bg-emerald-50"
                                    onClick={() => setReceiptLine(row)}
                                  >
                                    Enter receipt
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="text-[11px] font-semibold px-2 py-1 rounded-sm border border-border text-muted-foreground hover:bg-muted/50"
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
              <button
                type="button"
                className="text-[11px] font-semibold text-muted-foreground underline"
                onClick={() => loadRows({ append: true })}
              >
                Load more
              </button>
            </div>
          ) : rows.length > 0 ? (
            <p className="py-3 text-center text-[11px] text-muted-foreground">
              {rows.length.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}
            </p>
          ) : null}
        </div>
      )}

      <BulkPaymentEntryDialog
        open={Boolean(receiptLine)}
        onClose={() => setReceiptLine(null)}
        mode={selectedOrg === "ram-agri" ? "agri" : "plant"}
        prefill={receiptPrefill}
        requireReceiptPhoto={false}
        onSuccess={handleReceiptSaved}
      />
    </div>
  )
}
