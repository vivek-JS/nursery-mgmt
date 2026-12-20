const IST = "Asia/Kolkata";

export function toYmd(date = new Date()) {
  return new Date(date).toLocaleDateString("en-CA", { timeZone: IST });
}

export function formatDispatchDateLabel(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    timeZone: IST,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDispatchTimeLabel(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", {
    timeZone: IST,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function getDispatchDateKey(dispatch) {
  const raw = dispatch?.createdAt || dispatch?.updatedAt;
  if (!raw) return "unknown";
  return toYmd(new Date(raw));
}

/** Created on this IST day. An edit does not move the vehicle onto today. */
export function isDispatchCreatedOn(dispatch, ymd) {
  const raw = dispatch?.createdAt;
  if (!raw || !ymd) return false;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return false;
  return toYmd(date) === ymd;
}

/** The list API adds yesterday's still-loaded vehicles when the day is today. */
export function keepDispatchesCreatedOn(rows, ymd) {
  return (rows || []).filter((dispatch) => isDispatchCreatedOn(dispatch, ymd));
}

export function dispatchPageContinuesSameDay(rows, ymd, apiMore) {
  if (!apiMore || !rows?.length) return false;
  return rows.every((dispatch) => isDispatchCreatedOn(dispatch, ymd));
}

export const DATE_PRESETS = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "last7", label: "Last 7 days" },
  { id: "last30", label: "Last 30 days" },
];

export function resolveDatePresetRange(presetId) {
  const today = new Date();
  const end = toYmd(today);
  if (presetId === "today") return { startDate: end, endDate: end };
  if (presetId === "yesterday") {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    const ymd = toYmd(y);
    return { startDate: ymd, endDate: ymd };
  }
  if (presetId === "last7") {
    const s = new Date(today);
    s.setDate(s.getDate() - 6);
    return { startDate: toYmd(s), endDate: end };
  }
  if (presetId === "last30") {
    const s = new Date(today);
    s.setDate(s.getDate() - 29);
    return { startDate: toYmd(s), endDate: end };
  }
  return { startDate: end, endDate: end };
}

/** Group dispatches by IST dispatch date (newest date first). */
export function groupDispatchesByDate(dispatches = []) {
  const map = new Map();
  for (const dispatch of dispatches) {
    const key = getDispatchDateKey(dispatch);
    if (!map.has(key)) {
      map.set(key, {
        dateKey: key,
        label: key === "unknown" ? "Unknown date" : formatDispatchDateLabel(dispatch.createdAt),
        rows: [],
      });
    }
    map.get(key).rows.push(dispatch);
  }
  return [...map.values()].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

import {
  orderPlantSubtypeNames,
  orderPlantIds,
  isBananaPlantOrder,
} from "utils/orderPlantResolve";

export { orderPlantSubtypeNames, orderPlantIds };

export function formatPlantSubtypeBoldLabel(plant, subtype) {
  if (plant && subtype) return { plant, subtype, combined: `${plant} · ${subtype}` };
  if (plant) return { plant, subtype: "", combined: plant };
  if (subtype) return { plant: "", subtype, combined: subtype };
  return { plant: "", subtype: "", combined: "—" };
}

export function batchHasNumber(batch) {
  return Boolean(String(batch?.batchNumber || "").trim());
}

export function batchHasSowingDate(batch) {
  return Boolean(String(batch?.sowingDate || "").trim());
}

/**
 * sowingAllowed plants need a sowing date.
 * Non-sowingAllowed (batch) plants need a batch number.
 */
export function orderUsesSowingDate(entry) {
  if (entry?.details?.sowingAllowed != null) return Boolean(entry.details.sowingAllowed);
  if (entry?.sowingAllowed != null) return Boolean(entry.sowingAllowed);
  const pn = entry?.plantName;
  if (typeof pn === "object" && pn != null && "sowingAllowed" in pn) {
    return Boolean(pn.sowingAllowed);
  }
  if (entry?.plantType?.sowingAllowed != null) return Boolean(entry.plantType.sowingAllowed);
  // Banana / lagwad crops are always batch-based.
  if (isBananaPlantOrder(entry)) return false;
  return null;
}

const LOAD_SHORT_TOLERANCE = 0.02;

function isQtyFullyLoaded(loadedQty, needQty) {
  const wanted = Math.max(0, Number(needQty) || 0);
  const done = Math.max(0, Number(loadedQty) || 0);
  if (done <= 0) return false;
  if (wanted <= 0) return true;
  return done >= wanted - Math.floor(wanted * LOAD_SHORT_TOLERANCE);
}

/**
 * Loaded =
 *   - sowingAllowed plant → shed load has sowing date
 *   - batch plant → shed load has batch number
 *   - fallback → shed qty is fully loaded (within 2%)
 * Partial = some qty/load rows exist but required field still missing.
 * Not loaded = nothing recorded.
 */
export function orderLoadState(batches, loadedQty = 0, usesSowingDate = null, needQty = 0) {
  const list = Array.isArray(batches) ? batches : [];
  const hasBatch = list.some(batchHasNumber);
  const hasSowing = list.some(batchHasSowingDate);
  if (usesSowingDate === true) {
    if (hasSowing) return "loaded";
  } else if (usesSowingDate === false) {
    if (hasBatch) return "loaded";
  } else if (hasBatch || hasSowing) {
    return "loaded";
  }
  if (isQtyFullyLoaded(loadedQty, needQty)) return "loaded";
  const done = Math.max(0, Number(loadedQty) || 0);
  const hasPartialBatch = list.some(
    (batch) =>
      batchHasNumber(batch) ||
      batchHasSowingDate(batch) ||
      Math.max(0, Number(batch?.plants) || 0) > 0
  );
  if (done > 0 || hasPartialBatch) return "partial";
  return "not_loaded";
}

/** Vehicle loaded only when every outbound order meets its batch/sowing rule. */
export function vehicleLoadState(states) {
  const list = states || [];
  if (!list.length || list.every((state) => state === "not_loaded")) return "not_loaded";
  if (list.every((state) => state === "loaded")) return "loaded";
  return "partial";
}

export function formatLoadSowingDate(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${Number(iso[3])}/${Number(iso[2])}`;
  const dmy = text.match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/);
  if (dmy) return `${Number(dmy[1])}/${Number(dmy[2])}`;
  return text;
}

function visibleLoadBatch(batchNumber, sowingDate) {
  const name = String(batchNumber || "").trim();
  if (!name) return "";
  if (/^(?:RB|CB|SB)\b/i.test(name)) return name;
  if (!sowingDate) return name;
  return "";
}

export function loadSourceLabels(batches) {
  const batchLabels = [];
  const sowingDates = [];
  const seenBatch = new Set();
  const seenDate = new Set();
  for (const row of batches || []) {
    const date = formatLoadSowingDate(row?.sowingDate);
    const batch = visibleLoadBatch(row?.batchNumber, date);
    const batchKey = batch.toLowerCase().replace(/[\s_]+/g, "");
    if (batch && !seenBatch.has(batchKey)) {
      seenBatch.add(batchKey);
      batchLabels.push(batch);
    }
    if (date && !seenDate.has(date)) {
      seenDate.add(date);
      sowingDates.push(date);
    }
  }
  return { batches: batchLabels, sowingDates };
}

export const LOAD_STATE_LABEL = {
  loaded: "Loaded",
  partial: "Partially loaded",
  not_loaded: "Not loaded",
};
/** Same rule as backend isFinalDcPdf: real http(s) URL, not mock/localhost. */
export function isFinalDcPdfUrl(url) {
  const value = String(url || "").trim();
  if (!/^https?:\/\//i.test(value)) return false;
  if (/mock-reports\.example\.com|example\.com|YOUR_DOMAIN|localhost|127\.0\.0\.1/i.test(value)) {
    return false;
  }
  return true;
}

export function getOrderDcPdfUrl(order) {
  return String(order?.deliveryChallanPdfUrl || order?.details?.deliveryChallanPdfUrl || "").trim();
}

export function orderHasFinalDcPdf(order) {
  return isFinalDcPdfUrl(getOrderDcPdfUrl(order));
}

export function dispatchAllDcPdfsGenerated(dispatch, orders) {
  const list =
    Array.isArray(orders) && orders.length
      ? orders
      : Array.isArray(dispatch?.orderIds)
        ? dispatch.orderIds
        : [];
  if (!list.length) return false;
  return list.every((order) => orderHasFinalDcPdf(order));
}

export function orderPrintsAdvanceOnDc(order) {
  if (order?.printAdvanceOnDc === false) return false;
  if (order?.details?.printAdvanceOnDc === false) return false;
  return true;
}

export function summarizeDispatchRow(dispatch) {
  const orders = Array.isArray(dispatch?.orderIds) ? dispatch.orderIds : [];
  let plantTotal = 0;
  let amountTotal = 0;
  let paidTotal = 0;
  const farmerNames = [];
  const orderRows = [];
  const plantLabels = new Set();

  for (const entry of orders) {
    const det = entry?.details || {};
    const farmer = det.farmer || entry?.farmer || {};
    const name = entry?.farmerName || farmer?.name || "—";
    if (name && name !== "—") farmerNames.push(name);
    const detail = dispatch?.orderDispatchDetails?.find((d) => String(d.orderId) === String(entry?._id));
    const qty = Number(detail?.dispatchQuantity ?? entry?.quantity ?? entry?.numberOfPlants ?? 0);
    const loadedQty = Math.max(0, Number(detail?.shedLoadedQuantity) || 0);
    const shedBatches = detail?.shedLoadedBatches;
    const usesSowingDate = orderUsesSowingDate(entry);
    const loadState = orderLoadState(shedBatches, loadedQty, usesSowingDate, qty);
    const sources = loadSourceLabels(shedBatches);
    const rate = Number(entry?.rate ?? det?.rate ?? 0);
    const freight = Math.max(0, Number(entry?.freightCharges ?? det?.freightCharges ?? 0) || 0);
    const lineTotal = qty * rate + freight;
    const paidFromField = Number(entry?.paidAmount);
    const paid = Number.isFinite(paidFromField)
      ? paidFromField
      : Number(String(entry?.["Paid Amt"] ?? entry?.PaidAmt ?? "").replace(/[^\d.]/g, "")) || 0;
    plantTotal += qty;
    amountTotal += lineTotal;
    paidTotal += paid;
    const { plant, subtype } = orderPlantSubtypeNames(entry);
    const plantFmt = formatPlantSubtypeBoldLabel(plant, subtype);
    if (plantFmt.combined !== "—") plantLabels.add(plantFmt.combined);
    orderRows.push({
      mongoId: String(entry?._id || det?.orderid || ""),
      orderId: entry?.order ?? entry?.orderId ?? det?.orderid ?? "—",
      farmerName: name,
      plantName: plantFmt.plant,
      plantSubtype: plantFmt.subtype,
      plantLabel: plantFmt.combined,
      village: farmer?.village || "",
      quantity: qty,
      rate,
      dcNo:
        entry?.officialDeliveryChallanNumber ||
        entry?.deliveryChallanInvoiceNumber ||
        det?.officialDeliveryChallanNumber ||
        det?.deliveryChallanInvoiceNumber ||
        "",
      due: Math.max(0, lineTotal - paid),
      paid,
      lineTotal,
      loadState,
      loadedQty,
      loadBatches: sources.batches,
      loadSowingDates: sources.sowingDates,
      returnReason: String(entry?.returnReason || "").trim(),
      freightRemark: String(entry?.freightRemark || entry?.freight?.remark || "").trim(),
      dcPdfUrl: getOrderDcPdfUrl(entry),
      printAdvanceOnDc: orderPrintsAdvanceOnDc(entry),
      dcPdfFinal: orderHasFinalDcPdf(entry),
    });
  }

  const officeNotes = [];
  for (const order of orderRows) {
    if (order.returnReason) officeNotes.push(order.returnReason);
    if (order.freightRemark && order.freightRemark !== order.returnReason) {
      officeNotes.push(order.freightRemark);
    }
  }
  const officeNote = [...new Set(officeNotes)].join(" · ");

  const uniqueFarmers = [...new Set(farmerNames)];
  const dispatchAt = dispatch?.createdAt || dispatch?.updatedAt || null;
  const isInstantPickup = Boolean(dispatch?.isInstantPickup);
  const vehicleLabel = isInstantPickup
    ? dispatch?.vehicleName || "Farmer pickup"
    : [dispatch?.vehicleNumber, dispatch?.vehicleName].filter(Boolean).join(" · ") || "—";
  const loadBatches = [];
  const loadSowingDates = [];
  const seenBatch = new Set();
  const seenDate = new Set();
  for (const order of orderRows) {
    for (const batch of order.loadBatches || []) {
      const key = String(batch).toLowerCase();
      if (seenBatch.has(key)) continue;
      seenBatch.add(key);
      loadBatches.push(batch);
    }
    for (const date of order.loadSowingDates || []) {
      const key = String(date).toLowerCase();
      if (seenDate.has(key)) continue;
      seenDate.add(key);
      loadSowingDates.push(date);
    }
  }
  return {
    transportId: dispatch?.transportId ?? "—",
    dispatchName: dispatch?.name || "",
    isInstantPickup,
    dispatchDate: dispatchAt,
    dispatchDateLabel: formatDispatchDateLabel(dispatchAt),
    dispatchTimeLabel: formatDispatchTimeLabel(dispatchAt),
    vehicleLabel,
    driverName: dispatch?.driverName || "—",
    driverMobile: dispatch?.driverMobile || "",
    status: dispatch?.transportStatus || dispatch?.dispatchStatus || "PENDING",
    orderCount: orders.length,
    plantTotal,
    plantSummary: [...plantLabels],
    amountTotal,
    paidTotal,
    dueTotal: Math.max(0, amountTotal - paidTotal),
    loadState: vehicleLoadState(orderRows.map((order) => order.loadState)),
    loadBatches,
    loadSowingDates,
    officeNote,
    routeNotes: dispatch?.routeNotes || "",
    driverRemark: dispatch?.driverRemark || "",
    vehicleRemark: dispatch?.vehicleRemark || "",
    farmersLabel:
      uniqueFarmers.length > 2
        ? `${uniqueFarmers.slice(0, 2).join(", ")} +${uniqueFarmers.length - 2}`
        : uniqueFarmers.join(", ") || "—",
    dcPdfUrl: String(dispatch?.deliveryChallanPdfUrl || "").trim(),
    invPdfUrl: String(dispatch?.completeInvoicePdfUrl || "").trim(),
    allDcGenerated: dispatchAllDcPdfsGenerated(dispatch),
    orderRows,
    raw: dispatch,
  };
}

export const STATUS_TABS = [
  { id: "ALL", label: "All" },
  { id: "PENDING", label: "Loading" },
  { id: "LOADED", label: "Loaded" },
  { id: "IN_TRANSIT", label: "In transit" },
  { id: "DELIVERED", label: "Delivered" },
  { id: "CANCELLED", label: "Cancelled" },
];

/** Client filter by batch+sowing load badge (not transportStatus). */
export const LOAD_FILTER_TABS = [
  { id: "ALL", label: "All loads" },
  { id: "loaded", label: "Loaded" },
  { id: "not_loaded", label: "Not loaded" },
];

export function matchesLoadFilter(loadState, filterId) {
  const state = String(loadState || "not_loaded");
  if (!filterId || filterId === "ALL") return true;
  if (filterId === "loaded") return state === "loaded";
  if (filterId === "not_loaded") return state !== "loaded";
  return true;
}

export function computeDispatchStats(dispatches = []) {
  let orders = 0;
  let plants = 0;
  let delivered = 0;
  let inTransit = 0;
  for (const d of dispatches) {
    const row = summarizeDispatchRow(d);
    orders += row.orderCount;
    plants += row.plantTotal;
    const s = String(row.status).toUpperCase();
    if (s === "DELIVERED") delivered += 1;
    if (s === "IN_TRANSIT" || s === "LOADED") inTransit += 1;
  }
  return {
    vehicles: dispatches.length,
    orders,
    plants,
    delivered,
    inTransit,
  };
}

export function normalizeDispatchSearchHit(entry, dispatch) {
  const det = entry?.details || {};
  const farmer = det.farmer || entry?.farmer || {};
  const qty = Number(entry?.quantity ?? entry?.numberOfPlants ?? 0);
  const rate = Number(entry?.rate ?? det?.rate ?? 0);
  const { plant, subtype } = orderPlantSubtypeNames(entry);
  const plantFmt = formatPlantSubtypeBoldLabel(plant, subtype);
  return {
    orderMongoId: String(entry._id ?? det.orderid ?? ""),
    orderId: entry?.order ?? entry?.orderId ?? "—",
    farmerName: entry?.farmerName || farmer?.name || "—",
    plantName: plantFmt.plant,
    plantSubtype: plantFmt.subtype,
    plantLabel: plantFmt.combined,
    farmerMobile: entry?.contact || farmer?.mobileNumber || "",
    dispatchId: String(dispatch?._id || ""),
    transportId: dispatch?.transportId ?? "—",
    driverName: dispatch?.driverName || "",
    quantity: qty,
    amount: qty * rate,
  };
}

export function collectDispatchSearchHits(dispatches = []) {
  const hits = [];
  const seen = new Set();
  for (const dispatch of dispatches) {
    for (const entry of dispatch.orderIds || []) {
      const row = normalizeDispatchSearchHit(entry, dispatch);
      if (!row.orderMongoId || seen.has(row.orderMongoId)) continue;
      seen.add(row.orderMongoId);
      hits.push(row);
    }
  }
  return hits;
}

/** Invoice only after Complete Order form (transport DELIVERED). */
export function canShowInvoice(dispatch) {
  const s = String(dispatch?.transportStatus || dispatch?.dispatchStatus || "PENDING").toUpperCase();
  return s === "DELIVERED";
}

export function statusChipClass(status) {
  const s = String(status || "").toUpperCase();
  if (s === "DELIVERED") return "bg-green-100 text-green-800 border-green-200";
  if (s === "IN_TRANSIT") return "bg-sky-100 text-sky-800 border-sky-200";
  if (s === "CANCELLED") return "bg-red-100 text-red-800 border-red-200";
  return "bg-amber-100 text-amber-800 border-amber-200";
}
