const IST = "Asia/Kolkata"
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
export const TRAY_SIZE = 126

function parseDayString(d) {
  if (typeof d !== "string") return null
  const ymd = d.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (ymd) return { y: ymd[1], m: ymd[2], d: ymd[3] }
  const dmy = d.match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (dmy) return { y: dmy[3], m: dmy[2], d: dmy[1] }
  return null
}

export function fmtDate(d) {
  if (!d) return "—"
  const date = new Date(d)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-IN", {
    timeZone: IST,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function fmtAdded(d) {
  if (!d) return "—"
  const date = new Date(d)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-IN", {
    timeZone: IST,
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

export function fmtTime(d) {
  if (!d) return ""
  const date = new Date(d)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString("en-IN", {
    timeZone: IST,
    hour: "2-digit",
    minute: "2-digit",
  })
}

/** June. Shown in the sow-date column instead of the date. */
export const OLD_SOWING_NAME = "Old/June"

export function sowDateLabel(row) {
  const name = String(row?.sowingName || "").trim()
  if (!name) return fmtDay(row?.sowingDate || row?.sowingCompletedDate)
  const key = name.toLowerCase().replace(/\s+/g, "")
  if (
    key === "old" ||
    key === "june" ||
    key === "jine" ||
    key === "old/june" ||
    key === "old/jine" ||
    key === "old/जुने" ||
    name === "जुने" ||
    name === "जून" ||
    name === "Old/जुने" ||
    name === OLD_SOWING_NAME
  ) {
    return OLD_SOWING_NAME
  }
  return name
}

export function fmtDay(d) {
  if (!d) return "—"
  const day = parseDayString(d)
  if (day) return `${Number(day.d)} ${MONTHS[Number(day.m) - 1] || day.m} ${day.y}`
  const date = new Date(d)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-IN", {
    timeZone: IST,
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

export function sowDayKey(d) {
  if (!d) return ""
  const day = parseDayString(d)
  if (day) return `${day.y}-${day.m}-${day.d}`
  const date = new Date(d)
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-CA", { timeZone: IST })
}

export function traysOf(row) {
  if (row?.trays != null && Number.isFinite(Number(row.trays))) return Number(row.trays)
  const p = Number(row?.sowedQuantity) || 0
  return p > 0 ? Math.ceil(p / (Number(row?.traySize) || TRAY_SIZE)) : 0
}

export function fmtPkt(n) {
  const v = Number(n)
  return Number.isFinite(v) ? String(Math.round(v * 100) / 100) : "0"
}

export function mortalityOf(row) {
  const s = row?.affectedSlot
  // Ready / Exp. ready use ready-day + batch numbers — do not hard-require slot id.
  if (!s) return null
  if (!s.batchId && s.bufferPlants == null && s.batchExpectedMortality == null) return null
  // Ready plants / not-received: no CMS mortality — full sowed is exp. ready.
  if (s.noMortalityReserve) return 0
  if (s.bufferPlants != null) {
    return Math.max(0, Number(s.bufferPlants) - (Number(s.mortalityMovedToExcess) || 0))
  }
  return Number(s.batchExpectedMortality) || 0
}

/** Plants still here to go out = expected ready − plants already out. */
export function remainingOutOf(row, ready = expectedReadyOf(row)) {
  const out = Math.max(0, Math.floor(Number(row?.dispatchedPlants) || 0))
  if (ready == null) {
    const stored = Number(row?.remainingPlants)
    return Number.isFinite(stored) ? Math.floor(stored) : null
  }
  return ready - out
}

/** Expected ready after sow = sowed − exp. mortality (saleable pool before cover). */
export function expectedReadyOf(row) {
  const sowed =
    Number(row?.sowedQuantity) ||
    Number(row?.affectedSlot?.batchPlantsSowed) ||
    0
  const mort = mortalityOf(row)
  if (!(sowed > 0) || mort == null) return null
  return Math.max(0, sowed - mort)
}

export function reserveOf(row) {
  const s = row?.affectedSlot
  if (!s?.batchId) return 0
  if (s.mortalityReserve != null) return Math.max(0, Number(s.mortalityReserve) || 0)
  return Number(s.batchExpectedMortality) || 0
}

/**
 * Bookable excess — the batch stamp (`excessPlants` / shownExcess).
 * Same number as shed-ops and dispatch free. Do not recompute from exp. ready,
 * or an empty cover cell shows the whole pool as excess.
 */
export function excessOf(row) {
  if (row?.isIrrelevant || row?.affectedSlot?.isIrrelevant) return 0
  const painted = row?.excessPlants != null ? row.excessPlants : row?.affectedSlot?.excessPlants
  if (painted != null && painted !== "") return Math.max(0, Math.floor(Number(painted) || 0))
  const sowed =
    Number(row?.sowedQuantity) ||
    Number(row?.affectedSlot?.batchPlantsSowed) ||
    0
  const mort = mortalityOf(row)
  if (sowed > 0 && mort != null && row?.affectedSlot?.batchId) {
    return Math.max(0, sowed - mort - coverOf(row))
  }
  return 0
}

export function coverOf(row) {
  const n = Number(row?.bookedPlants ?? row?.affectedSlot?.bookedPlants)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function readyDateOf(row) {
  return (
    row?.affectedSlot?.plantReadyDate ||
    row?.plantReadyDate ||
    row?.orderReadyDate ||
    row?.affectedSlot?.startDay ||
    ""
  )
}

/** Named sowings (Old/June, Fresh) show the name. Pending receive still shows its ready date. */
export function readyDateLabel(row) {
  const pending = row?.readyPlantsPending === true || row?.readyPlantsReceived === false
  if (!pending) {
    const name = String(row?.sowingName || "").trim()
    if (name) return sowDateLabel(row)
  }
  return fmtDay(readyDateOf(row))
}

export function fmtNum(n) {
  return (Number(n) || 0).toLocaleString("en-IN")
}

export function addedByOf(row) {
  return row?.addedByName || row?.completedBy?.name || ""
}

export function sowBatchOf(row) {
  const s = row?.affectedSlot || {}
  const sowed = Number(s.batchPlantsSowed) || 0
  const destroyed = Number(s.batchDestroyedPlants) || 0
  return {
    slotId: s.slotId,
    batchId: s.batchId,
    plantsSowed: sowed,
    destroyedPlants: destroyed,
    plantsLeft: Math.max(0, sowed - destroyed),
    requestNumber: row?.requestNumber,
    sowingDate: s.sowingDate,
    shedName: s.shedName,
  }
}
