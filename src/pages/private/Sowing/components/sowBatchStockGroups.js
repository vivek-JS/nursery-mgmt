const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export function dmyKey(s) {
  const m = String(s || "").match(/^(\d{2})-(\d{2})-(\d{4})$/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ""
}

export function shortReadyLabel(s) {
  const m = String(s || "").match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (!m) return s || "—"
  return `${m[1]} ${MONTHS[Number(m[2]) - 1] || m[2]}`
}

function plantsOf(order) {
  if (order?.remainingPlants != null) return Number(order.remainingPlants) || 0
  return Number(order?.bookedPlants) || 0
}

function blankDate(key, label) {
  return {
    key,
    label,
    excess: 0,
    batches: [],
    notSownPlants: 0,
    notSownOrders: [],
    latePlants: 0,
    lateOrders: 0,
    lateDays: null,
    soonPlants: 0,
    soonOrders: 0,
    soonDays: null,
    inProgressPlants: 0,
    inProgressCount: 0,
    seen: new Set(),
  }
}

function takeOrder(date, order, kind) {
  const id = String(order._id || order.orderId || "")
  if (!id || date.seen.has(`${kind}:${id}`)) return
  const plants = plantsOf(order)
  if (plants <= 0) return
  date.seen.add(`${kind}:${id}`)
  if (kind === "progress") {
    date.inProgressPlants += plants
    date.inProgressCount += 1
    return
  }
  date.notSownPlants += plants
  date.notSownOrders.push({
    _id: order._id,
    orderId: order.orderId,
    plants,
    farmerName: order.farmerName || "",
  })
}

function ensureVariety(plants, plantId, plantName, subtypeId, subtypeName) {
  if (!plants.has(plantId)) {
    plants.set(plantId, {
      plantId,
      plantName: plantName || "—",
      excess: 0,
      varieties: new Map(),
    })
  }
  const plant = plants.get(plantId)
  if (plantName && plant.plantName === "—") plant.plantName = plantName
  if (!plant.varieties.has(subtypeId)) {
    plant.varieties.set(subtypeId, {
      subtypeId,
      subtypeName: subtypeName || "—",
      excess: 0,
      dates: new Map(),
    })
  }
  const variety = plant.varieties.get(subtypeId)
  if (subtypeName && variety.subtypeName === "—") variety.subtypeName = subtypeName
  return { plant, variety }
}

function addGap(date, gap) {
  const plants = Number(gap.remainingPlants) || 0
  if (plants <= 0) return
  const days = gap.daysUntilSow
  const late = days != null && days < 0
  if (late) {
    date.latePlants += plants
    date.lateOrders += 1
    date.lateDays = date.lateDays == null ? days : Math.min(date.lateDays, days)
    return
  }
  date.soonPlants += plants
  date.soonOrders += 1
  if (days != null) date.soonDays = date.soonDays == null ? days : Math.min(date.soonDays, days)
}

/** Plant, then variety, then ready date. Irrelevant batches stay out. */
export function groupStockBatches(rows, gapRows = null) {
  const plants = new Map()
  const useGaps = Array.isArray(gapRows)
  for (const row of rows || []) {
    if (row.isIrrelevant) continue
    const plantId = String(row.plantId || row.plantName || "plant")
    const subtypeId = String(row.subtypeId || row.subtypeName || "variety")
    const dateKey = dmyKey(row.plantReadyDate) || "none"
    const { plant, variety } = ensureVariety(plants, plantId, row.plantName, subtypeId, row.subtypeName)
    if (!variety.dates.has(dateKey)) {
      variety.dates.set(dateKey, blankDate(dateKey, shortReadyLabel(row.plantReadyDate)))
    }
    const date = variety.dates.get(dateKey)
    const excess = Number(row.excess) || 0
    date.excess += excess
    variety.excess += excess
    plant.excess += excess
    date.batches.push(row)
    for (const order of row.linkedOrders || []) {
      if (order.sowingDone || useGaps) continue
      takeOrder(date, order, order.inProgress ? "progress" : "open")
    }
  }

  for (const gap of gapRows || []) {
    if (gap.status === "progress") {
      const plantId = String(gap.plantId || gap.plantName || "plant")
      const subtypeId = String(gap.subtypeId || gap.subtypeName || "variety")
      const dateKey = dmyKey(gap.readyDate) || "none"
      const { variety } = ensureVariety(plants, plantId, gap.plantName, subtypeId, gap.subtypeName)
      const label = dateKey === "none" ? "No date" : shortReadyLabel(gap.readyDate)
      if (!variety.dates.has(dateKey)) variety.dates.set(dateKey, blankDate(dateKey, label))
      const plantsQty = Number(gap.remainingPlants) || Number(gap.bookedPlants) || 0
      if (plantsQty > 0) {
        const date = variety.dates.get(dateKey)
        date.inProgressPlants += plantsQty
        date.inProgressCount += 1
      }
      continue
    }
    const plantId = String(gap.plantId || gap.plantName || "plant")
    const subtypeId = String(gap.subtypeId || gap.subtypeName || "variety")
    const dateKey = dmyKey(gap.readyDate) || "none"
    const { variety } = ensureVariety(plants, plantId, gap.plantName, subtypeId, gap.subtypeName)
    const label = dateKey === "none" ? "No date" : shortReadyLabel(gap.readyDate)
    if (!variety.dates.has(dateKey)) variety.dates.set(dateKey, blankDate(dateKey, label))
    addGap(variety.dates.get(dateKey), gap)
  }

  return [...plants.values()]
    .map((plant) => ({
      plantId: plant.plantId,
      plantName: plant.plantName,
      excess: plant.excess,
      varieties: [...plant.varieties.values()]
        .map((variety) => ({
          subtypeId: variety.subtypeId,
          subtypeName: variety.subtypeName,
          excess: variety.excess,
          dates: [...variety.dates.values()]
            .map(({ seen, ...date }) => date)
            .sort((a, b) => {
              if (a.key === "none") return 1
              if (b.key === "none") return -1
              return a.key.localeCompare(b.key)
            }),
        }))
        .sort((a, b) => a.subtypeName.localeCompare(b.subtypeName)),
    }))
    .sort((a, b) => a.plantName.localeCompare(b.plantName))
}

function ymdUtc(ymd) {
  const match = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

/** Share excess across gaps inside the ready-date window. Same date is used first. */
export function balanceExcessAgainstGap(dates, windowDays) {
  const windowMs = Math.max(0, Number(windowDays) || 0) * 86400000
  const pool = (dates || []).map((date) => ({
    key: date.key,
    ms: ymdUtc(date.key),
    free: Math.max(0, Number(date.excess) || 0),
    used: 0,
    gap: Number(date.latePlants) || 0,
    covered: 0,
    short: 0,
  }))

  const demand = pool.filter((row) => row.gap > 0).sort((a, b) => (a.ms ?? Infinity) - (b.ms ?? Infinity))
  for (const need of demand) {
    let left = need.gap
    const sources = pool
      .filter((row) => {
        if (row.free <= 0) return false
        if (need.ms == null || row.ms == null) return row.key === need.key
        return Math.abs(row.ms - need.ms) <= windowMs
      })
      .sort((a, b) => Math.abs((a.ms ?? 0) - need.ms) - Math.abs((b.ms ?? 0) - need.ms))
    for (const source of sources) {
      if (left <= 0) break
      const take = Math.min(source.free, left)
      source.free -= take
      source.used += take
      left -= take
    }
    need.covered = need.gap - left
    need.short = left
  }

  return {
    byKey: new Map(pool.map((row) => [row.key, row])),
    excessUsed: pool.reduce((sum, row) => sum + row.used, 0),
    excessFree: pool.reduce((sum, row) => sum + row.free, 0),
    gapCovered: pool.reduce((sum, row) => sum + row.covered, 0),
    gapShort: pool.reduce((sum, row) => sum + row.short, 0),
  }
}

/** One sortable row per plant, variety, and ready date. */
export function stockDateRows(groups) {
  const rows = []
  for (const plant of groups || []) {
    for (const variety of plant.varieties || []) {
      const cover = coverBalance(variety.dates, plant.plantName)
      for (const date of variety.dates || []) {
        const balance = cover.byKey.get(date.key) || {
          used: 0,
          free: Number(date.excess) || 0,
          short: 0,
          covered: 0,
        }
        rows.push({
          id: `${plant.plantId}|${variety.subtypeId}|${date.key}`,
          plantId: plant.plantId,
          plantName: plant.plantName,
          subtypeId: variety.subtypeId,
          subtypeName: variety.subtypeName,
          ...date,
          gap: Number(date.latePlants) || 0,
          used: balance.used,
          free: balance.free,
          short: balance.short,
          covered: balance.covered,
        })
      }
    }
  }
  return rows
}

/** Papaya uses ±40 days. Other plants try ±5, then ±15 when the near window cannot cover. */
export function coverBalance(dates, plantName) {
  const name = String(plantName || "").trim().toLowerCase()
  if (name === "papaya" || name.includes("पपई")) return balanceExcessAgainstGap(dates, 40)
  const near = balanceExcessAgainstGap(dates, 5)
  if (near.gapShort <= 0) return near
  const wide = balanceExcessAgainstGap(dates, 15)
  return wide.gapShort < near.gapShort ? wide : near
}
