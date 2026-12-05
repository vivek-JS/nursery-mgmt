/** Parse DD-MM-YYYY or YYYY-MM-DD → UTC midnight ms (or null). */
export function dayMs(value) {
  const text = String(value || "").trim()
  if (!text) return null
  let y
  let m
  let d
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    [y, m, d] = text.slice(0, 10).split("-").map(Number)
  } else {
    const parts = text.split(/[-/]/).map(Number)
    if (parts.length < 3) return null
    ;[d, m, y] = parts
  }
  if (!y || !m || !d) return null
  return Date.UTC(y, m - 1, d)
}

/** Whole days from ready day to today (positive = already ready / older). */
export function ageDaysFromReady(readyDate, todayYmd) {
  const ready = dayMs(readyDate)
  const today = dayMs(todayYmd)
  if (ready == null || today == null) return null
  return Math.floor((today - ready) / 86400000)
}

export function ageLabel(ageDays) {
  if (ageDays == null) return "Ready date unknown"
  if (ageDays < 0) return `Ready in ${Math.abs(ageDays)}d`
  if (ageDays === 0) return "Ready today"
  if (ageDays === 1) return "1 day old"
  return `${ageDays} days old`
}

/** Sort key: oldest ready first; unknown ready dates last. */
export function readySortKey(readyDate) {
  const ms = dayMs(readyDate)
  return ms == null ? Number.POSITIVE_INFINITY : ms
}

/**
 * One excess line from a slot-detail batch / lagwad entry.
 * Keeps only sellable excess (> 0).
 */
export function excessLineFromBatch(batch, meta = {}) {
  const excess = Math.max(0, Math.floor(Number(batch?.excessPlants) || 0))
  if (excess < 1 || batch?.isIrrelevant) return null
  return {
    batchId: String(batch.batchId || batch._id || ""),
    requestNumber: batch.requestNumber || "",
    sowingDate: batch.sowingDate || "",
    plantReadyDate: batch.plantReadyDate || "",
    excess,
    shedName: batch.shedName || "",
    plantsSowed: Math.max(0, Math.floor(Number(batch.plantsSowed) || 0)),
    orderCoveredPlants: Math.max(0, Math.floor(Number(batch.orderCoveredPlants) || 0)),
    plantName: meta.plantName || "",
    subtypeName: meta.subtypeName || "",
    slotLabel: meta.slotLabel || "",
    slotId: meta.slotId || String(batch.slotId || ""),
  }
}

/**
 * Group excess lines by ready date (oldest first).
 * Each group: { key, readyDate, ageDays, ageLabel, plants, lines }
 */
export function groupExcessByAge(lines, todayYmd) {
  const map = new Map()
  for (const line of lines || []) {
    const excess = Math.max(0, Math.floor(Number(line.excess) || 0))
    if (excess < 1) continue
    const readyDate = line.plantReadyDate || ""
    const key = readyDate || "__unknown__"
    if (!map.has(key)) {
      const ageDays = ageDaysFromReady(readyDate, todayYmd)
      map.set(key, {
        key,
        readyDate,
        ageDays,
        ageLabel: ageLabel(ageDays),
        plants: 0,
        lines: [],
      })
    }
    const group = map.get(key)
    group.plants += excess
    group.lines.push(line)
  }

  const groups = [...map.values()]
  for (const group of groups) {
    group.lines.sort(
      (a, b) =>
        String(a.plantName).localeCompare(String(b.plantName)) ||
        String(a.subtypeName).localeCompare(String(b.subtypeName)) ||
        b.excess - a.excess
    )
  }
  groups.sort((a, b) => readySortKey(a.readyDate) - readySortKey(b.readyDate))
  return groups
}

/** Slot ids on the board "Now / today" cell that still have free excess. */
export function todayExcessSlotIds(rows) {
  const ids = []
  const seen = new Set()
  for (const row of rows || []) {
    const now = row?.now || row?.current
    const free = Math.max(0, Number(now?.net) || 0)
    if (free < 1) continue
    for (const id of now.slotIds || (now.slotId ? [now.slotId] : [])) {
      const key = String(id || "")
      if (!key || seen.has(key)) continue
      seen.add(key)
      ids.push(key)
    }
  }
  return ids
}
