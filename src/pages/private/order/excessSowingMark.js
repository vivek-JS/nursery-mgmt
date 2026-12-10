function varietyKey(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "")
}

export function isGhVarietyName(name) {
  const key = varietyKey(name)
  return key === "gh15" || key === "ghtaiwan"
}

/** Truck batch on a received ready-plants sowing. Pending numbers stay hidden. */
export function sowingBatchLabel(batchNumber) {
  const batch = String(batchNumber || "").trim()
  if (!batch || /^pending-/i.test(batch)) return ""
  return batch
}

/**
 * Chips that separate a GH ready-plants sowing from a normal sowing.
 * Received GH stock is "GH ready". A truck that has not arrived is "Not received".
 */
export function excessSowingMarks(row) {
  const variety = String(row?.subtypeName || "").trim()
  const ready = row?.readyPlants === true
  const received = row?.readyPlantsReceived !== false
  const marks = []
  if (ready && received && isGhVarietyName(variety)) {
    marks.push({ id: "gh-ready", label: "GH ready", tone: "ready" })
  } else if (ready && received) {
    marks.push({ id: "ready", label: "Ready plants", tone: "ready" })
  }
  if (variety) marks.push({ id: "variety", label: variety, tone: "variety" })
  if (ready && !received) marks.push({ id: "pending", label: "Pending received", tone: "pending" })
  return marks
}
