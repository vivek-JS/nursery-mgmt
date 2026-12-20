import { NetworkManager, API } from "network/core";
import { Toast } from "helpers/toasts/toastHelper";
import {
  parseGeneratePdfsResponse,
  openDispatchPdfUrl,
  preparePdfTab,
  closePdfTab,
} from "utils/dispatchPdfHelpers";
import { canShowInvoice } from "./dispatchVehiclesUtils";
import { buildInvoiceNumberOverrides } from "./invoiceNumberUtils";
import { applyLiveOrderPricing } from "./orderPricingOverlay";

const MOCK_PDF_HOST = /mock-reports\.example\.com/i;
const PDF_GEN_CONCURRENCY = 3;

function orderHasDcNumber(order) {
  return Boolean(
    String(
      order?.officialDeliveryChallanNumber ??
        order?.details?.officialDeliveryChallanNumber ??
        order?.deliveryChallanInvoiceNumber ??
        order?.details?.deliveryChallanInvoiceNumber ??
        ""
    ).trim()
  );
}

function getOrderDcPdfUrl(order) {
  return String(order?.deliveryChallanPdfUrl || order?.details?.deliveryChallanPdfUrl || "").trim();
}

async function fetchOrdersForDispatch(dispatch) {
  let list = Array.isArray(dispatch?.orderIds) ? dispatch.orderIds : [];
  const orderIds = list.map((o) => o?._id).filter(Boolean);
  if (!orderIds.length) return list;
  try {
    const instance = NetworkManager(API.ORDER.GET_ORDERS);
    const response = await instance.request({}, { orderIds: orderIds.join(","), limit: 1000 });
    const raw = response?.data;
    let fetched = null;
    if (raw?.data?.data && Array.isArray(raw.data.data)) fetched = raw.data.data;
    else if (raw?.data && Array.isArray(raw.data)) fetched = raw.data;
    else if (Array.isArray(raw)) fetched = raw;
    if (fetched?.length) return fetched;
  } catch {
    /* keep existing */
  }
  return list;
}

/** Reload rate and quantity so a challan does not keep the values from when the list was opened. */
export async function withFreshOrderPricing(dispatch) {
  const orders = Array.isArray(dispatch?.orderIds) ? dispatch.orderIds : [];
  if (!orders.length) return dispatch;
  const fresh = await fetchOrdersForDispatch(dispatch);
  if (!fresh?.length || fresh === orders) return dispatch;
  const byId = new Map(fresh.map((order) => [String(order?._id ?? order?.id ?? ""), order]));
  return {
    ...dispatch,
    orderIds: orders.map((order) => {
      const id = String(order?._id ?? order?.id ?? "");
      return applyLiveOrderPricing(order, id ? byId.get(id) : null);
    }),
  };
}

function mergeOrderDcNumbers(orders, orderDcNumbers = []) {
  if (!Array.isArray(orders) || !Array.isArray(orderDcNumbers) || !orderDcNumbers.length) {
    return orders;
  }
  const byId = new Map(orderDcNumbers.map((o) => [String(o?._id ?? ""), o]));
  return orders.map((item) => {
    const fresh = byId.get(String(item?._id ?? ""));
    if (!fresh) return item;
    const official = String(fresh.officialDeliveryChallanNumber || "").trim();
    const manual = String(fresh.deliveryChallanInvoiceNumber || "").trim();
    const officialNb = String(fresh.officialNonBillableDeliveryChallanNumber || "").trim();
    return {
      ...item,
      ...(official ? { officialDeliveryChallanNumber: official } : {}),
      ...(officialNb ? { officialNonBillableDeliveryChallanNumber: officialNb } : {}),
      ...(manual ? { deliveryChallanInvoiceNumber: manual } : {}),
      details: {
        ...(item.details || {}),
        ...(official ? { officialDeliveryChallanNumber: official } : {}),
        ...(officialNb ? { officialNonBillableDeliveryChallanNumber: officialNb } : {}),
        ...(manual ? { deliveryChallanInvoiceNumber: manual } : {}),
      },
    };
  });
}

export async function ensureDispatchDcNumbers(dispatch) {
  const dispatchId = String(dispatch?._id || "").trim();
  if (!dispatchId) return dispatch;
  try {
    const inst = NetworkManager(API.DISPATCHED.ENSURE_DC_NUMBERS);
    const res = await inst.request({}, [dispatchId]);
    const payload = res?.data?.data ?? res?.data;
    const orderDcNumbers = Array.isArray(payload?.orderDcNumbers) ? payload.orderDcNumbers : [];
    const orderIds = mergeOrderDcNumbers(dispatch.orderIds || [], orderDcNumbers);
    return { ...dispatch, orderIds };
  } catch {
    return dispatch;
  }
}

/** Run async work over items with a fixed concurrency pool. */
async function mapPool(items, concurrency, fn) {
  if (!items.length) return [];
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Generate missing per-order DC PDFs in the background (does not block preview).
 * HTML DC preview does not need these URLs — they are for "Open DC" / WhatsApp later.
 */
export function scheduleMissingOrderDcPdfs(orders, { onDone } = {}) {
  const missing = (orders || []).filter((o) => orderHasDcNumber(o) && !getOrderDcPdfUrl(o));
  if (!missing.length) {
    void onDone?.();
    return;
  }

  void (async () => {
    let generated = 0;
    let failed = 0;
    await mapPool(missing, PDF_GEN_CONCURRENCY, async (order) => {
      const orderId = String(order?._id || "");
      if (!orderId) return;
      try {
        const inst = NetworkManager(API.ORDER.GENERATE_DELIVERY_CHALLAN_PDF);
        const res = await inst.request({}, [orderId]);
        const data = res?.data?.data || res?.data;
        if (String(data?.deliveryChallanPdfUrl || "").trim()) generated += 1;
      } catch {
        failed += 1;
      }
    });
    if (generated > 0) {
      Toast.success(
        failed > 0
          ? `Saved DC PDF for ${generated} order(s); ${failed} failed`
          : `Saved DC PDF for ${generated} order(s)`
      );
    } else if (failed > 0) {
      console.warn(`[DC] background PDF gen failed for ${failed} order(s)`);
    }
    await onDone?.();
  })();
}

export async function saveOrderPrintAdvanceOnDc(orderId, printAdvanceOnDc) {
  const id = String(orderId || "").trim();
  if (!id) throw new Error("Order id is required");
  const inst = NetworkManager(API.ORDER.UPDATE_ORDER);
  const res = await inst.request({ id, printAdvanceOnDc: Boolean(printAdvanceOnDc) });
  if (res?.data?.status !== "Success") {
    throw new Error(res?.data?.message || res?.error || "Could not save print advance");
  }
  const rejected = Array.isArray(res?.data?.rejectedFields) ? res.data.rejectedFields : [];
  const blocked = rejected.find((row) => row?.field === "printAdvanceOnDc");
  if (blocked) {
    throw new Error(blocked.detail || blocked.reason || "Print advance was not saved");
  }
  return Boolean(printAdvanceOnDc);
}

/**
 * Dispatched Vehicles → Delivery Challan only:
 * issue R numbers → open preview → save per-order PDFs in background.
 */
export async function runDeliveryChallanFlow(
  dispatch,
  { onOpenDcPreview, agriLoadBlocked, onRefresh } = {}
) {
  if (agriLoadBlocked) {
    Toast.error("Agri Input pending load — delivery challan is blocked until loaded");
    return;
  }

  try {
    const dispatchWithDc = await ensureDispatchDcNumbers(await withFreshOrderPricing(dispatch));
    const list = Array.isArray(dispatchWithDc.orderIds)
      ? dispatchWithDc.orderIds
      : dispatch.orderIds || [];

    // Preview is HTML — do not wait on Puppeteer/S3 per-order PDFs.
    await onOpenDcPreview?.({
      ...dispatchWithDc,
      orderIds: list,
    });

    scheduleMissingOrderDcPdfs(list, { onDone: onRefresh });
  } catch (error) {
    Toast.error(
      error?.response?.data?.message || error?.message || "Failed to prepare delivery challan"
    );
    await onOpenDcPreview?.({
      ...dispatch,
      orderIds: dispatch.orderIds || [],
    });
  }
}

/**
 * Invoice PDF flow.
 * - First generate: allocate invoice sequences server-side.
 * - Duplicate (force): prompt editable prefilled invoice numbers, then regenerate PDF.
 */
export async function runInvoiceFlow(
  dispatch,
  {
    force = false,
    promptInvoiceAadhar,
    promptDuplicateInvoice,
    onPatchPdfFields,
    onOpenInvoicePreview,
    onRefresh,
  } = {}
) {
  if (!canShowInvoice(dispatch)) {
    Toast.error("Complete the order form first to generate the invoice");
    return;
  }

  const existing = String(dispatch?.completeInvoicePdfUrl || "").trim();
  if (existing && !force) {
    if (MOCK_PDF_HOST.test(existing)) {
      Toast.error(
        "Invoice PDF is a mock URL (S3/Spaces not configured). Opening browser preview."
      );
      const { confirmed, aadharByOrderId } = await promptInvoiceAadhar(dispatch);
      if (!confirmed) return;
      await onOpenInvoicePreview?.(dispatch, aadharByOrderId);
      return;
    }
    const ok = openDispatchPdfUrl(existing);
    if (!ok) Toast.error("Could not open invoice PDF");
    return;
  }

  let invoiceNumberOverrides = undefined;
  if (force) {
    let merged = dispatch;
    try {
      const list = await fetchOrdersForDispatch(dispatch);
      if (list?.length) merged = { ...dispatch, orderIds: list };
    } catch {
      /* keep */
    }
    if (typeof promptDuplicateInvoice === "function") {
      const { confirmed, rows } = await promptDuplicateInvoice(merged);
      if (!confirmed) return;
      invoiceNumberOverrides = buildInvoiceNumberOverrides(rows);
    } else {
      const ok = window.confirm(
        "Duplicate invoice PDF? Numbers stay the same unless you edit them later. Previous PDF will be kept in history."
      );
      if (!ok) return;
    }
  }

  const { confirmed, aadharByOrderId } = await promptInvoiceAadhar(dispatch);
  if (!confirmed) return;

  const preparedTab = preparePdfTab();
  try {
    const inst = NetworkManager(API.DISPATCHED.GENERATE_PDFS);
    const body = {
      types: ["complete_invoice"],
      invoiceAadhars: aadharByOrderId || {},
      force: Boolean(force),
    };
    if (invoiceNumberOverrides && Object.keys(invoiceNumberOverrides).length) {
      body.invoiceNumberOverrides = invoiceNumberOverrides;
    }
    const res = await inst.request(body, [String(dispatch._id)]);
    const data = parseGeneratePdfsResponse(res);
    const url = String(data?.completeInvoicePdfUrl || "").trim();
    if (data && typeof data === "object") {
      onPatchPdfFields?.(String(dispatch._id), {
        completeInvoicePdfUrl: data.completeInvoicePdfUrl || "",
        completeInvoicePdfGeneratedAt: data.completeInvoicePdfGeneratedAt ?? null,
        completeInvoicePdfHistory: data.completeInvoicePdfHistory,
      });
    }
    if (url && MOCK_PDF_HOST.test(url)) {
      closePdfTab(preparedTab);
      Toast.error(
        "Invoice saved with a mock URL (S3/Spaces not configured). Opening browser preview."
      );
      await onOpenInvoicePreview?.(dispatch, aadharByOrderId);
    } else if (url && openDispatchPdfUrl(url, preparedTab)) {
      Toast.success(force ? "Invoice PDF duplicated" : "Invoice PDF opened");
    } else {
      closePdfTab(preparedTab);
      Toast.success(force ? "Invoice PDF duplicated" : "Invoice PDF generated");
    }
    void onRefresh?.();
  } catch (error) {
    closePdfTab(preparedTab);
    Toast.error(
      error?.response?.data?.message || error?.message || "Failed to generate invoice PDF"
    );
  }
}
