/**
 * Prefer API cover fields (orderPlants / sownHere / remaining / stillNeed / coverStatus)
 * stamped by BE enrichLinkedOrdersWithBatchCover. Fallback only for older payloads.
 *
 * remaining / stillNeed = Order − Sown here − other SRs (Also may fill → 0)
 */

export function orderBookedPlants(o) {
  const api = Number(o?.orderPlants)
  if (Number.isFinite(api) && api > 0) return api
  return Math.max(0, Number(o?.plants ?? o?.bookedPlants ?? o?.numberOfPlants) || 0)
}

export function orderFromThisSowing(o) {
  const sownHere = Number(o?.sownHere)
  if (Number.isFinite(sownHere) && sownHere >= 0 && o?.sownHere != null) return sownHere
  const fromThis = Number(o?.fromThisSowing)
  if (Number.isFinite(fromThis) && fromThis > 0) return fromThis
  return Math.max(0, Number(o?.coveredPlants) || 0)
}

export function orderOtherCoverSources(o) {
  return (Array.isArray(o?.otherCoverSources) ? o.otherCoverSources : [])
    .map((s) => ({
      requestNumber: String(s?.requestNumber || s?.sowingRequestId || "other").trim() || "other",
      plants: Math.max(0, Number(s?.plants) || 0),
      offsetDays: s?.offsetDays ?? null,
    }))
    .filter((s) => s.plants > 0)
}

function statusFromPlants(fromThis, stillNeed, fromOthers) {
  if (stillNeed < 1 && fromThis + fromOthers > 0) return "done"
  if (fromThis > 0 && stillNeed > 0) return "partial"
  return "need"
}

/** Read model fields from API; light fallback if an older response lacks them. */
export function orderCoverBreakdown(o) {
  const hasApi =
    o?.orderPlants != null ||
    o?.sownHere != null ||
    o?.remaining != null ||
    o?.stillNeed != null ||
    o?.coverStatus != null

  if (hasApi) {
    const booked = orderBookedPlants(o)
    let fromThis = Math.max(0, Number(o.sownHere) || 0)
    // A partial source can sit on coveredPlants while sownHere is still 0 (sowingDone false).
    if (fromThis < 1 && !o.sowingDone) {
      const held = Math.max(0, Number(o.coveredPlants) || 0, Number(o.fromThisSowing) || 0)
      if (held > 0) fromThis = booked > 0 ? Math.min(held, booked) : held
    }
    const others = orderOtherCoverSources(o)
    const fromOthers = others.reduce((sum, s) => sum + s.plants, 0)
    const stillNeed =
      o.stillNeed != null
        ? Math.max(0, Number(o.stillNeed) || 0)
        : o.remaining != null
          ? Math.max(0, Number(o.remaining) || 0)
          : Math.max(0, booked - fromThis - fromOthers)
    // Prefer stillNeed; if API sent old "Order−Sown here" remaining while Also fills, use stillNeed.
    let remaining =
      o.stillNeed != null
        ? stillNeed
        : others.length > 0
          ? Math.max(0, booked - fromThis - fromOthers)
          : o.remaining != null
            ? Math.max(0, Number(o.remaining) || 0)
            : stillNeed
    const uncovered = Math.max(0, booked - fromThis - fromOthers)
    if (fromThis > 0 && remaining > uncovered) remaining = uncovered
    const status =
      String(o.coverStatus || "").toLowerCase() ||
      statusFromPlants(fromThis, remaining, fromOthers)
    // If Also completes the order, never show Partial / Remaining > 0.
    const fixedStatus =
      remaining < 1 && fromThis + fromOthers > 0
        ? "done"
        : fromThis > 0 && remaining > 0
          ? "partial"
          : status === "partial" && remaining < 1
            ? "done"
            : status
    return {
      booked,
      fromThis,
      fromThisRaw: Math.max(0, Number(o.sownHereRaw ?? o.fromThisSowing) || fromThis),
      fromOthers,
      totalCovered: Math.max(0, Number(o.coveredPlants) || fromThis + fromOthers),
      remaining,
      stillNeed: remaining,
      excess: Math.max(0, Number(o.excessFromThisSowing) || 0),
      kind: String(o.coverKind || "").toLowerCase(),
      others,
      done: fixedStatus === "done",
      partial: fixedStatus === "partial",
      status: fixedStatus,
    }
  }

  // Legacy fallback (pre-stamp responses)
  const booked = orderBookedPlants(o)
  const fromThisRaw = orderFromThisSowing(o)
  const others = orderOtherCoverSources(o)
  const fromOthers = others.reduce((sum, s) => sum + s.plants, 0)
  const fromThis = booked > 0 ? Math.min(fromThisRaw, booked) : fromThisRaw
  const coveredTowardOrder = Math.min(booked || fromThis + fromOthers, fromThis + fromOthers)
  const remaining = Math.max(0, booked - coveredTowardOrder)
  const excessRaw = Math.max(0, Number(o?.excessFromThisSowing) || 0)
  const excess = booked > 0 ? Math.min(excessRaw, fromThis, booked) : excessRaw
  const kind = String(o?.coverKind || "").toLowerCase()
  const status = statusFromPlants(fromThis, remaining, fromOthers)
  return {
    booked,
    fromThis,
    fromThisRaw,
    fromOthers,
    totalCovered: coveredTowardOrder,
    remaining,
    stillNeed: remaining,
    excess,
    kind,
    others,
    done: status === "done",
    partial: status === "partial",
    status,
  }
}

/** @deprecated prefer orderCoverBreakdown */
export function leftoverRemaining(o) {
  return orderCoverBreakdown(o).remaining
}

export function requestOrderSowLine(o) {
  const b = orderCoverBreakdown(o)
  const otherTag = b.others.length
    ? ` · also ${b.others.map((s) => `${s.plants.toLocaleString("en-IN")} ${s.requestNumber}`).join(", ")}`
    : ""
  return `Order ${b.booked.toLocaleString("en-IN")} · sown here ${b.fromThis.toLocaleString("en-IN")} · remaining ${b.remaining.toLocaleString("en-IN")}${otherTag}`
}
