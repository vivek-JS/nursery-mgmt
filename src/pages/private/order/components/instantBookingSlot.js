import moment from "moment"

function slotDay(value) {
  if (!value) return null
  const strict = moment(value, "DD-MM-YYYY", true)
  if (strict.isValid()) return strict.clone().startOf("day")
  const parsed = moment(value)
  return parsed.isValid() ? parsed.clone().startOf("day") : null
}

function slotId(slot) {
  return slot?.value || slot?._id || ""
}

/** Delivery window ended before this calendar day. */
export function isExpiredDeliverySlot(slot, asOf = new Date()) {
  const end = slotDay(slot?.endDay)
  if (!end) return false
  return end.isBefore(moment(asOf).startOf("day"), "day")
}

export function slotCoversDay(slot, day) {
  const start = slotDay(slot?.startDay)
  const end = slotDay(slot?.endDay)
  const selected = moment(day).startOf("day")
  if (!start || !end || !selected.isValid()) return false
  return selected.isSameOrAfter(start, "day") && selected.isSameOrBefore(end, "day")
}

/**
 * Instant dispatch books an open window only.
 * A date that sits in a window that already ended (26 Nov–2 Dec on 3 Dec)
 * is moved onto the slot that contains today. Future dates stay on their own open slot.
 */
export function resolveInstantBookingSlot(selectedDate, slots, asOf = new Date()) {
  const list = Array.isArray(slots) ? slots : []
  const today = moment(asOf).startOf("day")
  const selected = selectedDate ? moment(selectedDate).startOf("day") : null
  const selectedDateOut = selected?.isValid() ? selected.toDate() : null

  if (!list.length) {
    return { bookingSlot: "", orderDate: selectedDateOut, shifted: false }
  }

  const open = list
    .filter((slot) => slot && !isExpiredDeliverySlot(slot, asOf))
    .sort((a, b) => (slotDay(a.startDay)?.valueOf() || 0) - (slotDay(b.startDay)?.valueOf() || 0))

  if (selected?.isValid()) {
    const exact = open.find((slot) => slotCoversDay(slot, selected))
    if (exact) {
      return { bookingSlot: String(slotId(exact)), orderDate: selected.toDate(), shifted: false }
    }
  }

  const pastOrToday = !selected?.isValid() || !selected.isAfter(today, "day")
  if (!pastOrToday) {
    return { bookingSlot: "", orderDate: selectedDateOut, shifted: false }
  }

  const current = open.find((slot) => slotCoversDay(slot, today))
  if (!current) {
    return { bookingSlot: "", orderDate: selectedDateOut, shifted: false }
  }

  const shifted = !selected?.isValid() || !selected.isSame(today, "day")
  return {
    bookingSlot: String(slotId(current)),
    orderDate: today.toDate(),
    shifted,
  }
}
