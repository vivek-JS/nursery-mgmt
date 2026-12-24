import React from "react"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import SowingShedStockTab from "./SowingShedStockTab"

const mockRequest = jest.fn()

jest.mock("network/core", () => ({
  API: { sowing: { GET_CAPACITY_SHED_STOCK: "shed-stock" } },
  NetworkManager: () => ({ request: mockRequest }),
}))
jest.mock("components/DrawerExportButton", () => function Export() {
  return null
})
jest.mock("pages/private/LagwadAnalysis/DestroyPlantsDialog", () => function Destroy() {
  return null
})

const payload = {
  success: true,
  totals: {
    sheds: 1,
    batches: 1,
    sowed: 1000,
    returned: 0,
    remaining: 200,
    readyRemaining: 200,
    current: 200,
    expected: 0,
    gone: 800,
    toOrders: 500,
    destroyed: 0,
    otherGone: 300,
  },
  sheds: [
    {
      shed: "Sinhagad",
      batchCount: 1,
      activeBatchCount: 1,
      sowed: 1000,
      returned: 0,
      remaining: 200,
      readyRemaining: 200,
      current: 200,
      expected: 0,
      gone: 800,
      toOrders: 500,
      destroyed: 0,
      otherGone: 300,
      batches: [
        {
          batchId: "b1",
          batchNumber: "309",
          plantName: "Banana",
          subtypeName: "G9",
          sowed: 1000,
          returned: 0,
          remaining: 200,
          readyRemaining: 200,
          current: 200,
          expected: 0,
          gone: 800,
          toOrders: 500,
          destroyed: 0,
          otherGone: 300,
          lines: [
            {
              inwardId: "in1",
              size: "R1",
              cavity: 126,
              lagwadDate: "2026-11-19",
              readyDate: "2026-12-19",
              ready: true,
              sowed: 1000,
              remaining: 200,
              readyNow: 200,
              current: 200,
              expected: 0,
              gone: 800,
              destroyed: 0,
            },
          ],
          orders: [
            {
              orderId: "o1",
              orderNumber: 4521,
              farmerName: "Ramesh",
              farmerMobile: "9999999999",
              plants: 500,
              lastAt: "2026-12-12T11:31:00.000Z",
              loadedAt: "2026-12-12T11:31:00.000Z",
              dispatchedAt: "2026-12-10T08:00:00.000Z",
            },
          ],
          loads: [
            {
              loadId: "l1",
              orderId: "o1",
              inwardId: "in1",
              orderNumber: 4521,
              farmerName: "Ramesh",
              plants: 500,
              loadedAt: "2026-12-12T11:31:00.000Z",
              dispatchedAt: "2026-12-10T08:00:00.000Z",
            },
          ],
        },
      ],
    },
  ],
}

beforeEach(() => {
  mockRequest.mockResolvedValue({ data: payload })
})

test("clicking Gone opens orders with dispatch date and WhatsApp load date", async () => {
  render(<SowingShedStockTab />)
  expect(await screen.findByText("Sinhagad")).toBeInTheDocument()

  fireEvent.click(screen.getAllByRole("button", { name: /Gone 800 · orders, dispatch date and load date/i })[1])

  const dialog = await screen.findByRole("dialog")
  expect(within(dialog).getByText(/Gone · WhatsApp load flow/i)).toBeInTheDocument()
  expect(within(dialog).getByText("#4521")).toBeInTheDocument()
  expect(within(dialog).getByText("Ramesh")).toBeInTheDocument()
  expect(within(dialog).getByText("Dispatched")).toBeInTheDocument()
  expect(within(dialog).getByText("Loaded")).toBeInTheDocument()
  await waitFor(() => {
    expect(within(dialog).getByText(/10 Dec/)).toBeInTheDocument()
    expect(within(dialog).getByText(/12 Dec/)).toBeInTheDocument()
  })
})
