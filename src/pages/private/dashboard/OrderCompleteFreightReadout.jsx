import React, { useEffect, useState } from "react"
import { fetchFreightSlip } from "./FreightSlipPrint"

const inr = (n) =>
  `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

const num = (n) => (Number(n) || 0).toLocaleString("en-IN")

function farmerBilled(draft) {
  return Math.max(0, Number(draft?.farmerShareAmount) || 0)
}

/** Read-only farmer billed freight and/or driver slip totals (slip is created on the app). */
export default function OrderCompleteFreightReadout({
  dispatchId,
  farmerDraft,
  showFarmer = true,
  showSlip = true,
}) {
  const [slip, setSlip] = useState(null)
  const [loading, setLoading] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)

  useEffect(() => {
    const id = String(dispatchId || "")
    setSlip(null)
    if (!showSlip || !id) return
    let alive = true
    setLoading(true)
    fetchFreightSlip(id)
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
  }, [dispatchId, showSlip])

  const billed = farmerBilled(farmerDraft)
  const entry = slip?.status === "FINAL" && slip?.final ? slip.final : slip?.tentative
  const extraKm = Number(entry?.extraKm) || 0
  const local = entry?.localMarket === true

  return (
    <div className="rounded-md border border-amber-100 bg-amber-50/70 p-2">
      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-900/90">
        Freight charges
      </p>
      {showFarmer ? (
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-amber-950 sm:grid-cols-3">
        <div>
          <div className="text-[10px] font-medium text-gray-600">Billed to farmer</div>
          <div className="font-semibold">{inr(billed)}</div>
        </div>
        {Number(farmerDraft?.totalAmount) > 0 && Number(farmerDraft.totalAmount) !== billed ? (
          <div>
            <div className="text-[10px] font-medium text-gray-600">Total / company</div>
            <div className="font-semibold">
              {inr(farmerDraft.totalAmount)}
              {Number(farmerDraft.companyShareAmount) > 0
                ? ` · co. ${inr(farmerDraft.companyShareAmount)}`
                : ""}
            </div>
          </div>
        ) : null}
        {farmerDraft?.remark ? (
          <div className="col-span-2 sm:col-span-1">
            <div className="text-[10px] font-medium text-gray-600">Note</div>
            <div className="truncate font-medium">{farmerDraft.remark}</div>
          </div>
        ) : null}
      </div>
      ) : null}
      {showSlip ? (
      <div className={`${showFarmer ? "mt-2 border-t border-amber-200/80 pt-2" : ""}`}>
        {loading ? (
          <p className="text-[10px] text-amber-800/80">Loading driver freight…</p>
        ) : !entry ? (
          <p className="text-[10px] text-amber-800/80">Driver freight slip is created on the app.</p>
        ) : (
          <div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-amber-950">
              <div>
                <div className="text-[10px] font-medium text-gray-600">Driver slip</div>
                <div className="font-semibold">
                  {inr(entry.totalAmount)}
                  {local
                    ? ` · ${num(entry.plants)} × ${inr(entry.ratePerPlant)}`
                    : ` · ${num(entry.billedKm || entry.km)} km`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailsOpen((open) => !open)}
                className="shrink-0 rounded border border-amber-300 bg-white px-2 py-1 text-[10px] font-semibold text-amber-900">
                {detailsOpen ? "Hide details" : "Details"}
              </button>
            </div>
            {detailsOpen ? (
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-amber-950 sm:grid-cols-4">
                <div>
                  <div className="text-[10px] font-medium text-gray-600">Freight</div>
                  <div className="font-semibold">{inr(entry.freightAmount)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-medium text-gray-600">Other / toll</div>
                  <div className="font-semibold">{inr(entry.otherAmount)}</div>
                </div>
                {local ? (
                  <div>
                    <div className="text-[10px] font-medium text-gray-600">Local rate</div>
                    <div className="font-semibold">
                      {num(entry.plants)} × {inr(entry.ratePerPlant)}
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="text-[10px] font-medium text-gray-600">Trip KM</div>
                      <div className="font-semibold">{num(entry.km)}</div>
                    </div>
                    {extraKm > 0 ? (
                      <div>
                        <div className="text-[10px] font-medium text-gray-600">Extra 5km</div>
                        <div className="font-semibold">{num(extraKm)}</div>
                      </div>
                    ) : null}
                    <div>
                      <div className="text-[10px] font-medium text-gray-600">Billable KM</div>
                      <div className="font-semibold">{num(entry.billedKm || entry.km)}</div>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
      ) : null}
    </div>
  )
}
