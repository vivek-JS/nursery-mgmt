import React, { useEffect, useState } from "react"
import {
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
} from "@mui/material"
import { ArrowRightLeft } from "lucide-react"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import SlotActualReadyBreakdownModal from "./SlotActualReadyBreakdownModal"
import SlotSowEntriesDialog from "./SlotSowEntriesDialog"
import { summaryFromBreakdownPayload } from "./expectedReadyInSlot"
import { useSlotReadySold } from "./useSlotReadySold"
import {
  getActualReadyPlants,
  getExpectedMortality,
  isSlotExpiredByEndDay,
  isSlotSowingAllowed,
  slotHasRolledLagwadOnCurrent,
} from "./slotMetrics"
import { isSlotFutureWindow } from "./lagwadWindowDays"
import MetricDefinitionIcon from "./MetricDefinitionIcon"
import { SLOT_METRIC_DEFINITIONS as D } from "./slotMetricDefinitions"

const fmt = (n) => (Number(n) || 0).toLocaleString()

const tileBase = "relative rounded-lg border text-left transition-all min-w-0"

/** Tooltip body: Marathi lines only. */
const MarathiTip = ({ lines }) => (
  <div lang="mr" className="max-w-[16rem] space-y-1 text-xs leading-snug">
    {lines.map((line) => (
      <p key={line}>{line}</p>
    ))}
  </div>
)

const MetricTiles = ({ cells, compact, variant, labelSize, valueSize, pad }) => (
  <div
    className={
      compact
        ? "grid grid-cols-2 gap-1"
        : variant === "detail"
          ? "grid grid-cols-2 md:grid-cols-4 gap-2"
          : "grid grid-cols-2 gap-1"
    }
  >
    {cells.map((c) => {
      const inner = (
        <>
          <p className={`${labelSize} text-gray-500 leading-tight flex items-center gap-0.5`}>
            {c.key === "mortality" && c.clickable ? (
              <ArrowRightLeft className="w-2.5 h-2.5 text-rose-500" />
            ) : null}
            {c.label}
            <MetricDefinitionIcon definitionKey={c.definitionKey} />
          </p>
          {c.sub ? <p className={`${labelSize} text-gray-400 leading-tight`}>{c.sub}</p> : null}
          <p className={`${valueSize} font-bold tabular-nums leading-tight ${c.valueClass}`}>{fmt(c.value)}</p>
        </>
      )
      if (c.clickable) {
        return (
          <Tooltip key={c.key} title={c.title} arrow>
            <button
              type="button"
              className={`${tileBase} ${pad} ${c.className} cursor-pointer hover:shadow-sm w-full`}
              onClick={c.onClick}
            >
              {inner}
            </button>
          </Tooltip>
        )
      }
      return (
        <Tooltip key={c.key} title={c.title} arrow>
          <div className={`${tileBase} ${pad} ${c.className}`}>{inner}</div>
        </Tooltip>
      )
    })}
  </div>
)

/**
 * Lagwad-derived slot fields.
 * Sowing-allowed: sow / mortality / ready / expected.
 * Sowing-not-allowed (G9): Lagwad always; Ready + Exp + Previous only on current; future = Lagwad + Exp.
 */
const SlotLagwadMetrics = ({
  slot,
  variant = "card",
  compact = false,
  onOpenActual,
  onSlotChanged,
  onOpenRolledLagwad,
  sowingAllowed = false,
  className = "",
}) => {
  const lagwadSowingMode = isSlotSowingAllowed(slot, sowingAllowed)
  const actualPlants = Number(slot?.actualPlants) || 0
  const mortality = getExpectedMortality(slot)
  const mortalityShown = Math.max(mortality, Number(slot?.sowedExpectedMortality) || 0)
  const storedReadyOnSlot = getActualReadyPlants(slot)
  const shedCalendarReady = Math.max(0, Number(slot?.shedRollupReadyPlants) || 0)
  const syncedReady = storedReadyOnSlot
  const previousReady = Math.max(0, Number(slot?.rolledInActualReadyPlants) || 0)
  const { soldTotal, orderCount, loading: soldLoading } = useSlotReadySold(
    slot?._id,
    Boolean(slot?._id) && (lagwadSowingMode || Boolean(slot?.isCurrentDateSlot))
  )
  const dispatchReady = Math.max(0, syncedReady - soldTotal)

  const [expectedReady, setExpectedReady] = useState({
    total: 0,
    calendarReady: 0,
    awaitingMark: 0,
  })

  const forSellExpected = expectedReady.total
  const canSellExpected = Math.max(0, forSellExpected - soldTotal)

  const expiredNotCurrent = !slot?.isCurrentDateSlot && isSlotExpiredByEndDay(slot)
  const isFutureSlot = isSlotFutureWindow(slot)
  /** Plan: Ready + Previous only when backend flags this as today's slot. */
  const isCurrentSlot = Boolean(slot?.isCurrentDateSlot)
  const isDispatchWindow =
    isCurrentSlot && !expiredNotCurrent && !isFutureSlot

  const forSellLagwad = lagwadSowingMode
    ? actualPlants + syncedReady + (expectedReady.awaitingMark || 0)
    : isFutureSlot
      ? Math.max(actualPlants, forSellExpected)
      : Math.max(actualPlants, syncedReady, forSellExpected)

  const canSellLagwad = isDispatchWindow ? dispatchReady : 0

  const pipelineReadyToday = Math.max(shedCalendarReady, expectedReady.calendarReady || 0)
  const readyTileValue = isDispatchWindow
    ? dispatchReady
    : isFutureSlot
      ? pipelineReadyToday
      : syncedReady
  const expTileValue = lagwadSowingMode
    ? canSellExpected
    : expectedReady.awaitingMark > 0
      ? expectedReady.awaitingMark
      : forSellExpected

  const [transferOpen, setTransferOpen] = useState(false)
  const [transferQty, setTransferQty] = useState("")
  const [transferring, setTransferring] = useState(false)
  const [readyBreakdownOpen, setReadyBreakdownOpen] = useState(false)
  const [sowEntriesOpen, setSowEntriesOpen] = useState(false)

  const labelSize = variant === "detail" ? "text-xs" : "text-[10px]"
  const valueSize = variant === "detail" ? "text-xl" : "text-sm"
  const pad = variant === "detail" ? "pl-3 pr-6 py-2" : "pl-2 pr-5 py-1.5"

  const openActual = (e) => {
    e?.stopPropagation?.()
    if (lagwadSowingMode) {
      setSowEntriesOpen(true)
      return
    }
    onOpenActual?.(slot)
  }

  const openReadyBreakdown = (e) => {
    e?.stopPropagation?.()
    setReadyBreakdownOpen(true)
  }

  const openPreviousReady = (e) => {
    e?.stopPropagation?.()
    onOpenRolledLagwad?.(slot)
  }

  const needExpectedFetch =
    Boolean(slot?._id) && (lagwadSowingMode || isCurrentSlot || isFutureSlot)

  useEffect(() => {
    if (!needExpectedFetch) {
      setExpectedReady({ total: 0, calendarReady: 0, awaitingMark: 0 })
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const inst = NetworkManager(API.slots.GET_SLOT_SECONDARY_SHED_BREAKDOWN)
        const res = await inst.request({}, [slot._id])
        const payload = res?.data?.data ?? res?.data ?? res
        if (cancelled) return
        const s = summaryFromBreakdownPayload(payload, slot)
        setExpectedReady({
          total: s.total,
          calendarReady: s.calendarReady,
          awaitingMark: s.awaitingMark,
        })
      } catch {
        if (!cancelled) setExpectedReady({ total: 0, calendarReady: 0, awaitingMark: 0 })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [slot?._id, slot?.startDay, slot?.endDay, needExpectedFetch])

  const openTransfer = (e) => {
    e?.stopPropagation?.()
    setTransferQty(String(mortality))
    setTransferOpen(true)
  }

  const submitTransfer = async (qtyOverride) => {
    if (!slot?._id) return
    const max = mortality
    const qty = Math.min(max, Math.max(1, Math.floor(Number(qtyOverride ?? transferQty) || 0)))
    if (qty < 1 || max < 1) {
      Toast.error("No mortality to transfer")
      return
    }
    setTransferring(true)
    try {
      const inst = NetworkManager(API.slots.TRANSFER_EXPECTED_MORTALITY)
      await inst.request({ quantity: qty }, [slot._id])
      Toast.success(`Transferred ${qty.toLocaleString()} to actual ready`)
      setTransferOpen(false)
      onSlotChanged?.()
    } catch (e) {
      Toast.error(e?.response?.data?.message || e?.message || "Transfer failed")
    } finally {
      setTransferring(false)
    }
  }

  const showRolledLagwadPill =
    Boolean(slot?.isCurrentDateSlot) && slotHasRolledLagwadOnCurrent(slot) && onOpenRolledLagwad

  /** G9 / sowing-not-allowed tile matrix */
  const buildG9Cells = () => {
    const lagwadCell = {
      key: "lagwad",
      definitionKey: "lagwadActual",
      label: "Lagwad",
      sub: "happened",
      value: actualPlants,
      className: "bg-teal-50 border-teal-200 hover:bg-teal-100",
      valueClass: "text-teal-900",
      title: D.lagwadActual.mr,
      clickable: Boolean(onOpenActual),
      onClick: openActual,
    }
    const expCell = {
      key: "expReady",
      definitionKey: "lagwadExpected",
      label: "Exp. ready",
      sub: "in this window",
      value: expTileValue,
      className: "bg-violet-50 border-violet-200 hover:bg-violet-100 cursor-pointer",
      valueClass: "text-violet-900",
      title: D.lagwadExpected.mr,
      clickable: true,
      onClick: openReadyBreakdown,
    }
    if (isCurrentSlot) {
      return [
        lagwadCell,
        {
          key: "ready",
          definitionKey: "lagwadReady",
          label: "Ready",
          sub: soldLoading && soldTotal === 0 ? "…" : soldTotal > 0 ? `−${fmt(soldTotal)} orders` : "tap → sheds",
          value: readyTileValue,
          className: "bg-sky-50 border-sky-200 hover:bg-sky-100 cursor-pointer",
          valueClass: "text-sky-800",
          title: D.lagwadReady.mr,
          clickable: true,
          onClick: openReadyBreakdown,
        },
        expCell,
        {
          key: "previousReady",
          definitionKey: "lagwadPreviousReady",
          label: "Previous ready",
          sub: "rolled in",
          value: previousReady,
          className: onOpenRolledLagwad
            ? "bg-amber-50 border-amber-200 hover:bg-amber-100 cursor-pointer"
            : "bg-amber-50 border-amber-200",
          valueClass: "text-amber-900",
          title: D.lagwadPreviousReady.mr,
          clickable: Boolean(onOpenRolledLagwad),
          onClick: openPreviousReady,
        },
      ]
    }
    if (isFutureSlot) return [lagwadCell, expCell]
    return [lagwadCell]
  }

  /** Papaya / sowing-allowed tiles (unchanged) */
  const buildSowingCells = () => {
    const readyLabel = "Ready"
    const actualReadySub =
      !isDispatchWindow && syncedReady > 0
        ? "not today's slot"
        : soldTotal > 0
          ? `${fmt(syncedReady)} − ${fmt(soldTotal)} orders = ${fmt(dispatchReady)}`
          : syncedReady > 0
            ? "tap → batch − order check"
            : "calendar / manual"
    const expReadySub =
      soldTotal > 0 && forSellExpected > 0
        ? `for sell ${fmt(forSellExpected)} − ${fmt(soldTotal)} orders`
        : expectedReady.awaitingMark > 0
          ? `${fmt(expectedReady.awaitingMark)} await mark`
          : forSellExpected > 0
            ? "in delivery window"
            : "awaiting in window"

    const mortalityCell = {
      key: "mortality",
      definitionKey: "lagwadMortality",
      label: "Exp. mortality",
      sub: mortality > 0 && onSlotChanged ? "tap → transfer" : "reserve",
      value: mortalityShown,
      className:
        mortality > 0 && onSlotChanged
          ? "bg-rose-50 border-rose-200 hover:bg-rose-100 cursor-pointer"
          : "bg-rose-50 border-rose-200",
      valueClass: "text-rose-800",
      title: D.lagwadMortality.en,
      clickable: mortality > 0 && Boolean(onSlotChanged),
      onClick: openTransfer,
    }

    const sowCell = {
      key: "sow",
      definitionKey: "lagwadSow",
      label: compact ? "Sow" : "Sellable",
      sub: "survivors · tap → entries",
      value: actualPlants,
      className: "bg-teal-50 border-teal-200 hover:bg-teal-100",
      valueClass: "text-teal-900",
      title: D.lagwadSow.mr,
      clickable: true,
      onClick: openActual,
    }

    return [
      sowCell,
      mortalityCell,
      {
        key: "ready",
        definitionKey: "lagwadReady",
        label: readyLabel,
        sub: soldLoading && soldTotal === 0 && isDispatchWindow ? "…" : actualReadySub,
        value: readyTileValue,
        className: "bg-sky-50 border-sky-200 hover:bg-sky-100 cursor-pointer",
        valueClass: "text-sky-800",
        title: D.lagwadReady.mr,
        clickable: true,
        onClick: openReadyBreakdown,
      },
      {
        key: "expected",
        definitionKey: "lagwadExpected",
        label: "Exp. ready",
        sub: expReadySub,
        value: expTileValue,
        className: "bg-violet-50 border-violet-200 hover:bg-violet-100 cursor-pointer",
        valueClass: "text-violet-900",
        title: D.lagwadExpected.mr,
        clickable: true,
        onClick: openReadyBreakdown,
      },
    ]
  }

  const cells = lagwadSowingMode ? buildSowingCells() : buildG9Cells()

  const poolTipLines = [
    D.lagwadForSell.mr,
    forSellExpected > 0
      ? `${D.lagwadExpectedWindow.mr} सध्या ${fmt(forSellExpected)} रोपे अपेक्षित आहेत${
          isDispatchWindow ? `, ऑर्डरनंतर ${fmt(canSellExpected)} रोपे विक्रीसाठी उरतात.` : "."
        }`
      : null,
  ].filter(Boolean)
  const canSellTipLines = [
    D.lagwadCanSell.mr,
    isDispatchWindow
      ? soldTotal > 0
        ? `${orderCount || "?"} ऑर्डरसाठी ${fmt(soldTotal)} रोपे आधीच दिली आहेत.`
        : null
      : "ही संख्या फक्त आजच्या चालू स्लॉटवर दिसते. इतर स्लॉटवर शून्य असते.",
  ].filter(Boolean)

  return (
    <div className={className} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      {variant === "detail" && (
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1 flex-wrap">
          {lagwadSowingMode ? "Sowing on this slot" : "Lagwad"}
          {lagwadSowingMode && mortality > 0 && onSlotChanged ? (
            <span className="text-rose-600 normal-case font-normal text-[10px]">
              · mortality can transfer to ready
            </span>
          ) : null}
          {lagwadSowingMode && showRolledLagwadPill ? (
            <button
              type="button"
              className="normal-case font-bold text-[10px] text-teal-800 underline-offset-2 hover:underline ml-auto"
              onClick={(e) => {
                e.stopPropagation()
                onOpenRolledLagwad(slot)
              }}
            >
              Rolled lagwad →
            </button>
          ) : null}
        </p>
      )}

      {lagwadSowingMode && expiredNotCurrent && (actualPlants > 0 || syncedReady > 0) ? (
        <p className={`${labelSize} text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1 mb-2`}>
          {syncedReady > 0
            ? `Ready ${fmt(syncedReady)} on this expired window — not sellable here. Roll lagwad to today's slot.`
            : "Lagwad not sellable here — roll to today's slot"}
        </p>
      ) : null}

      {lagwadSowingMode && variant === "card" && showRolledLagwadPill ? (
        <button
          type="button"
          className="text-[10px] font-bold text-teal-800 mb-1 hover:underline"
          onClick={(e) => {
            e.stopPropagation()
            onOpenRolledLagwad(slot)
          }}
        >
          Rolled lagwad ({fmt(previousReady)} ready in)
        </button>
      ) : null}

      {lagwadSowingMode && (forSellLagwad > 0 || canSellLagwad > 0 || forSellExpected > 0) ? (
        <div
          className={`mb-2 rounded-lg border border-slate-200 bg-slate-50/90 px-2 py-1.5 ${
            variant === "detail" ? "text-sm" : ""
          }`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <Tooltip arrow placement="top" title={<MarathiTip lines={poolTipLines} />}>
              <div className="tabular-nums cursor-help">
                <span className={`${labelSize} font-bold text-slate-600 uppercase`}>For sell </span>
                <span className={`${valueSize} font-extrabold text-slate-900`}>{fmt(forSellLagwad)}</span>
              </div>
            </Tooltip>
            <Tooltip arrow placement="top" title={<MarathiTip lines={canSellTipLines} />}>
              <div className="tabular-nums cursor-help">
                <span className={`${labelSize} font-bold text-emerald-800 uppercase`}>Can sell </span>
                <span className={`${valueSize} font-extrabold text-emerald-900`}>
                  {isDispatchWindow ? fmt(canSellLagwad) : "0"}
                </span>
              </div>
            </Tooltip>
          </div>
        </div>
      ) : null}

      <MetricTiles
        cells={cells}
        compact={compact}
        variant={variant}
        labelSize={labelSize}
        valueSize={valueSize}
        pad={pad}
      />

      <SlotActualReadyBreakdownModal
        open={readyBreakdownOpen}
        onClose={() => setReadyBreakdownOpen(false)}
        slot={slot}
      />

      {lagwadSowingMode ? (
        <SlotSowEntriesDialog open={sowEntriesOpen} onClose={() => setSowEntriesOpen(false)} slot={slot} />
      ) : null}

      {lagwadSowingMode ? (
        <Dialog
          open={transferOpen}
          onClose={() => !transferring && setTransferOpen(false)}
          onClick={(e) => e.stopPropagation()}
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle className="text-base font-bold">Transfer expected mortality → ready</DialogTitle>
          <DialogContent>
            <p className="text-sm text-gray-600 mb-3">
              Moves plants from <strong>10% mortality reserve</strong> to <strong>actual ready</strong> when plants
              survived.
            </p>
            <p className="text-xs text-gray-500 mb-2">
              Available to transfer: <strong>{fmt(mortality)}</strong>
            </p>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Plants to transfer"
              value={transferQty}
              onChange={(e) => setTransferQty(e.target.value)}
              inputProps={{ min: 1, max: mortality }}
            />
          </DialogContent>
          <DialogActions className="px-4 pb-3 gap-2">
            <Button onClick={() => setTransferOpen(false)} disabled={transferring}>
              Cancel
            </Button>
            <Button variant="outlined" disabled={transferring || mortality < 1} onClick={() => submitTransfer(mortality)}>
              Transfer all
            </Button>
            <Button variant="contained" color="secondary" disabled={transferring} onClick={() => submitTransfer()}>
              Transfer
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </div>
  )
}

export default SlotLagwadMetrics
