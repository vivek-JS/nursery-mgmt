import { toDeliveryDateISOString } from "../utils/dateUtils"
import { fetchCollectionExcessWithFallback } from "../../order/CollectionExcessPopup"
import { API, NetworkManager } from "network/core"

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
    plantId: idOf(
      order?.plantType?.id ||
        order?.plantType?._id ||
        order?.plantId ||
        order?.plantName?._id ||
        order?.plantName?.id ||
        order?.plantName
    ),
    subtypeId: idOf(
      order?.plantSubtype?.id ||
        order?.plantSubtype?._id ||
        order?.subtypeId ||
        order?.plantSubtype
    ),
    plantName: String(order?.plantType?.name || order?.plantName?.name || order?.plantName || ""),
  }
}

/** Booked + additional — what the board and edit form show as order total. */
export function orderEditQty(order) {
  const booked = Number(order?.numberOfPlants ?? order?.quantity ?? 0)
  const extra = Number(order?.additionalPlants || 0)
  const total =
    (Number.isFinite(booked) ? booked : 0) + (Number.isFinite(extra) ? extra : 0)
  return Math.max(0, Math.trunc(total))
}

const DISPATCH_EDIT_API_FLAGS = [
  "keepOwnSowing",
  "releaseOwnSowing",
  "excessCoverPicks",
  "excessCoverWindowDays",
  "excessCoverPastWindowDays",
  "excessCoverNeed",
  "mortalityCoverEntryId",
  "mortalityCoverPlants",
]

/** Click events must not ride along on the save body — they contain DOM nodes. */
export function pickDispatchEditApiFlags(flags) {
  const src = flags && typeof flags === "object" ? flags : {}
  const out = {}
  for (const key of DISPATCH_EDIT_API_FLAGS) {
    if (src[key] !== undefined) out[key] = src[key]
  }
  return out
}

export function sowingFlagsFromSaveArg(extra) {
  if (!extra || typeof extra !== "object") return {}
  if (typeof extra.preventDefault === "function" || extra.nativeEvent || extra.target) return {}
  return extra
}

/**
 * Save body for the dispatch edit modal.
 * Quantity on the form is booked + additional. Only the booked count is written.
 * Slot and delivery date go out only when they actually changed, so a +300
 * plant edit does not reopen an expired delivery window.
 */
export function buildDispatchOrderEditPayload(order, formData, apiFlags = {}) {
  const nextTotal = parseInt(formData?.quantity, 10)
  const extra = Math.max(0, Number(order?.additionalPlants) || 0)
  const nextBooked = Math.max(1, Number.isFinite(nextTotal) ? nextTotal - extra : 1)
  const prevBooked = Math.max(
    0,
    Math.trunc(Number(order?.numberOfPlants ?? order?.quantity ?? 0) || 0)
  )
  const updateData = {
    id: order?._id || order?.id,
    ...pickDispatchEditApiFlags(apiFlags),
  }
  if (nextBooked !== prevBooked) updateData.numberOfPlants = nextBooked

  const nextRate = parseFloat(formData?.rate)
  const prevRate = Number(order?.rate)
  if (Number.isFinite(nextRate) && nextRate > 0 && nextRate !== prevRate) {
    updateData.rate = nextRate
  }

  const nextIso = toDeliveryDateISOString(formData?.deliveryDate)
  const prevIso = toDeliveryDateISOString(order?.deliveryDate || order?.farmReadyDate)
  if (nextIso && nextIso !== prevIso) updateData.deliveryDate = nextIso

  const nextSlot = String(formData?.bookingSlot || "")
  const prevSlot = orderSlotId(order)
  if (nextSlot && nextSlot !== prevSlot) updateData.bookingSlot = nextSlot

  return updateData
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

async function previewMortalityForNeed(orderId, need) {
  if (!orderId || need < 1) return null
  try {
    const res = await NetworkManager(API.sowing.GET_MORTALITY_COVER).request(
      null,
      { pathParams: [orderId], need },
      { silent: true }
    )
    if (!res?.success && res?.data?.success === false) return null
    return res?.data?.data || res?.data || null
  } catch (err) {
    console.error("Mortality cover preview failed:", err)
    return null
  }
}

/**
 * Date or quantity change on a sowing order.
 * Returns { held } to save, { pause } to ask which sowing, or { error }.
 * held.dateChosen / held.qtyChosen stay off the API payload.
 *
 * Qty increase: take from the order's own sowing 10% mortality first; excess popup
 * only for the remainder, and never lists that own sowing as take-sowing.
 */
export async function resolveSowingChange(order, formData, flags) {
  const held = { ...(flags || {}) }
  if (!sowingEditOpen(order)) return { held }
  const { plantId, subtypeId, plantName } = plantIds(order)
  if (!plantId || !subtypeId) return { held }

  const nextSlot = String(formData.bookingSlot || "")
  const slotMoved = nextSlot !== "" && nextSlot !== orderSlotId(order)
  const prevQty = orderEditQty(order)
  const nextQty = parseInt(formData.quantity, 10)
  const qtyUp = Number.isFinite(nextQty) && nextQty > prevQty ? nextQty - prevQty : 0
  if (!slotMoved && qtyUp < 1) return { held }

  const deliveryDate = toDeliveryDateISOString(formData.deliveryDate) || formData.deliveryDate
  const orderId = order._id || order.id

  if (slotMoved && !held.dateChosen) {
    let result = null
    try {
      result = await fetchCollectionExcessWithFallback({
        plantId,
        subtypeId,
        deliveryDate,
        need: nextQty,
        releaseOrderId: orderId,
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
    const mort = await previewMortalityForNeed(orderId, qtyUp)
    const mortTake = Math.max(0, Math.floor(Number(mort?.take) || 0))
    const ownEntryIds = Array.isArray(mort?.ownEntryIds)
      ? mort.ownEntryIds.map(String).filter(Boolean)
      : mort?.entryId
        ? [String(mort.entryId)]
        : []

    if (mortTake >= qtyUp && mort?.entryId) {
      held.mortalityCoverEntryId = String(mort.entryId)
      held.mortalityCoverPlants = mortTake
      held.qtyChosen = true
      return { held }
    }

    if (mortTake > 0 && mort?.entryId) {
      held.mortalityCoverEntryId = String(mort.entryId)
      held.mortalityCoverPlants = mortTake
    }

    const excessNeed = qtyUp - mortTake
    let result = null
    try {
      result = await fetchCollectionExcessWithFallback({
        plantId,
        subtypeId,
        deliveryDate,
        need: excessNeed,
        plantName,
      })
    } catch (err) {
      console.error("Sowing increase check failed:", err)
    }
    if (!result) {
      return { error: "Could not check excess sowing for the extra plants. Order not updated." }
    }
    return {
      pause: {
        kind: "cover",
        mode: "qty",
        result,
        need: excessNeed,
        excludeEntryIds: ownEntryIds,
        mortalityCoverEntryId: held.mortalityCoverEntryId || null,
        mortalityCoverPlants: held.mortalityCoverPlants || 0,
      },
    }
  }

  return { held }
}
