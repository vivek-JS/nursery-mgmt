/** Pandurang and Taiwan are the booked varieties. Excess cover can come from GH 15 or GH Taiwan. */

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

export function isTaiwanName(name) {
  return varietyKey(name) === "taiwan"
}

export function isGhTaiwanName(name) {
  return varietyKey(name) === "ghtaiwan"
}

/** Booked variety, then the ready-plants variety hidden from the order form. */
const VARIETY_PAIRS = [
  { booked: "pandurang", ready: "gh15", readyLabel: "GH 15" },
  { booked: "taiwan", ready: "ghtaiwan", readyLabel: "GH Taiwan" },
]

function subtypeLabel(subtype) {
  return subtype?.label || subtype?.name || subtype?.subtypeName || ""
}

function subtypeValue(subtype) {
  const value = subtype?.value ?? subtype?.subtypeId ?? subtype?._id
  return value == null || value === "" ? "" : String(value)
}

function pairSide(row, readyLabel) {
  return { ...row, value: subtypeValue(row), label: subtypeLabel(row) || readyLabel }
}

/** Every complete booked/ready pair on this plant. */
export function complementaryPairs(subtypes) {
  const list = Array.isArray(subtypes) ? subtypes : []
  const found = []
  for (const spec of VARIETY_PAIRS) {
    const booked = list.find((row) => varietyKey(subtypeLabel(row)) === spec.booked)
    const ready = list.find((row) => varietyKey(subtypeLabel(row)) === spec.ready)
    if (!booked || !ready) continue
    found.push({
      booked: pairSide(booked, ""),
      ready: pairSide(ready, spec.readyLabel),
    })
  }
  return found
}

/** Pandurang and GH 15, or null. Kept for the existing order and sowing screens. */
export function complementaryPair(subtypes) {
  const pair = complementaryPairs(subtypes).find((item) => varietyKey(item.booked.label) === "pandurang")
  if (!pair) return null
  return { pandurang: pair.booked, gh15: pair.ready }
}

/** Drop the ready-plants variety when its booked partner is on this plant. */
export function visibleOrderSubtypes(subtypes) {
  const list = Array.isArray(subtypes) ? subtypes : []
  const hide = new Set(complementaryPairs(list).map((pair) => pair.ready.value))
  if (!hide.size) return list
  return list.filter((row) => !hide.has(subtypeValue(row)))
}

/** A ready-plants selection becomes the booked variety. Any other selection is left as it is. */
export function bookedSubtypeId(subtypes, selectedId) {
  if (selectedId == null || selectedId === "") return selectedId || ""
  for (const pair of complementaryPairs(subtypes)) {
    if (String(selectedId) === pair.ready.value) return pair.booked.value
  }
  return selectedId
}

/** Excess lookup for a booked variety uses the ready-plants partner. */
export function readyCoverSubtypeId(subtypes, selectedId) {
  if (selectedId == null || selectedId === "") return selectedId || ""
  for (const pair of complementaryPairs(subtypes)) {
    if (String(selectedId) === String(pair.booked.value)) return pair.ready.value
  }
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
