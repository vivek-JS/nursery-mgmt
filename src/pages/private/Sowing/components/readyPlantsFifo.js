export function orderedQty(row) {
  return Math.max(0, Math.floor(Number(row?.sowedQuantity ?? row?.plantsSowed) || 0))
}

export function arrivedQty(row) {
  return Math.max(0, Math.floor(Number(row?.plantsReceived) || 0))
}

export function pendingRemain(row) {
  return Math.max(0, orderedQty(row) - arrivedQty(row))
}

/** Earliest ready date first — truck covers imminent ready slots (Dec 29 before Jan 12). */
export function sortPendingFifo(rows, readyYmdOf) {
  const readyOf =
    readyYmdOf ||
    ((row) =>
      String(row?.plantReadyDate || row?.affectedSlot?.plantReadyDate || row?.orderReadyDate || "").slice(0, 10))
  return [...rows].sort((a, b) => {
    const ra = readyOf(a)
    const rb = readyOf(b)
    if (ra !== rb) return ra.localeCompare(rb)
    const da = String(a?.sowingDate || a?.sowDate || "")
    const db = String(b?.sowingDate || b?.sowDate || "")
    if (da !== db) return da.localeCompare(db)
    return String(a?.requestNumber || "").localeCompare(String(b?.requestNumber || ""))
  })
}

/** Fills lines in earliest-ready order; leftover truck qty stays unassigned. */
export function fifoQtyByEntry(rows, totalPlants, readyYmdOf) {
  let left = Math.max(0, Math.floor(Number(totalPlants) || 0))
  const out = {}
  const sorted = sortPendingFifo(rows, readyYmdOf)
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