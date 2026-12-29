import axiosInstance from "services/axiosConfig"

export const ADMIN_ROLES = ["SUPER_ADMIN", "SUPERADMIN", "ADMIN", "OFFICE_ADMIN", "OFFICEADMIN"]

export const D0_FALLBACK = `लागवड करत असताना लागलीच

सेटिंग किंग/सेव्हन 1 लिटर
गूळ/साखर 2 किलो
12.61.00 1 किलो`

const arr = (v) => (Array.isArray(v) ? v.filter(Boolean) : [])
const str = (v) => (v == null ? "" : String(v))

export const isHot = (dose) => !!dose && ["DUE", "OVERDUE", "FAILED"].includes(dose.chip)
export const isMissed = (dose) => !!dose && ["OVERDUE", "FAILED"].includes(dose.chip)

export function normalizeDose(d) {
  return {
    ...d,
    id: str(d.id),
    doseNo: parseInt(d.doseNo, 10) || 0,
    chip: d.chip == null ? "LOCKED" : str(d.chip),
    message: str(d.message),
    titleMr: str(d.titleMr),
    titleEn: str(d.titleEn),
    inputSummary: str(d.inputSummary),
  }
}

export function normalizeCard(c) {
  let actions = arr(c.actionDoses).map(normalizeDose).filter((d) => d.doseNo > 0)
  if (!actions.length && c.actionDose) {
    const one = normalizeDose(c.actionDose)
    if (one.doseNo > 0) actions = [one]
  }
  const p = c.plantingDose && typeof c.plantingDose === "object" ? c.plantingDose : {}
  return {
    ...c,
    id: str(c.id),
    farmerName: str(c.farmerName),
    village: str(c.village),
    mobile: str(c.mobile),
    varietyLabel: str(c.varietyLabel),
    lagwadDate: dayKey(c.lagwadDate) ? c.lagwadDate : null,
    overdue: c.overdue && typeof c.overdue === "object" ? c.overdue : null,
    doses: arr(c.doseChips).map(normalizeDose),
    actions,
    marked: arr(c.markedDoses).map(normalizeDose).filter((d) => d.doseNo > 0 && d.id),
    next: c.nextDose ? normalizeDose(c.nextDose) : null,
    d0Message: str(p.message ?? p.messages?.mr ?? p.messages?.en).trim() || D0_FALLBACK,
    d0Mr: str(p.titleMr).trim() || "D0 · लागवड करताना",
    d0En: str(p.titleEn).trim() || "D0 · At planting",
  }
}

export function dayKey(value) {
  if (!value) return ""
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  return new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10)
}

export const todayKey = () => dayKey(new Date())

export function addDays(key, n) {
  const d = new Date(`${key}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const istStamp = (key) => `${key}T00:00:00+05:30`

export function formatDate(value, short = false) {
  const key = dayKey(value)
  if (!key) return ""
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(short ? {} : { year: "numeric" }),
    timeZone: "UTC",
  })
}

export function relativeDate(value, t) {
  const key = dayKey(value)
  if (!key) return ""
  const today = todayKey()
  const label =
    key === today ? t("आज", "Today") :
    key === addDays(today, -1) ? t("काल", "Yesterday") :
    key === addDays(today, 1) ? t("उद्या", "Tomorrow") : ""
  return label ? `${label} · ${formatDate(value)}` : formatDate(value)
}

export function outcomeLabel(outcome, t) {
  switch (outcome) {
    case "NOT_YET": return t("लागवड नाही", "Not planted")
    case "CALL_LATER": return t("नंतर कॉल", "Call later")
    case "NO_ANSWER": return t("कॉल लागला नाही", "Didn’t connect")
    default: return ""
  }
}

export function lastCallNote(card, t) {
  const label = outcomeLabel(card.lastOutcome, t)
  if (!label) return ""
  return [t("शेवटचा कॉल", "Last call"), label, relativeDate(card.lastOutcomeAt, t)].filter(Boolean).join(" · ")
}

export function needsCall(card) {
  return !card.lagwadDate || !!card.overdue || card.doses.some(isHot)
}

export function isDue(card) {
  return !card.lagwadDate || card.doses.some(isHot) || (card.actions[0]?.doseNo || 0) > 0
}

export function hotDoseNos(card) {
  const nos = new Set()
  if (!card.lagwadDate) return nos
  const a = card.actions[0]
  if (a?.doseNo > 0) nos.add(a.doseNo)
  card.doses.forEach((d) => { if (isHot(d) && d.doseNo > 0) nos.add(d.doseNo) })
  return nos
}

export function doseCounts(cards) {
  const counts = {}
  cards.forEach((c) => hotDoseNos(c).forEach((n) => { counts[n] = (counts[n] || 0) + 1 }))
  return counts
}

export function matchesDose(card, dose) {
  if (dose == null) return true
  if (dose === 0) return !card.lagwadDate
  return card.actions[0]?.doseNo === dose || card.doses.some((d) => d.doseNo === dose && isHot(d))
}

export function doseTag(dose, marathi) {
  if (!dose) return ""
  const title = (marathi ? dose.titleMr : dose.titleEn).trim()
  return title || (dose.doseNo > 0 ? `D${dose.doseNo}` : "")
}

export function doseTitle(dose, marathi) {
  const tag = doseTag(dose, marathi)
  return tag && tag !== `D${dose.doseNo}` ? `D${dose.doseNo} · ${tag}` : `D${dose.doseNo}`
}

export function doseStatus(dose, t) {
  switch (dose.chip) {
    case "SENT": return t("पाठवला", "Sent")
    case "DUE": return t("आज", "Today")
    case "OVERDUE":
    case "FAILED": return t("बाकी", "Due Now")
    case "SKIPPED": return t("वगळला", "Skipped")
    default: return dose.dueDate ? formatDate(dose.dueDate, true) : t("लॉक", "Locked")
  }
}

export function doseHeadline(card, t) {
  if (!card.lagwadDate || !card.doses.length) return t("लागवड प्रलंबित", "Lagwad Pending")
  const late = card.doses.find(isMissed)
  if (late) return `D${late.doseNo} ${t("बाकी", "Overdue")}`
  const due = card.doses.find((d) => d.chip === "DUE")
  if (due) return `D${due.doseNo} ${t("आज", "Due Today")}`
  return `D1–D${card.doses.length}`
}

export function matchesSearch(card, search) {
  const q = search.trim().toLowerCase()
  if (!q) return true
  return [card.farmerName, card.village, card.mobile, card.varietyLabel, card.orderNo]
    .some((v) => str(v).toLowerCase().includes(q))
}

export function indiaMobile(mobile) {
  const d = str(mobile).replace(/\D/g, "")
  return d.length >= 10 ? d.slice(-10) : d
}

export function telHref(mobile) {
  return `tel:${str(mobile).replace(/[^\d+]/g, "")}`
}

export function messageHref(mode, mobile, text) {
  const m = indiaMobile(mobile)
  if (m.length < 10) return null
  const body = str(text).trim()
  if (mode === "sms") return `sms:${m}${body ? `?&body=${encodeURIComponent(body)}` : ""}`
  return `https://wa.me/91${m}${body ? `?text=${encodeURIComponent(body)}` : ""}`
}

export function openMessage(mode, mobile, text) {
  const href = messageHref(mode, mobile, text)
  if (!href) return false
  if (mode === "sms") {
    window.location.href = href
  } else {
    const a = document.createElement("a")
    a.href = href
    a.target = "_blank"
    a.rel = "noopener noreferrer"
    document.body.appendChild(a)
    a.click()
    a.remove()
  }
  return true
}

export async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text)
    return
  }
  const el = document.createElement("textarea")
  el.value = text
  el.style.position = "fixed"
  el.style.opacity = "0"
  ;(document.activeElement?.closest('[role="dialog"]') || document.body).appendChild(el)
  el.select()
  const ok = document.execCommand("copy")
  el.remove()
  if (!ok) throw new Error("Copy failed")
}

export function errorText(err) {
  const body = err?.response?.data
  if (typeof body === "string" && body) {
    return err.response.status === 404 ? "Telecaller API is not available on this server." : body.slice(0, 300)
  }
  return body?.message || err?.message || "Request failed"
}

function unwrap(res) {
  let cur = res?.data
  for (let i = 0; i < 2; i++) {
    if (cur && typeof cur === "object" && "data" in cur && ("status" in cur || "message" in cur)) cur = cur.data
    else break
  }
  return cur
}

const BASE = "/api/v1/telecaller"

export const teleApi = {
  async calls(filter, crop, signal) {
    const data = unwrap(await axiosInstance.get(`${BASE}/calls/today`, { params: { filter, crop }, signal }))
    return arr(data?.cards).map(normalizeCard)
  },
  async saveLagwad(id, date, remark) {
    return unwrap(await axiosInstance.put(`${BASE}/crop-plans/${id}/lagwad-date`, {
      lagwadDate: istStamp(date),
      reason: remark ? `Planted on call · ${remark}` : "Planted on call",
      lat: null,
      lng: null,
      sendDose1: false,
    }))
  },
  async outcome(id, outcome, notes, durationSec = 0) {
    const tomorrow = istStamp(addDays(todayKey(), 1))
    return unwrap(await axiosInstance.post(`${BASE}/calls/${id}/outcome`, {
      outcome,
      expectedDate: outcome === "NOT_YET" ? tomorrow : null,
      followUpDate: outcome === "CALL_LATER" || outcome === "NO_ANSWER" ? tomorrow : null,
      durationSec,
      lat: null,
      lng: null,
      notes: notes || null,
    }))
  },
  async markDose(id, reason) {
    return unwrap(await axiosInstance.post(`${BASE}/doses/${id}/send`, { markOnly: true, reason }))
  },
  async unmarkDose(id, reason) {
    return unwrap(await axiosInstance.post(`${BASE}/doses/${id}/unmark`, { reason }))
  },
}
