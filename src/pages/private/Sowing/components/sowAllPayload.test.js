import assert from "node:assert/strict"
import { plantsLeft, sowAllEntry } from "./sowAllPayload"

const row = {
  remainingPlants: 17000,
  conversionFactor: 1000,
  packetsRemaining: 20,
  raisingPacketsRemaining: 0,
  plantReadyDays: 18,
}

const common = {
  shedName: "Panhalgad",
  labour: 6,
  sowDate: "2026-10-24",
  machineStart: "08:00",
  machineEnd: "12:30",
}

test("full sow uses the packets the plants need and returns the rest", () => {
  const entry = sowAllEntry({ row, plantsSowed: 17000, common })
  assert.equal(entry.partial, false)
  assert.equal(entry.payload.plantsSowed, 17000)
  assert.equal(entry.payload.packetsUsed, 17)
  assert.equal(entry.payload.packetsToReturn, 3)
  assert.equal(entry.payload.completeSowing, true)
  assert.equal(entry.payload.shedName, "Panhalgad")
  assert.equal(entry.payload.laboursLadies, 6)
  assert.equal(entry.payload.machineStartTime, "08:00")
  assert.equal(entry.payload.plantReadyDays, 18)
})

test("sowed below the plants left is a partial and still returns unused packets", () => {
  const entry = sowAllEntry({ row, plantsSowed: "8000", common })
  assert.equal(entry.partial, true)
  assert.equal(entry.payload.plantsSowed, 8000)
  assert.equal(entry.payload.packetsUsed, 8)
  assert.equal(entry.payload.packetsToReturn, 12)
  assert.equal(entry.payload.completeSowing, true)
})

test("zero sowed is skipped", () => {
  assert.equal(sowAllEntry({ row, plantsSowed: 0, common }), null)
  assert.equal(sowAllEntry({ row, plantsSowed: "", common }), null)
})

test("no open packets still closes the sow", () => {
  const entry = sowAllEntry({
    row: { ...row, packetsRemaining: 0, conversionFactor: 0 },
    plantsSowed: 17000,
    common,
  })
  assert.equal(entry.partial, false)
  assert.equal(entry.payload.packetsUsed, 0)
  assert.equal(entry.payload.packetsToReturn, 0)
  assert.equal(entry.payload.raisingPacketsUsed, 0)
})

test("raising packets are used after company packets", () => {
  const entry = sowAllEntry({
    row: { ...row, packetsRemaining: 5, raisingPacketsRemaining: 15 },
    plantsSowed: 12000,
    common,
  })
  assert.equal(entry.payload.packetsUsed, 5)
  assert.equal(entry.payload.packetsToReturn, 0)
  assert.equal(entry.payload.raisingPacketsUsed, 7)
  assert.equal(entry.payload.raisingPacketsToReturn, 8)
})

test("plants left prefers remainingPlants, including zero", () => {
  assert.equal(plantsLeft({ remainingPlants: 0, expectedPlants: 9000 }), 0)
  assert.equal(plantsLeft({ expectedPlants: 9000, sowedQuantity: 2000 }), 7000)
})
