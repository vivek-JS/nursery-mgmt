export function orderedQty(row) {
  return Math.max(0, Math.floor(Number(row?.sowedQuantity ?? row?.plantsSowed) || 0))
}

export function arrivedQty(row) {
  return Math.max(0, Math.floor(Number(row?.plantsReceived) || 0))
}

export function pendingRemain(row) {
  return Math.max(0, orderedQty(row) - arrivedQty(row))
}

/** Latest ready date (then latest sow) first — matches truck receive on newest pending. */
export function sortPendingFifo(rows, readyYmdOf) {
  const readyOf =
    readyYmdOf ||
    ((row) =>
      String(row?.plantReadyDate || row?.affectedSlot?.plantReadyDate || row?.orderReadyDate || "").slice(0, 10))
  return [...rows].sort((a, b) => {
    const ra = readyOf(a)
    const rb = readyOf(b)
    if (ra !== rb) return rb.localeCompare(ra)
    const da = String(a?.sowingDate || a?.sowDate || "")
    const db = String(b?.sowingDate || b?.sowDate || "")
    if (da !== db) return db.localeCompare(da)
    return String(b?.requestNumber || "").localeCompare(String(a?.requestNumber || ""))
  })
}

/** Fills lines in latest-ready order; leftover truck qty stays unassigned. */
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