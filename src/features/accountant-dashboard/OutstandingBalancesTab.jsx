import React, { useCallback, useEffect, useRef, useState } from "react"
import { BookOpen } from "lucide-react"
import { Toast } from "helpers/toasts/toastHelper"
import { StatusBadge } from "./StatusBadge"
import { fetchOutstandingBalances, normalizeFarmerIdForLedger } from "./paymentsApi"

const inr = (n) =>
  `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

function fmtDate(d) {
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

/** Farmer-plant orders that left on a vehicle and still have ₹ due. */
export function OutstandingBalancesTab({ selectedOrg, search = "", onViewLedger }) {
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState(null)
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const sentinelRef = useRef(null)
  const scrollRef = useRef(null)

  const agri = selectedOrg === "ram-agri"

  const load = useCallback(
    async (targetPage = 1, append = false) => {
      if (agri) {
        setRows([])
        setSummary(null)
        setPagination(null)
        return
      }
      if (append) setLoadingMore(true)
      else setLoading(true)
      try {
        const data = await fetchOutstandingBalances({
          search,
          page: targetPage,
          limit: 40,
        })
        setRows((prev) => (append ? [...prev, ...data.rows] : data.rows))
        setSummary(data.summary)
        setPagination(data.pagination)
        setPage(targetPage)
      } catch (e) {
        Toast.error(e?.message || "Could not load balances")
        if (!append) setRows([])
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [agri, search]
  )

  useEffect(() => {
    load(1)
  }, [load])

  const hasMore = Boolean(pagination && page < (pagination.totalPages || 1))
  useEffect(() => {
    const root = scrollRef.current
    const el = sentinelRef.current
    if (!el || agri) return undefined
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
  }, [agri, hasMore, loading, loadingMore, load, page])

  if (agri) {
    return (
      <div className="erp-card px-4 py-16 text-center text-sm text-muted-foreground">
        Balances after dispatch is for Ram Biotech farmer-plant orders. Switch org to plant nursery.
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Pending orders</div>
          <div className="mt-1 text-lg font-bold tracking-tight">{summary?.count ?? "—"}</div>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Pending</div>
          <div className="mt-1 text-lg font-bold tracking-tight text-status-rejected">{inr(summary?.dueSum)}</div>
        </div>
      </div>

      <div className="erp-card min-w-0 max-w-full flex flex-col overflow-hidden h-[min(68vh,720px)]">
        <div className="shrink-0 border-b border-border px-4 py-2.5">
          <h2 className="text-sm font-bold text-foreground">Balances</h2>
          <p className="text-xs text-muted-foreground">Pending amount after dispatch</p>
        </div>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
          {loading && rows.length === 0 ? (
            <p className="px-4 py-16 text-center text-sm text-muted-foreground">Loading balances…</p>
          ) : rows.length === 0 ? (
            <p className="px-4 py-16 text-center text-sm text-muted-foreground">
              No pending balances after dispatch.
            </p>
          ) : (
            <table className="data-table">
              <thead className="sticky top-0 z-[1] bg-card shadow-sm">
                <tr>
                  <th>Order</th>
                  <th>Farmer</th>
                  <th>Status</th>
                  <th>Vehicle</th>
                  <th>Pending</th>
                  <th>Date</th>
                  <th>Ledger</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const due = Number(row.due) || 0
                  const farmer = row.farmer || {}
                  return (
                    <tr key={row.id}>
                      <td className="font-semibold tabular">#{row.orderId}</td>
                      <td>
                        <div className="font-medium">{farmer.name || "—"}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {[farmer.mobileNumber, farmer.village].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={row.orderStatus} />
                      </td>
                      <td>
                        <div className="font-medium">{row.vehicleNumber || "—"}</div>
                        {row.vehicleName || row.driverName ? (
                          <div className="text-[11px] text-muted-foreground">
                            {[row.vehicleName, row.driverName].filter(Boolean).join(" · ")}
                          </div>
                        ) : null}
                      </td>
                      <td className="tabular font-semibold text-status-rejected">{inr(due)}</td>
                      <td className="text-xs text-muted-foreground tabular">{fmtDate(row.dispatchDate)}</td>
                      <td>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-semibold hover:bg-muted"
                          onClick={() =>
                            onViewLedger?.(
                              farmer.mobileNumber,
                              farmer.name,
                              normalizeFarmerIdForLedger(farmer._id || farmer)
                            )
                          }
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Ledger
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          <div ref={sentinelRef} className="h-4" />
          {loadingMore ? <p className="py-3 text-center text-xs text-muted-foreground">Loading more…</p> : null}
        </div>
      </div>
    </div>
  )
}
