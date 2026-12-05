import {
  isExpiredDeliverySlot,
  resolveInstantBookingSlot,
} from "./instantBookingSlot"

const asOf = new Date(2026, 11, 3, 15, 0, 0)

const slots = [
  { value: "old", startDay: "26-11-2026", endDay: "02-12-2026", availableQuantity: 400 },
  { value: "current", startDay: "03-12-2026", endDay: "09-12-2026", availableQuantity: 0 },
  { value: "next", startDay: "10-12-2026", endDay: "16-12-2026", availableQuantity: 10 },
]

describe("resolveInstantBookingSlot", () => {
  it("treats 26 Nov–2 Dec as expired on 3 Dec", () => {
    expect(isExpiredDeliverySlot(slots[0], asOf)).toBe(true)
    expect(isExpiredDeliverySlot(slots[1], asOf)).toBe(false)
  })

  it("books 3 Dec on the open window even when that slot has no available plants", () => {
    const resolved = resolveInstantBookingSlot(new Date(2026, 11, 3), slots, asOf)
    expect(resolved.bookingSlot).toBe("current")
    expect(resolved.shifted).toBe(false)
  })

  it("does not book a 3 Dec order onto the closed 26 Nov–2 Dec window", () => {
    const onlyOldAndEmptyCurrent = [slots[0], slots[1]]
    const resolved = resolveInstantBookingSlot(new Date(2026, 11, 2), onlyOldAndEmptyCurrent, asOf)
    expect(resolved.bookingSlot).toBe("current")
    expect(resolved.orderDate.getDate()).toBe(3)
    expect(resolved.shifted).toBe(true)
  })

  it("keeps a later open window when that date is selected", () => {
    const resolved = resolveInstantBookingSlot(new Date(2026, 11, 12), slots, asOf)
    expect(resolved.bookingSlot).toBe("next")
    expect(resolved.shifted).toBe(false)
  })

  it("does not fall back to an expired slot when today has no window", () => {
    const resolved = resolveInstantBookingSlot(new Date(2026, 11, 3), [slots[0]], asOf)
    expect(resolved.bookingSlot).toBe("")
  })
})
