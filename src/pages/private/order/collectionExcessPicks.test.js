import { picksMatchingOldChoice } from "./collectionExcessPicks"

const oldPreview = {
  totalFree: 15000,
  entries: [
    {
      slotId: "slot-a",
      batchId: "batch-a",
      sowingDate: "16-10-2026",
      plantReadyDate: "30-10-2026",
      shedName: "1",
      requestNumber: "SR202610160004",
      freePlants: 10066,
      offsetDays: -2,
    },
    {
      slotId: "slot-b",
      batchId: "batch-b",
      sowingDate: "07-10-2026",
      plantReadyDate: "25-10-2026",
      shedName: "1",
      requestNumber: "SR202610070001",
      freePlants: 9314,
      offsetDays: -7,
    },
  ],
}

const newEntries = [
  { entryId: "entry-b", sourceBatchId: "batch-b", requestNumber: "SR202610070001", freePlants: 9314 },
  { entryId: "entry-a", sourceBatchId: "batch-a", requestNumber: "SR202610160004", freePlants: 10066 },
  { entryId: "entry-other", requestNumber: "SR-OTHER", freePlants: 5000 },
]

test("copies the old popup selection onto the matching new entries", () => {
  const { picks, missing } = picksMatchingOldChoice(oldPreview, newEntries, 12000)
  expect(picks).toEqual({ "entry-a": 10066, "entry-b": 1934 })
  expect(missing).toEqual([])
})

test("matches by request number when the new entry has no batch id", () => {
  const { picks } = picksMatchingOldChoice(
    oldPreview,
    [{ entryId: "entry-a", requestNumber: "SR202610160004", freePlants: 10066 }],
    5000
  )
  expect(picks).toEqual({ "entry-a": 5000 })
})

test("leaves the new picker empty when the old popup cannot cover", () => {
  const { picks, missing } = picksMatchingOldChoice({ ...oldPreview, totalFree: 1000 }, newEntries, 12000)
  expect(picks).toEqual({})
  expect(missing).toEqual([])
})

test("names an old sowing that is not on the new collection", () => {
  const { picks, missing } = picksMatchingOldChoice(oldPreview, [], 5000)
  expect(picks).toEqual({})
  expect(missing).toEqual(["SR202610160004"])
})
