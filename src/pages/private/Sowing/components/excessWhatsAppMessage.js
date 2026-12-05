import { cropName, varietyName } from "../readyPlantsMessage"

const MR_DIGITS = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"]

function fmt(n) {
  return (Number(n) || 0).toLocaleString("en-IN")
}

function digits(text, lang) {
  return lang === "mr" ? String(text).replace(/\d/g, (d) => MR_DIGITS[d]) : String(text)
}

function dateKey(value) {
  const s = String(value || "").trim()
  const dmy = s.match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`
  const ymd = s.match(/^(\d{4}-\d{2}-\d{2})/)
  if (ymd) return ymd[1]
  return s
}

export function dayLabel(value) {
  const s = String(value || "").trim()
  const dmy = s.match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (dmy) return `${dmy[1]}/${dmy[2]}`
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (ymd) return `${ymd[3]}/${ymd[2]}`
  return s
}

export function excessRowsOf(items) {
  return (items || []).filter((row) => !row?.isIrrelevant && Number(row?.excess) > 0)
}

export function readyDateOf(row) {
  const when = row?.plantReadyDate || row?.sowingDate || ""
  return { key: dateKey(when) || "unknown", label: dayLabel(when) || "—" }
}

/** Same variety stays together, earliest variety first, then dates in order. */
export function excessLineSort(lines) {
  const first = new Map()
  for (const line of lines || []) {
    const variety = String(line?.variety || "")
    const when = String(line?.dateKey || "")
    const prev = first.get(variety)
    if (prev == null || when < prev) first.set(variety, when)
  }
  return [...(lines || [])].sort((a, b) => {
    const va = first.get(String(a?.variety || "")) || ""
    const vb = first.get(String(b?.variety || "")) || ""
    if (va !== vb) return va < vb ? -1 : 1
    const byName = String(a?.variety || "").localeCompare(String(b?.variety || ""))
    if (byName !== 0) return byName
    const da = String(a?.dateKey || "")
    const db = String(b?.dateKey || "")
    return da < db ? -1 : da > db ? 1 : 0
  })
}

export function buildExcessWhatsAppMessage(rows, lang = "en") {
  const plants = new Map()
  for (const row of rows || []) {
    const key = String(row?.plantId || row?.plantName || "plant")
    if (!plants.has(key)) plants.set(key, { name: row?.plantName || "Plant", dates: new Map() })
    const plant = plants.get(key)
    const ready = readyDateOf(row)
    const variety = row?.subtypeName || "Variety"
    const lineKey = `${row?.subtypeId || variety}::${ready.key}`
    const prev = plant.dates.get(lineKey) || {
      variety,
      label: ready.label,
      dateKey: ready.key,
      excess: 0,
    }
    prev.excess += Number(row?.excess) || 0
    plant.dates.set(lineKey, prev)
  }
  return [...plants.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((plant) => {
      const lines = excessLineSort([...plant.dates.values()])
        .map(
          (line) =>
            `${varietyName(line.variety, lang)} · ${digits(line.label, lang)} = ${digits(fmt(line.excess), lang)}`
        )
      return [`*${cropName(plant.name, lang)}*`, ...lines].join("\n")
    })
    .join("\n\n")
}
