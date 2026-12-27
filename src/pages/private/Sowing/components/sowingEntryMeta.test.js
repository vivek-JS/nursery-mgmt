import { excessOf, readyDateLabel, sowDateLabel } from "./sowingEntryMeta"

test("a named sowing shows Old instead of the sow date", () => {
  expect(sowDateLabel({ sowingName: "june", sowingDate: "2026-01-08" })).toBe("Old/June")
  expect(sowDateLabel({ subtypeName: "Bhujang", sowingDate: "2026-01-08" })).toBe("8 Jan 2026")
})

test("a named sowing still shows the ready date", () => {
  expect(readyDateLabel({ sowingName: "june", plantReadyDate: "19-11-2026" })).toBe("19 Nov 2026")
  expect(readyDateLabel({ sowingName: "Fresh", plantReadyDate: "19-11-2026" })).toBe("19 Nov 2026")
  expect(readyDateLabel({ sowingName: "GH ready", plantReadyDate: "20-12-2026" })).toBe("20 Dec 2026")
  expect(readyDateLabel({ plantReadyDate: "19-11-2026" })).toBe("19 Nov 2026")
})

test("excessOf uses the painted stamp, not the whole exp. ready pool", () => {
  // SR202610270001: orders cover 60,000. Stamp is 0. A missing cover cell must not
  // turn exp. ready (59,321) into excess.
  expect(
    excessOf({
      sowedQuantity: 67410,
      excessPlants: 0,
      bookedPlants: 0,
      affectedSlot: {
        batchId: "b",
        bufferPlants: 8089,
        excessPlants: 0,
      },
    })
  ).toBe(0)
})

test("excessOf keeps a real leftover from the stamp", () => {
  expect(
    excessOf({
      sowedQuantity: 8064,
      excessPlants: 96,
      bookedPlants: 7000,
      affectedSlot: { batchId: "b", bufferPlants: 968, excessPlants: 96 },
    })
  ).toBe(96)
})
