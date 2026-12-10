import {
  autoFillCoverPicks,
  bookedSubtypeId,
  complementaryPair,
  complementaryPairs,
  excessWindowForPlant,
  readyCoverSubtypeId,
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

  it("folds Papaya Taiwan with GH Taiwan the same way as Pandurang with GH15", () => {
    const rows = [
      { _id: "gh", name: "GH15" },
      { _id: "pan", name: "Pandurang" },
      { _id: "tw", name: "Taiwan" },
      { _id: "ght", name: "GH Taiwan" },
      { _id: "eco", name: "EcoBerry" },
    ]
    expect(complementaryPairs(rows).map((pair) => `${pair.booked.label} + ${pair.ready.label}`)).toEqual([
      "Pandurang + GH15",
      "Taiwan + GH Taiwan",
    ])
    expect(visibleOrderSubtypes(rows).map((row) => row.name)).toEqual(["Pandurang", "Taiwan", "EcoBerry"])
  })

  it("hides GH Taiwan and books Taiwan the same way", () => {
    const rows = [
      { label: "Taiwan", value: "tw" },
      { label: "GH Taiwan", value: "ght" },
      { label: "G9", value: "g9" },
    ]
    expect(visibleOrderSubtypes(rows).map((row) => row.value)).toEqual(["tw", "g9"])
    expect(bookedSubtypeId(rows, "ght")).toBe("tw")
    expect(readyCoverSubtypeId(rows, "tw")).toBe("ght")
    expect(complementaryPair(rows)).toBeNull()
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
