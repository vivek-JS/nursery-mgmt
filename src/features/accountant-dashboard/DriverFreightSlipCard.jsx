import React, { useEffect, useMemo, useState } from "react"
import { fetchFreightSlip, printFreightSlip } from "pages/private/dashboard/FreightSlipPrint"

const inr = (n) =>
  `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

const num = (n) => (Number(n) || 0).toLocaleString("en-IN")

function decodeLabel(v) {
  return String(v || "")
    .replace(/&gt;/gi, ">")
    .replace(/&lt;/gi, "<")
    .replace(/->/g, "→")
    .trim()
}

function slipNo(slip, fallback) {
  return String(slip?.slipNumber || fallback || "").replace(/^FS-/i, "") || "—"
}

function activeEntry(slip) {
  if (!slip) return null
  if (slip.status === "FINAL" && slip.final) return slip.final
  return slip.tentative || null
}

function loadLabel(slip) {
  return (slip?.loadSummary || [])
    .map((l) => {
      const crop = decodeLabel(l.crop || "Crop")
      const plants = num(l.plants)
      const crates = Number(l.crates) ? ` / ${num(l.crates)} cr` : ""
      return `${crop} ${plants}${crates}`
    })
    .join(" · ")
}

/** Compact freight-slip table (same visual language as accountant payments). */
export function DriverFreightSlipCard({ row }) {
  const [slip, setSlip] = useState(row?.freightSlip || null)
  const [loading, setLoading] = useState(!row?.freightSlip && Boolean(row?.dispatchId))

  useEffect(() => {
    if (row?.freightSlip) {
      setSlip(row.freightSlip)
      setLoading(false)
      return undefined
    }
    const dispatchId = row?.dispatchId
    if (!dispatchId) {
      setSlip(null)
      setLoading(false)
      return undefined
    }
    let alive = true
    setLoading(true)
    fetchFreightSlip(dispatchId)
      .then((s) => {
        if (alive) setSlip(s || null)
      })
      .catch(() => {
        if (alive) setSlip(null)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [row?.dispatchId, row?.freightSlip])

  const entry = activeEntry(slip)
  const extraKm = Number(entry?.extraKm) || 0
  const local = entry?.localMarket === true
  const isFinal = slip?.status === "FINAL" && slip?.final
  const villages = (slip?.villages || []).map((v) => v.name).filter(Boolean).join(" → ")

  const rows = useMemo(() => {
    if (!entry) return []
    const list = [{ label: "Payable", value: inr(entry.totalAmount) }]
    if (local) {
      list.push({ label: "Local", value: `${num(entry.plants)} × ${inr(entry.ratePerPlant)}` })
    } else {
      list.push({ label: "Trip KM", value: num(entry.km) })
      if (extraKm > 0) {
        list.push({
          label: "Extra 5km",
          value: num(extraKm),
        })
      }
      list.push({ label: "Billable KM", value: num(entry.billedKm || entry.km) })
      list.push({ label: "Rate", value: `${inr(entry.ratePerKm)}/KM` })
    }
    list.push({ label: "Freight", value: inr(entry.freightAmount) })
    if (Number(entry.otherAmount) > 0) list.push({ label: "Other", value: inr(entry.otherAmount) })
    if (villages) list.push({ label: "Villages", value: villages })
    const load = loadLabel(slip)
    if (load) list.push({ label: "Load", value: load })
    if (entry.remarks) list.push({ label: "Remarks", value: decodeLabel(entry.remarks) })
    return list
  }, [entry, extraKm, local, slip, villages])

  return (
    <div className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Driver slip</span>
        <span className="text-sm font-semibold tabular">{slipNo(slip, row?.slipNumber)}</span>
        {slip?.status ? (
          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
            {slip.status}
          </span>
        ) : null}
        <div className="ml-auto flex gap-1">
          {slip?.tentative ? (
            <button
              type="button"
              onClick={() => printFreightSlip(slip, "tentative")}
              className="rounded-md border border-border bg-card px-2 py-1 text-[11px] font-semibold hover:bg-muted"
            >
              Print tentative
            </button>
          ) : null}
          {isFinal ? (
            <button
              type="button"
              onClick={() => printFreightSlip(slip, "final")}
              className="rounded-md border border-border bg-card px-2 py-1 text-[11px] font-semibold hover:bg-muted"
            >
              Print final
            </button>
          ) : null}
        </div>
      </div>
      {loading ? (
        <p className="px-3 py-2 text-xs text-muted-foreground">Loading driver slip…</p>
      ) : !entry ? (
        <p className="px-3 py-2 text-xs text-muted-foreground">No freight slip on this dispatch.</p>
      ) : (
        <table className="data-table">
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="w-36 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {r.label}
                </td>
                <td className="text-sm font-medium text-foreground">{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
