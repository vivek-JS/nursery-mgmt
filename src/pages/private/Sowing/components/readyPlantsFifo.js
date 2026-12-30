export function orderedQty(row) {
  return Math.max(0, Math.floor(Number(row?.sowedQuantity ?? row?.plantsSowed) || 0))
}

export function arrivedQty(row) {
  return Math.max(0, Math.floor(Number(row?.plantsReceived) || 0))
}

export function pendingRemain(row) {
  return Math.max(0, orderedQty(row) - arrivedQty(row))
}

/** Oldest sow date first; leftover truck qty stays unassigned on lines. */
export function fifoQtyByEntry(rows, totalPlants) {
  let left = Math.max(0, Math.floor(Number(totalPlants) || 0))
  const out = {}
  const sorted = [...rows].sort((a, b) => {
    const da = String(a?.sowingDate || a?.sowDate || "")
    const db = String(b?.sowingDate || b?.sowDate || "")
    if (da !== db) return da.localeCompare(db)
    return String(a?.requestNumber || "").localeCompare(String(b?.requestNumber || ""))
  })
  for (const row of sorted) {
    const id = String(row._id)
    if (left <= 0) {
      out[id] = ""
      continue
    }
    const give = Math.min(pendingRemain(row), left)
    out[id] = give > 0 ? String(give) : ""
    left -= give
  }
  return out
}