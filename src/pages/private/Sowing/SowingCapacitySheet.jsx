import React from "react"
import SowingShedStockTab from "./components/SowingShedStockTab"

/** Sowing capacity is shed-wise stock only. Counts come from GET /sowing/capacity-sheet/shed-stock. */
export default function SowingCapacitySheet() {
  return <SowingShedStockTab />
}
