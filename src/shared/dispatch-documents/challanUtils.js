/** @typedef {import('./dispatchDocumentMappers.js').DispatchContext} DispatchContext */

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Strip arrow separators (Banana -> G9 / Banana → G9) for clean PDF labels. */
export function cleanPlantLabel(raw) {
  return String(raw ?? "")
    .replace(/&gt;/gi, ">")
    .replace(/\s*-+\s*>\s*/g, " ")
    .replace(/\s*→\s*/g, " ")
    .replace(/\s*>\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function dcRank(label) {
  const match = String(label || "").match(/(\d+)\s*$/);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
}

/** One printed DC. A joined label keeps the earlier number (R3705, not R3706). */
export function lowestDcLabel(labels) {
  const parts = (Array.isArray(labels) ? labels : [labels])
    .flatMap((label) => String(label || "").split("·"))
    .map((part) => part.trim())
    .filter((part) => part && part !== "—");
  if (!parts.length) return "—";
  return parts.slice().sort((a, b) => dcRank(a) - dcRank(b) || a.localeCompare(b))[0];
}

/** Indian currency for PDFs e.g. ₹80,000 */
export function formatInr(amount) {
  const n = Number(String(amount ?? "").replace(/,/g, ""));
  if (!Number.isFinite(n)) return "₹0";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Qty for PDFs with en-IN grouping */
export function formatQty(qty) {
  const n = Number(qty);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-IN");
}

function resolveDispatchHistoryId(ref) {
  if (ref == null) return "";
  if (typeof ref === "object" && ref._id != null) return String(ref._id);
  return String(ref);
}

export function resolveChallanInvoiceLabel(order, dispatchMongoId, options = {}) {
  const billable = options?.billable !== false;
  const officialNb = String(
    order?.officialNonBillableDeliveryChallanNumber ||
      order?.details?.officialNonBillableDeliveryChallanNumber ||
      ""
  ).trim();
  const official = String(
    order?.officialDeliveryChallanNumber ||
      order?.details?.officialDeliveryChallanNumber ||
      ""
  ).trim();
  if (billable && official) return official;
  if (!billable && officialNb) return officialNb;
  // One number per order: the other page uses whichever field holds it.
  if (official || officialNb) return official || officialNb;
  if (!billable) return "";
  const edited =
    order?.deliveryChallanInvoiceNumber ||
    order?.details?.deliveryChallanInvoiceNumber;
  if (edited) return String(edited).trim();
  const hist = order?.details?.dispatchHistory || order?.dispatchHistory || [];
  const dispatchKey = String(dispatchMongoId || "");
  const entry = hist.find(
    (h) =>
      h?.dispatchId &&
      resolveDispatchHistoryId(h.dispatchId) === dispatchKey
  );
  if (entry?.invoiceNumber) return String(entry.invoiceNumber).trim();
  return "";
}

/**
 * Tax-invoice number (separate from DC). Precedence:
 * manual override → official invoice (billable/NB). Does not fall back to DC.
 */
export function resolveTaxInvoiceLabel(order, options = {}) {
  const billable = options?.billable !== false;
  if (!billable) {
    const manualNb = String(
      order?.manualNonBillableInvoiceNumber ??
        order?.details?.manualNonBillableInvoiceNumber ??
        ""
    ).trim();
    if (manualNb) return manualNb;
    const officialNb = String(
      order?.officialNonBillableInvoiceNumber ??
        order?.details?.officialNonBillableInvoiceNumber ??
        ""
    ).trim();
    return officialNb;
  }
  const manual = String(
    order?.manualInvoiceNumber ?? order?.details?.manualInvoiceNumber ?? ""
  ).trim();
  if (manual) return manual;
  const official = String(
    order?.officialInvoiceNumber ?? order?.details?.officialInvoiceNumber ?? ""
  ).trim();
  return official;
}

export function optionalManualDcSeparateFromOfficial(order) {
  const official = String(
    order?.officialDeliveryChallanNumber ??
      order?.details?.officialDeliveryChallanNumber ??
      ""
  ).trim();
  const manual = String(
    order?.deliveryChallanInvoiceNumber ?? order?.details?.deliveryChallanInvoiceNumber ?? ""
  ).trim();
  if (!official || !manual || manual === official) return "";
  return manual;
}

export function resolveOrderFreightCharges(order) {
  return Math.max(
    0,
    Number(order?.freightCharges ?? order?.details?.freightCharges ?? 0) || 0
  );
}

export function getFarmerFromOrder(order) {
  if (order?.farmer && typeof order.farmer === "object") {
    return {
      ...order.farmer,
      name: order.farmer.name || order.farmerName || "",
      mobileNumber: order.farmer.mobileNumber ?? order.farmer.mobile ?? order.contact ?? "",
    };
  }
  if (order?.details?.farmer && typeof order.details.farmer === "object") {
    return {
      ...order.details.farmer,
      name: order.details.farmer.name || order.farmerName || "",
      mobileNumber:
        order.details.farmer.mobileNumber ??
        order.details.farmer.mobile ??
        order.details.contact ??
        order.contact ??
        "",
    };
  }
  if (order?.farmerName) {
    return {
      name: order.farmerName,
      mobileNumber: order.contact ?? order.details?.contact,
      village: order.details?.farmer?.village ?? order.village,
      talukaName: order.details?.farmer?.talukaName ?? order.details?.farmer?.taluka,
      districtName: order.details?.farmer?.districtName ?? order.details?.farmer?.district,
      stateName: order.details?.farmer?.stateName ?? order.details?.farmer?.state,
      aadharNumber: order.details?.farmer?.aadharNumber ?? order.details?.farmer?.aadhaarNumber,
      aadhaarNumber: order.details?.farmer?.aadhaarNumber ?? order.details?.farmer?.aadharNumber,
    };
  }
  return {};
}

/**
 * Vehicle challan: accountant-accepted rows only (COLLECTED, or ACCEPTED on a bulk receipt).
 * Instant sale: also print PENDING — that payment is taken at the counter and stays pending until accepted.
 * Rejected and bank-verified stay off the challan.
 */
function isChallanPayment(payment, includePending) {
  const status = String(payment?.paymentStatus || "").toUpperCase();
  if (status === "COLLECTED" || status === "ACCEPTED") return true;
  return includePending && status === "PENDING";
}

export function getPaymentEntries(order, options = {}) {
  const rows = Array.isArray(order?.details?.payment)
    ? order.details.payment
    : Array.isArray(order?.payment)
      ? order.payment
      : [];
  const includePending = Boolean(options.includePending);
  return rows.filter((payment) => isChallanPayment(payment, includePending));
}

export function getDispatchedQty(order, orderDispatchDetails) {
  const rows = Array.isArray(orderDispatchDetails) ? orderDispatchDetails : [];
  const oid = String(order?._id ?? order?.details?.orderid ?? "");
  const row = rows.find((d) => String(d.orderId) === oid);
  if (row && row.dispatchQuantity != null) return Number(row.dispatchQuantity) || 0;
  return Number(order?.quantity ?? order?.numberOfPlants ?? 0) || 0;
}

/** Papaya Pandurang and Papaya GH 15 print as the crop only. Every other variety keeps its name. */
export function printsCropNameOnly(varietyName, plantName) {
  if (!/papaya/i.test(String(plantName || ""))) return false;
  const key = String(varietyName || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
  return key === "pandurang" || key === "gh15";
}

export function plantDisplayName(order, plantsDetails = [], options = {}) {
  const omitSubtype = Boolean(options?.omitSubtype);
  const list = Array.isArray(plantsDetails) ? plantsDetails : [];
  const orderPlantName = (
    order?.plantDetails?.name ||
    order?.plantType?.name ||
    order?.plantName?.name ||
    ""
  ).toLowerCase();
  let plant = null;
  if (list.length) {
    plant =
      (orderPlantName &&
        list.find((p) => p?.name?.toLowerCase().includes(orderPlantName))) ||
      list[0];
  }
  const raw = cleanPlantLabel(
    plant?.name ||
      order?.plantName?.name ||
      order?.plantType?.name ||
      order?.plantDetails?.name ||
      "—"
  );
  const plantOnly = /papaya/i.test(raw) ? "Papaya" : raw;
  const sub = cleanPlantLabel(
    order?.plantSubtype?.name ||
      order?.plantDetails?.subtype ||
      (order?.plantSubtype &&
        Array.isArray(order?.plantName?.subtypes) &&
        order.plantName.subtypes.find((s) => String(s._id) === String(order.plantSubtype))
          ?.name) ||
      ""
  );
  // Pandurang and GH 15 stay "Papaya". Other varieties print with the crop.
  if (omitSubtype || printsCropNameOnly(sub, plantOnly)) return plantOnly || "—";
  // Prefer "Banana G9" (no arrow). If plant string already includes subtype, don't duplicate.
  if (sub && !new RegExp(sub.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(plantOnly)) {
    return `${plantOnly} ${sub}`.trim();
  }
  return plantOnly || "—";
}

export function plantLineWithSubtype(order) {
  return plantDisplayName(order, []);
}

/** Resolve whether a plant line (or root order) is billable. Default true. */
export function resolveLineIsBillable(line, order = null) {
  if (typeof line?.isBillable === "boolean") return line.isBillable;
  const plant = line?.plantName || order?.plantName;
  const subtypeId = line?.plantSubtype ?? order?.plantSubtype;
  if (plant && Array.isArray(plant.subtypes) && subtypeId != null) {
    const st = plant.subtypes.find((s) => String(s._id) === String(subtypeId?._id ?? subtypeId));
    if (typeof st?.isBillable === "boolean") return st.isBillable;
  }
  if (!line && order && typeof order.isBillable === "boolean") return order.isBillable;
  if (!line && order?.plantName && Array.isArray(order.plantName.subtypes)) {
    const st = order.plantName.subtypes.find(
      (s) => String(s._id) === String(order.plantSubtype?._id ?? order.plantSubtype)
    );
    if (typeof st?.isBillable === "boolean") return st.isBillable;
  }
  return true;
}

function plantNameBits(line, order) {
  return [
    line?.plantNameSnapshot,
    line?.plantName?.name,
    typeof line?.plantName === "string" ? line.plantName : "",
    order?.plantName?.name,
    order?.plantType?.name,
    order?.plantDetails?.name,
  ]
    .map((value) => String(value || ""))
    .join(" ");
}

/** Papaya Pandurang prints on its own challan. Any other crop stays on the regular one. */
export function isPandurangLine(line, order = null) {
  if (!/papaya/i.test(plantNameBits(line, order))) return false;
  const names = [
    line?.plantSubtypeSnapshot,
    line?.plantSubtype?.name,
    line?.plantDetails?.subtype,
    order?.plantSubtype?.name,
    order?.plantDetails?.subtype,
  ];
  const plant = line?.plantName?.subtypes ? line.plantName : order?.plantName;
  const subtypeId = line?.plantSubtype ?? order?.plantSubtype;
  if (plant && Array.isArray(plant.subtypes) && subtypeId != null) {
    const st = plant.subtypes.find((s) => String(s._id) === String(subtypeId?._id ?? subtypeId));
    if (st?.name) names.push(st.name);
  }
  return names.some((name) => /pandurang/i.test(String(name || "")));
}

/**
 * Split order plant lines into billable / non-billable groups.
 * Root-only orders synthesize a single pseudo-line from root plant fields.
 */
export function partitionOrderLinesByBillable(order) {
  const rawLines = order?.plantLineItems ?? order?.details?.plantLineItems;
  if (Array.isArray(rawLines) && rawLines.length > 0) {
    const billable = [];
    const nonBillable = [];
    for (const line of rawLines) {
      if (resolveLineIsBillable(line, order)) billable.push(line);
      else nonBillable.push(line);
    }
    return { billable, nonBillable };
  }
  const synthetic = {
    plantName: order?.plantName,
    plantSubtype: order?.plantSubtype,
    plantNameSnapshot: order?.plantName?.name || "",
    plantSubtypeSnapshot: order?.plantSubtype?.name || "",
    numberOfPlants: Number(order?.numberOfPlants ?? order?.quantity ?? 0) || 0,
    rate: Number(order?.rate ?? order?.details?.rate ?? 0) || 0,
    isBillable: resolveLineIsBillable(null, order),
  };
  if (synthetic.isBillable) return { billable: [synthetic], nonBillable: [] };
  return { billable: [], nonBillable: [synthetic] };
}

/** Compact multi-plant label for challan header / lists. */
export function multiPlantDisplayName(order, plantsDetails = [], options = {}) {
  const omitSubtype = Boolean(options?.omitSubtype);
  const lines = options?.lines ?? order?.plantLineItems ?? order?.details?.plantLineItems;
  if (!Array.isArray(lines) || lines.length === 0) {
    return plantDisplayName(order, plantsDetails, { omitSubtype });
  }
  const labels = lines.map((line) => {
    const raw = cleanPlantLabel(
      line?.plantNameSnapshot ||
        line?.plantName?.name ||
        line?.plantType?.name ||
        (typeof line?.plantName === "string" ? line.plantName : "") ||
        "—"
    );
    const plant = /papaya/i.test(raw) ? "Papaya" : raw;
    const sub = cleanPlantLabel(
      line?.plantSubtypeSnapshot ||
        line?.plantSubtype?.name ||
        line?.plantDetails?.subtype ||
        (line?.plantSubtype &&
          Array.isArray(line?.plantName?.subtypes) &&
          line.plantName.subtypes.find((s) => String(s._id) === String(line.plantSubtype))
            ?.name) ||
        ""
    );
    if (omitSubtype || printsCropNameOnly(sub, plant)) return plant;
    if (sub && !new RegExp(sub.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(plant)) {
      return `${plant} ${sub}`.trim();
    }
    return plant;
  });
  return labels.filter(Boolean).join(", ") || plantDisplayName(order, plantsDetails, { omitSubtype });
}

export function multiPlantLineAmount(order) {
  const lines = order?.plantLineItems ?? order?.details?.plantLineItems;
  if (!Array.isArray(lines) || lines.length === 0) return null;
  return lines.reduce((sum, line) => {
    const q = Number(line?.numberOfPlants) || 0;
    const r = Number(line?.rate) || 0;
    return sum + q * r;
  }, 0);
}

export function resolveOrderCrates(order, dispatch, plantsDetails) {
  const orderDispatchDetails = Array.isArray(dispatch?.orderDispatchDetails)
    ? dispatch.orderDispatchDetails
    : [];
  const dispatchDetail = orderDispatchDetails.find(
    (d) => String(d.orderId) === String(order._id)
  );
  const hasBreakup = orderDispatchDetails.length > 0;
  const orderPlantName = (
    order?.plantDetails?.name ||
    order?.plantType?.name ||
    ""
  ).toLowerCase();
  const plant =
    (Array.isArray(plantsDetails) &&
      plantsDetails.find((p) => p?.name?.toLowerCase().includes(orderPlantName))) ||
    plantsDetails?.[0];
  if (Array.isArray(dispatchDetail?.crates) && dispatchDetail.crates.length > 0) {
    return dispatchDetail.crates;
  }
  if (!hasBreakup && Array.isArray(plant?.crates)) return plant.crates;
  return [];
}

/**
 * Exact free plants saved when the order was packed.
 * Uses freePlantBonus, otherwise packed plantCount minus the billed quantity.
 * Does not recalculate from the current plant setting.
 */
export function freePlantsForChallan(order, dispatch) {
  const crates = resolveOrderCrates(order, dispatch, dispatch?.plantsDetails);
  let storedBonus = 0;
  let packed = 0;
  let orderedOnCrates = 0;
  let sawOrdered = false;
  for (const crate of crates || []) {
    const bonus = Number(crate?.freePlantBonus);
    if (Number.isFinite(bonus) && bonus > 0) storedBonus += bonus;
    packed += Math.max(0, Number(crate?.plantCount) || 0);
    const ordered = Number(crate?.orderPlantCount);
    if (Number.isFinite(ordered) && ordered >= 0) {
      orderedOnCrates += ordered;
      sawOrdered = true;
    }
  }
  if (storedBonus > 0) return storedBonus;
  if (sawOrdered && packed > orderedOnCrates) return packed - orderedOnCrates;
  const billed = getDispatchedQty(order, dispatch?.orderDispatchDetails);
  if (packed > billed && billed > 0) return packed - billed;
  return 0;
}

export function numberToWords(num) {
  const a = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const n = parseInt(num, 10);
  if (isNaN(n) || n === 0) return "";
  if (n < 20) return a[n];
  if (n < 100) return b[Math.floor(n / 10)] + (n % 10 ? " " + numberToWords(n % 10) : "");
  if (n < 1000) {
    return a[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + numberToWords(n % 100) : "");
  }
  if (n < 100000) {
    return (
      numberToWords(Math.floor(n / 1000)) +
      " Thousand" +
      (n % 1000 ? " " + numberToWords(n % 1000) : "")
    );
  }
  if (n < 10000000) {
    return (
      numberToWords(Math.floor(n / 100000)) +
      " Lakh" +
      (n % 100000 ? " " + numberToWords(n % 100000) : "")
    );
  }
  return (
    numberToWords(Math.floor(n / 10000000)) +
    " Crore" +
    (n % 10000000 ? " " + numberToWords(n % 10000000) : "")
  );
}

export function toWordsRupees(num) {
  const raw = String(num ?? "").replace(/,/g, "");
  const n = parseFloat(raw);
  if (isNaN(n)) return "";
  return "Rupees " + numberToWords(Math.round(n)) + " Only";
}

export function formatInrLocale(n) {
  return Math.round(Number(n) || 0).toLocaleString("en-IN");
}
