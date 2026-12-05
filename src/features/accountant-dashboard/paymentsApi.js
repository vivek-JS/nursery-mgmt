/**
 * Shared fetch helpers for accountant dashboard (order payment APIs).
 */
import moment from "moment"
import { API, NetworkManager } from "network/core"
import {
  normalizeAgriPayment,
  normalizeFarmerPayment,
  normalizeMoneyLedgerPendingAdjustment,
  mapFarmerPlantLedgerApiToPanel
} from "./normalize"
import {
  buildFarmerPlantOrderPaymentTransferPayload,
  buildFarmerOrderTransferRequestPayload,
  normalizeMongoObjectId,
  isOrderEligibleForPlantTransfer,
  ORDER_TRANSFER_SEARCH_STATUS_QUERY,
  ORDER_TRANSFER_TARGET_SEARCH_STATUS_QUERY
} from "./farmerPlantPaymentTransfer.utils"
import {
  fetchMoneyLedgerPendingAdjustments,
  acceptMoneyLedgerPendingAdjustment,
  rejectMoneyLedgerPendingAdjustment
} from "pages/private/inventory/components/money-ledger/moneyLedgerApi"

/** Mongo id string for ?farmer= — never pass a plain object (would become "[object Object]"). */
export function normalizeFarmerIdForLedger(farmerId) {
  if (farmerId == null || farmerId === "") return undefined
  if (typeof farmerId === "object") {
    const id = farmerId._id ?? farmerId.id
    return id != null && id !== "" ? String(id) : undefined
  }
  const s = String(farmerId).trim()
  if (!s || s === "[object Object]") return undefined
  return s
}

export async function fetchFarmerOrderPayments({
  debouncedSearchTerm,
  page,
  rowsPerPage,
  startDate,
  endDate,
  /** When true, omit paymentStatus filter to load all statuses */
  allStatuses,
  paymentStatus,
  /** advance | balance — comma-separated if multiple */
  paymentTiming,
  /** Shorthand: PENDING + advance */
  pendingAdvanceOnly
}) {
  const params = {
    search: debouncedSearchTerm,
    page,
    limit: rowsPerPage
  }
  if (!allStatuses && paymentStatus) {
    params.paymentStatus = paymentStatus
  }
  if (paymentTiming) {
    params.paymentTiming = paymentTiming
  }
  if (pendingAdvanceOnly) {
    params.pendingAdvanceOnly = "true"
  }
  if (startDate && endDate && !isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
    params.startDate = moment(startDate).format("DD-MM-YYYY")
    params.endDate = moment(endDate).format("DD-MM-YYYY")
  }
  const instance = NetworkManager(API.ORDER.GET_PAYMENTS)
  const response = await instance.request({}, params)
  const list = Array.isArray(response?.data?.data) ? response.data.data : []
  return {
    rows: list.map((r) => normalizeFarmerPayment(r)),
    pagination: response?.data?.pagination || null,
    summary: response?.data?.summary || null
  }
}

/** Dispatched / completed farmer-plant orders still owing ₹ after dispatch. */
export async function fetchOutstandingBalances({ search, page = 1, limit = 40, orderStatus = "" } = {}) {
  const params = { search: search || "", page, limit }
  if (orderStatus) params.orderStatus = orderStatus
  const response = await NetworkManager(API.ORDER.GET_OUTSTANDING_BALANCES).request({}, params)
  const data = response?.data?.data || {}
  return {
    rows: Array.isArray(data.rows) ? data.rows : [],
    summary: data.summary || { count: 0, dueSum: 0 },
    pagination: data.pagination || null
  }
}

export async function fetchAgriOrderPayments({
  debouncedSearchTerm,
  page,
  rowsPerPage,
  startDate,
  endDate,
  /** Pass empty string for all payment statuses (backend treats falsy as no filter) */
  paymentStatusFilter,
  isOld = "false",
}) {
  const params = {
    search: debouncedSearchTerm || "",
    page,
    limit: rowsPerPage,
    isOld,
  }
  if (paymentStatusFilter !== undefined) {
    params.paymentStatus = paymentStatusFilter
  }
  if (startDate && endDate && !isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
    params.startDate = moment(startDate).format("DD-MM-YYYY")
    params.endDate = moment(endDate).format("DD-MM-YYYY")
  }
  const instance = NetworkManager(API.INVENTORY.GET_AGRI_SALES_PENDING_PAYMENTS)
  const response = await instance.request({}, params)
  const responseData = response?.data?.data
  const paymentsData = responseData?.data || response?.data?.data || []
  const list = Array.isArray(paymentsData) ? paymentsData : []
  return {
    rows: list.map((r) => normalizeAgriPayment(r)),
    pagination: responseData?.pagination || null
  }
}

export async function fetchBulkPaymentsList({ bulkPage, rowsPerPage, bulkStatusFilter, startDate, endDate, debouncedSearchTerm }) {
  const params = { page: bulkPage, limit: rowsPerPage }
  if (bulkStatusFilter) params.paymentStatus = bulkStatusFilter
  if (startDate && endDate && !isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
    params.startDate = moment(startDate).format("YYYY-MM-DD")
    params.endDate = moment(endDate).format("YYYY-MM-DD")
  }
  if (debouncedSearchTerm) params.search = debouncedSearchTerm
  const instance = NetworkManager(API.ORDER.GET_BULK_PAYMENTS)
  const response = await instance.request({}, params)
  const data = response?.data?.data
  const rows = data?.data && Array.isArray(data.data) ? data.data : []
  const total = Number(data?.total ?? rows.length) || 0
  const page = Number(data?.page ?? bulkPage) || bulkPage
  const limit = Number(data?.limit ?? rowsPerPage) || rowsPerPage
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, limit)))
  return {
    rows,
    pagination: {
      total,
      page,
      limit,
      totalPages,
      totalAmountSum: Number(data?.totalAmountSum) || 0,
      pendingCount: Number(data?.pendingCount) || 0,
      collectedCount: Number(data?.collectedCount) || 0,
      rejectedCount: Number(data?.rejectedCount) || 0
    }
  }
}

/**
 * Party Money Ledger Payment/Discount pending accept (book follows org).
 * @param {{ selectedOrg: "ram-agri"|"ram-biotech", statusFilter?: string, debouncedSearchTerm?: string, page?: number, rowsPerPage?: number }} opts
 */
export async function fetchMoneyLedgerPartyPendingRows({
  selectedOrg,
  statusFilter,
  debouncedSearchTerm,
  page = 1,
  rowsPerPage = 50
}) {
  const book = selectedOrg === "ram-biotech" ? "BIOTECH" : "RAM_AGRI"
  let status = "PENDING"
  if (statusFilter === "COLLECTED") status = "APPROVED"
  else if (statusFilter === "REJECTED") status = "REJECTED"
  else if (statusFilter === "ALL" || !statusFilter) status = "PENDING"

  const data = await fetchMoneyLedgerPendingAdjustments({
    book,
    status,
    q: debouncedSearchTerm || "",
    page,
    limit: rowsPerPage
  })
  const list = Array.isArray(data?.data) ? data.data : []
  return {
    rows: list.map((r) => normalizeMoneyLedgerPendingAdjustment(r)),
    pagination: {
      total: Number(data?.total) || list.length,
      page: Number(data?.page) || page,
      limit: Number(data?.limit) || rowsPerPage,
      totalPages: Number(data?.totalPages) || 1,
      pendingCount: Number(data?.pendingCount) || 0
    }
  }
}

export async function acceptMoneyLedgerPartyPending(id) {
  return acceptMoneyLedgerPendingAdjustment(id)
}

export async function rejectMoneyLedgerPartyPending(id, reason = "") {
  return rejectMoneyLedgerPendingAdjustment(id, reason)
}

/**
 * Farmer plant nursery ledger (FINAL_NURSERY_BE GET /order/farmer-plant-ledger).
 * Pass farmerId (Mongo _id) and/or customerMobile (10 digits). At least one required.
 */
export async function fetchFarmerPlantLedger({
  farmerId,
  customerMobile,
  startDate,
  endDate
}) {
  /** No linesOnly query param — backend includes ledger lines by default (avoids whitelist issues on older API builds). */
  const params = {}
  const farmer = normalizeFarmerIdForLedger(farmerId)
  if (farmer) params.farmer = farmer
  if (customerMobile) {
    const m = String(customerMobile).replace(/\D/g, "")
    if (m.length >= 10) params.customerMobile = m.slice(-10)
    else if (m.length) params.customerMobile = m
  }
  if (startDate && endDate && !isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
    params.startDate = moment(startDate).format("YYYY-MM-DD")
    params.endDate = moment(endDate).format("YYYY-MM-DD")
  }
  const instance = NetworkManager(API.ORDER.GET_FARMER_PLANT_LEDGER)
  const response = await instance.request({}, params)
  const body = response?.data
  const payload = body?.data !== undefined ? body.data : body
  return mapFarmerPlantLedgerApiToPanel(payload)
}

/**
 * GET farmer plant order details (payments + ledger) by Mongo order _id.
 * @param {string} orderMongoId
 */
/**
 * GET peer order context for a transferred payment row.
 * @param {string} orderMongoId
 * @param {string} paymentMongoId
 */
export async function fetchOrderPaymentTransferContext(orderMongoId, paymentMongoId) {
  const orderId = normalizeMongoObjectId(orderMongoId, "Order id")
  const paymentId = normalizeMongoObjectId(paymentMongoId, "Payment id")
  const instance = NetworkManager(API.ORDER.GET_ORDER_PAYMENT_TRANSFER_CONTEXT)
  const res = await instance.request({}, { orderId, paymentId })
  if (!res?.success) {
    throw new Error(res?.error || res?.message || "Failed to load transfer context")
  }
  return res.data?.data ?? res.data
}

export async function fetchFarmerPlantOrderDetails(orderMongoId) {
  const id = normalizeMongoObjectId(orderMongoId, "Order id")
  const instance = NetworkManager(API.ORDER.GET_FARMER_PLANT_ORDER_DETAILS)
  const res = await instance.request({}, { pathParams: [id] })
  if (!res?.success) {
    throw new Error(res?.error || res?.message || "Failed to load order details")
  }
  return res.data?.data ?? res.data
}

/**
 * Move one COLLECTED payment from source order to target order (farmer plant; target may be another farmer).
 * @param {{ sourceOrderId: string, targetOrderId: string, paymentId: string, message?: string }} params
 */
/**
 * POST transfer request — creates PENDING payment on target; approve/reject from payments UI.
 * @param {{ fromOrderId: string, toOrderId: string, requestedAmount: number, note?: string }} params
 */
export async function createFarmerOrderTransferRequest({
  fromOrderId,
  toOrderId,
  requestedAmount,
  note
}) {
  const payload = buildFarmerOrderTransferRequestPayload({
    fromOrderId,
    toOrderId,
    requestedAmount,
    note
  })
  const instance = NetworkManager(API.ORDER.CREATE_FARMER_ORDER_TRANSFER_REQUEST)
  const res = await instance.request(payload)
  if (!res?.success) {
    throw new Error(res?.error || res?.message || "Transfer request failed")
  }
  return res.data?.data ?? res.data
}

export async function transferFarmerPlantOrderPayment({
  sourceOrderId,
  targetOrderId,
  paymentId,
  message,
  amount
}) {
  const payload = buildFarmerPlantOrderPaymentTransferPayload({
    sourceOrderId,
    targetOrderId,
    paymentId,
    message,
    amount
  })
  const instance = NetworkManager(API.ORDER.TRANSFER_FARMER_PLANT_ORDER_PAYMENT)
  const res = await instance.request(payload)
  if (!res?.success) {
    throw new Error(res?.error || res?.message || "Payment transfer failed")
  }
  return res.data?.data ?? res.data
}

export async function transferFarmerPlantAdvance({ fromMobile, toMobile, amount, reason, orderId, toFarmerId, fromFarmerId }) {
  const payload = {
    fromFarmerId: fromFarmerId ? String(fromFarmerId).trim() : undefined,
    fromMobile: fromMobile ? String(fromMobile).replace(/\D/g, "").slice(-10) : undefined,
    toFarmerId: toFarmerId ? String(toFarmerId).trim() : undefined,
    toMobile: toMobile ? String(toMobile).replace(/\D/g, "").slice(-10) : undefined,
    amount: Number(amount),
    reason: reason != null && String(reason).trim() ? String(reason).trim() : undefined,
    orderId: orderId ? String(orderId).trim() : undefined
  }
  const instance = NetworkManager(API.ORDER.TRANSFER_FARMER_PLANT_ADVANCE)
  const res = await instance.request(payload)
  return res?.data
}

export async function searchFarmersForLedgerTransfer({ q, limit = 20 }) {
  const params = {}
  if (q != null && String(q).trim()) params.q = String(q).trim()
  params.limit = Math.min(Math.max(Number(limit) || 20, 1), 50)
  const instance = NetworkManager(API.ORDER.SEARCH_FARMERS_FOR_LEDGER_TRANSFER)
  const res = await instance.request({}, params)
  const payload = res?.data?.data
  return Array.isArray(payload?.items) ? payload.items : []
}

/** `role: "target"` also finds DISPATCHED orders (they can receive a payment, not send one). */
export async function searchFarmerPlantOrdersForTransfer({ q, limit = 20, role = "source" }) {
  const params = {
    q: q != null ? String(q).trim() : "",
    page: 1,
    limit: Math.min(Math.max(Number(limit) || 20, 1), 50),
    status:
      role === "target" ? ORDER_TRANSFER_TARGET_SEARCH_STATUS_QUERY : ORDER_TRANSFER_SEARCH_STATUS_QUERY
  }
  const instance = NetworkManager(API.ORDER.GET_ORDERS)
  const res = await instance.request({}, params)
  const envelope = res?.data?.data
  const rows = Array.isArray(envelope?.data) ? envelope.data : Array.isArray(envelope) ? envelope : []

  return rows
    .filter(
      (o) =>
        !o?.dealerOrder &&
        o?._id &&
        o?.orderId != null &&
        o?.farmer?.mobileNumber &&
        isOrderEligibleForPlantTransfer(o, role)
    )
    .map((o) => ({
      _id: o._id,
      orderId: o.orderId,
      createdAt: o.createdAt,
      farmer: {
        _id: o?.farmer?._id || null,
        name: o?.farmer?.name || "",
        mobileNumber: o?.farmer?.mobileNumber || null,
        village: o?.farmer?.village || "",
        taluka: o?.farmer?.taluka || "",
        district: o?.farmer?.district || ""
      }
    }))
}

export async function createFarmerPlantLedgerManualEntry({
  farmerId,
  mobileNumber,
  entryType,
  amount,
  modeOfPayment,
  remark,
  bankName,
  transactionId,
  chequeNumber,
  entryDate
}) {
  const payload = {
    farmerId: farmerId || undefined,
    mobileNumber: mobileNumber ? String(mobileNumber).replace(/\D/g, "").slice(-10) : undefined,
    entryType,
    amount: Number(amount),
    modeOfPayment,
    remark: remark != null ? String(remark).trim() : "",
    bankName: bankName ? String(bankName).trim() : undefined,
    transactionId: transactionId ? String(transactionId).trim() : undefined,
    chequeNumber: chequeNumber ? String(chequeNumber).trim() : undefined,
    entryDate: entryDate || undefined
  }
  const instance = NetworkManager(API.ORDER.CREATE_FARMER_PLANT_LEDGER_MANUAL_ENTRY)
  const res = await instance.request(payload)
  return res?.data
}

export async function searchRamAgriCustomersForLedgerTransfer({ q, limit = 20 }) {
  const params = {}
  if (q != null && String(q).trim()) params.q = String(q).trim()
  params.limit = Math.min(Math.max(Number(limit) || 20, 1), 50)
  const instance = NetworkManager(API.INVENTORY.SEARCH_RAM_AGRI_CUSTOMERS_FOR_LEDGER)
  const res = await instance.request({}, params)
  const payload = res?.data?.data
  return Array.isArray(payload?.items) ? payload.items : []
}

export async function transferRamAgriCustomerAdvance({ fromMobile, toMobile, amount, reason }) {
  const payload = {
    fromMobile: fromMobile ? String(fromMobile).replace(/\D/g, "").slice(-10) : undefined,
    toMobile: toMobile ? String(toMobile).replace(/\D/g, "").slice(-10) : undefined,
    amount: Number(amount),
    reason: reason != null && String(reason).trim() ? String(reason).trim() : undefined
  }
  const instance = NetworkManager(API.INVENTORY.TRANSFER_RAM_AGRI_CUSTOMER_ADVANCE)
  const res = await instance.request(payload)
  return res?.data
}

export async function createRamAgriLedgerManualEntry({
  mobileNumber,
  entryType,
  amount,
  modeOfPayment,
  remark,
  bankName,
  transactionId,
  chequeNumber,
  entryDate
}) {
  const payload = {
    customerMobile: mobileNumber ? String(mobileNumber).replace(/\D/g, "").slice(-10) : undefined,
    entryType,
    amount: Number(amount),
    modeOfPayment,
    remark: remark != null ? String(remark).trim() : "",
    bankName: bankName ? String(bankName).trim() : undefined,
    transactionId: transactionId ? String(transactionId).trim() : undefined,
    chequeNumber: chequeNumber ? String(chequeNumber).trim() : undefined,
    entryDate: entryDate || undefined
  }
  const instance = NetworkManager(API.INVENTORY.CREATE_RAM_AGRI_CUSTOMER_LEDGER_MANUAL_ENTRY)
  const res = await instance.request(payload)
  return res?.data
}

export async function fetchFarmerPlantLedgerParties({ search = "", page = 1, limit = 25 }) {
  const instance = NetworkManager(API.ORDER.GET_FARMER_PLANT_LEDGER_PARTIES)
  const res = await instance.request({}, { search, page, limit })
  const body = res?.data?.data !== undefined ? res.data.data : res?.data
  return {
    items: Array.isArray(body?.items) ? body.items : [],
    pagination: body?.pagination || { page, limit, total: 0, pages: 1 }
  }
}

export async function fetchRamAgriLedgerParties({ search = "", page = 1, limit = 25 }) {
  const instance = NetworkManager(API.INVENTORY.GET_RAM_AGRI_LEDGER_PARTIES)
  const res = await instance.request({}, { search, page, limit })
  const body = res?.data?.data !== undefined ? res.data.data : res?.data
  return {
    items: Array.isArray(body?.items) ? body.items : [],
    pagination: body?.pagination || { page, limit, total: 0, pages: 1 }
  }
}
