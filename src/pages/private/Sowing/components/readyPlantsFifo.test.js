import { fifoQtyByEntry, pendingRemain, sortPendingFifo } from "./readyPlantsFifo"

test("fifo fills earliest-ready lines first up to remaining due", () => {
  const rows = [
    { _id: "late", sowingDate: "2026-01-05", plantReadyDate: "2027-01-12", plantsSowed: 12000, plantsReceived: 0 },
    { _id: "soon", sowingDate: "2026-01-01", plantReadyDate: "2026-12-29", plantsSowed: 7000, plantsReceived: 0 },
  ]
  expect(pendingRemain(rows[1])).toBe(7000)
  expect(sortPendingFifo(rows).map((r) => r._id)).toEqual(["soon", "late"])
  expect(fifoQtyByEntry(rows, 12000)).toEqual({ soon: "7000", late: "5000" })
})

test("fifo does not assign when total is zero", () => {
  const rows = [{ _id: "x", sowingDate: "2026-01-01", plantsSowed: 100, plantsReceived: 0 }]
  expect(fifoQtyByEntry(rows, 0)).toEqual({ x: "" })
})