import {
  autoFillCoverPicks,
  bookedSubtypeId,
  complementaryPair,
  excessWindowForPlant,
  visibleOrderSubtypes,
} from "./complementarySubtype"

const subtypes = [
  { label: "G9", value: "g9" },
  { label: "Pandurang", value: "pan" },
  { label: "GH 15", value: "gh" },
]

describe("complementarySubtype", () => {
  it("hides GH 15 and keeps Pandurang when both exist", () => {
    expect(visibleOrderSubtypes(subtypes).map((row) => row.value)).toEqual(["g9", "pan"])
    expect(bookedSubtypeId(subtypes, "gh")).toBe("pan")
    expect(bookedSubtypeId(subtypes, "g9")).toBe("g9")
    expect(bookedSubtypeId(subtypes, "")).toBe("")
  })

  it("leaves the list alone when the pair is incomplete", () => {
    const onlyGh = [{ label: "GH-15", value: "gh" }]
    expect(complementaryPair(onlyGh)).toBeNull()
    expect(visibleOrderSubtypes(onlyGh)).toEqual(onlyGh)
    expect(bookedSubtypeId(onlyGh, "gh")).toBe("gh")
  })

  it("uses the papaya window and fills GH 15 picks up to the quantity", () => {
    expect(excessWindowForPlant("Papaya")).toEqual({ windowDays: 40, pastWindowDays: 40 })
    expect(excessWindowForPlant("Banana")).toEqual({ windowDays: 3, pastWindowDays: 12 })
    expect(
      autoFillCoverPicks(
        [
          { entryId: "a", freePlants: 400 },
          { entryId: "b", freePlants: 900 },
        ],
        1000
      )
    ).toEqual([
      { entryId: "a", plants: 400 },
      { entryId: "b", plants: 600 },
    ])
  })
})
