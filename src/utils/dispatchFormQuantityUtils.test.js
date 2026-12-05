import {
  autofillLoadMoreQuantities,
  buildDispatchOrderQuantityMaps,
  orderRowKeyFromOrder,
  pendingLoadMoreQty,
  repairDispatchOrderQuantities,
  resolveDispatchQtyForOrder,
} from "./dispatchFormQuantityUtils"

const officeTopUp = (orderId, original, delta) => [
  {
    orderId,
    originalDispatchQuantity: original,
    lastOfficeQtyDelta: delta,
    lastOfficeEditedAt: "2026-10-28T00:00:00.000Z",
  },
]

describe("autofillLoadMoreQuantities", () => {
  it("raises dispatch qty by the office top-up once", () => {
    const order = {
      details: { orderid: "abc", remainingPlants: 1000 },
      quantity: 6000,
    }
    const qtyMap = new Map([["abc", 5000]])
    const { qtyMap: next, raised } = autofillLoadMoreQuantities(
      [order],
      qtyMap,
      0,
      officeTopUp("abc", 5000, 1000)
    )
    expect(orderRowKeyFromOrder(order)).toBe("abc")
    expect(next.get("abc")).toBe(6000)
    expect(raised).toBe(1000)
  })

  it("does nothing when remaining is 0", () => {
    const order = {
      details: { orderid: "abc", remainingPlants: 0 },
      quantity: 5000,
    }
    const qtyMap = new Map([["abc", 5000]])
    const { qtyMap: next, raised } = autofillLoadMoreQuantities(
      [order],
      qtyMap,
      0,
      officeTopUp("abc", 5000, 1000)
    )
    expect(next.get("abc")).toBe(5000)
    expect(raised).toBe(0)
  })

  it("caps at edit max (saved + remaining + extra)", () => {
    const order = {
      details: { orderid: "abc", remainingPlants: 2000 },
      quantity: 7000,
    }
    const qtyMap = new Map([["abc", 5000]])
    const { qtyMap: next } = autofillLoadMoreQuantities(
      [order],
      qtyMap,
      0,
      officeTopUp("abc", 5000, 2000)
    )
    expect(next.get("abc")).toBe(7000)
  })

  it("does not add the same plants again after the line was already raised", () => {
    const order = {
      details: { orderid: "abc", remainingPlants: 2000 },
      quantity: 7000,
    }
    const qtyMap = new Map([["abc", 7000]])
    const { qtyMap: next, raised } = autofillLoadMoreQuantities(
      [order],
      qtyMap,
      0,
      officeTopUp("abc", 5000, 2000)
    )
    expect(next.get("abc")).toBe(7000)
    expect(raised).toBe(0)
  })

  it("leaves a partial order's leftover for a later vehicle", () => {
    const order = {
      details: { orderid: "abc", remainingPlants: 2000 },
      quantity: 10000,
    }
    const qtyMap = new Map([["abc", 8000]])
    const { raised } = autofillLoadMoreQuantities([order], qtyMap, 0, [
      { orderId: "abc", originalDispatchQuantity: 8000, dispatchQuantity: 8000 },
    ])
    expect(raised).toBe(0)
  })
})

describe("dispatch edit with multiple dummy orders", () => {
  const papayaId = "64a000000000000000000001"
  const muskId = "64a000000000000000000002"
  const melonId = "64a000000000000000000003"

  const papaya = {
    _id: papayaId,
    order: 9001,
    quantity: 10000,
    details: { orderid: papayaId, remainingPlants: 2000, numberOfPlants: 10000 },
  }
  const muskmelon = {
    _id: muskId,
    order: 9002,
    quantity: 8000,
    details: { orderid: muskId, remainingPlants: 0, numberOfPlants: 8000 },
  }
  const watermelon = {
    _id: melonId,
    order: 9003,
    quantity: 5000,
    details: { orderid: melonId, remainingPlants: 1500, numberOfPlants: 5000 },
  }

  const dispatchDoc = {
    _id: "dispatch-dummy-1",
    transportStatus: "LOADED",
    orderIds: [papayaId, muskId, melonId],
    orderDispatchDetails: [
      {
        orderId: { _id: papayaId },
        dispatchQuantity: 8000,
        shedLoadedQuantity: 8000,
      },
      {
        orderId: muskId,
        dispatchQuantity: 8000,
        shedLoadedQuantity: 8000,
      },
      {
        orderId: { _id: melonId },
        dispatchQuantity: 3500,
        shedLoadedQuantity: 2000,
      },
    ],
  }

  const orders = [papaya, muskmelon, watermelon]

  it("keeps each dummy order's saved qty and only adds an unapplied office top-up", () => {
    const { qtyMap: saved } = buildDispatchOrderQuantityMaps(dispatchDoc, orders)
    expect(saved.get(papayaId)).toBe(8000)
    expect(saved.get(muskId)).toBe(8000)
    expect(saved.get(melonId)).toBe(3500)

    const details = dispatchDoc.orderDispatchDetails.map((row) => {
      const id = String(row.orderId?._id || row.orderId)
      if (id !== papayaId) {
        return { ...row, orderId: id, originalDispatchQuantity: row.dispatchQuantity }
      }
      return {
        ...row,
        orderId: id,
        originalDispatchQuantity: 8000,
        lastOfficeQtyDelta: 2000,
        lastOfficeEditedAt: "2026-10-28T00:00:00.000Z",
      }
    })
    const { qtyMap, raised } = autofillLoadMoreQuantities(orders, saved, 0, details)
    expect(qtyMap.get(papayaId)).toBe(10000)
    expect(qtyMap.get(muskId)).toBe(8000)
    expect(qtyMap.get(melonId)).toBe(3500)
    expect(raised).toBe(2000)
    expect(
      pendingLoadMoreQty(papaya, 10000, {
        originalDispatchQuantity: 8000,
        lastOfficeQtyDelta: 2000,
        lastOfficeEditedAt: "2026-10-28T00:00:00.000Z",
      })
    ).toBe(0)

    const remainingAfter = {
      [papayaId]: 2000 - (qtyMap.get(papayaId) - saved.get(papayaId)),
      [muskId]: 0 - (qtyMap.get(muskId) - saved.get(muskId)),
      [melonId]: 1500 - (qtyMap.get(melonId) - saved.get(melonId)),
    }
    expect(remainingAfter).toEqual({
      [papayaId]: 0,
      [muskId]: 0,
      [melonId]: 1500,
    })
  })

  it("does not change the other orders when one is removed before save", () => {
    const { qtyMap: saved } = buildDispatchOrderQuantityMaps(dispatchDoc, orders)
    const qtyMap = new Map(saved)
    qtyMap.set(papayaId, 10000)
    const stillOnForm = [papaya, watermelon]
    const repaired = repairDispatchOrderQuantities(
      dispatchDoc,
      stillOnForm,
      qtyMap,
      saved
    )
    expect([...repaired.keys()].sort()).toEqual([melonId, papayaId].sort())
    expect(repaired.get(papayaId)).toBe(10000)
    expect(repaired.get(melonId)).toBe(3500)
    expect(repaired.has(muskId)).toBe(false)
    expect(resolveDispatchQtyForOrder(muskmelon, qtyMap, saved)).toBe(8000)
  })

  it("does not let one order's top-up fill another order", () => {
    const { qtyMap: saved } = buildDispatchOrderQuantityMaps(dispatchDoc, orders)
    const onlyPapaya = autofillLoadMoreQuantities([papaya], saved, 0, [
      {
        orderId: papayaId,
        originalDispatchQuantity: 8000,
        lastOfficeQtyDelta: 2000,
        lastOfficeEditedAt: "2026-10-28T00:00:00.000Z",
      },
    ])
    expect(onlyPapaya.qtyMap.get(muskId)).toBe(8000)
    expect(onlyPapaya.qtyMap.get(melonId)).toBe(3500)
    expect(onlyPapaya.raised).toBe(2000)
  })
})
