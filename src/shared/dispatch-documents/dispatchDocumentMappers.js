import {
  getDispatchedQty,
  getFarmerFromOrder,
  getPaymentEntries,
  multiPlantDisplayName,
  multiPlantLineAmount,
  isPandurangLine,
  partitionOrderLinesByBillable,
  plantDisplayName,
  printsCropNameOnly,
  resolveLineIsBillable,
  resolveChallanInvoiceLabel,
  resolveTaxInvoiceLabel,
  resolveOrderCrates,
  freePlantsForChallan,
  resolveOrderFreightCharges,
  toWordsRupees,
  formatInrLocale,
} from "./challanUtils.js";
import {
  INVOICE_DBT_BANANA,
  INVOICE_LIC_BANANA,
  INVOICE_LIC_DEFAULT,
  buildInvoiceGoodsDescription,
  buildInvoiceGoodsDescriptionForLine,
  formatAadharDisplay,
  getOrderPlantLineItems,
  isBananaPlantOrder,
  resolveLotOrBatchNo,
} from "./invoicePlantConfig.js";
import {
  getDealerFromOrder,
  isDealerBookedOrder,
  partyToInvoiceFields,
} from "./invoicePartyUtils.js";
import { assembleFarmerChallanPages, farmerGroupKey } from "./farmerChallanGroup.js";

/**
 * @typedef {object} DispatchContext
 * @property {string} [_id]
 * @property {string|number} [transportId]
 * @property {string} [driverName]
 * @property {string} [vehicleName]
 * @property {string} [vehicleNumber]
 * @property {Array} [orderDispatchDetails]
 * @property {Array} [plantsDetails]
 * @property {Array} [orderIds]
 */

function formatDateMr(d = new Date()) {
  try {
    return new Date(d).toLocaleDateString("mr-IN");
  } catch {
    return String(d);
  }
}

/** Line price, or the order price when a one-line order still has rate 0 on the line. */
function resolvedLineRate(line, order, lineCount) {
  const raw = line?.rate;
  const fromLine = Number(raw);
  if (Number.isFinite(fromLine) && fromLine > 0) return fromLine;
  const missing = raw == null || raw === "";
  const fromOrder = Number(order?.rate ?? order?.details?.rate);
  if ((missing || lineCount === 1) && Number.isFinite(fromOrder) && fromOrder > 0) {
    return fromOrder;
  }
  return Number.isFinite(fromLine) ? fromLine : 0;
}

function lineAmountSum(lines, order = null) {
  if (!Array.isArray(lines) || lines.length === 0) return 0;
  return lines.reduce((sum, line) => {
    const q = Number(line?.numberOfPlants) || 0;
    return sum + q * resolvedLineRate(line, order, lines.length);
  }, 0);
}

function lineOmitsVariety(line) {
  const plant =
    line?.plantNameSnapshot ||
    line?.plantName?.name ||
    (typeof line?.plantName === "string" ? line.plantName : "") ||
    "";
  const variety =
    line?.plantSubtypeSnapshot ||
    line?.plantSubtype?.name ||
    line?.plantDetails?.subtype ||
    "";
  return printsCropNameOnly(variety, plant);
}

function placeName(value) {
  const name = String(value || "").trim();
  return name && !/^[a-f0-9]{24}$/i.test(name) ? name : "";
}

function farmerPlace(farmer) {
  return {
    village: placeName(farmer?.village) || "N/A",
    taluka: placeName(farmer?.talukaName || farmer?.taluka),
  };
}

/**
 * Map one order → delivery challan page props.
 * @param {object} [pageOptions]
 * @param {'billable'|'nonBillable'|null} [pageOptions.billableMode]
 * @param {Array|null} [pageOptions.lineItems]
 */
export function mapOrderToChallanPage(order, dispatch, today = formatDateMr(), pageOptions = {}) {
  const dispatchMongoId = dispatch?._id;
  const farmer = getFarmerFromOrder(order);
  const billableMode = pageOptions?.billableMode || null;
  const isNonBillablePage = billableMode === "nonBillable";
  const allLineItems = getOrderPlantLineItems(order);
  const lineItems =
    pageOptions?.lineItems != null ? pageOptions.lineItems : allLineItems;
  const holdFromDriver =
    Array.isArray(lineItems) &&
    lineItems.length > 0 &&
    lineItems.every((line) => isPandurangLine(line, order));
  const omitSubtype = isNonBillablePage && !holdFromDriver;
  const plantsOnly = Boolean(pageOptions?.plantsOnly);
  const dispatchQty = getDispatchedQty(order, dispatch?.orderDispatchDetails);
  const rate = Number(order?.rate ?? order?.details?.rate ?? 0);
  const freightCharges = plantsOnly ? 0 : resolveOrderFreightCharges(order);
  const moneyLines = lineItems;
  const scopedAmount =
    Array.isArray(moneyLines) && moneyLines.length ? lineAmountSum(moneyLines, order) : null;
  const multiAmount =
    scopedAmount != null
      ? scopedAmount
      : billableMode
        ? null
        : multiPlantLineAmount(order);
  const plantAmount =
    multiAmount != null && (lineItems?.length || allLineItems?.length)
      ? multiAmount
      : isNonBillablePage
        ? lineAmountSum(lineItems || [], order)
        : dispatchQty * rate;
  const dispatchTotal = plantAmount + freightCharges;
  // Collected advance still prints on a non-billable challan. The bill amount is already on the page.
  // Instant counter payments are stored PENDING until the accountant accepts them — print those too.
  const instantSale = Boolean(
    dispatch?.isInstantPickup || order?.instantDispatch || order?.details?.instantDispatch
  );
  const collectedPayments = plantsOnly ? [] : getPaymentEntries(order, { includePending: instantSale });
  const totalPaid = collectedPayments.reduce((s, p) => s + (Number(p?.paidAmount) || 0), 0);
  const remaining = Math.max(0, dispatchTotal - totalPaid);
  const printAdvance =
    order?.printAdvanceOnDc !== false && order?.details?.printAdvanceOnDc !== false;
  const paymentEntries = printAdvance ? collectedPayments : [];
  const namedFromLines =
    Array.isArray(lineItems) && lineItems.length
      ? multiPlantDisplayName(order, dispatch?.plantsDetails, {
          omitSubtype,
          lines: lineItems,
        })
      : "";
  const namedFromOrder = plantDisplayName(order, dispatch?.plantsDetails, { omitSubtype });
  const plantName =
    lineItems?.length === 1 &&
    namedFromOrder &&
    namedFromOrder.length > String(namedFromLines || "").length
      ? namedFromOrder
      : namedFromLines || namedFromOrder;
  const plantLines =
    Array.isArray(lineItems) && lineItems.length
      ? lineItems.map((line) => {
          const qty = Number(line?.numberOfPlants) || 0;
          const rate = resolvedLineRate(line, order, lineItems.length);
          return {
            label: buildInvoiceGoodsDescriptionForLine(line, {
              omitSubtype: lineOmitsVariety(line) || (!holdFromDriver && omitSubtype),
            }),
            qty,
            rate,
            amount: qty * rate,
            billable: resolveLineIsBillable(line, order),
          };
        })
      : null;
  const invoiceLabel = resolveChallanInvoiceLabel(order, dispatchMongoId, {
    billable: !isNonBillablePage,
  });
  const orderNum =
    order?.order != null
      ? String(order.order)
      : order?.orderId != null
        ? String(order.orderId)
        : order?.details?.orderid != null
          ? String(order.details.orderid)
          : "";
  const orderRef = orderNum ? `Order #${orderNum}` : "";

  const scopedQty =
    Array.isArray(lineItems) && lineItems.length
      ? lineItems.reduce((s, l) => s + (Number(l?.numberOfPlants) || 0), 0)
      : dispatchQty;
  const place = farmerPlace(farmer);

  return {
    today,
    driverName: dispatch?.driverName || "—",
    vehicleName: dispatch?.vehicleName || "—",
    invoiceLabel: invoiceLabel || "—",
    orderRef,
    optionalManualDc: (() => {
      if (isNonBillablePage) return "";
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
    })(),
    farmerName: farmer?.name || "N/A",
    farmerMobile: farmer?.mobileNumber ?? farmer?.mobile ?? "N/A",
    village: place.village,
    taluka: place.taluka,
    note: String(order?.returnReason ?? order?.details?.returnReason ?? "").trim(),
    plantName,
    plantLines,
    dispatchQty: scopedQty,
    rate: (lineItems?.length || 0) > 1 ? "—" : rate,
    plantAmount,
    freightCharges,
    dispatchTotal,
    paymentEntries,
    totalPaid,
    remaining,
    orderCrates: resolveOrderCrates(order, dispatch, dispatch?.plantsDetails),
    freePlants: isNonBillablePage ? 0 : freePlantsForChallan(order, dispatch),
    billableMode: billableMode || (isNonBillablePage ? "nonBillable" : "billable"),
    holdFromDriver,
  };
}

function linePlantQty(line) {
  return Math.max(0, Number(line?.numberOfPlants) || 0);
}

/**
 * Printed plant qty follows the vehicle dispatch, not the booking.
 * A missing or zero dispatch qty keeps the booked line quantities.
 * Several lines share the dispatch qty in proportion; the last line absorbs rounding.
 */
function scaleLinesToDispatchQty(lines, dispatchQty) {
  if (!Array.isArray(lines) || lines.length === 0) return lines;
  const target = Math.round(Number(dispatchQty) || 0);
  if (target < 1) return lines;
  const booked = lines.reduce((sum, line) => sum + linePlantQty(line), 0);
  if (booked < 1 || booked === target) return lines;
  if (lines.length === 1) {
    return [{ ...lines[0], numberOfPlants: target }];
  }
  let used = 0;
  return lines.map((line, index) => {
    if (index === lines.length - 1) {
      return { ...line, numberOfPlants: Math.max(0, target - used) };
    }
    const qty = Math.round((linePlantQty(line) * target) / booked);
    used += qty;
    return { ...line, numberOfPlants: qty };
  });
}

function dispatchedPlantLines(order, dispatch) {
  const dispatchQty = getDispatchedQty(order, dispatch?.orderDispatchDetails);
  const { billable, nonBillable } = partitionOrderLinesByBillable(order);
  return scaleLinesToDispatchQty([...billable, ...nonBillable], dispatchQty);
}

/** Papaya Pandurang is its own challan. Every other line stays on the farmer challan. */
export function mapOrderToChallanPages(order, dispatch, today = formatDateMr()) {
  const all = dispatchedPlantLines(order, dispatch);
  const hold = all.filter((line) => isPandurangLine(line, order));
  const rest = all.filter((line) => !isPandurangLine(line, order));
  const pages = [];
  if (rest.length) {
    const restBillable = rest.filter((line) => resolveLineIsBillable(line, order));
    const billableMode =
      restBillable.length === rest.length ? "billable" : restBillable.length ? "mixed" : "nonBillable";
    pages.push(
      mapOrderToChallanPage(order, dispatch, today, {
        billableMode,
        lineItems: rest,
      })
    );
  }
  if (hold.length) {
    pages.push(
      mapOrderToChallanPage(order, dispatch, today, {
        billableMode: "nonBillable",
        lineItems: hold,
        plantsOnly: rest.length > 0,
      })
    );
  }
  if (!pages.length) pages.push(mapOrderToChallanPage(order, dispatch, today));
  return pages;
}

/**
 * Map one order → Ram Biotech invoice page props.
 * @param {object} [pageOptions]
 * @param {'billable'|'nonBillable'|null} [pageOptions.billableMode]
 * @param {Array|null} [pageOptions.lineItems]
 */
export function mapOrderToRamInvoicePage(order, dispatch, today = formatDateMr(), options = {}) {
  const farmer = getFarmerFromOrder(order);
  const dealerOrder = isDealerBookedOrder(order);
  const dealer = dealerOrder ? getDealerFromOrder(order) : null;
  const orderKey = String(order?._id ?? order?.details?.orderid ?? "");
  const aadharOverride = options?.aadharByOrderId?.[orderKey];
  const billableMode = options?.billableMode || null;
  const isNonBillablePage = billableMode === "nonBillable";
  const omitSubtype = isNonBillablePage;
  const allLineItems = getOrderPlantLineItems(order);
  const lineItems =
    options?.lineItems != null ? options.lineItems : allLineItems;
  const dispatchQty = getDispatchedQty(order, dispatch?.orderDispatchDetails);
  const rate = Number(order?.rate ?? order?.details?.rate ?? 0);
  const includeMoney = !isNonBillablePage;
  const freightCharges = includeMoney ? resolveOrderFreightCharges(order) : 0;
  const scopedAmount =
    Array.isArray(lineItems) && lineItems.length ? lineAmountSum(lineItems, order) : null;
  const multiAmount =
    scopedAmount != null
      ? scopedAmount
      : billableMode
        ? null
        : multiPlantLineAmount(order);
  const plantAmount =
    multiAmount != null && (lineItems?.length || allLineItems?.length)
      ? multiAmount
      : isNonBillablePage
        ? lineAmountSum(lineItems || [], order)
        : dispatchQty * rate;
  const totalAmount = plantAmount + freightCharges;
  const totalStr =
    totalAmount > 0
      ? totalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })
      : "";
  const invoiceNo = resolveTaxInvoiceLabel(order, { billable: !isNonBillablePage });
  const isBanana =
    isBananaPlantOrder(order) ||
    Boolean((lineItems || allLineItems)?.some((line) => isBananaPlantOrder(line)));
  const goodsDesc = buildInvoiceGoodsDescription(order, isBanana);
  const lotOrBatch = resolveLotOrBatchNo(order, isBanana);
  const aadhar = isBanana && includeMoney ? formatAadharDisplay(farmer, order, aadharOverride) : "";

  const billParty = dealerOrder && dealer?.name ? dealer : farmer;
  const shipParty = farmer;

  const scopedQty =
    Array.isArray(lineItems) && lineItems.length
      ? lineItems.reduce((s, l) => s + (Number(l?.numberOfPlants) || 0), 0)
      : dispatchQty;

  let goodsItems;
  if (lineItems?.length) {
    goodsItems = lineItems.map((line, idx) => {
      const qty = Number(line?.numberOfPlants) || 0;
      const lineRate = resolvedLineRate(line, order, lineItems.length);
      const priced = lineRate > 0;
      const amount = priced ? qty * lineRate : 0;
      return {
        srNo: idx + 1,
        description: buildInvoiceGoodsDescriptionForLine(line, { omitSubtype }),
        lotNo: resolveLotOrBatchNo(
          {
            ...order,
            plantName: line.plantName,
            plantSubtype: line.plantSubtype,
            bookingSlot: line.bookingSlot,
          },
          isBananaPlantOrder(line)
        ) || lotOrBatch,
        quantity: qty ? String(qty) : "",
        rate: priced ? String(lineRate) : "",
        unitPer: "Plant.",
        amount: priced
          ? amount.toLocaleString("en-IN", { minimumFractionDigits: 2 })
          : "",
      };
    });
  } else {
    goodsItems = [
      {
        srNo: 1,
        description: goodsDesc,
        lotNo: lotOrBatch,
        quantity: scopedQty ? String(scopedQty) : "",
        rate: rate > 0 ? String(rate) : "",
        unitPer: "Plant.",
        amount:
          rate > 0 && plantAmount
            ? plantAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })
            : "",
      },
    ];
  }

  const freightSr = goodsItems.length + 1;
  const items = [
    ...goodsItems,
    ...(includeMoney && freightCharges > 0
      ? [
          {
            srNo: freightSr,
            description: "Freight / वाहतूक",
            lotNo: "",
            quantity: "1",
            rate: String(freightCharges),
            unitPer: "",
            amount: freightCharges.toLocaleString("en-IN", {
              minimumFractionDigits: 2,
            }),
          },
        ]
      : []),
  ];

  return {
    isBanana,
    useBillToShipTo: Boolean(dealerOrder && dealer?.name),
    licNo: isBanana ? INVOICE_LIC_BANANA : INVOICE_LIC_DEFAULT,
    dbtNo: isBanana ? INVOICE_DBT_BANANA : "",
    aadhar,
    lotLabel: isBanana ? "Batch No." : "Lot No.",
    invoiceNo: invoiceNo || "",
    dated: today,
    farmerName: farmer?.name || "",
    items,
    totalAmount: totalStr,
    amountInWords: totalStr ? toWordsRupees(totalStr) : "",
    ...partyToInvoiceFields("bill", billParty),
    ...partyToInvoiceFields("ship", shipParty),
    billTo: billParty?.name || "",
    mobile: billParty?.mobileNumber ?? billParty?.mobile ?? "",
    atPost: billParty?.village || "",
    tal: billParty?.talukaName || billParty?.taluka || "",
    dist: billParty?.districtName || billParty?.district || "",
    state: billParty?.stateName || billParty?.state || "Maharashtra",
    billableMode: billableMode || (isNonBillablePage ? "nonBillable" : "billable"),
  };
}

/** One order may produce 1–2 invoice pages when billable + non-billable lines mix. */
export function mapOrderToRamInvoicePages(order, dispatch, today = formatDateMr(), options = {}) {
  const scaled = dispatchedPlantLines(order, dispatch);
  const billable = scaled.filter((line) => resolveLineIsBillable(line, order));
  const nonBillable = scaled.filter((line) => !resolveLineIsBillable(line, order));
  const pages = [];
  if (billable.length > 0) {
    pages.push(
      mapOrderToRamInvoicePage(order, dispatch, today, {
        ...options,
        billableMode: "billable",
        lineItems: billable,
      })
    );
  }
  if (nonBillable.length > 0) {
    pages.push(
      mapOrderToRamInvoicePage(order, dispatch, today, {
        ...options,
        billableMode: "nonBillable",
        lineItems: nonBillable,
      })
    );
  }
  if (pages.length === 0) {
    pages.push(mapOrderToRamInvoicePage(order, dispatch, today, options));
  }
  return pages;
}

export function mapDispatchToChallanPages(dispatch, today) {
  const orders = Array.isArray(dispatch?.orderIds) ? dispatch.orderIds : [];
  const dateStr = today || formatDateMr(dispatch?.createdAt || new Date());
  const groups = new Map();
  const keys = [];
  for (const order of orders) {
    const key = farmerGroupKey(order);
    if (!groups.has(key)) {
      groups.set(key, []);
      keys.push(key);
    }
    groups.get(key).push(order);
  }
  const pages = [];
  for (const key of keys) {
    const group = groups.get(key);
    pages.push(
      ...assembleFarmerChallanPages(
        group.map((order) => mapOrderToChallanPages(order, dispatch, dateStr))
      )
    );
  }
  const cancelled = String(dispatch?.transportStatus || "").toUpperCase() === "CANCELLED";
  if (!cancelled) return pages;
  return pages.map((page) => ({ ...page, cancelled: true }));
}

export function mapDispatchToRamInvoicePages(dispatch, today, options = {}) {
  const orders = Array.isArray(dispatch?.orderIds) ? dispatch.orderIds : [];
  const dateStr = today || formatDateMr(new Date());
  return orders.flatMap((order) => mapOrderToRamInvoicePages(order, dispatch, dateStr, options));
}

export { formatInrLocale };
