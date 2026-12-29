import {
  isSowingVehicleLoadLine,
  orderCompleteShowLagwadPick,
  orderCompleteUseSowSelect,
  orderUsesLagwadStock,
  orderUsesSowingStock,
} from "./orderCompleteStockMode"

describe("orderCompleteStockMode", () => {
  const watermelon = { details: { sowingAllowed: false }, plantName: { name: "Watermelon" } }
  const papaya = { details: { sowingAllowed: true }, plantName: { name: "Papaya", sowingAllowed: true } }

  it("classifies sowing vs lagwad orders", () => {
    expect(orderUsesSowingStock(papaya)).toBe(true)
    expect(orderUsesLagwadStock(papaya)).toBe(false)
    expect(orderUsesSowingStock(watermelon)).toBe(false)
    expect(orderUsesLagwadStock(watermelon)).toBe(true)
  })

  it("useSowSelect only for sowing without load", () => {
    const batches = [{ batchId: "a1", sowingDate: "2026-01-01" }]
    expect(
      orderCompleteUseSowSelect({
        order: papaya,
        appLoadedLines: [],
        vehicleLoads: [],
        orderSowBatches: batches,
      })
    ).toBe(true)
    expect(
      orderCompleteUseSowSelect({
        order: watermelon,
        vehicleLoads: [],
        orderSowBatches: batches,
      })
    ).toBe(false)
    expect(
      orderCompleteUseSowSelect({
        order: papaya,
        appLoadedLines: [{ batchNumber: "X" }],
        vehicleLoads: [],
        orderSowBatches: batches,
      })
    ).toBe(false)
  })

  it("lagwad pick only for non-sowing pick_stock", () => {
    expect(
      orderCompleteShowLagwadPick({
        order: watermelon,
        batchUiMode: "pick_stock",
        appLoadedLines: [],
        useSowSelect: false,
      })
    ).toBe(true)
    expect(
      orderCompleteShowLagwadPick({
        order: papaya,
        batchUiMode: "pick_stock",
        appLoadedLines: [],
        useSowSelect: false,
      })
    ).toBe(false)
  })

  it("detects sowing vehicle load lines", () => {
    expect(isSowingVehicleLoadLine({ sowingDate: "2026-01-02", stockSource: "SOW_READY" })).toBe(true)
    expect(isSowingVehicleLoadLine({ batchNumber: "RB-12", pollyhouse: "GH1" })).toBe(false)
  })
})