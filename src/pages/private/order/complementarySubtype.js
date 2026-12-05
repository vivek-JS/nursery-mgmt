/** Pandurang is the booked variety. Excess cover can come from GH 15 or Pandurang. */

export const NEAR_PAST_DAYS = 12
export const NEAR_FUTURE_DAYS = 3
export const PAPAYA_WINDOW_DAYS = 40

export function varietyKey(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "")
}

export function isPandurangName(name) {
  return varietyKey(name) === "pandurang"
}

export function isGh15Name(name) {
  return varietyKey(name) === "gh15"
}

function subtypeLabel(subtype) {
  return subtype?.label || subtype?.name || subtype?.subtypeName || ""
}

function subtypeValue(subtype) {
  const value = subtype?.value ?? subtype?.subtypeId ?? subtype?._id
  return value == null || value === "" ? "" : String(value)
}

/** Both names on the same plant, or null. */
export function complementaryPair(subtypes) {
  const list = Array.isArray(subtypes) ? subtypes : []
  const pandurang = list.find((row) => isPandurangName(subtypeLabel(row)))
  const gh15 = list.find((row) => isGh15Name(subtypeLabel(row)))
  if (!pandurang || !gh15) return null
  return {
    pandurang: { ...pandurang, value: subtypeValue(pandurang), label: subtypeLabel(pandurang) },
    gh15: { ...gh15, value: subtypeValue(gh15), label: subtypeLabel(gh15) || "GH 15" },
  }
}

/** Drop GH 15 when Pandurang is also on this plant. */
export function visibleOrderSubtypes(subtypes) {
  const list = Array.isArray(subtypes) ? subtypes : []
  const pair = complementaryPair(list)
  if (!pair) return list
  return list.filter((row) => subtypeValue(row) !== pair.gh15.value)
}

/** A GH 15 selection becomes Pandurang. Any other selection is left as it is. */
export function bookedSubtypeId(subtypes, selectedId) {
  if (selectedId == null || selectedId === "") return selectedId || ""
  const pair = complementaryPair(subtypes)
  if (!pair) return selectedId
  if (String(selectedId) === pair.gh15.value) return pair.pandurang.value
  return selectedId
}

export function isPapayaPlantName(name) {
  return String(name || "").trim().toLowerCase() === "papaya"
}

export function excessWindowForPlant(plantName) {
  if (isPapayaPlantName(plantName)) {
    return { windowDays: PAPAYA_WINDOW_DAYS, pastWindowDays: PAPAYA_WINDOW_DAYS }
  }
  return { windowDays: NEAR_FUTURE_DAYS, pastWindowDays: NEAR_PAST_DAYS }
}

export function windowRangeLabel(pastDays, futureDays) {
  const past = Math.max(0, Math.floor(Number(pastDays) || 0))
  const future = Math.max(0, Math.floor(Number(futureDays) || 0))
  if (past === future) return `±${future}`
  return `−${past}/+${future}`
}

/** Take free plants from the nearest GH 15 entries until the order quantity is filled. */
export function autoFillCoverPicks(entries, need) {
  const picks = []
  let left = Math.max(0, Math.floor(Number(need) || 0))
  for (const row of entries || []) {
    if (left <= 0) break
    const take = Math.min(left, Math.max(0, Math.floor(Number(row?.freePlants) || 0)))
    const entryId = String(row?.entryId || "").trim()
    if (!entryId || take < 1) continue
    picks.push({ entryId, plants: take })
    left -= take
  }
  return picks
}
