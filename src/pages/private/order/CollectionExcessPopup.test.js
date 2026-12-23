import React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { NetworkManager } from "network/core"
import CollectionExcessPopup from "./CollectionExcessPopup"

jest.mock("network/core", () => ({
  NetworkManager: jest.fn(),
  API: { sowing: { GET_SOWING_ENTRIES_EXCESS: {} } },
}))

const entry = {
  entryId: "e1",
  requestNumber: "SR1",
  sowingName: "Ready pingat",
  subtypeName: "GH15",
  batchNumber: "GH_2611",
  readyPlants: true,
  readyPlantsReceived: true,
  freePlants: 1000,
  offsetDays: 0,
  sowingDate: "01-11-2026",
  plantReadyDate: "10-11-2026",
}

test("the collection form selects a sowing and offers cover and full sowing", async () => {
  const onCover = jest.fn()
  const onSow = jest.fn()
  NetworkManager.mockReturnValue({
    request: jest.fn(async () => ({
      data: {
        success: true,
        data: { totalFree: 1000, windowDays: 3, pastWindowDays: 12, entries: [entry] },
      },
    })),
  })
  render(
    <CollectionExcessPopup
      open
      need={400}
      onClose={() => {}}
      onCover={onCover}
      onSow={onSow}
      query={{ plantId: "p", subtypeId: "s", deliveryDate: "2026-11-10", plantName: "Tomato" }}
    />
  )
  expect(await screen.findByText("GH ready")).toBeTruthy()
  expect(screen.getByText("Ready pingat")).toBeTruthy()
  expect(screen.getByText(/SR1/)).toBeTruthy()
  expect(screen.getByText("GH15")).toBeTruthy()
  expect(screen.getByText(/GH_2611/)).toBeTruthy()
  const coverBtn = await screen.findByRole("button", { name: /Excess मधून cover करू \(400\)/ })
  fireEvent.click(screen.getByRole("button", { name: /या order ची पूर्ण sowing करू/ }))
  expect(onSow).toHaveBeenCalledWith(1000)
  fireEvent.click(coverBtn)
  expect(onCover.mock.calls[0][0][0]).toMatchObject({ entryId: "e1", plants: 400 })
})

test("show all sowings reloads the excess list", async () => {
  const request = jest.fn(async (_payload, query) => ({
    data: {
      success: true,
      data: {
        totalFree: query?.allSowings ? 1500 : 1000,
        windowDays: 15,
        pastWindowDays: 3,
        entries: query?.allSowings
          ? [entry, { ...entry, entryId: "e2", requestNumber: "SR2", sowingName: "Old sow", freePlants: 500 }]
          : [entry],
      },
    },
  }))
  NetworkManager.mockReturnValue({ request })
  render(
    <CollectionExcessPopup
      open
      need={400}
      onClose={() => {}}
      onCover={() => {}}
      onSow={() => {}}
      query={{ plantId: "p", subtypeId: "s", deliveryDate: "2027-01-07", plantName: "Watermelon" }}
    />
  )
  expect(await screen.findByText("Ready pingat")).toBeTruthy()
  fireEvent.click(screen.getByLabelText(/Show all sowings/))
  expect(await screen.findByText("Old sow")).toBeTruthy()
  expect(request.mock.calls.some((call) => call[1]?.allSowings)).toBe(true)
})
