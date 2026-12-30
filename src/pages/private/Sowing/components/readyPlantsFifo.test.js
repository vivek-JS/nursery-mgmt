import { fifoQtyByEntry, pendingRemain, sortPendingFifo } from "./readyPlantsFifo"

test("fifo fills latest-ready lines first up to remaining due", () => {
  const rows = [
    { _id: "old", sowingDate: "2026-01-01", plantReadyDate: "2026-01-10", plantsSowed: 500, plantsReceived: 200 },
    { _id: "new", sowingDate: "2026-01-05", plantReadyDate: "2026-01-20", plantsSowed: 1000, plantsReceived: 0 },
  ]
  expect(pendingRemain(rows[0])).toBe(300)
  expect(sortPendingFifo(rows).map((r) => r._id)).toEqual(["new", "old"])
  expect(fifoQtyByEntry(rows, 400)).toEqual({ new: "400", old: "" })
})

test("fifo does not assign when total is zero", () => {
  const rows = [{ _id: "x", sowingDate: "2026-01-01", plantsSowed: 100, plantsReceived: 0 }]
  expect(fifoQtyByEntry(rows, 0)).toEqual({ x: "" })
})