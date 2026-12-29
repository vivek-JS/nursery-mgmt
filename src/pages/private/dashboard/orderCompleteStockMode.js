import { orderUsesSowingDate } from "../DispatchedVehicles/dispatchVehiclesUtils"

export function orderUsesSowingStock(order) {
  return orderUsesSowingDate(order) === true
}

export function orderUsesLagwadStock(order) {
  return orderUsesSowingDate(order) === false
}

/** Loaded line from shed app or office link — sowing-backed, not lagwad batch. */
export function isSowingVehicleLoadLine(line) {
  if (!line) return false
  if (String(line.stockSource || "").toUpperCase() === "SOW_READY") return true
  if (String(line.sowingBatchId || "").trim()) return true
  if (String(line.sowingDate || "").trim()) return true
  const bn = String(line.batchNumber || "").trim()
  if (bn && !/^(?:RB|CB|SB)\b/i.test(bn) && String(line.sowBucket || "").trim()) return true
  return Boolean(String(line.sowingDate || "").trim())
}

/**
 * Office complete: show sowing date/batch picks (not lagwad pick_stock).
 */
export function orderCompleteUseSowSelect({
  order,
  appLoadedLines = [],
  vehicleLoads = [],
  orderSowBatches = [],
}) {
  if (!orderUsesSowingStock(order)) return false
  if (appLoadedLines.length > 0) return false
  if (vehicleLoads.length > 0) return false
  return (orderSowBatches || []).length > 0
}

/** Lagwad batch/shed pick + link shed stock (non–sowing-allowed crops). */
export function orderCompleteShowLagwadPick({
  order,
  batchUiMode,
  appLoadedLines = [],
  useSowSelect = false,
}) {
  if (!orderUsesLagwadStock(order)) return false
  if (batchUiMode !== "pick_stock") return false
  if (appLoadedLines.length > 0) return false
  if (useSowSelect) return false
  return true
}

export function sowPickFromLoadedLines(lines) {
  const line = (lines || []).find(
    (ln) =>
      String(ln?.sowingBatchId || ln?.sowingDate || ln?.sowBucket || "").trim() ||
      isSowingVehicleLoadLine(ln)
  )
  if (!line) return null
  return {
    date: String(line.sowingDate || "").trim(),
    batchId: String(line.sowingBatchId || line.batchId || "").trim(),
  }
}