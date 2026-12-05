import React from "react"
import { render, screen, fireEvent } from "@testing-library/react"
import MonthOverviewPanel from "./MonthOverviewPanel"
import SlotLagwadMetrics from "./SlotLagwadMetrics"

jest.mock("network/core", () => ({
  API: {
    slots: {
      GET_SLOT_SECONDARY_SHED_BREAKDOWN: {},
      GET_SLOT_ORDER_DISPATCH_BY_BATCH: {},
      TRANSFER_EXPECTED_MORTALITY: {},
    },
  },
  NetworkManager: () => ({
    request: () => Promise.resolve({ data: { batches: [] } }),
  }),
}))

const summary = {
  totalAvailablePlants: 312285,
  totalExpectedInSlots: 434715,
  totalDeliveryThisMonth: 191614,
  totalDeliveryNative: 189114,
  totalDeliveryRolled: 196402,
  totalRemainingToDispatch: 88499,
  totalRemainingNative: 88499,
  totalRemainingRolled: 193902,
  totalAllDispatchedPlants: 103115,
  totalDispatchedNative: 100615,
  totalDispatchedRolled: 2500,
  totalDispatchedOther: 2500,
}

describe("slot metric Marathi definitions", () => {
  it("shows a Marathi definition on each month overview tile", () => {
    render(<MonthOverviewPanel summary={summary} sowingAllowed={false} />)

    expect(screen.getByText("Available for booking")).toBeInTheDocument()
    expect(screen.getByText("Sellable")).toBeInTheDocument()
    expect(screen.getByText("In process")).toBeInTheDocument()
    expect(screen.getByText("Ready in sheds")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Available for booking definition" }))
    expect(
      screen.getByText(/नवीन बुकिंगसाठी मोकळी असलेली एकूण रोपे/)
    ).toBeInTheDocument()
  })

  it("shows Lagwad strip for sowing-not-allowed (past = Lagwad only)", () => {
    render(
      <SlotLagwadMetrics
        slot={{
          _id: "s1",
          sowingAllowed: true,
          actualPlants: 100,
          startDay: "01-09-2026",
          endDay: "07-09-2026",
          isCurrentDateSlot: false,
        }}
        sowingAllowed={false}
        compact
      />
    )

    expect(screen.getByText("Lagwad")).toBeInTheDocument()
    expect(screen.getByText("happened")).toBeInTheDocument()
    expect(screen.queryByText("Sow")).not.toBeInTheDocument()
    expect(screen.queryByText("Ready")).not.toBeInTheDocument()
    expect(screen.queryByText("Exp. ready")).not.toBeInTheDocument()
    expect(screen.queryByText("Previous ready")).not.toBeInTheDocument()
    expect(screen.queryByText("Exp. mortality")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Lagwad definition" }))
    expect(screen.getByText(/लागवड झालेली रोपे/)).toBeInTheDocument()
  })

  it("shows Lagwad + Ready + Exp. ready + Previous ready on current G9 slot", () => {
    render(
      <SlotLagwadMetrics
        slot={{
          _id: "s2",
          actualPlants: 700278,
          actualReadyPlants: 700278,
          rolledInActualReadyPlants: 12400,
          startDay: "22-10-2026",
          endDay: "28-10-2026",
          isCurrentDateSlot: true,
        }}
        sowingAllowed={false}
        compact
      />
    )

    expect(screen.getByText("Lagwad")).toBeInTheDocument()
    expect(screen.getByText("Ready")).toBeInTheDocument()
    expect(screen.getByText("Exp. ready")).toBeInTheDocument()
    expect(screen.getByText("Previous ready")).toBeInTheDocument()
    expect(screen.getByText("12,400")).toBeInTheDocument()
    expect(screen.queryByText("Exp. mortality")).not.toBeInTheDocument()
  })

  it("shows Lagwad + Exp. ready only on future G9 slot", () => {
    render(
      <SlotLagwadMetrics
        slot={{
          _id: "s3",
          actualPlants: 80000,
          startDay: "29-10-2099",
          endDay: "04-11-2099",
          isCurrentDateSlot: false,
        }}
        sowingAllowed={false}
        compact
      />
    )

    expect(screen.getByText("Lagwad")).toBeInTheDocument()
    expect(screen.getByText("Exp. ready")).toBeInTheDocument()
    expect(screen.queryByText("Ready")).not.toBeInTheDocument()
    expect(screen.queryByText("Previous ready")).not.toBeInTheDocument()
    expect(screen.queryByText("Exp. mortality")).not.toBeInTheDocument()
  })
})
