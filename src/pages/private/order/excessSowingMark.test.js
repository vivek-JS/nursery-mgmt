import { excessSowingMarks, sowingBatchLabel } from "./excessSowingMark"

describe("excessSowingMark", () => {
  it("marks received GH stock and leaves a normal sowing as the variety only", () => {
    expect(
      excessSowingMarks({
        subtypeName: "GH15",
        readyPlants: true,
        readyPlantsReceived: true,
      }).map((mark) => mark.label)
    ).toEqual(["GH ready", "GH15"])

    expect(
      excessSowingMarks({
        subtypeName: "GH Taiwan",
        readyPlants: true,
        readyPlantsReceived: true,
      }).map((mark) => mark.label)
    ).toEqual(["GH ready", "GH Taiwan"])

    expect(
      excessSowingMarks({
        subtypeName: "Pandurang",
        readyPlants: false,
      }).map((mark) => mark.label)
    ).toEqual(["Pandurang"])
  })

  it("marks a GH truck that has not arrived, and hides a pending batch number", () => {
    expect(
      excessSowingMarks({
        subtypeName: "GH 15",
        readyPlants: true,
        readyPlantsReceived: false,
      }).map((mark) => mark.label)
    ).toEqual(["GH 15", "Pending received"])
    expect(sowingBatchLabel("GH_2611")).toBe("GH_2611")
    expect(sowingBatchLabel("PENDING-SR202611270002")).toBe("")
  })
})
