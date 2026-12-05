import {
  getMaxDispatchQty,
  orderRemainingForDispatch,
} from "utils/dispatchManagerExtra"

function detailRowForOrder(detailRows, order) {
  const rk = orderRowKeyFromOrder(order)
  if (!rk) return null
  for (const row of detailRows || []) {
    if (orderDispatchDetailKey(row?.orderId) === rk) return row
  }
  return null
}

/**
 * Plants to add on this vehicle once.
 * A partial leftover (remaining, no office edit) stays for a later vehicle.
 * An office top-up is added only while this line is still at its original qty.
 * After that raise, opening edit again does not add the same plants.
 */
export function pendingLoadMoreQty(order, savedQty, detailRow) {
  const rem = Math.max(0, Number(orderRemainingForDispatch(order)) || 0)
  if (rem < 1 || !detailRow) return 0
  const saved = Math.max(0, Number(savedQty) || 0)
  const originalRaw = detailRow.originalDispatchQuantity
  const original =
    originalRaw != null && Number.isFinite(Number(originalRaw))
      ? Number(originalRaw)
      : null
  if (original != null && saved > original) return 0
  const delta = Math.max(0, Number(detailRow.lastOfficeQtyDelta) || 0)
  const edited = Boolean(detailRow.lastOfficeEditedAt)
  if (!edited && delta < 1) return 0
  const pending = delta > 0 ? delta : rem
  if (original != null && saved >= original + pending) return 0
  return Math.min(rem, pending)
}

/**
 * Edit → load more: raise only the unapplied office top-up, capped at edit max.
 * Does not pull a partial order's leftover onto this vehicle again.
 */
export function autofillLoadMoreQuantities(
  ordersArray,
  qtyMap,
  extraQty = 0,
  detailRows = null
) {
  const next = new Map(qtyMap instanceof Map ? qtyMap : [])
  let raised = 0
  for (const order of ordersArray || []) {
    const rk = orderRowKeyFromOrder(order)
    if (!rk) continue
    const saved = Math.max(0, Number(next.get(rk)) || 0)
    const pending = pendingLoadMoreQty(order, saved, detailRowForOrder(detailRows, order))
    if (pending < 1) continue
    const rem = Math.max(0, Number(orderRemainingForDispatch(order)) || 0)
    const max = getMaxDispatchQty(rem, extraQty, {
      isEditMode: true,
      savedDispatchQty: saved,
    })
    const target = Math.min(max, saved + pending)
    if (target > saved) {
      next.set(rk, target)
      raised += target - saved
    }
  }
  return { qtyMap: next, raised }
}

/** Stable row key for dispatch order maps (Mongo order id). */
export function orderRowKeyFromOrder(order) {
  const id =
    order?.details?.orderid ??
    order?.details?.orderId ??
    order?._id ??
    order?.id
  return id != null && id !== "" ? String(id) : ""
}

export function orderDispatchDetailKey(orderId) {
  if (orderId == null || orderId === "") return ""
  if (typeof orderId === "object") {
    return String(orderId._id ?? orderId.id ?? "")
  }
  return String(orderId)
}

function orderQtyFallback(order) {
  const remaining = Math.max(0, Number(orderRemainingForDispatch(order)) || 0)
  const total = Math.max(0, Number(order.quantity) || 0)
  return remaining > 0 ? remaining : total
}

function detailQtyForOrder(details, order) {
  const rk = orderRowKeyFromOrder(order)
  if (!rk) return 0
  const display = order?.order
  for (const row of details) {
    const key = orderDispatchDetailKey(row?.orderId)
    if (key && key === rk) {
      return Math.max(0, Number(row.dispatchQuantity) || 0)
    }
    if (display != null && String(row?.orderId) === String(display)) {
      return Math.max(0, Number(row.dispatchQuantity) || 0)
    }
  }
  return 0
}

/**
 * Build per-order dispatch qty maps from API dispatch doc + orders on the form.
 * Skips zero-only detail rows so missing/partial details still get a fallback qty.
 */
export function buildDispatchOrderQuantityMaps(dispatchDoc, ordersArray) {
  const qtyMap = new Map()
  const shedMap = new Map()
  const details = Array.isArray(dispatchDoc?.orderDispatchDetails)
    ? dispatchDoc.orderDispatchDetails
    : []

  for (const row of details) {
    const key = orderDispatchDetailKey(row?.orderId)
    if (!key) continue
    const q = Math.max(0, Number(row.dispatchQuantity) || 0)
    if (q > 0) {
      qtyMap.set(key, q)
      shedMap.set(key, Math.max(0, Number(row.shedLoadedQuantity) || 0))
    }
  }

  const orders = Array.isArray(ordersArray) ? ordersArray : []
  for (const order of orders) {
    const rk = orderRowKeyFromOrder(order)
    if (!rk) continue
    const fromDetail = detailQtyForOrder(details, order)
    const existing = qtyMap.has(rk) ? Math.max(0, Number(qtyMap.get(rk)) || 0) : 0
    const fallback = orderQtyFallback(order)
    const qty = existing > 0 ? existing : fromDetail > 0 ? fromDetail : fallback
    qtyMap.set(rk, qty)
    if (!shedMap.has(rk)) {
      const shedRow = details.find(
        (row) => orderDispatchDetailKey(row?.orderId) === rk
      )
      shedMap.set(rk, Math.max(0, Number(shedRow?.shedLoadedQuantity) || 0))
    }
  }

  return { qtyMap, shedMap }
}

/**
 * Same resolution for qty input, validation, and save payload.
 * Empty map entry (deleted key) falls back to saved dispatch qty, then order plants.
 */
export function resolveDispatchQtyForOrder(order, orderQuantities, savedQtyMap) {
  const rk = orderRowKeyFromOrder(order)
  if (!rk) return 0

  const fallback = orderQtyFallback(order)
  const saved =
    savedQtyMap instanceof Map && savedQtyMap.has(rk)
      ? Math.max(0, Number(savedQtyMap.get(rk)) || 0)
      : 0

  if (orderQuantities instanceof Map && orderQuantities.has(rk)) {
    const fromMap = Math.max(0, Number(orderQuantities.get(rk)) || 0)
    if (fromMap > 0) return fromMap
    // Explicit 0 in map (cleared input) — prefer saved/fallback when order still has plants
    if (saved > 0) return saved
    if (fallback > 0) return fallback
    return 0
  }

  if (saved > 0) return saved
  return fallback
}

/** Merge user edits with dispatch doc — only orders still on the form (removed orders excluded). */
export function repairDispatchOrderQuantities(
  dispatchDoc,
  ordersArray,
  orderQuantities,
  savedQtyMap
) {
  const base = buildDispatchOrderQuantityMaps(dispatchDoc, ordersArray)
  const repaired = new Map()

  for (const order of ordersArray || []) {
    const rk = orderRowKeyFromOrder(order)
    if (!rk) continue
    const resolved = resolveDispatchQtyForOrder(order, orderQuantities, savedQtyMap)
    const fromBase = Math.max(0, Number(base.qtyMap.get(rk)) || 0)
    repaired.set(rk, resolved > 0 ? resolved : fromBase)
  }

  return repaired
}

/**
 * Auto-sync can return [] when view/API plants lack order cavity refs — keep existing
 * plants so driver-only edits do not fail with "No plants on this dispatch".
 */
export function withDispatchPlantFallback(syncedPlants, originalPlants) {
  if (Array.isArray(syncedPlants) && syncedPlants.length > 0) return syncedPlants
  if (Array.isArray(originalPlants) && originalPlants.length > 0) return originalPlants
  return []
}
