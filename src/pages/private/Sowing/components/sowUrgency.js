/** 1–2 days late → Urgent. 3+ days late → Super urgent. Today/future → not urgent. */

export function delayDaysOf(card = {}) {
  let min = Infinity
  for (const slot of card.slots || []) {
    const n = Number(slot?.daysUntilSow)
    if (Number.isFinite(n) && n < min) min = n
  }
  const top = Number(card.daysUntilSow)
  if (Number.isFinite(top) && top < min) min = top
  if (Number.isFinite(min) && min !== Infinity) {
    return min < 0 ? Math.abs(Math.trunc(min)) : 0
  }
  return Number(card.dueGap) > 0 ? 1 : 0
}

export function cardInProgress(card = {}) {
  const req = card.activeRequest || card.pendingRequest || null
  return (
    Boolean(card.sowingInProgress) ||
    req?.displayStatus === "sowing_in_progress" ||
    req?.status === "issued"
  )
}

export function sowUrgencyOf({ delayDays = 0, inProgress = false } = {}) {
  if (inProgress) return { key: "progress", label: "In progress", blink: false, delayDays: 0 }
  const days = Math.max(0, Math.floor(Number(delayDays) || 0))
  if (days > 2) {
    return { key: "super", label: `Super urgent · ${days}d`, blink: true, delayDays: days }
  }
  if (days >= 1) {
    return { key: "urgent", label: days === 1 ? "Urgent · 1d" : `Urgent · ${days}d`, blink: true, delayDays: days }
  }
  return { key: "upcoming", label: "Not urgent", blink: false, delayDays: 0 }
}

export function groupSowUrgency(cards = {}) {
  const list = Array.isArray(cards) ? cards : []
  const open = list.filter((c) => !cardInProgress(c))
  const due = list.reduce((s, c) => s + (Number(c.dueGap) || 0), 0)
  const today = list.reduce((s, c) => s + (Number(c.todayGap) || 0), 0)
  if (!open.length && list.some(cardInProgress)) {
    return { ...sowUrgencyOf({ inProgress: true }), due, today, overdueRows: 0 }
  }
  const delayDays = open.reduce((max, c) => Math.max(max, delayDaysOf(c)), 0)
  const overdueRows = open.filter((c) => delayDaysOf(c) > 0).length
  return { ...sowUrgencyOf({ delayDays }), due, today, overdueRows }
}
