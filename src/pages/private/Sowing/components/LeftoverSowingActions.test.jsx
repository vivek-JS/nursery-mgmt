import React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import LeftoverSowingActions from "./LeftoverSowingActions"

const mockRequest = jest.fn()

jest.mock("network/core", () => ({
  API: {
    sowing: {
      GET_SOWING_LEFTOVER: "leftover",
      MIX_SOWING_REMAINDER: "mix",
      TRANSFER_SOWING_REMAINING: "transfer",
      MARK_SOWING_SELLABLE: "sellable",
    },
  },
  NetworkManager: (route) => ({ request: (...args) => mockRequest(route, ...args) }),
}))

jest.mock("helpers/toasts/toastHelper", () => ({
  Toast: { success: jest.fn(), error: jest.fn() },
}))

jest.mock("utils/roleUtils", () => ({
  useIsOfficeAdmin: () => true,
  useIsSuperAdmin: () => false,
}))

jest.mock("./SowBatchDestroyDialog", () => () => null)

const row = {
  _id: "entry-dummy",
  requestNumber: "SR-DUMMY",
  plantName: "Tomato",
  subtypeName: "Dummy",
  sowingDate: "01-10-2026",
}

const preview = {
  success: true,
  remaining: 400,
  later: [
    {
      _id: "later-1",
      requestNumber: "SR-LATER",
      plantReadyDate: "20-12-2026",
      plantName: "Tomato",
      subtypeName: "Dummy",
    },
  ],
}

beforeEach(() => {
  mockRequest.mockReset()
  mockRequest.mockImplementation(async (route) => {
    if (route === "leftover") return { data: preview }
    return { data: { success: true, message: "Added to Mix sowing" } }
  })
})

test("dummy leftover starts on Mix sowing and sends the typed count", async () => {
  render(<LeftoverSowingActions row={row} remaining={400} old={false} onDone={() => {}} />)
  fireEvent.click(await screen.findByRole("button", { name: "Move leftover" }))
  expect(await screen.findByRole("radio", { name: "Mix sowing" })).toBeChecked()
  const count = screen.getByLabelText("How many plants?")
  expect(count).toHaveValue(400)
  fireEvent.change(count, { target: { value: "250" } })
  fireEvent.click(screen.getByRole("button", { name: "Move" }))
  await waitFor(() => {
    expect(mockRequest.mock.calls.find((call) => call[0] === "mix")).toBeTruthy()
  })
  const mixCall = mockRequest.mock.calls.find((call) => call[0] === "mix")
  expect(mixCall[1]).toEqual({ plants: 250 })
  expect(mixCall[2].pathParams).toEqual(["entry-dummy"])
})

test("dummy leftover can move onto the later sowing", async () => {
  render(<LeftoverSowingActions row={row} remaining={400} old={false} onDone={() => {}} />)
  fireEvent.click(await screen.findByRole("button", { name: "Move leftover" }))
  fireEvent.click(await screen.findByRole("radio", { name: "Move to a later sowing" }))
  fireEvent.click(screen.getByRole("radio", { name: /SR-LATER/ }))
  fireEvent.click(screen.getByRole("button", { name: "Move" }))
  await waitFor(() => {
    expect(mockRequest.mock.calls.find((call) => call[0] === "transfer")).toBeTruthy()
  })
  const transfer = mockRequest.mock.calls.find((call) => call[0] === "transfer")
  expect(transfer[1]).toEqual({ plants: 400, targetEntryId: "later-1" })
})

test("keep here does not call the API", async () => {
  render(<LeftoverSowingActions row={row} remaining={400} old={false} onDone={() => {}} />)
  fireEvent.click(await screen.findByRole("button", { name: "Move leftover" }))
  fireEvent.click(await screen.findByRole("radio", { name: "Keep here" }))
  fireEvent.click(screen.getByRole("button", { name: "Keep here" }))
  expect(mockRequest.mock.calls.some((call) => call[0] === "mix" || call[0] === "transfer")).toBe(false)
})

test("a sowing with no plants has no move button", () => {
  render(<LeftoverSowingActions row={row} remaining={0} old={false} onDone={() => {}} />)
  expect(screen.queryByRole("button", { name: "Move leftover" })).toBeNull()
})
