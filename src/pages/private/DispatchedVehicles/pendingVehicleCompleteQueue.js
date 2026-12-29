import { isDispatchCreatedOn, toYmd } from "./dispatchVehiclesUtils";

export const SESSION_DONE_KEY = "pendingVehicleComplete:sessionDone";

export function dispatchIstYmd(createdAt) {
  if (!createdAt) return "";
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return "";
  return toYmd(d);
}

/** IST calendar day for focus = todayYmd minus lagDays (default 3). */
const MARATHI_MONTHS = [
  "जानेवारी",
  "फेब्रुवारी",
  "मार्च",
  "एप्रिल",
  "मे",
  "जून",
  "जुलै",
  "ऑगस्ट",
  "सप्टेंबर",
  "ऑक्टोबर",
  "नोव्हेंबर",
  "डिसेंबर",
];

/** e.g. 2026-12-27 → "27 डिसेंबरच्या गाड्या पूर्ण करा" */
export function formatFocusDayMarathiTitle(focusDay) {
  if (!focusDay) return "गाड्या पूर्ण करा";
  const parts = String(focusDay)
    .trim()
    .split("-")
    .map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return "गाड्या पूर्ण करा";
  }
  const [, monthIndex, day] = parts;
  const month = MARATHI_MONTHS[monthIndex - 1];
  if (!month || !day) return "गाड्या पूर्ण करा";
  return `${day} ${month}च्या गाड्या पूर्ण करा`;
}

export function computeFocusDay(todayYmd, lagDays = 3) {
  const parts = String(todayYmd || "")
    .trim()
    .split("-")
    .map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return toYmd(new Date());
  }
  const [y, m, d] = parts;
  const utc = new Date(Date.UTC(y, m - 1, d));
  utc.setUTCDate(utc.getUTCDate() - lagDays);
  return utc.toISOString().slice(0, 10);
}

export function dispatchTransportStatus(dispatch) {
  return String(dispatch?.transportStatus || dispatch?.dispatchStatus || "PENDING").toUpperCase();
}

export function isTerminalTransportStatus(status) {
  const s = String(status || "").toUpperCase();
  return s === "DELIVERED" || s === "CANCELLED";
}

/**
 * Undelivered vehicles on focusDay only (client guard on createdAt IST).
 * Default: LOADED + IN_TRANSIT; optional include PENDING.
 */
export function filterPendingCompleteDispatches(rows, focusDay, { includePending = true } = {}) {
  const allowed = new Set(["LOADED", "IN_TRANSIT", "PENDING"]);
  if (!includePending) {
    allowed.delete("PENDING");
  }

  return (rows || [])
    .filter((dispatch) => {
      if (!isDispatchCreatedOn(dispatch, focusDay)) return false;
      const status = dispatchTransportStatus(dispatch);
      if (isTerminalTransportStatus(status)) return false;
      return allowed.has(status);
    })
    .sort((a, b) => {
      const ta = new Date(a?.createdAt || 0).getTime();
      const tb = new Date(b?.createdAt || 0).getTime();
      return ta - tb;
    });
}

export async function fetchAllDispatchesForDay(loadPage, focusDay) {
  const merged = [];
  let page = 1;
  let more = true;
  const seen = new Set();
  while (more) {
    const result = await loadPage(page, focusDay);
    const rows = Array.isArray(result?.rows) ? result.rows : [];
    for (const row of rows) {
      const id = String(row?._id || "");
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      merged.push(row);
    }
    more = Boolean(result?.more);
    const cur = Number(result?.curPage);
    page = Number.isFinite(cur) ? cur + 1 : page + 1;
    if (!rows.length) break;
  }
  return merged;
}

export async function fetchPendingForFocusDay({ focusDay, loadPage, includePending = false }) {
  const rows = await fetchAllDispatchesForDay(loadPage, focusDay);
  return filterPendingCompleteDispatches(rows, focusDay, { includePending });
}

export function readSessionDoneFocusDay() {
  if (typeof sessionStorage === "undefined") return "";
  return String(sessionStorage.getItem(SESSION_DONE_KEY) || "").trim();
}

export function markFocusDaySessionComplete(focusDay) {
  if (typeof sessionStorage === "undefined" || !focusDay) return;
  sessionStorage.setItem(SESSION_DONE_KEY, focusDay);
}

export function shouldAutoOpenWizard({ focusDay, pendingCount }) {
  if (!focusDay || pendingCount <= 0) return false;
  return readSessionDoneFocusDay() !== focusDay;
}