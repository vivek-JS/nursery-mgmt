import React, { useCallback, useEffect, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useSelector } from "react-redux"
import { NetworkManager, API } from "network/core"

const FILTERS = [
  { id: "all", label: "All" },
  { id: "billable", label: "Billable" },
  { id: "nonBillable", label: "Non-billable" },
  { id: "mixed", label: "Mixed" },
  { id: "gap", label: "Gaps" },
]

const KIND_CLASS = {
  billable: "bg-emerald-100 text-emerald-800",
  nonBillable: "bg-orange-100 text-orange-800",
  mixed: "bg-violet-100 text-violet-800",
  gap: "bg-slate-100 text-slate-500",
}

const KIND_LABEL = {
  billable: "Billable",
  nonBillable: "Non-billable",
  mixed: "Mixed",
  gap: "Gap",
}

function formatDay(iso) {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

function formatQty(qty) {
  return Number(qty || 0).toLocaleString("en-IN")
}

function istDay(offset = 0) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  if (!offset) return today
  const [year, month, day] = today.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10)
}

function canEditSequence(user) {
  const roles = [user?.jobTitle, user?.role].filter(Boolean)
  return roles.some((role) =>
    ["SUPER_ADMIN", "SUPERADMIN", "OFFICE_ADMIN", "OFFICEADMIN"].includes(role)
  )
}

const SequenceLedgerPage = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const user = useSelector((state) => state?.userData?.userData)
  const isInvoice = location.pathname.includes("/invoices")
  const [series, setSeries] = useState("billable")
  const [filter, setFilter] = useState("all")
  const [query, setQuery] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [fromDay, setFromDay] = useState(() => istDay(-1))
  const [toDay, setToDay] = useState(() => istDay(0))
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState({})
  const [invoiceMeta, setInvoiceMeta] = useState({})
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [regeneratingId, setRegeneratingId] = useState("")
  const [cancellingId, setCancellingId] = useState("")
  const [warnRow, setWarnRow] = useState(null)
  const sentinelRef = useRef(null)
  const loadingRef = useRef(false)
  const rangeKeyRef = useRef("")

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedQuery(query.trim()), 250)
    return () => clearTimeout(handle)
  }, [query])

  const loadPage = useCallback(
    async (nextPage, replace) => {
      loadingRef.current = true
      if (replace) setLoading(true)
      else setLoadingMore(true)
      setError("")
      try {
        const inst = NetworkManager(API.INVOICE_SEQUENCE.LEDGER)
        const res = await inst.request(
          {},
          {
            kind: isInvoice ? "invoice" : "dc",
            series: isInvoice ? series : "billable",
            filter,
            q: debouncedQuery,
            from: fromDay,
            to: toDay,
            page: nextPage,
            limit: 40,
          }
        )
        const data = res?.data?.data || {}
        const nextRows = data.rows || []
        const nextTotal = Number(data.total) || 0
        const nextLimit = Number(data.limit) || 40
        setRows((current) => (replace ? nextRows : [...current, ...nextRows]))
        setSummary(data.summary || {})
        setInvoiceMeta(data.invoiceSeries || {})
        setTotal(nextTotal)
        setHasMore(nextPage * nextLimit < nextTotal)
      } catch (err) {
        setError(err?.response?.data?.message || err?.message || "Could not load the ledger")
        if (replace) setRows([])
      } finally {
        loadingRef.current = false
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [debouncedQuery, filter, fromDay, isInvoice, series, toDay]
  )

  useEffect(() => {
    setPage(1)
    setRows([])
    void loadPage(1, true)
  }, [loadPage])

  useEffect(() => {
    const rangeKey = `${fromDay}|${toDay}|${filter}|${debouncedQuery}|${series}|${isInvoice}`
    const rangeChanged = rangeKeyRef.current !== rangeKey
    rangeKeyRef.current = rangeKey
    if (page === 1 || rangeChanged) return
    void loadPage(page, false)
  }, [debouncedQuery, filter, fromDay, isInvoice, loadPage, page, series, toDay])

  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasMore) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        if (loadingRef.current) return
        loadingRef.current = true
        setPage((current) => current + 1)
      },
      { rootMargin: "240px" }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, rows.length])

  const cancelDc = async (row) => {
    if (!row?.orderMongoId || regeneratingId || cancellingId || row.cancelled) return
    const number = row.label || "this challan"
    const vehicle = row.transportId ? ` on vehicle ${row.transportId}` : ""
    const ok = window.confirm(
      `Cancel delivery challan ${number}${vehicle}? The number stays the same and the PDF is regenerated as cancelled.`
    )
    if (!ok) return
    setCancellingId(row.orderMongoId)
    setError("")
    setNotice("")
    try {
      const inst = NetworkManager(API.INVOICE_SEQUENCE.CANCEL_DC)
      const res = await inst.request({ orderId: row.orderMongoId })
      const data = res?.data?.data || {}
      const pdfUrl = data.deliveryChallanPdfUrl || ""
      const dispatchId = data.dispatchId || row.dispatchId || ""
      setNotice(res?.data?.message || `Delivery challan ${number} cancelled. The number is unchanged.`)
      const reason = data.dcCancelReason || "Cancel button"
      setRows((current) =>
        current.map((item) => {
          const sameDispatch = dispatchId && item.dispatchId && item.dispatchId === dispatchId
          const sameOrder = item.orderMongoId === row.orderMongoId
          if (!sameDispatch && !sameOrder) return item
          return {
            ...item,
            cancelled: true,
            cancelReason: reason,
            dispatchId: item.dispatchId || dispatchId,
            pdfUrl: sameOrder && pdfUrl ? pdfUrl : item.pdfUrl,
          }
        })
      )
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not cancel the challan")
    } finally {
      setCancellingId("")
    }
  }

  const regenerateDc = async (row) => {
    if (!row?.orderMongoId || regeneratingId || cancellingId) return
    if (row.pdfUrl) {
      setWarnRow(row)
      return
    }
    await runRegenerate(row)
  }

  const runRegenerate = async (row) => {
    if (!row?.orderMongoId || regeneratingId || cancellingId) return
    setWarnRow(null)
    setRegeneratingId(row.orderMongoId)
    setError("")
    setNotice("")
    try {
      const inst = NetworkManager(API.INVOICE_SEQUENCE.REGENERATE_DC)
      const res = await inst.request({ orderId: row.orderMongoId })
      const number = res?.data?.data?.number || ""
      const previous = res?.data?.data?.previousNumber || row.label || ""
      setNotice(
        res?.data?.message ||
          (number && previous && number !== previous
            ? `New delivery challan ${number} generated. ${previous} is cancelled.`
            : `Delivery challan ${number || previous} generated.`)
      )
      setPage(1)
      await loadPage(1, true)
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not regenerate the challan")
    } finally {
      setRegeneratingId("")
    }
  }

  const openTab = (next) => {
    setFilter("all")
    setSeries("billable")
    navigate(next === "invoice" ? "/u/sequence-ledger/invoices" : "/u/sequence-ledger/dc")
  }

  return (
    <div className="min-h-full bg-[#f4f6fb] px-6 py-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Sequence ledger</h1>
          <p className="mt-1 text-sm text-slate-500">
            Pick a date range. More rows load as you scroll.
          </p>
        </div>
        {canEditSequence(user) ? (
          <button
            type="button"
            onClick={() => navigate("/u/cms")}
            className="text-sm font-medium text-slate-600 hover:text-slate-900">
            Edit next number
          </button>
        ) : null}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex gap-6 border-b border-slate-200 px-4">
          <TabButton active={!isInvoice} tone="green" badge={summary.prefix || "R"} onClick={() => openTab("dc")}>
            Delivery Challan
          </TabButton>
          <TabButton
            active={isInvoice}
            tone="blue"
            badge="INV / INN"
            onClick={() => openTab("invoice")}>
            Tax Invoice
          </TabButton>
        </div>

        <p className="border-b border-slate-100 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          {isInvoice
            ? "Tax invoices stay on two series. Billable and non-billable numbers are not mixed."
            : "One shared number series for billable, non-billable, and mixed orders. A mixed order has one number on both PDF pages."}
        </p>

        {isInvoice ? (
          <div className="flex gap-2 px-4 pt-4">
            <SeriesButton
              active={series === "billable"}
              label={`Billable ${invoiceMeta.billable?.prefix || "INV"}`}
              onClick={() => setSeries("billable")}
            />
            <SeriesButton
              active={series === "nonBillable"}
              label={`Non-billable ${invoiceMeta.nonBillable?.prefix || "INN"}`}
              onClick={() => setSeries("nonBillable")}
            />
          </div>
        ) : null}

        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Prefix" value={summary.prefix || "—"} />
          <Stat label="Next number" value={summary.nextLabel || "—"} accent />
          <Stat label="Last issued" value={summary.lastIssued || "—"} />
          <Stat label="Gaps" value={summary.gapCount ?? "—"} />
        </div>

        <div className="flex flex-col gap-3 px-4 pb-4 lg:flex-row lg:items-center">
          <label className="flex items-center gap-2 text-sm text-slate-600">
            From
            <input
              type="date"
              value={fromDay}
              max={toDay}
              onChange={(event) => setFromDay(event.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-sm text-slate-800"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            To
            <input
              type="date"
              value={toDay}
              min={fromDay}
              onChange={(event) => setToDay(event.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-sm text-slate-800"
            />
          </label>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search number, order, or farmer..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-slate-400 lg:max-w-md"
          />
          <div className="flex flex-wrap gap-2 lg:ml-auto">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-full px-3 py-1 text-sm ${
                  filter === item.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}>
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {warnRow ? (
          <div className="mx-4 mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p className="font-semibold">Warning: {warnRow.label || "this challan"} will be cancelled.</p>
            <p className="mt-1">
              A new delivery challan number will be generated. {warnRow.label || "This number"} cannot be used again.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => void runRegenerate(warnRow)}
                disabled={Boolean(regeneratingId)}
                className="rounded-md bg-amber-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50">
                {regeneratingId ? "Generating…" : "Generate new DC"}
              </button>
              <button
                type="button"
                onClick={() => setWarnRow(null)}
                disabled={Boolean(regeneratingId)}
                className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-amber-950 hover:bg-amber-100 disabled:opacity-50">
                Keep {warnRow.label || "this challan"}
              </button>
            </div>
          </div>
        ) : null}
        {notice ? <p className="px-4 pb-4 text-sm text-emerald-700">{notice}</p> : null}
        {error ? <p className="px-4 pb-4 text-sm text-red-600">{error}</p> : null}

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {["Number", "Kind", "Order", "Farmer", "Village", "Plants & qty", isInvoice ? "Invoice date" : "Dispatched", "PDF"].map(
                  (heading) => (
                    <th key={heading} className="px-4 py-3 font-medium">
                      {heading}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Loading sequence…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    {isInvoice ? "No tax invoices in this date range." : "No delivery challans in this date range."}
                  </td>
                </tr>
              ) : (
                rows.map((row, index) => (
                  <tr
                    key={`${row.label}-${row.orderMongoId || "gap"}-${index}`}
                    className={`border-t border-slate-100 ${row.gap ? "text-slate-400" : "text-slate-800"}`}>
                    <td className="px-4 py-3 font-mono font-medium">{row.label}</td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap items-center gap-1">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${KIND_CLASS[row.kind] || KIND_CLASS.gap}`}>
                          {KIND_LABEL[row.kind] || row.kind}
                        </span>
                        {row.cancelled ? (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                            {row.cancelReason ? `Cancelled · ${row.cancelReason}` : "Cancelled"}
                          </span>
                        ) : null}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-sky-700">{row.orderNumber ?? "—"}</td>
                    <td className="px-4 py-3">{row.farmerName || "—"}</td>
                    <td className="px-4 py-3">{row.village || "—"}</td>
                    <td className="px-4 py-3">
                      {row.gap ? (
                        "—"
                      ) : (
                        <div className="flex flex-wrap items-center gap-1">
                          {row.totalQty ? (
                            <span className="mr-1 font-semibold">{formatQty(row.totalQty)} total</span>
                          ) : null}
                          {(row.plants || []).slice(0, 3).map((plant) => (
                            <span
                              key={`${row.label}-${plant.name}-${plant.qty}`}
                              className="rounded-md bg-sky-50 px-2 py-0.5 text-xs text-sky-800">
                              {plant.name || "Plant"} {formatQty(plant.qty)}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">{row.gap ? "—" : formatDay(row.dispatchedAt)}</td>
                    <td className="px-4 py-3">
                      {row.gap ? (
                        "—"
                      ) : (
                        <div className="flex items-center gap-3">
                          {row.pdfUrl ? (
                            <a href={row.pdfUrl} target="_blank" rel="noreferrer" className="font-medium text-sky-700">
                              Open
                            </a>
                          ) : (
                            <span>—</span>
                          )}
                          {!isInvoice && row.orderMongoId ? (
                            <>
                              <button
                                type="button"
                                onClick={() => cancelDc(row)}
                                disabled={Boolean(cancellingId || regeneratingId || row.cancelled)}
                                className="font-medium text-red-700 hover:text-red-900 disabled:opacity-50">
                                {cancellingId === row.orderMongoId
                                  ? "Cancelling…"
                                  : row.cancelled
                                    ? "Cancelled"
                                    : "Cancel"}
                              </button>
                              <button
                                type="button"
                                onClick={() => regenerateDc(row)}
                                disabled={Boolean(regeneratingId || cancellingId)}
                                className="font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50">
                                {regeneratingId === row.orderMongoId
                                  ? row.pdfUrl
                                    ? "Regenerating…"
                                    : "Generating…"
                                  : row.pdfUrl
                                    ? "Regenerate"
                                    : "Generate"}
                              </button>
                            </>
                          ) : null}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div ref={sentinelRef} className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
          <span>
            {rows.length} of {total}
          </span>
          <span>{loadingMore ? "Loading more…" : hasMore ? "Scroll for more" : rows.length ? "End of list" : ""}</span>
        </div>
      </div>
    </div>
  )
}

function TabButton({ active, tone, badge, onClick, children }) {
  const activeClass = tone === "green" ? "border-emerald-600 text-emerald-700" : "border-blue-600 text-blue-700"
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold ${
        active ? activeClass : "border-transparent text-slate-500"
      }`}>
      {children}
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
          tone === "green" ? "bg-emerald-100 text-emerald-700" : "bg-indigo-100 text-indigo-700"
        }`}>
        {badge}
      </span>
    </button>
  )
}

function SeriesButton({ active, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-sm ${
        active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
      }`}>
      {label}
    </button>
  )
}

function Stat({ label, value, accent = false }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`mt-1 font-mono text-2xl font-semibold ${accent ? "text-emerald-700" : "text-slate-900"}`}>
        {value}
      </div>
    </div>
  )
}

export default SequenceLedgerPage
