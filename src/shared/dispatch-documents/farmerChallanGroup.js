import { getFarmerFromOrder, lowestDcLabel } from "./challanUtils.js";

export function farmerGroupKey(order) {
  const farmer = getFarmerFromOrder(order);
  const id = farmer?._id || order?.farmerId || order?.details?.farmerId;
  if (id) return `id:${String(id)}`;
  const name = String(farmer?.name || "").trim().toLowerCase();
  const mobile = String(farmer?.mobileNumber || farmer?.mobile || "").trim();
  return `nm:${name}|${mobile}`;
}

function orderNumberFromPage(page) {
  return String(page?.orderRef || "").replace(/^Order\s*#?\s*/i, "").trim();
}

function singleDcLabel(label) {
  return lowestDcLabel(label);
}

function varietyName(raw) {
  return String(raw || "")
    .replace(/\s+Plants$/i, "")
    .trim();
}

function plantLabelForLine(page, line) {
  const lineName = varietyName(line?.label);
  const pageName = varietyName(page?.plantName);
  const single = !Array.isArray(page?.plantLines) || page.plantLines.length <= 1;
  if (
    single &&
    pageName &&
    lineName &&
    pageName.toLowerCase() !== lineName.toLowerCase() &&
    pageName.toLowerCase().startsWith(lineName.toLowerCase())
  ) {
    return pageName;
  }
  return String(line?.label || "").trim() || pageName || "Plant";
}

function lineShowsRate(_page, line) {
  return (Number(line?.rate) || 0) > 0;
}

function linesFromPage(page) {
  const number = orderNumberFromPage(page);
  const prefix = number ? `#${number} ` : "";
  if (Array.isArray(page.plantLines) && page.plantLines.length) {
    return page.plantLines.map((line) => {
      const qty = Number(line.qty) || 0;
      const rate = Number(line.rate) || 0;
      const priced = lineShowsRate(page, line);
      return {
        label: `${prefix}${plantLabelForLine(page, line)}`.trim(),
        qty,
        rate: priced ? rate : null,
        amount: priced ? Number(line.amount) || qty * rate : null,
        billable: priced,
      };
    });
  }
  const pageRate = page.rate !== "—" ? Number(page.rate) || 0 : 0;
  const priced = lineShowsRate(page, { rate: pageRate, billable: true });
  return [
    {
      label: `${prefix}${page.plantName || "Plant"}`.trim(),
      qty: Number(page.dispatchQty) || 0,
      rate: priced ? pageRate : null,
      amount: priced ? Number(page.plantAmount) || 0 : null,
      billable: priced,
    },
  ];
}

function mergeOrderPages(pages) {
  const first = pages[0];
  const money = pages.find((page) => page.billableMode !== "nonBillable") || null;
  return {
    orderRef: first.orderRef || "",
    invoiceLabel: singleDcLabel((money || first).invoiceLabel),
    billable: Boolean(money),
    plantLines: pages.flatMap(linesFromPage),
    freePlants: pages.reduce((sum, page) => sum + (Number(page.freePlants) || 0), 0),
    dispatchQty: pages.reduce((sum, page) => sum + (Number(page.dispatchQty) || 0), 0),
    plantAmount: pages.reduce((sum, page) => sum + (Number(page.plantAmount) || 0), 0),
    freightCharges: pages.reduce((sum, page) => sum + (Number(page.freightCharges) || 0), 0),
    dispatchTotal: pages.reduce((sum, page) => sum + (Number(page.dispatchTotal) || 0), 0),
    paymentEntries: (money || first)?.paymentEntries || [],
    totalPaid: Number((money || first)?.totalPaid) || 0,
    remaining: money ? Number(money.remaining) || 0 : 0,
    orderCrates: pages.flatMap((page) =>
      (page.orderCrates || []).map((crate) => ({
        ...crate,
        orderRef: page.orderRef || "",
      }))
    ),
    bookedForName: first.bookedForName || "",
    plantName: first.plantName || "",
    note: pages.map((page) => String(page?.note || "").trim()).find(Boolean) || "",
  };
}

/** One printed challan for every order this farmer has on the vehicle. */
export function combineFarmerChallanPages(pagesByOrder) {
  const orders = pagesByOrder.filter((pages) => pages?.length).map(mergeOrderPages);
  const head = pagesByOrder.find((pages) => pages?.length)?.[0] || {};
  const labels = [...new Set(orders.map((order) => order.invoiceLabel).filter((label) => label && label !== "—"))];
  const invoiceLabel = lowestDcLabel(labels);
  const refs = orders.map((order) => order.orderRef).filter(Boolean);
  const booked = [...new Set(orders.map((order) => order.bookedForName).filter(Boolean))];
  const plantNames = [...new Set(orders.map((order) => order.plantName).filter(Boolean))];
  const dispatchTotal = orders.reduce((sum, order) => sum + (Number(order.dispatchTotal) || 0), 0);
  const totalPaid = orders.reduce((sum, order) => sum + order.totalPaid, 0);
  return {
    today: head.today,
    driverName: head.driverName || "—",
    vehicleName: head.vehicleName || "—",
    invoiceLabel,
    orderRef: refs.join(", "),
    optionalManualDc: "",
    farmerName: head.farmerName || "N/A",
    bookedForName: booked.length === 1 ? booked[0] : "",
    farmerMobile: head.farmerMobile || "N/A",
    village: head.village || "N/A",
    taluka: head.taluka || "",
    plantName: plantNames.join(", ") || "—",
    plantLines: null,
    dispatchQty: orders.reduce((sum, order) => sum + order.dispatchQty, 0),
    rate: "—",
    plantAmount: orders.reduce((sum, order) => sum + order.plantAmount, 0),
    freightCharges: orders.reduce((sum, order) => sum + order.freightCharges, 0),
    dispatchTotal,
    paymentEntries: [],
    totalPaid,
    remaining: Math.max(0, dispatchTotal - totalPaid),
    excessPaid: Math.max(0, totalPaid - dispatchTotal),
    orderCrates: orders.flatMap((order) => order.orderCrates),
    freePlants: 0,
    billableMode: "billable",
    orders: orders.map((order) => ({ ...order, invoiceLabel })),
  };
}

export const FARMER_HOLD_NOTE = "शेतकऱ्याला देणे नाही";

function oneChallan(groups) {
  if (!groups.length) return null;
  if (groups.length === 1 && groups[0].length === 1) return groups[0][0];
  return combineFarmerChallanPages(groups);
}

/** Regular plants share one challan. Papaya Pandurang is a second normal challan. */
export function assembleFarmerChallanPages(perOrder) {
  const groups = perOrder.filter((pages) => pages?.length);
  const regular = groups
    .map((pages) => pages.filter((page) => !page.holdFromDriver))
    .filter((pages) => pages.length);
  const pandurang = groups
    .map((pages) => pages.filter((page) => page.holdFromDriver))
    .filter((pages) => pages.length);
  const out = [];
  const main = oneChallan(regular);
  if (main) out.push(main);
  const hold = oneChallan(pandurang);
  if (hold) out.push({ ...hold, farmerNotice: FARMER_HOLD_NOTE, holdFromDriver: true });
  return out;
}
