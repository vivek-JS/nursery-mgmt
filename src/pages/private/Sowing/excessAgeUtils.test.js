import {
  ageDaysFromReady,
  ageLabel,
  excessLineFromBatch,
  groupExcessByAge,
  todayExcessSlotIds,
} from "./excessAgeUtils"

test("ageDaysFromReady counts whole days from ready to today", () => {
  expect(ageDaysFromReady("20-10-2026", "2026-10-28")).toBe(8)
  expect(ageDaysFromReady("2026-10-28", "2026-10-28")).toBe(0)
  expect(ageDaysFromReady("30-10-2026", "2026-10-28")).toBe(-2)
  expect(ageLabel(8)).toBe("8 days old")
  expect(ageLabel(0)).toBe("Ready today")
  expect(ageLabel(-2)).toBe("Ready in 2d")
})

test("groupExcessByAge puts oldest ready first and sums plants", () => {
  const groups = groupExcessByAge(
    [
      { plantReadyDate: "28-10-2026", excess: 100, plantName: "A", subtypeName: "x" },
      { plantReadyDate: "20-10-2026", excess: 50, plantName: "B", subtypeName: "y" },
      { plantReadyDate: "20-10-2026", excess: 25, plantName: "C", subtypeName: "z" },
      { plantReadyDate: "", excess: 10, plantName: "D", subtypeName: "w" },
    ],
    "2026-10-28"
  )
  expect(groups.map((g) => g.readyDate)).toEqual(["20-10-2026", "28-10-2026", ""])
  expect(groups[0].plants).toBe(75)
  expect(groups[0].ageDays).toBe(8)
  expect(groups[0].ageLabel).toBe("8 days old")
  expect(groups[1].ageLabel).toBe("Ready today")
})

test("excessLineFromBatch skips zero / irrelevant", () => {
  expect(excessLineFromBatch({ excessPlants: 0 })).toBeNull()
  expect(excessLineFromBatch({ excessPlants: 40, isIrrelevant: true })).toBeNull()
  expect(excessLineFromBatch({ excessPlants: 40, requestNumber: "SR1" }, { plantName: "W" })).toMatchObject({
    excess: 40,
    requestNumber: "SR1",
    plantName: "W",
  })
})

test("todayExcessSlotIds only keeps Now cells with free net", () => {
  const ids = todayExcessSlotIds([
    { now: { net: 1200, slotIds: ["a", "b"] } },
    { now: { net: 0, slotIds: ["c"] } },
    { current: { net: 50, slotId: "d" } },
  ])
  expect(ids).toEqual(["a", "b", "d"])
})
