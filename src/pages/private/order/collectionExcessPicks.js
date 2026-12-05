import { autoFillPicks, groupExcessEntries } from "./ExcessBatchCoverDialog"

/**
 * Plants the existing excess popup would select, copied onto new-collection entries.
 * Match the sowing batch first, then the request number.
 */
export function picksMatchingOldChoice(preview, entries = [], need = 0, initialPicks = null) {
  const rows = groupExcessEntries(preview?.entries || [])
  const needQty = Math.max(0, Math.floor(Number(need) || 0))
  const totalFree = Number(preview?.totalFree) || 0
  const isFull = needQty > 0 && totalFree >= needQty
  const rowPicks =
    initialPicks && Object.keys(initialPicks).length
      ? initialPicks
      : isFull
        ? autoFillPicks(rows, needQty)
        : {}
  const byKey = new Map(rows.map((row) => [row.key, row]))
  const byBatch = new Map()
  const byRequest = new Map()
  for (const entry of entries) {
    if (entry?.sourceBatchId) byBatch.set(String(entry.sourceBatchId), entry)
    if (entry?.requestNumber) byRequest.set(String(entry.requestNumber), entry)
  }

  const picks = {}
  const missing = []
  for (const [key, raw] of Object.entries(rowPicks)) {
    const row = byKey.get(key)
    let left = Math.max(0, Math.floor(Number(raw) || 0))
    if (!row || left <= 0) continue
    for (const batch of row.batches) {
      if (left <= 0) break
      const plants = Math.min(left, Math.max(0, Math.floor(Number(batch.freePlants) || 0)))
      if (plants <= 0) continue
      left -= plants
      const entry =
        (batch.batchId && byBatch.get(String(batch.batchId))) ||
        (batch.requestNumber && byRequest.get(String(batch.requestNumber)))
      const label = batch.requestNumber || String(batch.batchId || "")
      if (!entry) {
        if (label) missing.push(label)
        continue
      }
      const id = String(entry.entryId)
      const free = Math.max(0, Math.floor(Number(entry.freePlants) || 0))
      const take = Math.min(Math.max(0, free - (picks[id] || 0)), plants)
      if (take > 0) picks[id] = (picks[id] || 0) + take
      if (take < plants && label) missing.push(label)
    }
  }
  return { picks, missing }
}
