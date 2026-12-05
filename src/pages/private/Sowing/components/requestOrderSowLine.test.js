import { orderCoverBreakdown, requestOrderSowLine } from "./requestOrderSowLine"

test("prefers API model fields orderPlants / sownHere / remaining", () => {
  const b = orderCoverBreakdown({
    orderPlants: 8000,
    sownHere: 7244,
    remaining: 756,
    stillNeed: 756,
    coverStatus: "partial",
    coverKind: "fifo",
    coveredPlants: 7244,
  })
  expect(b.booked).toBe(8000)
  expect(b.fromThis).toBe(7244)
  expect(b.remaining).toBe(756)
  expect(b.stillNeed).toBe(756)
  expect(b.status).toBe("partial")
})

test("Also fills remaining → Covered + Remaining 0", () => {
  const b = orderCoverBreakdown({
    plants: 15000,
    fromThisSowing: 12660,
    coverKind: "excess",
    sowingDone: true,
    otherCoverSources: [{ requestNumber: "SR202610240004", plants: 2340 }],
  })
  expect(b.fromThis).toBe(12660)
  expect(b.fromOthers).toBe(2340)
  expect(b.remaining).toBe(0)
  expect(b.stillNeed).toBe(0)
  expect(b.status).toBe("done")
})

test("API stale remaining with Also still shows 0", () => {
  const b = orderCoverBreakdown({
    orderPlants: 15000,
    sownHere: 12660,
    remaining: 2340,
    coverStatus: "partial",
    otherCoverSources: [{ requestNumber: "SR202610240004", plants: 2340 }],
  })
  expect(b.remaining).toBe(0)
  expect(b.status).toBe("done")
})

test("partial cover with sowingDone false is sown here, not the full order", () => {
  const b = orderCoverBreakdown({
    plants: 23500,
    sowingDone: false,
    coveredPlants: 20000,
    remaining: 23500,
    stillNeed: 23500,
    coverStatus: "need",
  })
  expect(b.fromThis).toBe(20000)
  expect(b.remaining).toBe(3500)
  expect(b.status).toBe("partial")
})

test("partial when this sow + others still short of order", () => {
  const b = orderCoverBreakdown({
    plants: 8000,
    fromThisSowing: 5000,
    otherCoverSources: [{ requestNumber: "SR202610080002", plants: 756 }],
  })
  expect(b.remaining).toBe(2244)
  expect(b.stillNeed).toBe(2244)
  expect(b.status).toBe("partial")
})

test("export line stays short and readable", () => {
  const line = requestOrderSowLine({
    orderPlants: 15000,
    sownHere: 12660,
    remaining: 0,
    stillNeed: 0,
    coverStatus: "done",
    otherCoverSources: [{ requestNumber: "SR202610240004", plants: 2340 }],
  })
  expect(line).toContain("Order 15,000")
  expect(line).toContain("sown here 12,660")
  expect(line).toContain("remaining 0")
  expect(line).toContain("also 2,340 SR202610240004")
})
