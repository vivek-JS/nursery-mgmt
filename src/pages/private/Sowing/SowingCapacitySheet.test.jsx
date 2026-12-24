import React from "react"
import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import SowingCapacitySheet from "./SowingCapacitySheet"

jest.mock("./components/SowingShedStockTab", () => function ShedTab() {
  return <div>Shed-wise stock</div>
})

test("sowing capacity shows only shed-wise stock", () => {
  render(
    <MemoryRouter initialEntries={["/u/sowing-capacity"]}>
      <SowingCapacitySheet />
    </MemoryRouter>
  )
  expect(screen.getByText("Shed-wise stock")).toBeInTheDocument()
  expect(screen.queryByText(/Dispatch schedule/i)).not.toBeInTheDocument()
  expect(screen.queryByText(/Smart shed/i)).not.toBeInTheDocument()
})
