import { cropName, varietyName } from "../readyPlantsMessage"
import {
  applyBufferToPlants,
  remainingPlantsOf,
  plantsPerPacket,
} from "./sowingPackingUtils"

export function urgencyOf(daysUntilSow) {
  const n = Number(daysUntilSow)
  if (!Number.isFinite(n)) return { key: "ok", mr: "", en: "" }
  if (n < 0) {
    const days = Math.abs(Math.trunc(n))
    return {
      key: "late",
      mr: `${days} दिवस उशीर झाला आहे`,
      en: `${days} day${days === 1 ? "" : "s"} late`,
    }
  }
  if (n === 0) return { key: "today", mr: "आज / त्वरित", en: "Today / urgent" }
  if (n <= 2) return { key: "urgent", mr: "त्वरित", en: "Urgent" }
  return { key: "ok", mr: `+${n} दिवस`, en: `+${n} days` }
}

function norm(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}

/** Extra plants to sow. Watermelon + muskmelon 12%, Papaya 15 no 40%, every other plant 15%. */
export function sowingBufferPctOf(card) {
  const plant = norm(card?.plantName)
  const subtype = norm(card?.subtypeName)
  if ((plant === "papaya" || plant === "पपई") && /^15\s*no\.?$/.test(subtype)) return 40
  if (plant === "watermelon" || plant === "टरबूज") return 12
  if (plant === "muskmelon" || plant === "खरबूज") return 12
  return 15
}

/** Overdue and today through +horizonDays. Undated orders stay in the message. */
export function withinSowDays(row, horizonDays = 0) {
  const n = Number(row?.daysUntilSow)
  if (!Number.isFinite(n)) return true
  const cap = Math.max(0, Math.min(7, Number(horizonDays) || 0))
  return n <= cap
}

export function filterBundlesBySowDays(bundles = [], horizonDays = 0) {
  return (bundles || []).map((bundle) => ({
    ...bundle,
    orders: (bundle.orders || bundle.rows || []).filter((row) =>
      withinSowDays(row, horizonDays)
    ),
  }))
}

/** Late only: "7 दिवस उशीर झाला आहे" / "7 days late". */
export function delayTag(daysUntilSow, lang = "mr") {
  const u = urgencyOf(daysUntilSow)
  if (u.key !== "late") return ""
  return lang === "en" ? u.en : u.mr
}

export function packetsToSowOf(card, rows = []) {
  const remaining = rows.reduce((s, r) => s + remainingPlantsOf(r), 0)
  const cf = plantsPerPacket(card) || 1000
  return {
    remaining,
    packets: cf > 0 ? remaining / cf : remaining,
    cf,
  }
}

export function plantKeyOf(card) {
  return String(card?.plantId || card?.plantName || "plant")
}

export function varietyKeyOf(card) {
  return `${plantKeyOf(card)}::${card?.subtypeId || card?.subtypeName || "var"}`
}

function varietyItems(card, rows, lang) {
  const variety = varietyName(card?.subtypeName, lang)
  const pct = sowingBufferPctOf(card)
  const items = []
  for (const row of rows) {
    const raw = remainingPlantsOf(row)
    const orderLabel = row.orderNumber || ""
    if (raw <= 0 || !orderLabel) continue
    items.push({
      qty: applyBufferToPlants(raw, pct),
      orderLabel,
    })
  }
  return { variety, items, pct, total: items.reduce((s, i) => s + i.qty, 0) }
}

function groupBundles(bundles = []) {
  const map = new Map()
  for (const b of bundles) {
    if (!b?.card) continue
    const name = b.card.plantName || "Plant"
    const key = plantKeyOf(b.card)
    if (!map.has(key)) map.set(key, { plantName: name, bundles: [] })
    map.get(key).bundles.push(b)
  }
  return [...map.values()].sort((a, b) =>
    String(a.plantName).localeCompare(String(b.plantName))
  )
}

/** Packets on the slip. Missing packet size counts as 1,000 plants. */
export function sowSlipPackets(card, plants) {
  const cf = plantsPerPacket(card)
  const per = cf > 1 ? cf : 1000
  const n = Math.max(0, Number(plants) || 0)
  if (n < 1) return 1
  return Math.max(1, Math.ceil(n / per))
}

function todaySlipDate() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).formatToParts(new Date())
  const get = (type) => parts.find((p) => p.type === type)?.value || ""
  return `${get("day")}/${get("month")}/${get("year")}`
}

function slipItem(index, plant, variety, plants, packets) {
  const pkt = Number.isInteger(packets) ? String(packets) : String(packets)
  return `${index}) ${plant} - ${Math.round(plants)} ${variety}(${pkt} pkt`
}

const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const PLANT_SEPARATOR = "────────"

function fmtNum(n) {
  return (Number(n) || 0).toLocaleString("en-IN")
}

/** "DD-MM-YYYY" or "YYYY-MM-DD" → { d, m, t } (t = sortable timestamp). */
function parseSlotDay(day) {
  const text = String(day || "").trim()
  let y
  let m
  let d
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const parts = text.slice(0, 10).split("-").map(Number)
    y = parts[0]
    m = parts[1]
    d = parts[2]
  } else {
    const parts = text.split("-").map(Number)
    if (parts.length !== 3 || parts.some((p) => !Number.isFinite(p))) return null
    ;[d, m, y] = parts
  }
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null
  return { d, m, t: Date.UTC(y, m - 1, d) }
}

function shortDay(p) {
  return p ? `${String(p.d).padStart(2, "0")} ${MONTH_EN[p.m - 1]}` : ""
}

/** Stored delivery timestamps are UTC. The farmer's day is Asia/Kolkata. */
function istDayFromValue(value) {
  if (value == null || value === "") return null
  const text = String(value).trim()
  if (/^\d{2}-\d{2}-\d{4}$/.test(text)) return parseSlotDay(text)
  const d = new Date(text)
  if (Number.isNaN(d.getTime())) return parseSlotDay(text)
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(d)
  const get = (type) => Number(parts.find((p) => p.type === type)?.value)
  const day = get("day")
  const month = get("month")
  const year = get("year")
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null
  return { d: day, m: month, t: Date.UTC(year, month - 1, day) }
}

/** One order's delivery day. Slot dates are only a fallback, never a group span. */
export function orderDeliveryLabel(row) {
  const delivery = istDayFromValue(row?.deliveryDate)
  if (delivery) return shortDay(delivery)
  const start = parseSlotDay(row?.slotStartDay)
  const end = parseSlotDay(row?.slotEndDay) || start
  if (!start && !end) return ""
  const a = shortDay(start || end)
  const b = shortDay(end || start)
  return a === b ? a : `${a} → ${b}`
}

/** One variety: buffered qty, delivery window, and one line per order. */
function todoVariety(bundle, lang = "mr") {
  const card = bundle.card
  const pct = sowingBufferPctOf(card)
  const orders = (bundle.rows || [])
    .map((row) => {
      const raw = remainingPlantsOf(row)
      if (raw <= 0 || !row.orderNumber) return null
      return { row, qty: applyBufferToPlants(raw, pct) }
    })
    .filter(Boolean)
  if (!orders.length) return null
  const total = orders.reduce((s, o) => s + o.qty, 0)
  const lines = [`*${varietyName(card.subtypeName, lang)}* — *${fmtNum(total)}* (+${pct}%)`]
  for (const o of orders) {
    const delay = delayTag(o.row.daysUntilSow, lang)
    const when = orderDeliveryLabel(o.row)
    const parts = [`#${o.row.orderNumber}`, fmtNum(o.qty)]
    if (when) parts.push(when)
    if (delay) parts.push(delay)
    lines.push(parts.join(" · "))
  }
  return { total, rows: orders.map((o) => o.row), lines }
}

/** "*लागवड झाली पाहिजे*" — short variety totals, then crop-wise order detail. */
export function buildTodoSection(bundles = [], lang = "mr") {
  const plantBlocks = []
  const summaryLines = []
  const groups = groupBundles(bundles)
  const multiCrop = groups.filter((group) =>
    group.bundles.some((b) => todoVariety(b, lang))
  ).length > 1

  for (const group of groups) {
    const varieties = group.bundles
      .map((b) => ({ card: b.card, block: todoVariety(b, lang) }))
      .filter((v) => v.block)
      .sort((a, b) => String(a.card.subtypeName).localeCompare(String(b.card.subtypeName)))
    if (!varieties.length) continue

    const crop = cropName(group.plantName, lang)
    for (const v of varieties) {
      const variety = varietyName(v.card.subtypeName, lang)
      const label = multiCrop ? `${crop} ${variety}` : variety
      summaryLines.push(`${label} - ${fmtNum(v.block.total)}`)
    }

    const total = varieties.reduce((s, v) => s + v.block.total, 0)
    const countLabel =
      lang === "en"
        ? `Total *${fmtNum(total)}* plants · ${varieties.length} variet${varieties.length === 1 ? "y" : "ies"}`
        : `एकूण *${fmtNum(total)}* रोपे · ${varieties.length} वाण`
    const header = [`*${crop}*`, countLabel]
    const varietyText = varieties.map((v) => v.block.lines.join("\n")).join("\n\n")
    plantBlocks.push(`${header.join("\n")}\n\n${varietyText}`)
  }
  if (!plantBlocks.length) return ""
  const title = lang === "en" ? "*Sowing Needed*" : "*लागवड झाली पाहिजे*"
  const dateLabel = todaySlipDate()
  return [
    title,
    lang === "en" ? `Date ${dateLabel}` : `दि. ${dateLabel}`,
    ...summaryLines,
    "",
    PLANT_SEPARATOR,
    "",
    plantBlocks.join(`\n\n${PLANT_SEPARATOR}\n\n`),
  ].join("\n")
}

function excessPlantsOf(it) {
  if (Number(it?.plants) > 0) return Math.round(Number(it.plants))
  const pkt = Number(it?.packets) || 0
  const cf = Number(it?.conversionFactor)
  const per = Number.isFinite(cf) && cf > 1 ? cf : 1000
  return Math.round(pkt * per)
}

function buildExcessSection(excessItems = [], lang = "mr") {
  const valid = (excessItems || []).filter((it) => Number(it?.packets) > 0)
  if (!valid.length) return ""
  const title =
    lang === "en" ? "*Excess Sowing*" : "*अतिरिक्त लागवड (Excess Sowing)*"
  const lines = valid.map((it) => {
    const crop = cropName(it.plantName || "Plant", lang)
    const variety = varietyName(it.subtypeName || "", lang)
    const pkt = Number(it.packets)
    const plants = excessPlantsOf(it)
    const plantsLabel =
      lang === "en" ? `${fmtNum(plants)} plants` : `${fmtNum(plants)} रोपे`
    return `• ${crop}${variety ? ` — ${variety}` : ""}: *${pkt} pkt* · *${plantsLabel}*`
  })
  return [title, ...lines].join("\n")
}

/**
 * To-do sowing plan sent to the sowing team ("*लागवड झाली पाहिजे*").
 * Does NOT include post-sowing slip lines ("सोईंग झाली").
 */
export function buildSowNeededMessage({
  bundles = [],
  excessItems = [],
  lang = "mr",
} = {}) {
  const todo = buildTodoSection(bundles, lang)
  const excess = buildExcessSection(excessItems, lang)
  const parts = [todo, excess].filter(Boolean)
  return parts.join(`\n\n${PLANT_SEPARATOR}\n\n`).trim()
}

export function buildPacketsToSowMessage({ card, rows = [], lang = "mr" } = {}) {
  if (!card) return buildSowNeededMessage({ bundles: [], lang })
  return buildSowNeededMessage({ bundles: [{ card, rows }], lang })
}
