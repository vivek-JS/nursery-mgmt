const TRAY_SIZE = 126

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

/** Plants still to enter on an issued sowing. */
export function plantsLeft(row) {
  const left = Number(row?.remainingPlants)
  if (Number.isFinite(left) && left >= 0 && row?.remainingPlants != null) return left
  const expected = Number(row?.expectedPlants) || 0
  const already = Number(row?.sowedQuantity) || 0
  return Math.max(0, expected - already)
}

/**
 * One issued row → complete-sow body.
 * Sowed below the plants left closes as a partial (unused packets returned).
 * Sowed at or above the plants left is a full sow. Zero is skipped.
 */
export function sowAllEntry({ row, plantsSowed, common }) {
  const sowed = Math.max(0, Math.floor(Number(plantsSowed) || 0))
  if (sowed <= 0) return null

  const need = plantsLeft(row)
  const cf = Number(row?.conversionFactor) || 0
  const companyOpen = Math.max(0, Number(row?.packetsRemaining) || 0)
  const raisingOpen = Math.max(0, Number(row?.raisingPacketsRemaining) || 0)

  let packetsNeed = cf > 0 ? sowed / cf : 0
  const companyUsed = Math.min(companyOpen, packetsNeed)
  packetsNeed = Math.max(0, packetsNeed - companyUsed)
  const raisingUsed = Math.min(raisingOpen, packetsNeed)

  const readyDays = Number(row?.plantReadyDays) || 0

  return {
    partial: need > 0 && sowed < need,
    payload: {
      plantsSowed: sowed,
      traySize: TRAY_SIZE,
      trays: Math.ceil(sowed / TRAY_SIZE),
      packetsUsed: round2(companyUsed),
      packetsToReturn: round2(Math.max(0, companyOpen - companyUsed)),
      raisingPacketsUsed: round2(raisingUsed),
      raisingPacketsToReturn: round2(Math.max(0, raisingOpen - raisingUsed)),
      shedName: String(common?.shedName || "").trim(),
      laboursLadies: Math.max(0, Math.floor(Number(common?.labour) || 0)),
      laboursGents: 0,
      sowDate: String(common?.sowDate || "").trim(),
      ...(readyDays > 0 ? { plantReadyDays: readyDays } : {}),
      completeSowing: true,
      machineStartTime: common?.machineStart || "",
      machineEndTime: common?.machineEnd || "",
    },
  }
}
