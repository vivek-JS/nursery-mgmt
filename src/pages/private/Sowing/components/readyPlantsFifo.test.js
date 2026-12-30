import { fifoQtyByEntry, pendingRemain } from "./readyPlantsFifo"

test("fifo fills oldest lines up to remaining due", () => {
  const rows = [
    { _id: "b", sowingDate: "2026-01-02", plantsSowed: 1000, plantsReceived: 0 },
    { _id: "a", sowingDate: "2026-01-01", plantsSowed: 500, plantsReceived: 200 },
  ]
  expect(pendingRemain(rows[1])).toBe(300)
  expect(fifoQtyByEntry(rows, 400)).toEqual({ a: "300", b: "100" })
})

test("fifo does not assign when total is zero", () => {
  const rows = [{ _id: "x", sowingDate: "2026-01-01", plantsSowed: 100, plantsReceived: 0 }]
  expect(fifoQtyByEntry(rows, 0)).toEqual({ x: "" })
})