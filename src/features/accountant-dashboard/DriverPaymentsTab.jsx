import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronDown, ChevronUp, FileImage } from "lucide-react"
import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { cn } from "lib/cn"
import { StatusBadge } from "./StatusBadge"
import { DriverFreightSlipCard } from "./DriverFreightSlipCard"
import { DriverAddPayment } from "./DriverAddPayment"

const inr = (n) =>
  `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

const STATUS_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "UNPAID", label: "Unpaid" },
  { id: "PARTIAL", label: "Partial" },
  { id: "PAID", label: "Paid" },
]

const GROUPS = [
  { id: "list", label: "List" },
  { id: "owner", label: "Owner" },
  { id: "vehicle", label: "Vehicle" },
]

function slipDateLabel(row) {
  const d = row?.slipDate || row?.finalizedAt || row?.createdAt
  if (!d) return "—"
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return "—"
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  })
}

function villagePreview(row) {
  const names = (row?.freightSlip?.villages || []).map((v) => v.name).filter(Boolean)
  return names.length ? names.join(" → ") : "—"
}

export function DriverPaymentsTab() {
  const [status, setStatus] = useState("UNPAID")
  const [groupBy, setGroupBy] = useState("list")
  const [search, setSearch] = useState("")
  const [debounced, setDebounced] = useState("")
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(null)
  const sentinelRef = useRef(null)
  const scrollRef = useRef(null)
  const [openId, setOpenId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [attachUrl, setAttachUrl] = useState(null)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  const load = useCallback(
    async (targetPage = 1, append = false) => {
      if (append) setLoadingMore(true)
      else setLoading(true)
      try {
        const res = await NetworkManager(API.DRIVER_PAYMENT.LIST).request(
          {},
          {
            status: status === "ALL" ? "" : status,
            search: debounced,
            page: targetPage,
            limit: 40,
          }
        )
        if (!res?.success) return
        const data = res?.data?.data || {}
        const next = Array.isArray(data.rows) ? data.rows : []
        setRows((prev) => (append ? [...prev, ...next] : next))
        setSummary(data.summary || null)
        setPagination(data.pagination || null)
        setPage(targetPage)
      } catch (e) {
        Toast.error(e?.message || "Could not load driver payments")
        if (!append) setRows([])
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [status, debounced]
  )

  useEffect(() => {
    load(1)
  }, [load])

  const hasMore = Boolean(pagination && page < (pagination.totalPages || 1))
  useEffect(() => {
    const root = scrollRef.current
    const el = sentinelRef.current
    if (!el) return undefined
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore && !loading && !loadingMore) {
          load(page + 1, true)
        }
      },
      { root: root || null, rootMargin: "240px" }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, loading, loadingMore, load, page])

  const groups = useMemo(() => {
    if (groupBy === "list") return [{ key: "all", title: null, rows }]
    const map = new Map()
    for (const row of rows) {
      const title =
        groupBy === "owner"
          ? row.ownerName?.trim() || "No owner"
          : [row.vehicleNumber, row.vehicleName].filter(Boolean).join(" · ") || "No vehicle"
      const key = title.toLowerCase()
      const bucket = map.get(key) || { key, title, rows: [] }
      bucket.rows.push(row)
      map.set(key, bucket)
    }
    return [...map.values()].sort((a, b) => a.title.localeCompare(b.title))
  }, [groupBy, rows])

  const submitPay = async (row, payload) => {
    setSaving(true)
    try {
      const res = await NetworkManager(API.DRIVER_PAYMENT.PAY).request(payload, {
        pathParams: [row.id || row._id],
      })
      if (!res?.success) return
      const updated = res?.data?.data
      Toast.success("Payment recorded")
      if (updated) {
        setRows((prev) =>
          prev.map((r) =>
            (r.id || r._id) === (updated.id || updated._id)
              ? { ...r, ...updated, freightSlip: updated.freightSlip || r.freightSlip }
              : r
          )
        )
      }
      load(page)
    } catch (e) {
      Toast.error(e?.message || "Could not record payment")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Due" value={inr(summary?.dueSum)} hint={`${summary?.unpaidCount || 0} unpaid · ${summary?.partialCount || 0} partial`} />
        <Kpi label="Unpaid" value={inr(summary?.unpaidSum)} hint={`${summary?.unpaidCount || 0} slips`} />
        <Kpi label="Partial due" value={inr(summary?.partialSum)} hint={`${summary?.partialCount || 0} slips`} />
        <Kpi label="Paid" value={inr(summary?.paidSum)} hint={`${summary?.paidCount || 0} slips`} />
      </div>

      <div className="erp-card animate-fade-up min-w-0 max-w-full flex flex-col overflow-hidden h-[min(68vh,720px)]">
        <div className="shrink-0 flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatus(f.id)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold",
                  status === f.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
            {GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroupBy(g.id)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold",
                  groupBy === g.id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {g.label}
              </button>
            ))}
          </div>
          <input
            className="erp-input ml-auto w-full max-w-xs py-1.5 text-xs"
            placeholder="Search slip, vehicle, owner, driver"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
          {loading && rows.length === 0 ? (
            <p className="px-4 py-16 text-center text-sm text-muted-foreground">Loading driver payments…</p>
          ) : rows.length === 0 ? (
            <p className="px-4 py-16 text-center text-sm text-muted-foreground">
              No driver payments in this view. Completing a dispatch with a freight slip creates one unpaid row.
            </p>
          ) : (
            groups.map((group) => (
              <table key={group.key} className="data-table">
                <thead className="sticky top-0 z-[1] bg-card shadow-sm">
                  {group.title ? (
                    <tr>
                      <th colSpan={10} className="!normal-case tracking-normal">
                        {group.title}
                      </th>
                    </tr>
                  ) : null}
                  <tr>
                    <th>Slip</th>
                    <th>Date</th>
                    <th>Vehicle</th>
                    <th>Owner / Driver</th>
                    <th>Villages</th>
                    <th>Total</th>
                    <th>Paid</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map((row) => {
                    const id = row.id || row._id
                    const open = openId === id
                    const due = Number(row.due) || 0
                    const photos = (row.payments || []).flatMap((p) => p.receiptPhoto || [])
                    return (
                      <React.Fragment key={id}>
                        <tr
                          className="cursor-pointer"
                          onClick={() => setOpenId(open ? null : id)}
                        >
                          <td className="font-semibold tabular">{row.slipNumber || "—"}</td>
                          <td className="text-xs text-muted-foreground tabular">{slipDateLabel(row)}</td>
                          <td>
                            <div className="font-medium">{row.vehicleNumber || "—"}</div>
                            {row.vehicleName ? (
                              <div className="text-[11px] text-muted-foreground">{row.vehicleName}</div>
                            ) : null}
                          </td>
                          <td>
                            <div className="font-medium">{row.ownerName || "—"}</div>
                            <div className="text-[11px] text-muted-foreground">{row.driverName || "—"}</div>
                          </td>
                          <td className="max-w-[180px] truncate text-xs">{villagePreview(row)}</td>
                          <td className="tabular font-semibold">{inr(row.amount)}</td>
                          <td className="tabular font-semibold text-status-collected">{inr(row.paidAmount)}</td>
                          <td
                            className={cn(
                              "tabular font-semibold",
                              due > 0 ? "text-status-rejected" : "text-status-collected"
                            )}
                          >
                            {due > 0 ? `-${inr(due)}` : "✓ Clear"}
                          </td>
                          <td>
                            <StatusBadge status={row.status} />
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1">
                              {photos.length ? (
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2 py-1 text-[11px] font-semibold text-primary"
                                  onClick={() => setAttachUrl(photos[0])}
                                >
                                  <FileImage className="h-3.5 w-3.5" />
                                  {photos.length}
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="rounded-md border border-border p-1 text-muted-foreground hover:bg-muted"
                                onClick={() => setOpenId(open ? null : id)}
                              >
                                {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {open ? (
                          <tr>
                            <td colSpan={10} className="border-0 p-0">
                              <div className="space-y-3 bg-muted/40 px-4 py-3">
                                <DriverFreightSlipCard row={row} />
                                {(row.payments || []).length > 0 ? (
                                  <table className="data-table">
                                    <thead>
                                      <tr>
                                        <th>Date</th>
                                        <th>Mode</th>
                                        <th>Amount</th>
                                        <th>UTR</th>
                                        <th>Payee</th>
                                        <th>By</th>
                                        <th>Attach</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {row.payments.map((p, idx) => (
                                        <tr key={p._id || idx}>
                                          <td className="text-xs tabular">{slipDateLabel({ slipDate: p.paidAt })}</td>
                                          <td>
                                            <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs font-medium">
                                              {p.mode}
                                            </span>
                                          </td>
                                          <td className="tabular font-semibold">{inr(p.amount)}</td>
                                          <td className="font-mono text-xs">{p.utrNumber || p.chequeNumber || "—"}</td>
                                          <td className="text-xs">{p.receiptPayeeName || "—"}</td>
                                          <td className="text-xs">{p.paidByName || "—"}</td>
                                          <td>
                                            {(p.receiptPhoto || [])[0] ? (
                                              <button
                                                type="button"
                                                className="text-[11px] font-semibold text-primary"
                                                onClick={() => setAttachUrl(p.receiptPhoto[0])}
                                              >
                                                View
                                              </button>
                                            ) : (
                                              "—"
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                ) : (
                                  <p className="text-xs text-muted-foreground">No receipts yet.</p>
                                )}
                                {row.status !== "PAID" ? (
                                  <DriverAddPayment row={row} saving={saving} onSubmit={(payload) => submitPay(row, payload)} />
                                ) : (
                                  <p className="text-xs font-medium text-emerald-800">This slip is fully paid.</p>
                                )}
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            ))
          )}
          <div ref={sentinelRef} className="h-4" />
          {loadingMore ? <p className="py-3 text-center text-xs text-muted-foreground">Loading more…</p> : null}
        </div>
      </div>

      {attachUrl ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setAttachUrl(null)}
        >
          <img src={attachUrl} alt="" className="max-h-[80vh] max-w-[90vw] rounded-lg shadow-xl" />
        </div>
      ) : null}
    </div>
  )
}

function Kpi({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-lg font-bold tracking-tight text-foreground">{value}</div>
      {hint ? <div className="mt-0.5 text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  )
}
