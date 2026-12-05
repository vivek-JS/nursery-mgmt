import { toDeliveryDateISOString } from "../utils/dateUtils"
import { fetchCollectionExcessWithFallback } from "../../order/CollectionExcessPopup"

function idOf(value) {
  if (value == null || value === "") return ""
  if (typeof value === "object") {
    return String(value.slotId || value._id || value.id || "")
  }
  return String(value)
}

export function orderSlotId(order) {
  const slot = order?.bookingSlot
  if (Array.isArray(slot)) return idOf(slot[0])
  return idOf(slot)
}

export function isSowingOrder(order) {
  const covered =
    Array.isArray(order?.sowingCoverSources) &&
    order.sowingCoverSources.length > 0 &&
    !order?.sowingCoverReversedAt
  return Boolean(order?.plantType?.sowingAllowed || order?.sowingAllowed || order?.sowingDone || covered)
}

export function plantIds(order) {
  return {
    plantId: idOf(order?.plantType?.id || order?.plantType?._id || order?.plantId || order?.plantName),
    subtypeId: idOf(order?.plantSubtype?.id || order?.plantSubtype?._id || order?.subtypeId),
    plantName: String(order?.plantType?.name || order?.plantName?.name || order?.plantName || ""),
  }
}

const LOCKED = new Set([
  "CANCELLED",
  "REJECTED",
  "TEMPORARY_CANCELLED",
  "DISPATCH_PROCESS",
  "DISPATCHED",
  "COMPLETED",
])

/** Sowing stock moves only while the order is still before the vehicle is out. */
export function sowingEditOpen(order) {
  return isSowingOrder(order) && !LOCKED.has(String(order?.orderStatus || "").toUpperCase())
}

/**
 * Date or quantity change on a sowing order.
 * Returns { held } to save, { pause } to ask which sowing, or { error }.
 * held.dateChosen / held.qtyChosen stay off the API payload.
 */
export async function resolveSowingChange(order, formData, flags) {
  const held = { ...(flags || {}) }
  if (!sowingEditOpen(order)) return { held }
  const { plantId, subtypeId, plantName } = plantIds(order)
  if (!plantId || !subtypeId) return { held }

  const nextSlot = String(formData.bookingSlot || "")
  const slotMoved = nextSlot !== "" && nextSlot !== orderSlotId(order)
  const prevQty = Number(order.numberOfPlants || order.quantity || 0)
  const nextQty = parseInt(formData.quantity, 10)
  const qtyUp = Number.isFinite(nextQty) && nextQty > prevQty ? nextQty - prevQty : 0
  if (!slotMoved && qtyUp < 1) return { held }

  const deliveryDate = toDeliveryDateISOString(formData.deliveryDate) || formData.deliveryDate

  if (slotMoved && !held.dateChosen) {
    let result = null
    try {
      result = await fetchCollectionExcessWithFallback({
        plantId,
        subtypeId,
        deliveryDate,
        need: nextQty,
        releaseOrderId: order._id || order.id,
        plantName,
      })
    } catch (err) {
      console.error("Sowing check failed:", err)
    }
    if (!result) return { error: "Could not check the sowing for this date. Order not updated." }
    const own = result.preview?.ownSow
    if (own?.sowed && result.preview?.newSowingPossible) {
      return { pause: { kind: "keep", offsetDays: own.offsetDays || 0 } }
    }
    if (!own?.withinTolerance) {
      return { pause: { kind: "cover", mode: "date", result, need: nextQty } }
    }
    held.dateChosen = true
  }

  if (qtyUp > 0 && !held.qtyChosen) {
    let result = null
    try {
      result = await fetchCollectionExcessWithFallback({
        plantId,
        subtypeId,
        deliveryDate,
        need: qtyUp,
        plantName,
      })
    } catch (err) {
      console.error("Sowing increase check failed:", err)
    }
    if (!result) {
      return { error: "Could not check excess sowing for the extra plants. Order not updated." }
    }
    return { pause: { kind: "cover", mode: "qty", result, need: qtyUp } }
  }

  return { held }
}
