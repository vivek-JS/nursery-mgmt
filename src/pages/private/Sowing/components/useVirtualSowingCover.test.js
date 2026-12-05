import { toSowingMap } from "./useVirtualSowingCover"

test("sums each sowing's FIFO cover across orders and keeps the balance left", () => {
  const map = toSowingMap({
    deliveries: [
      { orderId: "o1", covers: [{ requestNumber: "SR17", plants: 12000 }] },
      { orderId: "o2", covers: [{ requestNumber: "SR17", plants: 10000 }] },
      { orderId: "o3", covers: [{ requestNumber: "SR25", plants: 20000 }] },
    ],
    balance: [
      { requestNumber: "SR17", plants: 3360 },
      { requestNumber: "SR21", plants: 36369 },
    ],
  })

  expect(map.get("SR17")).toEqual({ covered: 22000, orderIds: ["o1", "o2"], left: 3360 })
  expect(map.get("SR25")).toEqual({ covered: 20000, orderIds: ["o3"], left: 0 })
  expect(map.get("SR21")).toEqual({ covered: 0, orderIds: [], left: 36369 })
})

test("a missing variety gives an empty map", () => {
  expect(toSowingMap(undefined).size).toBe(0)
})
