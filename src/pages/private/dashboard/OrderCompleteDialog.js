import React, { useState, useEffect, useRef, useCallback } from "react"
import { ChevronDown, ChevronRight, Plus, Check, Trash2, Pencil, Zap, Repeat, Undo2 } from "lucide-react"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { useHasPaymentAccess, useUserData } from "utils/roleUtils"
import CompactPaymentForm from "components/payments/CompactPaymentForm"
import { defaultPaymentDraft, draftToApiPayload, paymentNeedsReceipt, paymentTxnOrUtrTrimmed } from "components/payments/paymentFormDefaults"
import PaymentTransferDialog from "components/Modals/PaymentTransferDialog"
import { transferableFarmerPlantPayments } from "features/accountant-dashboard/farmerPlantPaymentTransfer.utils"
import ReplaceOrderDialog from "./ReplaceOrderDialog"
import QuickOrderDialog from "../Dispatch/components/QuickOrderDialog"
import EditOrderModal from "../Dispatch/components/EditOrderModal"
import RefusedReassignDialog from "../Dispatch/components/RefusedReassign/RefusedReassignDialog"
import {
  extractUpiFromReceiptImageUrl,
  mergeUpiOcrIntoPaymentState,
  buildRemarkWithReceiptPayee
} from "utils/upiReceiptOcr"
import { normalizeOrderFor } from "utils/orderCustomerDisplay"
import CompleteInvoicePDF from "./CompleteInvoicePDF"
import { buildCompletePreviewDispatch } from "./orderCompletePreview"
import LinkShedStockDialog from "./LinkShedStockDialog"
import OrderCompleteFreightReadout from "./OrderCompleteFreightReadout"
import ReturnToShedBlock, {
  appShedReturnedForOrder,
  returnToShedPayload,
} from "./ReturnToShedBlock"
import {
  isBananaPlantOrder,
  normalizeDispatchOrderPlantFields,
  orderPlantDisplayLabel,
  orderPlantIds,
  orderPlantSubtypeNames,
} from "utils/orderPlantResolve"
import {
  batchPickGroupLabel,
  batchPickGroupsFromLines,
  matchTypedBatchToStock,
  parseLagwadBatchLine,
  pickStockLineForGroupAndShed,
  resolveBatchGroupKey,
  shedPickLabel,
  shedsForBatchPickGroup,
  MANUAL_BATCH_PICK_KEY,
} from "utils/lagwadBatchPickUtils"
import {
  isSowingVehicleLoadLine,
  orderCompleteShowLagwadPick,
  orderCompleteUseSowSelect,
  orderUsesLagwadStock,
  orderUsesSowingStock,
  sowPickFromLoadedLines,
} from "./orderCompleteStockMode"

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100

const emptyFreightDraft = () => ({
  totalAmount: "0",
  farmerSharePercent: "100",
  farmerShareAmount: "0",
  companyShareAmount: "0",
  paidBy: "FARMER",
  transporterName: "",
  vehicleNumber: "",
  remark: "",
})

const freightDraftFromOrder = (order) => {
  const existing = order?.details?.freight ?? order?.freight
  if (existing && typeof existing === "object" && (existing.totalAmount != null || existing.farmerShareAmount != null)) {
    const farmer = existing.farmerShareAmount ?? existing.freightCharges ?? 0
    const total = existing.totalAmount ?? farmer
    return {
      totalAmount: String(total ?? "0"),
      farmerSharePercent: String(existing.farmerSharePercent ?? 100),
      farmerShareAmount: String(farmer ?? "0"),
      companyShareAmount: String(existing.companyShareAmount ?? 0),
      paidBy: existing.paidBy || "FARMER",
      transporterName: existing.transporterName || "",
      vehicleNumber: existing.vehicleNumber || "",
      remark: existing.remark || "",
    }
  }
  const fc = order?.details?.freightCharges ?? order?.freightCharges
  const amt = fc != null && fc !== "" ? String(fc) : "0"
  return {
    ...emptyFreightDraft(),
    totalAmount: amt,
    farmerShareAmount: amt,
  }
}

const existingDiscountTotal = (order) => {
  const payments = Array.isArray(order?.details?.payment)
    ? order.details.payment
    : Array.isArray(order?.payment)
      ? order.payment
      : []
  return payments.reduce((sum, p) => {
    if (p?.isDiscount === true || p?.modeOfPayment === "Discount") {
      return sum + (Number(p.paidAmount) || 0)
    }
    return sum
  }, 0)
}

/** Human-readable order # from list row, API doc, or short id fallback. */
const displayOrderNumber = (order) => {
  const n =
    order?.order ??
    order?.details?.orderid ??
    order?.details?.orderId ??
    order?.orderId
  if (n != null && String(n).trim() !== "") return String(n).trim().replace(/^#/, "")
  if (order?._id) return String(order._id).slice(-8)
  return "—"
}

const displayFarmerName = (order) =>
  order?.farmerName ||
  order?.details?.farmer?.name ||
  order?.farmer?.name ||
  "—"

/** Beneficiary name, only when the order was booked for someone other than the account holder. */
const displayBookedForName = (order) => {
  const orderFor = normalizeOrderFor(order?.orderFor ?? order?.details?.orderFor)
  const name = String(orderFor?.name ?? "").trim()
  if (!name) return ""
  return name === displayFarmerName(order) ? "" : name
}

const displayPlantLabel = (order) => orderPlantDisplayLabel(normalizeDispatchOrderPlantFields(order))

const displayContact = (order) =>
  order?.contact ||
  order?.details?.farmer?.mobileNumber ||
  order?.farmer?.mobileNumber ||
  ""

const displayVillage = (order) =>
  order?.details?.farmer?.village || order?.farmer?.village || ""

const rowKey = (order) => String(order._id ?? order.id ?? order.details?.orderid ?? "")

const apiOrderId = (order) => order._id ?? order.id

/** Return rows for the vehicle list (shed app + WhatsApp returns both land in shedReturns). */
const formatReturnWhen = (value) => {
  if (!value) return "—"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
}
const returnSourceLabel = (r) => (/^whatsapp/i.test(String(r?.reason || "")) ? "WhatsApp" : "Shed app")

const orderForEditModal = (order) => {
  const oid = apiOrderId(order)
  return {
    _id: oid,
    id: oid,
    rate: order.rate ?? order.details?.rate,
    numberOfPlants: order.details?.numberOfPlants ?? order.numberOfPlants,
    quantity: order.details?.numberOfPlants ?? order.numberOfPlants,
    deliveryDate: order.details?.deliveryDate ?? order.deliveryDate,
    farmReadyDate: order.details?.farmReadyDate ?? order.farmReadyDate,
    bookingSlot: order.details?.bookingSlot ?? order.bookingSlot,
    orderStatus: order.details?.orderStatus ?? order.orderStatus,
    plantType: order.plantType ?? order.details?.plantType ?? order.details?.plant,
    plantSubtype: order.plantSubtype ?? order.details?.plantSubtype,
    plantId: order.plantType?.id ?? order.plantType?._id ?? order.details?.plantID,
    subtypeId: order.plantSubtype?.id ?? order.plantSubtype?._id ?? order.details?.plantSubtypeID,
  }
}

const isPlantFarmerOrderForPaymentTransfer = (order) =>
  order &&
  !(order.details?.dealerOrder || order.dealerOrder) &&
  !order.isAgriSalesOrder &&
  !order.details?.isRamAgriProduct

const getExistingReturnedPlants = (order) =>
  Math.max(
    0,
    Number(order.details?.returnedPlants ?? order.returnedPlants ?? 0) || 0
  )

const getExistingDamagedPlants = (order) =>
  Math.max(
    0,
    Number(order.details?.damagedPlants ?? order.damagedPlants ?? 0) || 0
  )

const getOrderPayments = (order) => {
  const raw = order.details?.payment || order.payment || []
  return Array.isArray(raw) ? raw : []
}

const sumCollectedPayments = (payments) =>
  round2(
    (payments || []).reduce(
      (s, p) => (p?.paymentStatus === "COLLECTED" ? s + (Number(p.paidAmount) || 0) : s),
      0
    )
  )

/** Pure: avoids useCallback in the component and keeps render/submit logic identical. */
function computePlantQuantities(order, additionalPlantInputs) {
  const k = rowKey(order)
  const basePlants =
    Number(order.details?.numberOfPlants ?? order.numberOfPlants ?? order.quantity ?? 0)
  const additionalFromData =
    Number(order.details?.additionalPlants ?? order.additionalPlants ?? 0) || 0
  const hasStateValue =
    k && Object.prototype.hasOwnProperty.call(additionalPlantInputs || {}, k)
  const stateValue = hasStateValue ? additionalPlantInputs[k] : undefined
  let additionalValue = additionalFromData
  if (hasStateValue) {
    if (stateValue === "" || stateValue === null || stateValue === undefined) {
      additionalValue = 0
    } else {
      const parsed = Number(stateValue)
      additionalValue = Number.isNaN(parsed) ? 0 : parsed
    }
  }
  const totalPlants = basePlants + additionalValue
  return { basePlants, additionalPlants: additionalValue, totalPlants }
}

function defaultNurserySiteCode(sites) {
  if (!sites?.length) return "RB"
  const rb = sites.find((s) => String(s.code).toUpperCase() === "RB")
  return rb?.code
    ? String(rb.code).toUpperCase()
    : String(sites[0]?.code || "RB").toUpperCase()
}

/** Undispatched qty at nursery; 0 is valid — never use `||` (would treat 0 as missing). */
function getUndispatchedAtNursery(order) {
  const rawRem = order?.details?.remainingPlants ?? order?.remainingPlants
  if (rawRem != null && !Number.isNaN(Number(rawRem))) {
    return Math.max(0, Number(rawRem))
  }
  const status = String(order?.details?.orderStatus ?? order?.orderStatus ?? "").toUpperCase()
  if (status === "DISPATCHED" || status === "COMPLETED") return 0
  const base = Number(order?.details?.numberOfPlants ?? order?.numberOfPlants ?? 0) || 0
  const add = Number(order?.details?.additionalPlants ?? order?.additionalPlants ?? 0) || 0
  return Math.max(0, base + add)
}

/** Normalize GET /dispatched/:id — axios + generateResponse shapes. */
function parseDispatchFromGetByIdResponse(res) {
  const top = res?.data
  if (!top || typeof top !== "object") return null
  const inner = top.data
  if (inner && typeof inner === "object" && !Array.isArray(inner) && inner._id) return inner
  if (top._id && typeof top === "object" && !Array.isArray(top)) return top
  const nested = inner && typeof inner === "object" && inner.data
  if (nested?._id) return nested
  return null
}

/** Prefer a single batch for the dropdown (first loaded / highest plants). */
function primaryBatchFromShedLoaded(shedLoadedBatches) {
  const rows = [...(shedLoadedBatches || [])].sort(
    (a, b) => (Number(b?.plants) || 0) - (Number(a?.plants) || 0)
  )
  for (const b of rows) {
    const n = String(b?.batchNumber ?? "").trim()
    if (n) return n
  }
  return ""
}

function primaryShedFromShedLoaded(shedLoadedBatches, batchNumber) {
  const bn = String(batchNumber ?? "").trim()
  if (!bn) return ""
  const match = (shedLoadedBatches || []).find(
    (b) => String(b?.batchNumber ?? "").trim() === bn
  )
  return String(match?.pollyhouse ?? "").trim()
}

function orderDispatchRowId(row) {
  return String(row?.orderId?._id ?? row?.orderId ?? "").trim()
}

function mongoId(value) {
  if (value == null) return ""
  if (typeof value === "object") return String(value._id || value.id || "")
  return String(value)
}

function pickupDetailsAsLoadedBatches(dispatch, order) {
  const plants = Array.isArray(dispatch?.plantsDetails) ? dispatch.plantsDetails : []
  const ids = order ? orderPlantIds(normalizeDispatchOrderPlantFields(order)) : {}
  const plantId = String(ids.plantCmsId || "")
  const subtypeId = String(ids.plantSubtypeId || "")
  const matched = plants.filter((plant) => {
    const pid = mongoId(plant?.plantId)
    const sid = mongoId(plant?.subTypeId)
    if (plantId && pid && plantId !== pid) return false
    if (subtypeId && sid && subtypeId !== sid) return false
    return true
  })
  const source = matched.length ? matched : plants.length === 1 ? plants : []
  const out = []
  for (const plant of source) {
    for (const p of Array.isArray(plant?.pickupDetails) ? plant.pickupDetails : []) {
      const batchNumber = String(p?.batchNumber ?? "").trim()
      const sowingDate = String(p?.sowingDate ?? "").trim()
      if (!batchNumber && !sowingDate) continue
      out.push({
        batchId: p?.batchId || p?.sowingBatchId,
        batchNumber: batchNumber || sowingDate,
        sowingDate,
        fromDispatch: true,
        pollyhouse: String(
          p?.pollyhouseMatched || p?.shadeName || p?.shade || ""
        ).trim(),
        plants: Number(p?.quantity) || 0,
        secondaryInwardId: p?.secondaryInwardId,
      })
    }
  }
  return out
}

function shedBatchesForOrder(dispatch, order) {
  const oid = String(apiOrderId(order) ?? "").trim()
  if (!oid) return []
  const rows = Array.isArray(dispatch?.orderDispatchDetails)
    ? dispatch.orderDispatchDetails
    : []
  const row = rows.find((d) => orderDispatchRowId(d) === oid)
  const fromShed = Array.isArray(row?.shedLoadedBatches) ? row.shedLoadedBatches : []
  if (fromShed.length) return fromShed
  // Office dispatch and shed load both store the chosen batch on pickupDetails.
  return pickupDetailsAsLoadedBatches(dispatch, order)
}

/** Live secondary inward lines that are dispatch-eligible (lagwad ready). */
function readyStockLines(suggestions) {
  return (suggestions || []).filter(
    (ln) => Boolean(ln?.dispatchEligible) && (Number(ln?.availableQuantity) || 0) > 0
  )
}

function stockLinesFromVehicleLoad(shedLoadedBatches) {
  return (shedLoadedBatches || [])
    .map((b) => {
      const batchNumber = String(b?.batchNumber ?? "").trim()
      if (!batchNumber) return null
      return {
        batchId: b?.batchId,
        batchNumber,
        availableQuantity: Number(b?.plants) || 0,
        pollyhouse: String(b?.pollyhouse ?? "").trim(),
        secondaryInwardId: b?.secondaryInwardId,
        dispatchEligible: true,
        fromVehicleLoad: true,
      }
    })
    .filter(Boolean)
}

function stockLineKey(ln) {
  return [
    String(ln?.batchId ?? ""),
    String(ln?.batchNumber ?? "").trim(),
    String(ln?.pollyhouse ?? "").trim(),
    String(ln?.secondaryInwardId ?? ""),
  ].join("|")
}

/** Merge live shed stock with vehicle-loaded batches (loaded first so they stay visible). */
function mergeBatchStockLines(liveLines, loadedLines) {
  const out = []
  const seen = new Set()
  for (const ln of [...(loadedLines || []), ...(liveLines || [])]) {
    const key = stockLineKey(ln)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(ln)
  }
  return out
}

function uniqueBatchNumbersFromStock(lines) {
  const seen = new Set()
  const ordered = []
  for (const ln of lines || []) {
    const n = String(ln?.batchNumber ?? "").trim()
    if (!n || seen.has(n)) continue
    seen.add(n)
    ordered.push(n)
  }
  return ordered
}

/** Shed rollups for one batch number (for shed select when batch is in 2+ sheds). */
function shedsForBatchNumber(lines, batchNumber) {
  const bn = String(batchNumber ?? "").trim()
  const map = new Map()
  for (const ln of lines || []) {
    if (String(ln?.batchNumber ?? "").trim() !== bn) continue
    const shed = String(ln?.pollyhouse ?? "").trim() || "—"
    const cur = map.get(shed) || { pollyhouse: shed, plants: 0, lines: [] }
    cur.plants += linePlantQty(ln)
    cur.lines.push(ln)
    map.set(shed, cur)
  }
  return [...map.values()].sort((a, b) => b.plants - a.plants)
}

function pickBatchRecord(lines, batchNumber, pollyhouse) {
  const bn = String(batchNumber ?? "").trim()
  if (!bn) return null
  const shed = String(pollyhouse ?? "").trim()
  const forBatch = (lines || []).filter((ln) => String(ln?.batchNumber ?? "").trim() === bn)
  if (!forBatch.length) return null
  if (shed) {
    const match = forBatch.find((ln) => String(ln?.pollyhouse ?? "").trim() === shed)
    if (match) return match
  }
  return forBatch[0]
}

function linePlantQty(ln) {
  return Math.max(0, Number(ln?.availableQuantity) || Number(ln?.plants) || 0)
}

/** One shed inward line: batch + shed + plants (+ tray/size when present). */
function stockLineDisplayLabel(ln) {
  const bn = String(ln?.batchNumber ?? "").trim() || "—"
  const shed = String(ln?.pollyhouse ?? "").trim()
  const qty = linePlantQty(ln)
  const bits = [`Lot ${bn}`]
  if (shed) bits.push(`Shed ${shed}`)
  if (qty > 0) bits.push(`${qty.toLocaleString("en-IN")} plants`)
  if (ln?.size) bits.push(String(ln.size))
  if (ln?.cavity != null && ln.cavity !== "") bits.push(`${ln.cavity} cav`)
  if (ln?.fromVehicleLoad) bits.push("on vehicle")
  return bits.join(" · ")
}

function sortedStockLinesForPick(lines) {
  return [...(lines || [])].sort((a, b) => linePlantQty(b) - linePlantQty(a))
}

/** Lagwad-ready inward lines (excludes vehicle-loaded snapshot rows). */
function lagwadReadyLines(lines) {
  return (lines || []).filter(
    (ln) => !ln?.fromVehicleLoad && ln?.dispatchEligible !== false && linePlantQty(ln) > 0
  )
}

function lagwadSourceLines(lines) {
  const lagwad = lagwadReadyLines(lines)
  return lagwad.length ? lagwad : lines || []
}

function vehicleLinesFromLoads(loaded) {
  return (loaded || []).map((b) => ({
    batchNumber: b?.batchNumber,
    pollyhouse: b?.pollyhouse,
    availableQuantity: b?.plants,
    plants: b?.plants,
    batchId: b?.batchId,
    secondaryInwardId: b?.secondaryInwardId,
  }))
}

function uniqueBatchNumbersFromVehicleLoads(loaded) {
  return batchPickGroupsFromLines(vehicleLinesFromLoads(loaded))
}

function vehicleShedRollupsForBatch(loaded, groupKey) {
  return shedsForBatchPickGroup(vehicleLinesFromLoads(loaded), groupKey)
}

function findStockLineByKey(lines, key) {
  const k = String(key ?? "").trim()
  if (!k) return null
  return (lines || []).find((ln) => stockLineKey(ln) === k) || null
}

function primaryStockLineKey(lines, batchNumber, pollyhouse) {
  const sorted = sortedStockLinesForPick(lines)
  const bn = String(batchNumber ?? "").trim()
  const shed = String(pollyhouse ?? "").trim()
  if (bn) {
    const match = sorted.find(
      (ln) =>
        String(ln?.batchNumber ?? "").trim() === bn &&
        (!shed || String(ln?.pollyhouse ?? "").trim() === shed)
    )
    if (match) return stockLineKey(match)
  }
  return sorted[0] ? stockLineKey(sorted[0]) : ""
}

function vehicleLoadedBatches(dispatch, order) {
  return shedBatchesForOrder(dispatch, order).filter((b) =>
    String(b?.batchNumber ?? "").trim()
  )
}

function linesForCompleteOrder(lines, order, orderCount) {
  const oid = String(apiOrderId(order) ?? "").trim()
  const linked = (lines || []).filter((line) => oid && String(line?.linkedOrderId || "") === oid)
  if (linked.length) return linked
  if (orderCount === 1) return (lines || []).filter((line) => !line?.linkedOrderId)
  return []
}

function dispatchPlantsForComplete(dispatch, order) {
  const oid = String(apiOrderId(order) ?? "").trim()
  const row = (dispatch?.orderDispatchDetails || []).find(
    (detail) => String(detail?.orderId?._id ?? detail?.orderId ?? "") === oid
  )
  const qty = Number(
    row?.dispatchQuantity ?? order?.numberOfPlants ?? order?.quantity ?? order?.details?.quantity ?? 0
  )
  return Math.max(0, Math.floor(Number.isFinite(qty) ? qty : 0))
}

function uniqueSowDates(batches) {
  const dates = new Set()
  for (const batch of batches || []) {
    const date = String(batch?.sowingDate || "").trim()
    if (date) dates.add(date)
  }
  return [...dates]
}

function plantLabelTokens(value) {
  return String(value || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/** Plant row on this vehicle that matches the order's variety (GH15 vs G9, etc.). */
function orderMatchesPlantRow(order, row) {
  if (!row) return false
  const normalized = normalizeDispatchOrderPlantFields(order)
  const ids = orderPlantIds(normalized)
  const rowPlantId = mongoId(row.plantId)
  const rowSubtypeId = mongoId(row.subTypeId ?? row.subtypeId)
  if (rowPlantId && ids.plantCmsId && rowPlantId !== ids.plantCmsId) return false
  if (rowSubtypeId && ids.plantSubtypeId && rowSubtypeId !== ids.plantSubtypeId) return false
  if (rowPlantId && rowSubtypeId && ids.plantCmsId && ids.plantSubtypeId) return true
  const names = orderPlantSubtypeNames(normalized)
  const tokens = new Set(
    plantLabelTokens(`${row.name || ""} ${row.plantName || ""} ${row.subtypeName || ""}`)
  )
  const subtype = String(names.subtype || "").trim().toLowerCase()
  const plant = String(names.plant || "").trim().toLowerCase()
  if (!subtype || !tokens.has(subtype)) return false
  if (plant && !tokens.has(plant) && tokens.size > 1) return false
  return true
}

/**
 * Sowing dates/batches for this order's plant row.
 * A mixed vehicle (GH15 + G9) must not share row 0's list.
 * One plant on the vehicle keeps the single list.
 */
function sowBatchesForOrder(sowRows, dispatch, order) {
  const rows = Array.isArray(sowRows) ? sowRows : []
  const normalized = normalizeDispatchOrderPlantFields(order)
  const ids = orderPlantIds(normalized)
  const byIds = rows.find(
    (entry) =>
      mongoId(entry?.plantId) &&
      mongoId(entry?.subtypeId) &&
      mongoId(entry.plantId) === ids.plantCmsId &&
      mongoId(entry.subtypeId) === ids.plantSubtypeId
  )
  if (byIds) return byIds
  const plantRows = Array.isArray(dispatch?.plantsDetails) ? dispatch.plantsDetails : []
  const idx = plantRows.findIndex((row) => orderMatchesPlantRow(order, row))
  if (idx >= 0) {
    const byRow = rows.find((entry) => Number(entry.plantRowIndex) === idx)
    if (byRow) return byRow
  }
  if (rows.length === 1 && plantRows.length <= 1) return rows[0]
  return null
}

function payloadFromAppOrSow({ batchNumber, batchId, pollyhouse, secondaryInwardId }) {
  return {
    batchNumber: String(batchNumber || "").trim(),
    ...(batchId ? { batchId: String(batchId) } : {}),
    pollyhouse: String(pollyhouse || "").trim(),
    ...(secondaryInwardId ? { secondaryInwardId: String(secondaryInwardId) } : {}),
    batchSource: "vehicle_load",
    requiresPollyhouse: false,
  }
}

/** @returns {"locked_vehicle"|"pick_vehicle"|"pick_stock"} */
function getBatchUiMode(order, dispatch) {
  const loaded = vehicleLoadedBatches(dispatch, order)
  if (loaded.length === 1) return "locked_vehicle"
  if (loaded.length > 1) return "pick_vehicle"
  return "pick_stock"
}

function vehicleLoadLineKey(b) {
  return [
    String(b?.batchNumber ?? "").trim(),
    String(b?.pollyhouse ?? "").trim(),
    String(b?.batchId ?? ""),
    String(b?.secondaryInwardId ?? ""),
  ].join("|")
}

function primaryVehicleLoadKey(loaded) {
  const rows = [...(loaded || [])].sort(
    (a, b) => (Number(b?.plants) || 0) - (Number(a?.plants) || 0)
  )
  return rows[0] ? vehicleLoadLineKey(rows[0]) : ""
}

function emptyManualBatchPayload() {
  return {
    batchNumber: "",
    pollyhouse: "",
    batchSource: "manual",
    requiresPollyhouse: false,
  }
}

function payloadFromStockLine(order, selectedBatchRecord, batchSheds, selectedShed) {
  const needsShedSelect = (batchSheds || []).length > 1
  if (needsShedSelect && !selectedShed) {
    throw new Error(`Select shed for batch on order #${displayOrderNumber(order)}`)
  }
  const resolvedShed =
    selectedShed ||
    (batchSheds[0]?.pollyhouse != null && batchSheds[0].pollyhouse !== "—"
      ? String(batchSheds[0].pollyhouse).trim()
      : "")
  const selectedBatchNo = String(selectedBatchRecord?.batchNumber ?? "").trim()
  return {
    batchNumber: selectedBatchNo,
    batchId:
      selectedBatchRecord?.batchId != null
        ? String(selectedBatchRecord.batchId)
        : undefined,
    pollyhouse: resolvedShed || String(selectedBatchRecord?.pollyhouse ?? "").trim(),
    secondaryInwardId:
      selectedBatchRecord?.secondaryInwardId != null
        ? String(selectedBatchRecord.secondaryInwardId)
        : undefined,
    batchSource: selectedBatchRecord?.fromVehicleLoad
      ? "vehicle_load"
      : "shed_stock",
    requiresPollyhouse: needsShedSelect,
  }
}

function resolveBatchPayloadForOrder(
  order,
  dispatch,
  batchNumbersByOrderKey,
  batchShedByOrderKey,
  batchStockByOrderKey,
  vehicleLoadPickByOrderKey,
  batchManualEntryByOrderKey = {},
  appLoadedLines = [],
  sowSelection = null,
  sowBatches = []
) {
  const loadedLine = (appLoadedLines || []).find((line) =>
    String(line?.batchNumber || line?.sowingDate || line?.sowingBatchId || line?.sowBucket || "").trim()
  )
  if (loadedLine) {
    return payloadFromAppOrSow({
      batchNumber:
        loadedLine.batchNumber || loadedLine.sowingDate || loadedLine.sowBucket || "SOW",
      batchId: loadedLine.sowingBatchId || loadedLine.batchId,
      pollyhouse: loadedLine.pollyhouse,
      secondaryInwardId: loadedLine.secondaryInwardId,
    })
  }
  if ((sowBatches || []).length && orderUsesSowingStock(order)) {
    const picked = sowBatches.find(
      (batch) => String(batch?.batchId || "") === String(sowSelection?.batchId || "")
    )
    if (!picked) {
      throw new Error(`Select sowing date and batch for order #${displayOrderNumber(order)}`)
    }
    return payloadFromAppOrSow({
      batchNumber: picked.requestNumber || picked.sowingDate || "SOW",
      batchId: picked.batchId,
      pollyhouse: picked.shedName,
    })
  }
  const k = rowKey(order)
  const mode = getBatchUiMode(order, dispatch)
  const loaded = vehicleLoadedBatches(dispatch, order)
  const banana = isBananaPlantOrder(order)
  const orderNo = displayOrderNumber(order)

  if (mode === "locked_vehicle") {
    const b = loaded[0]
    return {
      batchNumber: String(b.batchNumber).trim(),
      batchId: b.batchId != null ? String(b.batchId) : undefined,
      pollyhouse: String(b.pollyhouse ?? "").trim(),
      secondaryInwardId:
        b.secondaryInwardId != null ? String(b.secondaryInwardId) : undefined,
      batchSource: "vehicle_load",
      requiresPollyhouse: false,
    }
  }

  if (mode === "pick_vehicle") {
    const key =
      String(vehicleLoadPickByOrderKey[k] ?? "").trim() || primaryVehicleLoadKey(loaded)
    const b =
      loaded.find((row) => vehicleLoadLineKey(row) === key) || loaded[0]
    if (!b) {
      throw new Error(`Select a shed-app batch for order #${orderNo}`)
    }
    return {
      batchNumber: String(b.batchNumber).trim(),
      batchId: b.batchId != null ? String(b.batchId) : undefined,
      pollyhouse: String(b.pollyhouse ?? "").trim(),
      secondaryInwardId:
        b.secondaryInwardId != null ? String(b.secondaryInwardId) : undefined,
      batchSource: "vehicle_load",
      requiresPollyhouse: false,
    }
  }

  if (orderUsesSowingStock(order)) {
    throw new Error(
      `Select sowing date and batch for order #${orderNo}, or load plants on the vehicle from the shed app`
    )
  }

  const manualEntry = batchManualEntryByOrderKey[k] === true
  const rawBatchVal =
    batchNumbersByOrderKey[k] != null ? String(batchNumbersByOrderKey[k]).trim() : ""
  const stockLines = batchStockByOrderKey[k] || []
  const shedSource = lagwadSourceLines(stockLines)
  const selectedShed =
    batchShedByOrderKey[k] != null ? String(batchShedByOrderKey[k]).trim() : ""

  if (manualEntry || rawBatchVal === MANUAL_BATCH_PICK_KEY) {
    const typed = rawBatchVal === MANUAL_BATCH_PICK_KEY ? "" : rawBatchVal
    if (!typed) {
      if (banana) {
        throw new Error(
          `Select or type an existing lagwad batch for banana order #${orderNo}`
        )
      }
      return emptyManualBatchPayload()
    }
    const matched = matchTypedBatchToStock(shedSource, typed, selectedShed)
    if (matched?.line) {
      const batchSheds = shedsForBatchPickGroup(shedSource, matched.groupKey)
      return payloadFromStockLine(order, matched.line, batchSheds, selectedShed)
    }
    if (banana) {
      throw new Error(
        `Batch "${typed}" is not in lagwad for banana order #${orderNo}`
      )
    }
    return {
      batchNumber: typed,
      pollyhouse: selectedShed,
      batchSource: "manual",
      requiresPollyhouse: false,
    }
  }

  const selectedGroupKey = resolveBatchGroupKey(shedSource, rawBatchVal)
  const groups = batchPickGroupsFromLines(shedSource)
  const groupExists = groups.some((g) => g.groupKey === selectedGroupKey)
  if (!selectedGroupKey || !groupExists) {
    const matched = matchTypedBatchToStock(shedSource, rawBatchVal, selectedShed)
    if (matched?.line) {
      const batchSheds = shedsForBatchPickGroup(shedSource, matched.groupKey)
      return payloadFromStockLine(order, matched.line, batchSheds, selectedShed)
    }
    if (banana) {
      throw new Error(`Select batch for banana order #${orderNo}`)
    }
    if (rawBatchVal) {
      return {
        batchNumber: rawBatchVal,
        pollyhouse: selectedShed,
        batchSource: "manual",
        requiresPollyhouse: false,
      }
    }
    return emptyManualBatchPayload()
  }
  const batchSheds = shedsForBatchPickGroup(shedSource, selectedGroupKey)
  const needsShedSelect = batchSheds.length > 1
  const resolvedShed =
    selectedShed ||
    (batchSheds[0]?.pollyhouse != null && batchSheds[0].pollyhouse !== "—"
      ? String(batchSheds[0].pollyhouse).trim()
      : "")
  const selectedBatchRecord = pickStockLineForGroupAndShed(
    shedSource,
    selectedGroupKey,
    needsShedSelect ? resolvedShed : batchSheds[0]?.pollyhouse
  )
  if (!selectedBatchRecord) {
    if (banana) {
      throw new Error(`Select batch for banana order #${orderNo}`)
    }
    return emptyManualBatchPayload()
  }
  return payloadFromStockLine(order, selectedBatchRecord, batchSheds, selectedShed)
}

function vehiclePlantLoads(dispatch) {
  return (Array.isArray(dispatch?.plantsDetails) ? dispatch.plantsDetails : [])
    .map((p, i) => ({
      key: p?.id || p?._id || `${p?.name || "plant"}-${i}`,
      crop: p?.name || "Plants",
      plants: Number(p?.totalPlants ?? p?.quantity) || 0,
      crates: (Array.isArray(p?.crates) ? p.crates : []).reduce(
        (s, c) => s + (Number(c?.crateCount ?? c?.numberOfCrates) || 0),
        0
      ),
    }))
    .filter((l) => l.plants > 0 || l.crates > 0)
}

function VehiclePlantLoad({ dispatch }) {
  const lines = vehiclePlantLoads(dispatch)
  if (!lines.length) return null
  const plants = lines.reduce((s, l) => s + l.plants, 0)
  const crates = lines.reduce((s, l) => s + l.crates, 0)
  return (
    <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2.5">
      <div className="text-xs font-bold uppercase tracking-wide text-emerald-900">
        Vehicle load · plant wise
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {lines.map((l) => (
          <div
            key={l.key}
            className="min-w-[140px] rounded-lg border-2 border-emerald-700 bg-white px-3 py-2">
            <div className="text-sm font-bold text-slate-900">{l.crop}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <span className="rounded bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white">
                {l.plants.toLocaleString("en-IN")} plants
              </span>
              <span className="rounded bg-amber-600 px-2 py-0.5 text-xs font-bold text-white">
                {l.crates.toLocaleString("en-IN")} crates
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 text-[11px] font-semibold text-emerald-900">
        {plants.toLocaleString("en-IN")} plants · {crates.toLocaleString("en-IN")} crates
      </div>
    </div>
  )
}

const OrderCompleteDialog = ({ open, onClose, dispatchData, onSuccess }) => {
  const hasPaymentAccess = useHasPaymentAccess()
  const user = useUserData()
  const [localDispatch, setLocalDispatch] = useState(() => dispatchData ?? null)
  /** One-time seed per dialog open — avoids parent re-renders & Strict Mode remounts overwriting GET results. */
  const dialogSessionStartedRef = useRef(false)
  const [nurserySites, setNurserySites] = useState([])
  /** Per order row: nursery site code (persisted on Order.expectedNursery). */
  const [expectedNurseryByOrder, setExpectedNurseryByOrder] = useState({})
  const [paymentTransferOpen, setPaymentTransferOpen] = useState(false)
  const [paymentTransferSourceId, setPaymentTransferSourceId] = useState(null)
  const [paymentTransferPaymentId, setPaymentTransferPaymentId] = useState(null)

  const [returnedPlants, setReturnedPlants] = useState({})
  const [damagedPlants, setDamagedPlants] = useState({})
  const [expandedRows, setExpandedRows] = useState(new Set())
  const [openOrderKeys, setOpenOrderKeys] = useState(() => new Set())
  const [returnReasons, setReturnReasons] = useState({})
  const [batchNumbers, setBatchNumbers] = useState({})
  /** Per order: selected shed (pollyhouse) when the batch exists in more than one shed. */
  const [batchShedByOrder, setBatchShedByOrder] = useState({})
  /** Per order: secondary lagwad-ready stock lines (live + vehicle-loaded). */
  const [batchStockByOrder, setBatchStockByOrder] = useState({})
  /** pick_stock: user typed batch/shed instead of lagwad dropdown. */
  const [batchManualEntryByOrder, setBatchManualEntryByOrder] = useState({})
  const [batchStockLoading, setBatchStockLoading] = useState(false)
  /** pick_vehicle: composite key per order row for shedLoadedBatches line */
  const [vehicleLoadPickByOrder, setVehicleLoadPickByOrder] = useState({})
  const [shedReturnRowsByOrder, setShedReturnRowsByOrder] = useState({})
  const [vehicleReturnInfo, setVehicleReturnInfo] = useState({ lines: [], shedReturns: [], sheds: [] })
  /** One sowing list per vehicle plant row (GH15 and G9 stay separate). */
  const [sowBatchesByRow, setSowBatchesByRow] = useState([])
  const [sowPickByOrder, setSowPickByOrder] = useState({})
  const handleShedReturnRowsChange = useCallback((k, rows) => {
    setShedReturnRowsByOrder((prev) => ({ ...prev, [k]: rows }))
  }, [])
  const [invoicePreviewOpen, setInvoicePreviewOpen] = useState(false)
  const [invoicePreviewDispatch, setInvoicePreviewDispatch] = useState(null)
  const [linkShedStockOrder, setLinkShedStockOrder] = useState(null)
  const [showCompleteAfterReassignPrompt, setShowCompleteAfterReassignPrompt] = useState(false)
  const [freightByOrder, setFreightByOrder] = useState({})
  const [discountByOrder, setDiscountByOrder] = useState({})
  const [editOrderTarget, setEditOrderTarget] = useState(null)
  const [showAddOrderDialog, setShowAddOrderDialog] = useState(false)
  const [showQuickOrderDialog, setShowQuickOrderDialog] = useState(false)
  const [showReassignDialog, setShowReassignDialog] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const refreshDispatchPayload = useCallback(async (explicitDispatchId) => {
    const id = String(explicitDispatchId ?? "").trim()
    if (!id) return false
    try {
      const inst = NetworkManager(API.DISPATCHED.GET_BY_ID)
      const res = await inst.request({}, [id])
      const d = parseDispatchFromGetByIdResponse(res)
      if (d?._id) {
        const orderIds = (Array.isArray(d.orderIds) ? d.orderIds : []).map(
          normalizeDispatchOrderPlantFields
        )
        setLocalDispatch({ ...d, orderIds })
        return true
      }
    } catch (e) {
      console.error("refreshDispatchPayload:", e)
    }
    return false
  }, [])

  const refreshVehicleLoadedLines = useCallback(async (explicitDispatchId) => {
    const id = String(explicitDispatchId ?? "").trim()
    if (!id) return false
    try {
      const linesRes = await NetworkManager(API.PLANT_OUTWARD.SECONDARY_VEHICLE_LOADED_LINES).request(
        {},
        [id]
      )
      const data = linesRes?.data?.data || {}
      setVehicleReturnInfo((prev) => ({
        ...prev,
        lines: Array.isArray(data.lines) ? data.lines : [],
        shedReturns: Array.isArray(data.shedReturns) ? data.shedReturns : prev.shedReturns || [],
      }))
      return true
    } catch (e) {
      console.error("refreshVehicleLoadedLines:", e)
    }
    return false
  }, [])

  const clearOrderBatchDraft = useCallback((orderKey) => {
    const k = String(orderKey || "").trim()
    if (!k) return
    setBatchNumbers((prev) => {
      const next = { ...prev }
      delete next[k]
      return next
    })
    setBatchShedByOrder((prev) => {
      const next = { ...prev }
      delete next[k]
      return next
    })
    setVehicleLoadPickByOrder((prev) => {
      const next = { ...prev }
      delete next[k]
      return next
    })
    setSowPickByOrder((prev) => {
      const next = { ...prev }
      delete next[k]
      return next
    })
    setBatchManualEntryByOrder((prev) => {
      const next = { ...prev }
      delete next[k]
      return next
    })
  }, [])

  const handleUnlinkOrderLoad = async (order, unloadLines, plantRowIndex = 0) => {
    const dispatchId = String(localDispatch?._id || dispatchData?._id || "")
    const linkedOrderId = String(apiOrderId(order) ?? "").trim()
    const k = rowKey(order)
    if (!dispatchId || !linkedOrderId) return
    const selections = (unloadLines || [])
      .map((line) => ({
        secondaryOutwardId: String(line?.secondaryOutwardId || "").trim(),
        batchId: line?.batchId != null ? String(line.batchId) : undefined,
        plants: Math.max(0, Math.floor(Number(line?.plants) || 0)),
      }))
      .filter((sel) => sel.secondaryOutwardId && sel.plants > 0)
    if (!selections.length) {
      Toast.error("Nothing loaded on the vehicle to unlink for this order")
      return
    }
    if (
      !window.confirm(
        "Unlink load for this order? Plants go back to lagwad or sowing stock; complete will not deduct again until re-loaded."
      )
    ) {
      return
    }
    try {
      setIsLoading(true)
      const inst = NetworkManager(API.PLANT_OUTWARD.SECONDARY_VEHICLE_UNLOAD)
      await inst.request(
        {
          linkedOrderId,
          outwardSelections: selections,
          plantRowIndex: Number(plantRowIndex) || 0,
        },
        [dispatchId]
      )
      Toast.success("Load unlinked — stock restored")
      await refreshDispatchPayload(dispatchId)
      await refreshVehicleLoadedLines(dispatchId)
      if (k) clearOrderBatchDraft(k)
    } catch (err) {
      console.error(err)
      Toast.error(err?.response?.data?.message || err?.message || "Could not unlink load")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (!open) {
      dialogSessionStartedRef.current = false
      return
    }
    if (!dispatchData?._id) return
    if (dialogSessionStartedRef.current) return
    dialogSessionStartedRef.current = true
    const seeded = {
      ...dispatchData,
      orderIds: (dispatchData.orderIds || []).map(normalizeDispatchOrderPlantFields),
    }
    setLocalDispatch(seeded)
    void refreshDispatchPayload(String(dispatchData._id))
  }, [open, dispatchData, refreshDispatchPayload])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    ;(async () => {
      try {
        const inst = NetworkManager(API.NURSERY_SITE.LIST)
        const res = await inst.request({}, { activeOnly: "true" })
        const raw = res?.data?.data
        const list = Array.isArray(raw) ? raw : []
        if (cancelled) return
        setNurserySites(list)
      } catch {
        if (!cancelled) {
          setNurserySites([])
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open])

  /** Shed-app loaded lines + earlier shed returns, for the Return to shed block. */
  const returnInfoDispatchId = String(localDispatch?._id || dispatchData?._id || "")
  useEffect(() => {
    if (!open || !returnInfoDispatchId) return
    let cancelled = false
    ;(async () => {
      try {
        const [linesRes, shedRes] = await Promise.all([
          NetworkManager(API.PLANT_OUTWARD.SECONDARY_VEHICLE_LOADED_LINES).request({}, [
            returnInfoDispatchId,
          ]),
          NetworkManager(API.POLLY_HOUSE.GET_HOUSES).request(
            {},
            { page: 1, limit: 500, status: "true" }
          ),
        ])
        const data = linesRes?.data?.data || {}
        const shedRows = shedRes?.data?.data?.data
        const sheds = (Array.isArray(shedRows) ? shedRows : [])
          .filter((p) => p?.isActive !== false)
          .map((p) => String(p.name || p.title || p.location || "").trim())
          .filter(Boolean)
        if (cancelled) return
        setVehicleReturnInfo({
          lines: Array.isArray(data.lines) ? data.lines : [],
          shedReturns: Array.isArray(data.shedReturns) ? data.shedReturns : [],
          sheds,
        })
      } catch {
        if (!cancelled) {
          setVehicleReturnInfo({ lines: [], shedReturns: [], sheds: [] })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, returnInfoDispatchId])

  useEffect(() => {
    if (!open || !localDispatch?.orderIds?.length) return
    const orderCount = localDispatch.orderIds.length
    setSowPickByOrder((prev) => {
      let changed = false
      const next = { ...prev }
      for (const order of localDispatch.orderIds) {
        if (!orderUsesSowingStock(order)) continue
        const key = rowKey(order)
        if (!key) continue
        const lines = linesForCompleteOrder(vehicleReturnInfo.lines, order, orderCount)
        const fromLoad = sowPickFromLoadedLines(lines)
        if (!fromLoad?.date && !fromLoad?.batchId) continue
        const cur = next[key] || { date: "", batchId: "" }
        if (cur.date !== fromLoad.date || cur.batchId !== fromLoad.batchId) {
          next[key] = fromLoad
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [open, localDispatch, vehicleReturnInfo.lines])

  const plantRowCount = Math.max(1, (localDispatch?.plantsDetails || []).length)
  useEffect(() => {
    if (!open || !returnInfoDispatchId) {
      setSowBatchesByRow([])
      return
    }
    let cancelled = false
    ;(async () => {
      const rows = await Promise.all(
        Array.from({ length: plantRowCount }, (_, plantRowIndex) =>
          NetworkManager(API.PLANT_OUTWARD.SECONDARY_VEHICLE_SOW_BATCH_OPTIONS)
            .request({}, { pathParams: [returnInfoDispatchId], plantRowIndex })
            .then((sowRes) => {
              const data = sowRes?.data?.data || {}
              const rowIndex = Number(data.plantRowIndex)
              return {
                plantRowIndex: Number.isFinite(rowIndex) ? rowIndex : plantRowIndex,
                plantId: String(data.plantId || ""),
                subtypeId: String(data.subtypeId || ""),
                batches: Array.isArray(data.batches) ? data.batches : [],
              }
            })
            .catch(() => ({
              plantRowIndex,
              plantId: "",
              subtypeId: "",
              batches: [],
            }))
        )
      )
      if (!cancelled) setSowBatchesByRow(rows)
    })()
    return () => {
      cancelled = true
    }
  }, [open, returnInfoDispatchId, plantRowCount])

  useEffect(() => {
    if (!open) return
    setSowPickByOrder((prev) => {
      let changed = false
      const next = { ...prev }
      for (const order of localDispatch?.orderIds || []) {
        const key = rowKey(order)
        const pick = next[key]
        if (!pick?.date && !pick?.batchId) continue
        const batches = sowBatchesForOrder(sowBatchesByRow, localDispatch, order)?.batches || []
        if (!batches.length) continue
        const dateOk =
          !pick.date ||
          batches.some((batch) => String(batch?.sowingDate || "").trim() === pick.date)
        const batchOk =
          !pick.batchId ||
          batches.some((batch) => String(batch?.batchId || "") === String(pick.batchId))
        if (!dateOk || !batchOk) {
          next[key] = { date: dateOk ? pick.date : "", batchId: "" }
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [open, localDispatch, sowBatchesByRow])

  const [orderActions, setOrderActions] = useState({})
  const [additionalPlantInputs, setAdditionalPlantInputs] = useState({})
  const [paymentDraftByOrder, setPaymentDraftByOrder] = useState({})
  const [paymentFormExpandedByOrder, setPaymentFormExpandedByOrder] = useState({})
  const [paymentReceiptBusy, setPaymentReceiptBusy] = useState(false)
  const [paymentOcrBusy, setPaymentOcrBusy] = useState(false)

  useEffect(() => {
    if (!localDispatch?.orderIds) return
    const initialActions = {}
    const initialAdditional = {}
    const initialPay = {}
    const initialBatch = {}
    const initialBatchShed = {}
    const initialVehiclePick = {}
    const initialFreight = {}
    const initialDiscount = {}
    const initialExpectedNursery = {}
    localDispatch.orderIds.forEach((order) => {
      const k = rowKey(order)
      if (!k) return
      initialActions[k] = { completeOrder: true }
      const existingAdditional =
        Number(order.details?.additionalPlants ?? order.additionalPlants ?? 0) || 0
      initialAdditional[k] = existingAdditional
      initialPay[k] = [defaultPaymentDraft()]
      const loadedBatches = vehicleLoadedBatches(localDispatch, order)
      const mode = getBatchUiMode(order, localDispatch)
      if (mode === "pick_vehicle") {
        initialVehiclePick[k] = primaryVehicleLoadKey(loadedBatches)
        const pickRow =
          loadedBatches.find(
            (b) => vehicleLoadLineKey(b) === initialVehiclePick[k]
          ) || loadedBatches[0]
        initialBatch[k] = pickRow ? String(pickRow.batchNumber).trim() : ""
        initialBatchShed[k] = pickRow ? String(pickRow.pollyhouse ?? "").trim() : ""
      } else if (mode === "locked_vehicle") {
        const b = loadedBatches[0]
        initialBatch[k] = b ? String(b.batchNumber).trim() : ""
        initialBatchShed[k] = b ? String(b.pollyhouse ?? "").trim() : ""
      } else {
        const bn = order.details?.batchNumber ?? order.batchNumber
        const fromOrder = bn != null && bn !== "" ? String(bn).trim() : ""
        const fromShedPrimary = primaryBatchFromShedLoaded(loadedBatches)
        const initialFull = fromOrder || fromShedPrimary
        initialBatch[k] = initialFull
          ? parseLagwadBatchLine({ batchNumber: initialFull }).groupKey
          : ""
        initialBatchShed[k] = initialFull
          ? parseLagwadBatchLine({
              batchNumber: initialFull,
              pollyhouse: primaryShedFromShedLoaded(loadedBatches, initialFull),
            }).shed
          : ""
      }
      initialFreight[k] = freightDraftFromOrder(order)
      initialDiscount[k] = String(existingDiscountTotal(order) || "0")
      const savedN =
        order.details?.expectedNursery != null || order.expectedNursery != null
          ? String(order.details?.expectedNursery ?? order.expectedNursery).trim().toUpperCase()
          : ""
      initialExpectedNursery[k] = savedN || "RB"
    })
    setOrderActions(initialActions)
    setAdditionalPlantInputs(initialAdditional)
    setPaymentDraftByOrder(initialPay)
    setBatchNumbers(initialBatch)
    setBatchShedByOrder(initialBatchShed)
    setBatchManualEntryByOrder({})
    setVehicleLoadPickByOrder(initialVehiclePick)
    setFreightByOrder(initialFreight)
    setInvoicePreviewOpen(false)
    setInvoicePreviewDispatch(null)
    setShowCompleteAfterReassignPrompt(false)
    setDiscountByOrder(initialDiscount)
    setExpectedNurseryByOrder(initialExpectedNursery)
    setReturnedPlants({})
    setDamagedPlants({})
    setReturnReasons({})
    setShedReturnRowsByOrder({})
    setExpandedRows(new Set())
    const orderKeys = (localDispatch.orderIds || []).map((order) => rowKey(order)).filter(Boolean)
    setOpenOrderKeys(new Set(orderKeys.length > 1 ? [orderKeys[0]] : orderKeys))
    setPaymentFormExpandedByOrder({})
    setPaymentReceiptBusy(false)
    setPaymentOcrBusy(false)
  }, [localDispatch])

  /** Load secondary lagwad-ready shed stock per order (plant + subtype). */
  useEffect(() => {
    if (!open || !localDispatch?.orderIds?.length) {
      setBatchStockByOrder({})
      setBatchStockLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      setBatchStockLoading(true)
      const cache = new Map()
      const next = {}
      for (const order of localDispatch.orderIds) {
        const k = rowKey(order)
        if (!k) continue
        const uiMode = getBatchUiMode(order, localDispatch)
        const loaded = stockLinesFromVehicleLoad(shedBatchesForOrder(localDispatch, order))
        if (uiMode !== "pick_stock" || orderUsesSowingStock(order)) {
          next[k] = mergeBatchStockLines([], loaded)
          continue
        }
        const { plantCmsId, plantSubtypeId } = orderPlantIds(normalizeDispatchOrderPlantFields(order))
        if (!plantCmsId || !plantSubtypeId) {
          next[k] = mergeBatchStockLines([], loaded)
          continue
        }
        const cacheKey = `${plantCmsId}|${plantSubtypeId}`
        if (!cache.has(cacheKey)) {
          try {
            const inst = NetworkManager(API.PLANT_OUTWARD.FARMER_DISPATCH_PICKUP_BATCH_SUGGESTIONS)
            const res = await inst.request({}, { plantCmsId, plantSubtypeId })
            const payload = res?.data?.data ?? res?.data
            cache.set(cacheKey, readyStockLines(payload?.suggestions))
          } catch {
            cache.set(cacheKey, [])
          }
        }
        next[k] = mergeBatchStockLines(cache.get(cacheKey) || [], loaded)
      }
      if (cancelled) return
      setBatchStockByOrder(next)
      const manualFlags = {}
      for (const order of localDispatch.orderIds) {
        const k = rowKey(order)
        if (!k) continue
        if (getBatchUiMode(order, localDispatch) !== "pick_stock") continue
        const savedBn = String(order.details?.batchNumber ?? order.batchNumber ?? "").trim()
        if (!savedBn) continue
        const shedSource = lagwadSourceLines(next[k])
        const gk = parseLagwadBatchLine({ batchNumber: savedBn }).groupKey
        const groups = batchPickGroupsFromLines(shedSource)
        const listed = groups.some((g) => g.groupKey === gk)
        if (!listed && savedBn) {
          manualFlags[k] = true
        } else if (groups.length === 0) {
          manualFlags[k] = true
        }
      }
      if (Object.keys(manualFlags).length > 0) {
        setBatchManualEntryByOrder((prev) => ({ ...prev, ...manualFlags }))
        setBatchNumbers((prev) => {
          const patched = { ...prev }
          for (const order of localDispatch.orderIds) {
            const k = rowKey(order)
            if (!manualFlags[k]) continue
            const savedBn = String(order.details?.batchNumber ?? order.batchNumber ?? "").trim()
            if (savedBn) patched[k] = savedBn
          }
          return patched
        })
      }
      setBatchShedByOrder((prev) => {
        const patched = { ...prev }
        for (const order of localDispatch.orderIds) {
          const k = rowKey(order)
          if (!k) continue
          if (getBatchUiMode(order, localDispatch) !== "pick_stock") continue
          const loadedBatches = shedBatchesForOrder(localDispatch, order)
          const savedBn = String(order.details?.batchNumber ?? order.batchNumber ?? "").trim()
          const fullBn = savedBn || primaryBatchFromShedLoaded(loadedBatches)
          const shedSource = lagwadSourceLines(next[k])
          const gk = fullBn
            ? parseLagwadBatchLine({ batchNumber: fullBn }).groupKey
            : resolveBatchGroupKey(shedSource, patched[k])
          if (!gk) continue
          const sheds = shedsForBatchPickGroup(shedSource, gk)
          if (sheds.length === 1) {
            patched[k] = sheds[0].pollyhouse === "—" ? "" : sheds[0].pollyhouse
          } else if (sheds.length > 1) {
            const cur =
              String(patched[k] ?? "").trim() ||
              parseLagwadBatchLine({ batchNumber: fullBn }).shed ||
              primaryShedFromShedLoaded(loadedBatches, fullBn)
            patched[k] = sheds.some((s) => s.pollyhouse === cur) ? cur : ""
          }
        }
        return patched
      })
      setBatchNumbers((prev) => {
        const patched = { ...prev }
        for (const order of localDispatch.orderIds) {
          const k = rowKey(order)
          if (!k) continue
          if (getBatchUiMode(order, localDispatch) !== "pick_stock") continue
          const loadedBatches = shedBatchesForOrder(localDispatch, order)
          const savedBn = String(order.details?.batchNumber ?? order.batchNumber ?? "").trim()
          const fullBn = savedBn || primaryBatchFromShedLoaded(loadedBatches)
          const shedSource = lagwadSourceLines(next[k])
          if (fullBn) {
            patched[k] = parseLagwadBatchLine({ batchNumber: fullBn }).groupKey
            continue
          }
          const cur = resolveBatchGroupKey(shedSource, patched[k])
          if (cur) {
            patched[k] = cur
            continue
          }
          const groups = batchPickGroupsFromLines(shedSource)
          if (groups[0]?.groupKey) patched[k] = groups[0].groupKey
        }
        return patched
      })
      setBatchStockLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [open, localDispatch])

  const handleReturnedPlantsChange = (k, value) => {
    setReturnedPlants((prev) => ({ ...prev, [k]: value }))
  }

  const handleOpenReassignRefused = () => {
    const ok = window.confirm(
      "Reassign refused is only for plants given to OTHER farmers, or when the vehicle came back unused.\n\nIf this farmer kept some plants and the rest returned to nursery, click Cancel and type Returned here. Leftover plants stay delivered to him.\n\nContinue to Reassign refused?"
    )
    if (ok) setShowReassignDialog(true)
  }

  const handleReasonChange = (k, value) => {
    setReturnReasons((prev) => ({ ...prev, [k]: value }))
  }

  const handleBatchNumberChange = (k, value, stockLines) => {
    const gk = String(value ?? "").trim()
    if (gk === MANUAL_BATCH_PICK_KEY) {
      setBatchManualEntryByOrder((prev) => ({ ...prev, [k]: true }))
      setBatchNumbers((prev) => ({ ...prev, [k]: "" }))
      setBatchShedByOrder((prev) => ({ ...prev, [k]: "" }))
      return
    }
    setBatchManualEntryByOrder((prev) => ({ ...prev, [k]: false }))
    setBatchNumbers((prev) => ({ ...prev, [k]: gk }))
    const lines = stockLines || batchStockByOrder[k] || []
    const sheds = shedsForBatchPickGroup(lagwadSourceLines(lines), gk)
    if (sheds.length === 1) {
      const shed = sheds[0].pollyhouse === "—" ? "" : sheds[0].pollyhouse
      setBatchShedByOrder((prev) => ({ ...prev, [k]: shed }))
    } else {
      setBatchShedByOrder((prev) => ({ ...prev, [k]: "" }))
    }
  }

  const handleManualBatchTextChange = (k, value, stockLines) => {
    setBatchManualEntryByOrder((prev) => ({ ...prev, [k]: true }))
    setBatchNumbers((prev) => ({ ...prev, [k]: value }))
    const lines = stockLines || batchStockByOrder[k] || []
    const matched = matchTypedBatchToStock(lagwadSourceLines(lines), value, "")
    if (matched?.line) {
      const sheds = shedsForBatchPickGroup(lagwadSourceLines(lines), matched.groupKey)
      if (sheds.length === 1) {
        const shed = sheds[0].pollyhouse === "—" ? "" : sheds[0].pollyhouse
        setBatchShedByOrder((prev) => ({ ...prev, [k]: shed }))
      }
    }
  }

  const handleManualShedTextChange = (k, value) => {
    setBatchShedByOrder((prev) => ({ ...prev, [k]: value }))
  }

  const switchToLagwadBatchPick = (k, stockLines) => {
    setBatchManualEntryByOrder((prev) => ({ ...prev, [k]: false }))
    const lines = stockLines || batchStockByOrder[k] || []
    const groups = batchPickGroupsFromLines(lagwadSourceLines(lines))
    const first = groups[0]?.groupKey || ""
    handleBatchNumberChange(k, first, lines)
  }

  const handleBatchShedChange = (k, value) => {
    setBatchShedByOrder((prev) => ({ ...prev, [k]: value }))
  }

  const handleVehicleLoadPickChange = (k, lineKey, loadedRows) => {
    setVehicleLoadPickByOrder((prev) => ({ ...prev, [k]: lineKey }))
    const row = (loadedRows || []).find((b) => vehicleLoadLineKey(b) === lineKey)
    if (row) {
      setBatchNumbers((prev) => ({
        ...prev,
        [k]: String(row.batchNumber ?? "").trim(),
      }))
      setBatchShedByOrder((prev) => ({
        ...prev,
        [k]: String(row.pollyhouse ?? "").trim(),
      }))
    }
  }

  const handleVehicleBatchChange = (k, groupKey, loadedRows) => {
    const gk = String(groupKey ?? "").trim()
    setBatchNumbers((prev) => ({ ...prev, [k]: gk }))
    const sheds = vehicleShedRollupsForBatch(loadedRows, gk)
    if (sheds.length === 1) {
      const row = sheds[0].lines?.[0]
      const shed = sheds[0].pollyhouse === "—" ? "" : sheds[0].pollyhouse
      setBatchShedByOrder((prev) => ({ ...prev, [k]: shed }))
      if (row) {
        setVehicleLoadPickByOrder((prev) => ({
          ...prev,
          [k]: vehicleLoadLineKey(row),
        }))
      }
    } else {
      setBatchShedByOrder((prev) => ({ ...prev, [k]: "" }))
      setVehicleLoadPickByOrder((prev) => ({ ...prev, [k]: "" }))
    }
  }

  const handleVehicleShedChange = (k, shedValue, loadedRows, groupKey) => {
    const shed = String(shedValue ?? "").trim()
    setBatchShedByOrder((prev) => ({ ...prev, [k]: shed }))
    const gk = String(groupKey ?? "").trim()
    const line = pickStockLineForGroupAndShed(vehicleLinesFromLoads(loadedRows), gk, shed)
    const match =
      line ||
      vehicleShedRollupsForBatch(loadedRows, gk).find((s) => s.pollyhouse === shed)?.lines?.[0]
    if (match) {
      setVehicleLoadPickByOrder((prev) => ({
        ...prev,
        [k]: vehicleLoadLineKey(match),
      }))
    }
  }

  const handleDiscountChange = (k, value) => {
    setDiscountByOrder((prev) => ({ ...prev, [k]: value }))
  }

  const handleExpectedNurseryChange = (k, value) => {
    setExpectedNurseryByOrder((prev) => ({
      ...prev,
      [k]: String(value || "").toUpperCase()
    }))
  }

  const handleDamagedPlantsChange = (k, value) => {
    setDamagedPlants((prev) => ({ ...prev, [k]: value }))
  }

  const handleActionChange = (k, action, checked) => {
    setOrderActions((prev) => ({
      ...prev,
      [k]: { ...prev[k], [action]: checked }
    }))
  }

  const handleAdditionalPlantsChange = (k, value) => {
    const sanitizedValue =
      value === "" ? "" : Math.max(0, Number.isNaN(Number(value)) ? 0 : Number(value))
    setAdditionalPlantInputs((prev) => ({ ...prev, [k]: sanitizedValue }))
  }

  const setPaymentDraftsForOrder = (k, draftsOrUpdater) => {
    setPaymentDraftByOrder((prev) => {
      const current = (() => {
        const raw = prev[k]
        if (Array.isArray(raw)) return raw.length ? raw : [defaultPaymentDraft()]
        if (raw && typeof raw === "object" && !Array.isArray(raw)) return [raw]
        return [defaultPaymentDraft()]
      })()
      const next =
        typeof draftsOrUpdater === "function" ? draftsOrUpdater(current) : draftsOrUpdater
      return { ...prev, [k]: next }
    })
  }

  const getPaymentDraftsForOrder = (k) => {
    const raw = paymentDraftByOrder[k]
    if (Array.isArray(raw)) return raw.length ? raw : [defaultPaymentDraft()]
    if (raw && typeof raw === "object") return [raw]
    return [defaultPaymentDraft()]
  }

  const uploadPaymentReceiptFiles = async (files) => {
    if (!files?.length) return []
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        Toast.error("Please select image files only")
        return []
      }
      if (file.size > 8 * 1024 * 1024) {
        Toast.error("Max 8MB per image")
        return []
      }
    }
    setPaymentReceiptBusy(true)
    try {
      const uploadedUrls = (
        await Promise.all(
          files.map(async (file) => {
            const formData = new FormData()
            formData.append("media_key", file)
            formData.append("media_type", "IMAGE")
            formData.append("content_type", "multipart/form-data")
            const instance = NetworkManager(API.MEDIA.UPLOAD)
            const response = await instance.request(formData)
            return response?.data?.data?.media_url || response?.data?.media_url
          })
        )
      ).filter(Boolean)
      if (!uploadedUrls.length) {
        Toast.error("Upload did not return a URL")
        return []
      }
      Toast.success("Receipt uploaded")
      return uploadedUrls
    } catch (error) {
      console.error("Receipt upload:", error)
      Toast.error("Failed to upload receipt")
      return []
    } finally {
      setPaymentReceiptBusy(false)
    }
  }

  const applyOcrToPaymentDraft = async (imageUrl, draft, { overwrite = false } = {}) => {
    if (!imageUrl || !/^https?:\/\//i.test(String(imageUrl))) return null
    setPaymentOcrBusy(true)
    try {
      const ocr = await extractUpiFromReceiptImageUrl(imageUrl)
      if (ocr?.success && ocr?.data) {
        return mergeUpiOcrIntoPaymentState(draft || defaultPaymentDraft(), ocr.data, {
          fillAmount: true,
          overwrite,
        })
      }
      Toast.error("Could not read receipt — enter payment details manually")
      return null
    } catch (err) {
      console.warn("UPI OCR:", err)
      Toast.error(err?.message || "Could not read receipt")
      return null
    } finally {
      setPaymentOcrBusy(false)
    }
  }

  const toggleOrderOpen = (k) => {
    setOpenOrderKeys((prev) => {
      const next = new Set(prev)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })
  }

  const toggleRow = (k) => {
    setExpandedRows((prev) => {
      const next = new Set(prev)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })
  }

  const handleOpenAddOrderDialog = () => setShowAddOrderDialog(true)
  const handleCloseAddOrderDialog = () => setShowAddOrderDialog(false)

  const refreshAfterDispatchOrderChange = async () => {
    const rid = String(localDispatch?._id || dispatchData?._id || "")
    const ok = await refreshDispatchPayload(rid)
    if (!ok) Toast.error("Updated, but could not refresh the list — close and reopen.")
    onSuccess?.()
  }

  const handleDetachOrder = async (orderMongoId) => {
    const oid = String(orderMongoId || "").trim()
    if (!oid) return
    if (!window.confirm("Remove this order from the vehicle? It returns to ready for dispatch.")) return
    try {
      setIsLoading(true)
      const inst = NetworkManager(API.DISPATCHED.DETACH_ORDER)
      await inst.request({ orderId: oid }, [String(localDispatch?._id || dispatchData?._id)])
      Toast.success("Order removed from dispatch")
      const rid = String(localDispatch?._id || dispatchData?._id || "")
      const ok = await refreshDispatchPayload(rid)
      if (!ok) Toast.error("Removed, but could not refresh — close and reopen the dialog.")
      onSuccess?.()
    } catch (err) {
      console.error(err)
      Toast.error(err?.response?.data?.message || err?.message || "Could not remove order")
    } finally {
      setIsLoading(false)
    }
  }

  const processReturnedPlants = (
    dispatchData,
    returnedPlants,
    damagedPlants,
    returnReasons,
    orderActions,
    paymentDraftByOrder,
    batchNumbersByOrderKey = {},
    batchShedByOrderKey = {},
    batchStockByOrderKey = {},
    vehicleLoadPickByOrderKey = {},
    freightByOrderKey = {},
    expectedNurseryByOrderKey = {},
    nurserySitesList = [],
    discountByOrderKey = {}
  ) => {
    if (!dispatchData?.orderIds) throw new Error("Invalid dispatch data")
    const orderUpdates = []

    dispatchData.orderIds.forEach((order) => {
      const k = rowKey(order)
      const oid = apiOrderId(order)
      if (!k || !oid) return

      const rawReturned = returnedPlants[k]
      const returnedQuantity = Math.max(
        0,
        Number.isNaN(Number(rawReturned)) ? 0 : Number(rawReturned)
      )
      const rawDamaged = damagedPlants[k]
      const damagedQuantity = Math.max(
        0,
        Number.isNaN(Number(rawDamaged)) ? 0 : Number(rawDamaged)
      )
      const { basePlants, additionalPlants: additionalPlantCount, totalPlants } =
        computePlantQuantities(order, additionalPlantInputs)
      const actions = orderActions[k] || { completeOrder: true }

      const undispatchedAtNursery = getUndispatchedAtNursery(order)

      const existingReturned = getExistingReturnedPlants(order)
      const existingDamaged = getExistingDamagedPlants(order)
      const maxTrackableThisBatch = Math.max(0, totalPlants - existingReturned - existingDamaged)
      if (returnedQuantity + damagedQuantity > maxTrackableThisBatch) {
        throw new Error(
          `Return + damaged quantity for Order #${displayOrderNumber(order)} cannot exceed ${maxTrackableThisBatch} (${existingReturned} returned and ${existingDamaged} damaged already recorded of ${totalPlants} total)`
        )
      }

      const isCompleteChecked = actions.completeOrder !== false
      let finalStatus = "COMPLETED"
      let finalCompleteAction = actions.completeOrder !== false

      if (undispatchedAtNursery > 0) {
        finalStatus = "READY_FOR_DISPATCH"
        finalCompleteAction = false
      } else if (!isCompleteChecked) {
        finalStatus = "PARTIALLY_COMPLETED"
        finalCompleteAction = false
      }

      const draftRows = (() => {
        const raw = paymentDraftByOrder[k]
        if (Array.isArray(raw)) return raw
        if (raw && typeof raw === "object") return [raw]
        return [defaultPaymentDraft()]
      })()
      const newPayments = []
      const orderLabel = displayOrderNumber(order)
      const filledRows = draftRows.filter((d) => {
        const amt = Number(d.paidAmount)
        return d.paidAmount && !Number.isNaN(amt) && amt > 0
      })
      const partialRows = draftRows.filter((d) => {
        const amt = Number(d.paidAmount)
        const hasAmt = d.paidAmount && !Number.isNaN(amt) && amt > 0
        const hasMode = d.isWalletPayment || d.modeOfPayment
        return !hasAmt && hasMode
      })
      if (partialRows.length) {
        throw new Error(`Complete payment rows for order #${orderLabel} (amount missing)`)
      }
      filledRows.forEach((draft, di) => {
        const row = di + 1
        const amt = Number(draft.paidAmount)
        if (!draft.isWalletPayment && !draft.modeOfPayment) {
          throw new Error(`Row ${row}: select payment mode (order #${orderLabel})`)
        }
        const mode = draft.isWalletPayment ? "Wallet" : draft.modeOfPayment
        if (mode === "Discount" && !String(draft.remark || "").trim()) {
          throw new Error(`Row ${row}: remark required for Discount (order #${orderLabel})`)
        }
        if (paymentNeedsReceipt(draft) && !(draft.receiptPhoto && draft.receiptPhoto.length > 0)) {
          throw new Error(`Row ${row}: receipt required for ${mode} (order #${orderLabel})`)
        }
        if (mode === "UPI" && !draft.isWalletPayment && !paymentTxnOrUtrTrimmed(draft)) {
          throw new Error(`Row ${row}: UTR required for UPI (order #${orderLabel})`)
        }
        const payload = draftToApiPayload(draft)
        newPayments.push({
          paidAmount: amt,
          paymentStatus: "PENDING",
          paymentDate: payload.paymentDate ? new Date(payload.paymentDate) : new Date(),
          bankName: payload.bankName || "",
          receiptPhoto: payload.receiptPhoto || [],
          modeOfPayment: payload.modeOfPayment,
          isWalletPayment: payload.isWalletPayment,
          remark: buildRemarkWithReceiptPayee(draft.remark, draft.receiptPayeeName) || "",
          utrNumber: payload.utrNumber,
          transactionId: payload.transactionId || payload.utrNumber,
          chequeNumber: payload.chequeNumber,
          isDiscount: payload.isDiscount,
        })
      })

      const enteredDiscount = Math.max(0, Number(discountByOrderKey[k]) || 0)
      const alreadyDiscounted = existingDiscountTotal(order)
      const draftDiscount = newPayments
        .filter((p) => p.isDiscount || p.modeOfPayment === "Discount")
        .reduce((sum, p) => sum + (Number(p.paidAmount) || 0), 0)
      const discountDelta = round2(enteredDiscount - alreadyDiscounted - draftDiscount)
      if (discountDelta > 0.001) {
        newPayments.push({
          paidAmount: discountDelta,
          paymentStatus: "PENDING",
          paymentDate: new Date(),
          modeOfPayment: "Discount",
          isDiscount: true,
          isWalletPayment: false,
          remark: "Delivery complete discount",
          receiptPhoto: [],
        })
      }

      const nurseryCode =
        String(expectedNurseryByOrderKey[k] ?? "").trim().toUpperCase() ||
        defaultNurserySiteCode(nurserySitesList)

      const orderCount = (dispatchData.orderIds || []).length
      const appLoadedLines = linesForCompleteOrder(vehicleReturnInfo.lines, order, orderCount)
      const alreadyOnVehicle =
        appLoadedLines.length > 0 || vehicleLoadedBatches(dispatchData, order).length > 0
      const orderSowBatches = orderUsesSowingStock(order)
        ? sowBatchesForOrder(sowBatchesByRow, dispatchData, order)?.batches || []
        : []
      const batchPayload = resolveBatchPayloadForOrder(
        order,
        dispatchData,
        batchNumbersByOrderKey,
        batchShedByOrderKey,
        batchStockByOrderKey,
        vehicleLoadPickByOrderKey,
        batchManualEntryByOrder,
        appLoadedLines,
        sowPickByOrder[k],
        alreadyOnVehicle ? [] : orderSowBatches
      )
      if (
        orderUsesSowingStock(order) &&
        batchPayload.batchSource === "shed_stock"
      ) {
        throw new Error(
          `Sowing crop — use sowing batch or shed load, not lagwad stock (order #${orderLabel})`
        )
      }

      const orderShedLines = vehicleReturnInfo.lines.filter(
        (l) => String(l.linkedOrderId || "") === String(oid)
      )
      const returnToShed = orderShedLines.length
        ? returnToShedPayload(shedReturnRowsByOrder[k])
        : []
      if (returnToShed.length) {
        const appBack = appShedReturnedForOrder(vehicleReturnInfo.shedReturns, oid)
        const allowed = Math.max(0, returnedQuantity - appBack)
        const sum = returnToShed.reduce((s, r) => s + r.quantity, 0)
        if (sum > allowed) {
          throw new Error(
            `Return to shed for order #${orderLabel} is ${sum}, more than the ${allowed} returned plants not yet back in a shed`
          )
        }
        if (returnToShed.some((r) => !r.pollyhouse)) {
          throw new Error(`Choose the shed for Return to shed (order #${orderLabel})`)
        }
      }

      orderUpdates.push({
        orderId: oid,
        returnedPlants: returnedQuantity,
        damagedPlants: damagedQuantity,
        returnReason: returnReasons[k] || "",
        batchNumber: batchPayload.batchNumber,
        ...(batchPayload.batchId ? { batchId: batchPayload.batchId } : {}),
        pollyhouse: batchPayload.pollyhouse || "",
        ...(batchPayload.secondaryInwardId
          ? { secondaryInwardId: batchPayload.secondaryInwardId }
          : {}),
        batchSource: batchPayload.batchSource,
        requiresPollyhouse: batchPayload.requiresPollyhouse === true,
        expectedNursery: nurseryCode,
        additionalPlants: additionalPlantCount,
        freight: (() => {
          const draft = freightByOrderKey[k] || emptyFreightDraft()
          return {
            totalAmount: Math.max(0, Number(draft.totalAmount) || 0),
            farmerSharePercent: Math.min(100, Math.max(0, Number(draft.farmerSharePercent) || 0)),
            farmerShareAmount: Math.max(0, Number(draft.farmerShareAmount) || 0),
            companyShareAmount: Math.max(0, Number(draft.companyShareAmount) || 0),
            paidBy: draft.paidBy || "FARMER",
            transporterName: draft.transporterName || "",
            vehicleNumber: draft.vehicleNumber || "",
            remark: draft.remark || "",
          }
        })(),
        basePlants,
        totalPlants,
        actions: {
          completeOrder: finalCompleteAction,
          finalStatus
        },
        ...(returnToShed.length ? { returnToShed } : {}),
        ...(newPayments.length ? { newPayments } : {})
      })
    })

    return { orderUpdates }
  }

  const buildInvoicePreviewDispatch = (previewFlag = true) => ({
    ...buildCompletePreviewDispatch(localDispatch, {
      returnedPlants,
      damagedPlants,
      paymentDraftByOrder,
      freightByOrder,
      additionalPlantInputs,
      batchNumbers,
      batchShedByOrder,
      rowKey,
      computePlantQuantities,
      getExistingReturnedPlants,
      getExistingDamagedPlants,
      getOrderPayments,
      getPaymentDraftsForOrder,
      returnReasons,
      previewFlag,
    }),
    tripRemark: "",
  })

  const handleOpenPrintPreview = () => {
    try {
      processReturnedPlants(
        localDispatch,
        returnedPlants,
        damagedPlants,
        returnReasons,
        orderActions,
        paymentDraftByOrder,
        batchNumbers,
        batchShedByOrder,
        batchStockByOrder,
        vehicleLoadPickByOrder,
        freightByOrder,
        expectedNurseryByOrder,
        nurserySites,
        discountByOrder
      )
      setInvoicePreviewDispatch(buildInvoicePreviewDispatch(true))
      setInvoicePreviewOpen(true)
    } catch (error) {
      Toast.error(error?.message || "Fix form errors before print preview")
    }
  }

  const handleCompleteOrders = async (e) => {
    e.stopPropagation()
    e.preventDefault()
    try {
      setIsLoading(true)
      const ordersForSow = localDispatch?.orderIds || []
      const sowSelectionsByRow = new Map()
      for (const order of ordersForSow) {
        const key = rowKey(order)
        const oid = apiOrderId(order)
        if (!key || !oid) continue
        const appLoaded = linesForCompleteOrder(
          vehicleReturnInfo.lines,
          order,
          ordersForSow.length
        )
        if (appLoaded.length || vehicleLoadedBatches(localDispatch, order).length) continue
        if (!orderUsesSowingStock(order)) continue
        const sowForOrder = sowBatchesForOrder(sowBatchesByRow, localDispatch, order)
        const batches = sowForOrder?.batches || []
        if (!batches.length) continue
        const pick = batches.find(
          (batch) => String(batch?.batchId || "") === String(sowPickByOrder[key]?.batchId || "")
        )
        if (!pick) {
          throw new Error(`Select sowing date and batch for order #${displayOrderNumber(order)}`)
        }
        const plants = dispatchPlantsForComplete(localDispatch, order)
        if (plants < 1) {
          throw new Error(`No plants to take from sowing for order #${displayOrderNumber(order)}`)
        }
        const rowIndex = Number(sowForOrder?.plantRowIndex) || 0
        const bucket = sowSelectionsByRow.get(rowIndex) || []
        bucket.push({
          orderId: String(oid),
          slotId: String(pick.slotId || ""),
          batchId: String(pick.batchId),
          plants,
          sowingDate: pick.sowingDate || "",
          requestNumber: pick.requestNumber || "",
          shedName: pick.shedName || "",
        })
        sowSelectionsByRow.set(rowIndex, bucket)
      }
      if (sowSelectionsByRow.size) {
        const loadInst = NetworkManager(API.PLANT_OUTWARD.SECONDARY_VEHICLE_LOAD)
        const dispatchId = String(localDispatch?._id || dispatchData?._id)
        const loadedLines = []
        for (const [plantRowIndex, rows] of sowSelectionsByRow) {
          await loadInst.request(
            {
              sowBatchSelections: rows.map(({ orderId, slotId, batchId, plants }) => ({
                orderId,
                slotId,
                batchId,
                plants,
              })),
              plantRowIndex,
              source: "SOW_READY",
              remarks: "Office complete — sowing was not loaded in the shed app",
            },
            [dispatchId]
          )
          for (const row of rows) {
            loadedLines.push({
              linkedOrderId: row.orderId,
              sowingBatchId: row.batchId,
              sowingDate: row.sowingDate,
              sowBucket: row.requestNumber,
              batchNumber: row.requestNumber,
              pollyhouse: row.shedName,
              plants: row.plants,
              stockSource: "SOW_READY",
            })
          }
        }
        setVehicleReturnInfo((prev) => ({
          ...prev,
          lines: [...(prev.lines || []), ...loadedLines],
        }))
      }
      const instance = NetworkManager(API.DISPATCHED.UPDATE_COMPLETE)
      const payload = {
        ...processReturnedPlants(
          localDispatch,
          returnedPlants,
          damagedPlants,
          returnReasons,
          orderActions,
          paymentDraftByOrder,
          batchNumbers,
          batchShedByOrder,
          batchStockByOrder,
          vehicleLoadPickByOrder,
          freightByOrder,
          expectedNurseryByOrder,
          nurserySites,
          discountByOrder
        )
      }
      const user = await instance.request(payload, [localDispatch?._id || dispatchData?._id])
      if (user?.data?.status) {
        Toast.success(user?.data?.message)
        setInvoicePreviewDispatch(buildInvoicePreviewDispatch(false))
        setInvoicePreviewOpen(true)
        onSuccess?.()
        onClose()
        const dispatchId = String(localDispatch?._id || dispatchData?._id || "")
        if (dispatchId) {
          setTimeout(() => {
            void (async () => {
              try {
                const pdfInst = NetworkManager(API.DISPATCHED.GENERATE_PDFS)
                await pdfInst.request({ types: ["complete_invoice"] }, [dispatchId])
              } catch (e) {
                console.warn("Invoice PDF auto-generate after complete:", e?.message || e)
              }
            })()
          }, 400)
        }
      }
    } catch (error) {
      console.error("Error completing orders:", error)
      const msg = error?.message || error?.response?.data?.message || ""
      if (msg && (String(msg).includes("Batch") || String(msg).includes("Shed"))) {
        Toast.error(msg)
        return
      }
      if (
        error.message &&
        (error.message.includes("Order #") ||
          error.message.includes("order #") ||
          error.message.includes("Return quantity for Order #") ||
          error.message.includes("UTR or transaction"))
      ) {
        Toast.error(error.message)
      } else {
        Toast.error(error.message || "Error processing orders")
      }
    } finally {
      setIsLoading(false)
    }
  }

  if (!open && !invoicePreviewOpen) return null

  const batchStockBlocking =
    batchStockLoading &&
    (localDispatch?.orderIds || []).some(
      (o) =>
        getBatchUiMode(o, localDispatch) === "pick_stock" && orderUsesLagwadStock(o)
    )

  const pickup0 = localDispatch?.plantsDetails?.[0]?.pickupDetails?.[0]
  const rawDefaultShadeId = pickup0?.shade != null ? String(pickup0.shade) : ""
  const defaultShadeId = /^[a-fA-F0-9]{24}$/.test(rawDefaultShadeId) ? rawDefaultShadeId : ""
  const defaultCavityId = pickup0?.cavity != null ? String(pickup0.cavity) : ""
  const defaultLinkQty =
    Number(
      localDispatch?.orderIds?.[0]?.details?.remainingPlants ??
        localDispatch?.orderIds?.[0]?.remainingPlants ??
        0
    ) || ""

  const vehicleReturns = [...(vehicleReturnInfo.shedReturns || [])].sort(
    (a, b) => new Date(b.returnedAt || 0) - new Date(a.returnedAt || 0)
  )
  const vehicleReturnTotal = vehicleReturns.reduce((s, r) => s + (Number(r.quantity) || 0), 0)
  const orderNoById = new Map(
    (localDispatch?.orderIds || []).map((o) => [String(apiOrderId(o) ?? ""), displayOrderNumber(o)])
  )
  const transportLabel = localDispatch?.transportId ?? dispatchData?.transportId ?? "—"

  return (
    <>
      {open ? (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4">
        <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
          <div className="shrink-0 border-b border-gray-200 px-3 py-2.5 sm:px-4 sm:py-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-gray-900 sm:text-lg">
                  Complete delivery · Transport {localDispatch?.transportId ?? dispatchData?.transportId}
                </h2>
                <p className="truncate text-xs text-gray-600 sm:text-sm">
                  {localDispatch?.driverName || dispatchData?.driverName || "—"} ·{" "}
                  {localDispatch?.vehicleName || dispatchData?.vehicleName || "—"}
                </p>
                {localDispatch?.isInstantPickup || dispatchData?.isInstantPickup ? (
                  <p className="mt-1 text-[11px] font-medium text-amber-800">
                    Instant order — same complete form; batch/shed prefilled from shed load
                  </p>
                ) : (
                  <p
                    className="mt-0.5 truncate text-[11px] text-gray-500"
                    title="Returned = this farmer sent plants back to nursery. Damaged = unusable, not charged. Refused = plants went to other farmers, or the vehicle came back unused.">
                    Returned = back to nursery · Damaged = unusable · Refused = other farmers or unused vehicle
                  </p>
                )}
              </div>
              {!(localDispatch?.isInstantPickup || dispatchData?.isInstantPickup) ? (
              <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
                <button
                  type="button"
                  onClick={() => setShowQuickOrderDialog(true)}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center rounded-md bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-50 sm:text-sm">
                  <Zap className="mr-1.5 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  Quick order
                </button>
                <button
                  type="button"
                  title="Only if plants went to other farmers, or the vehicle returned unused"
                  onClick={handleOpenReassignRefused}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 sm:text-sm">
                  <Repeat className="mr-1.5 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  Reassign refused
                </button>
                <button
                  type="button"
                  onClick={handleOpenAddOrderDialog}
                  disabled={isLoading}
                  className="inline-flex items-center justify-center rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50 sm:text-sm">
                  <Plus className="mr-1.5 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  Link order
                </button>
              </div>
              ) : null}
            </div>
          </div>

          {showCompleteAfterReassignPrompt ? (
            <div className="mx-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-green-300 bg-green-50 px-3 py-2 sm:mx-3">
              <p className="text-xs text-green-900 sm:text-sm">
                Reassign finished — pick lot/shed for each order (including new field orders), then
                complete delivery.
              </p>
              <button
                type="button"
                disabled={isLoading || batchStockBlocking}
                onClick={handleCompleteOrders}
                className="shrink-0 rounded-md bg-green-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-800 disabled:opacity-50">
                Complete delivery
              </button>
            </div>
          ) : null}

          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2 sm:px-3 sm:py-3">
            {vehicleReturns.length > 0 ? (
              <div className="mb-3 overflow-hidden rounded-xl border border-amber-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-amber-50 to-white px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                      <Undo2 className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">Returns on this vehicle</p>
                      <p className="text-[11px] text-gray-500">
                        {vehicleReturns.length} {vehicleReturns.length === 1 ? "return" : "returns"}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-slate-800 px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                      TID {transportLabel}
                    </span>
                    <span className="rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white">
                      {vehicleReturnTotal} plants back
                    </span>
                  </div>
                </div>
                <ul className="divide-y divide-gray-100">
                  {vehicleReturns.map((r, i) => {
                    const orderNo = orderNoById.get(String(r.orderId || ""))
                    const isWhatsApp = returnSourceLabel(r) === "WhatsApp"
                    const restoredSowing = Boolean(r.sowBucket)
                    return (
                      <li
                        key={String(r._id || i)}
                        className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 transition-colors hover:bg-amber-50/50"
                        title={r.reason || undefined}>
                        <div className="flex h-11 w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-amber-50 ring-1 ring-amber-200">
                          <span className="text-base font-bold leading-none text-amber-900">
                            {Number(r.quantity) || 0}
                          </span>
                          <span className="mt-0.5 text-[9px] font-medium uppercase tracking-wide text-amber-700">plants</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                              {orderNo ? `#${orderNo}` : "No order"}
                            </span>
                            <span className="text-sm font-medium text-gray-900">
                              {r.batchNumber ? `Batch ${r.batchNumber}` : "Batch —"}
                            </span>
                          </div>
                          <p className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-gray-600">
                            <span>from</span>
                            <span className="font-medium text-gray-800">{r.pollyhouse || "—"}</span>
                            <span className="text-gray-400">→</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                restoredSowing ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"
                              }`}>
                              {restoredSowing ? "Sowing" : "Shed"}
                            </span>
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isWhatsApp
                                ? "bg-green-600 text-white"
                                : "border border-blue-200 bg-blue-50 text-blue-800"
                            }`}>
                            {isWhatsApp ? "WhatsApp" : "Shed app"}
                          </span>
                          <span className="text-[11px] text-gray-500">{formatReturnWhen(r.returnedAt)}</span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null}
            <div
              className="space-y-2"
              key={`orders-${String(localDispatch?._id || "")}-${(localDispatch?.orderIds || []).length}-${localDispatch?.updatedAt != null ? String(localDispatch.updatedAt) : ""}`}>
              {localDispatch?.orderIds?.map((order) => {
                const k = rowKey(order)
                if (!k) return null
                const manyOrders = (localDispatch?.orderIds || []).length > 1
                const orderOpen = !manyOrders || openOrderKeys.has(k)
                const { basePlants, additionalPlants: additionalPlantCount, totalPlants } =
                  computePlantQuantities(order, additionalPlantInputs)
                const rate = Number(order.rate ?? order.details?.rate ?? 0) || 0
                const serverAdditionalPlants =
                  Number(order.details?.additionalPlants ?? order.additionalPlants ?? 0) || 0
                const additionalPlantsDelta = additionalPlantCount - serverAdditionalPlants
                const additionalAmountDelta = round2(additionalPlantsDelta * rate)
                const returnedQuantity = Number(returnedPlants[k] || 0)
                const damagedQuantity = Number(damagedPlants[k] || 0)
                const existingReturned = getExistingReturnedPlants(order)
                const existingDamaged = getExistingDamagedPlants(order)
                const maxTrackableThisBatch = Math.max(
                  0,
                  totalPlants - existingReturned - existingDamaged
                )
                const maxReturnThisBatch = Math.max(0, maxTrackableThisBatch - damagedQuantity)
                const maxDamagedThisBatch = Math.max(0, maxTrackableThisBatch - returnedQuantity)
                const undispatchedAtNursery = getUndispatchedAtNursery(order)
                const isCompleteChecked = orderActions[k]?.completeOrder !== false
                const cumulativeReturnedAfter = existingReturned + returnedQuantity
                const cumulativeDamagedAfter = existingDamaged + damagedQuantity
                const netWithFarmer = Math.max(
                  0,
                  totalPlants -
                    undispatchedAtNursery -
                    cumulativeReturnedAfter -
                    cumulativeDamagedAfter
                )

                const payments = getOrderPayments(order)
                const collected = sumCollectedPayments(payments)
                const freightDraft = freightByOrder[k] || emptyFreightDraft()
                const freightAmount = Math.max(0, Number(freightDraft.farmerShareAmount) || 0)
                const discountAmount = Math.max(0, Number(discountByOrder[k]) || 0)
                const alreadyDiscounted = existingDiscountTotal(order)
                const pendingDiscountDelta = Math.max(0, round2(discountAmount - alreadyDiscounted))
                const grossOrderValue = round2(rate * totalPlants + freightAmount)
                const returnCreditDelta = round2(returnedQuantity * rate)
                const damagedCreditDelta = round2(damagedQuantity * rate)
                const dispatchCreditsThisSubmit = round2(returnCreditDelta + damagedCreditDelta)
                const estimatedAfterSubmit = round2(
                  grossOrderValue - collected - dispatchCreditsThisSubmit - pendingDiscountDelta
                )

                const payDrafts = getPaymentDraftsForOrder(k)
                const payDraftTotal = payDrafts.reduce((s, d) => s + (Number(d.paidAmount) || 0), 0)
                const payFormExpanded = Boolean(paymentFormExpandedByOrder[k])

                const stockLines = batchStockByOrder[k] || []
                const lagwadLines = lagwadReadyLines(stockLines)
                const stockForBatchPick = lagwadLines.length ? lagwadLines : stockLines
                const batchPickGroups = batchPickGroupsFromLines(stockForBatchPick)
                const selectedGroupKey = resolveBatchGroupKey(
                  stockForBatchPick,
                  batchNumbers[k] != null ? String(batchNumbers[k]) : ""
                )
                const batchSheds = selectedGroupKey
                  ? shedsForBatchPickGroup(stockForBatchPick, selectedGroupKey)
                  : []
                const selectedShed = batchShedByOrder[k] != null ? String(batchShedByOrder[k]) : ""
                const resolvedShedUi =
                  selectedShed ||
                  (batchSheds[0]?.pollyhouse != null && batchSheds[0].pollyhouse !== "—"
                    ? String(batchSheds[0].pollyhouse).trim()
                    : "")
                const shedLagwadRow =
                  batchSheds.find((s) => s.pollyhouse === resolvedShedUi) || batchSheds[0]
                const lagwadReadyInShed = shedLagwadRow
                  ? Number(shedLagwadRow.plants) || 0
                  : linePlantQty(
                      pickStockLineForGroupAndShed(
                        stockForBatchPick,
                        selectedGroupKey,
                        resolvedShedUi
                      )
                    )
                const batchManualMode = Boolean(batchManualEntryByOrder[k])
                const bananaOrder = isBananaPlantOrder(order)
                const selectedBatchNo = batchManualMode
                  ? String(batchNumbers[k] ?? "").trim()
                  : selectedGroupKey
                const typedBatchMatch =
                  batchManualMode && selectedBatchNo
                    ? matchTypedBatchToStock(
                        stockForBatchPick,
                        selectedBatchNo,
                        selectedShed
                      )
                    : null
                const typedBatchFound = Boolean(typedBatchMatch?.line)
                const typedMatchSheds = typedBatchFound
                  ? shedsForBatchPickGroup(stockForBatchPick, typedBatchMatch.groupKey)
                  : []
                const lagwadAfterDispatch = Math.max(0, lagwadReadyInShed - totalPlants)
                const lagwadOverDispatch =
                  !batchManualMode && totalPlants > lagwadReadyInShed
                const batchUiMode = getBatchUiMode(order, localDispatch)
                const appLoadedLines = linesForCompleteOrder(
                  vehicleReturnInfo.lines,
                  order,
                  (localDispatch?.orderIds || []).length
                )
                const sowForOrder = sowBatchesForOrder(sowBatchesByRow, localDispatch, order)
                const orderSowBatches = sowForOrder?.batches || []
                const sowPick = sowPickByOrder[k] || { date: "", batchId: "" }
                const sowDates = uniqueSowDates(orderSowBatches)
                const sowBatchesForDate = sowPick.date
                  ? orderSowBatches.filter(
                      (batch) => String(batch?.sowingDate || "").trim() === sowPick.date
                    )
                  : orderSowBatches
                const vehicleLoads = vehicleLoadedBatches(localDispatch, order)
                const useSowSelect = orderCompleteUseSowSelect({
                  order,
                  appLoadedLines,
                  vehicleLoads,
                  orderSowBatches,
                })
                const showLagwadPick = orderCompleteShowLagwadPick({
                  order,
                  batchUiMode,
                  appLoadedLines,
                  useSowSelect,
                })
                const usesSowing = orderUsesSowingStock(order)
                const usesLagwad = orderUsesLagwadStock(order)
                const sowingLoaded =
                  appLoadedLines.length > 0 && appLoadedLines.some(isSowingVehicleLoadLine)
                const shedStockLinked = vehicleLoads.length > 0
                const unloadLinesForOrder =
                  appLoadedLines.length > 0
                    ? appLoadedLines
                    : vehicleReturnInfo.lines.filter(
                        (line) =>
                          String(line?.linkedOrderId || "") === String(apiOrderId(order) ?? "")
                      )
                const unlinkPlantRowIndex = Number(sowForOrder?.plantRowIndex) || 0
                const vehiclePickKey =
                  vehicleLoadPickByOrder[k] != null && String(vehicleLoadPickByOrder[k]).trim() !== ""
                    ? String(vehicleLoadPickByOrder[k])
                    : primaryVehicleLoadKey(vehicleLoads)
                const lockedVehicleRow = vehicleLoads[0]

                const orderNoLabel = displayOrderNumber(order)
                const farmerLabel = displayFarmerName(order)
                const bookedForLabel = displayBookedForName(order)
                const plantLabel = displayPlantLabel(order)
                const contactLabel = displayContact(order)
                const villageLabel = displayVillage(order)
                const headerTitle = bookedForLabel
                  ? `${orderNoLabel} · Booked by ${farmerLabel} · Booked for ${bookedForLabel}`
                  : `${orderNoLabel} · ${farmerLabel}`

                return (
                  <div
                    key={k}
                    className="rounded-lg border border-gray-200 bg-white p-2.5 shadow-sm sm:p-3">
                    <div className="flex gap-2 border-b border-gray-100 pb-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white"
                            title={`Order ${orderNoLabel}`}>
                            #{orderNoLabel}
                          </span>
                          <span
                            className="min-w-0 truncate text-sm font-semibold text-gray-900"
                            title={headerTitle}>
                            {farmerLabel}
                          </span>
                          {bookedForLabel && (
                            <span
                              className="min-w-0 truncate rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800"
                              title={`Booked by ${farmerLabel} · Booked for ${bookedForLabel}`}>
                              For {bookedForLabel}
                            </span>
                          )}
                          {(order?.isFieldReassignment || order?.details?.isFieldReassignment) && (
                            <span
                              className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                              title="Created on field from a refused delivery (no slot impact)">
                              Field order
                            </span>
                          )}
                        </div>
                        <p
                          className="mt-0.5 truncate text-xs text-gray-600"
                          title={plantLabel}>
                          {plantLabel}
                        </p>
                        <p
                          className="mt-0.5 truncate text-[11px] text-gray-500"
                          title={[contactLabel, villageLabel].filter(Boolean).join(" · ") || undefined}>
                          ₹{rate}/plant
                          {contactLabel || villageLabel
                            ? `${contactLabel ? ` · ${contactLabel}` : ""}${villageLabel ? ` · ${villageLabel}` : ""}`
                            : " · —"}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          <span className="inline-flex items-center rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-700">
                            Book {totalPlants}
                            <span className="ml-0.5 font-normal text-gray-400">({basePlants}+{additionalPlantCount})</span>
                          </span>
                          <span className="inline-flex items-center rounded border border-green-100 bg-green-50/80 px-1.5 py-0.5 text-[10px] text-green-900">
                            Ret {existingReturned}
                            {returnedQuantity > 0 ? (
                              <span className="font-semibold"> →{cumulativeReturnedAfter}</span>
                            ) : null}
                          </span>
                          <span className="inline-flex items-center rounded border border-red-100 bg-red-50/80 px-1.5 py-0.5 text-[10px] text-red-900">
                            Dmg {existingDamaged}
                            {damagedQuantity > 0 ? (
                              <span className="font-semibold"> →{cumulativeDamagedAfter}</span>
                            ) : null}
                          </span>
                          <span className="inline-flex items-center rounded border border-amber-100 bg-amber-50/90 px-1.5 py-0.5 text-[10px] text-amber-900">
                            Nursery {undispatchedAtNursery}
                          </span>
                          <span
                            className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-900"
                            title="Booked minus nursery leftover, returned, and damaged — delivered to this farmer">
                            Delivered {netWithFarmer}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1 self-start">
                        <button
                          type="button"
                          title="Quick edit rate, quantity, delivery"
                          disabled={isLoading}
                          onClick={() => setEditOrderTarget(order)}
                          className="inline-flex h-fit items-center gap-0.5 rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100 disabled:opacity-50">
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          title="Remove from this vehicle"
                          disabled={isLoading}
                          onClick={() => handleDetachOrder(apiOrderId(order))}
                          className="inline-flex h-fit items-center gap-0.5 rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100 disabled:opacity-50">
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                        {manyOrders ? (
                          <button
                            type="button"
                            onClick={() => toggleOrderOpen(k)}
                            className="inline-flex h-fit items-center gap-0.5 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100">
                            {orderOpen ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                            {orderOpen ? "Hide" : "Open"}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => toggleRow(k)}
                          className="inline-flex h-fit items-center gap-0.5 rounded border border-gray-200 bg-gray-50 px-2 py-1 text-[11px] font-medium text-gray-700 hover:bg-gray-100">
                          {expandedRows.has(k) ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          More
                        </button>
                      </div>
                    </div>

                    {orderOpen ? (
                    <>
                    <div className="mt-2 grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(220px,300px)]">
                      <div className="space-y-2">
                        <div className="grid grid-cols-3 gap-1.5 text-xs">
                          <div>
                            <label className="text-[10px] font-medium text-gray-500">Base</label>
                            <div className="mt-0.5 rounded border border-gray-200 bg-white px-1.5 py-1 text-center font-medium">
                              {basePlants}
                            </div>
                          </div>
                          <div>
                            <label className="text-[10px] font-medium text-gray-500">+Add</label>
                            <input
                              type="number"
                              min={0}
                              className="mt-0.5 w-full rounded border border-gray-200 px-1.5 py-1 text-xs"
                              value={
                                Object.prototype.hasOwnProperty.call(additionalPlantInputs, k)
                                  ? additionalPlantInputs[k]
                                  : additionalPlantCount > 0
                                    ? additionalPlantCount
                                    : ""
                              }
                              onChange={(e) => handleAdditionalPlantsChange(k, e.target.value)}
                            />
                            {additionalPlantsDelta !== 0 && (
                              <p className="mt-0.5 text-[10px] font-medium text-indigo-700">
                                {additionalPlantsDelta > 0 ? "+" : ""}
                                {additionalPlantsDelta} pl → {additionalAmountDelta >= 0 ? "+" : "−"}₹
                                {Math.abs(additionalAmountDelta).toLocaleString()}
                              </p>
                            )}
                          </div>
                          <div>
                            <label className="text-[10px] font-medium text-gray-500">Total</label>
                            <div className="mt-0.5 rounded border border-gray-200 bg-white px-1.5 py-1 text-center font-semibold">
                              {totalPlants}
                            </div>
                            <p className="mt-0.5 text-center text-[10px] text-gray-500">× ₹{rate}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-medium text-gray-600">
                              Returned to nursery
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={maxReturnThisBatch}
                              className="mt-0.5 w-full rounded border border-green-200 px-2 py-1 text-xs focus:border-green-500 focus:ring-1 focus:ring-green-500"
                              placeholder="0"
                              value={returnedQuantity || ""}
                              onChange={(e) => handleReturnedPlantsChange(k, e.target.value)}
                            />
                            <p className="mt-0.5 text-[10px] text-gray-500">
                              Max {maxReturnThisBatch}. Rest stays with this farmer ({netWithFarmer}).
                            </p>
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-gray-600">Damaged</label>
                            <input
                              type="number"
                              min={0}
                              max={maxDamagedThisBatch}
                              className="mt-0.5 w-full rounded border border-red-200 px-2 py-1 text-xs focus:border-red-500 focus:ring-1 focus:ring-red-500"
                              placeholder="0"
                              value={damagedQuantity || ""}
                              onChange={(e) => handleDamagedPlantsChange(k, e.target.value)}
                            />
                            <p className="mt-0.5 text-[10px] text-gray-500">
                              Max {maxDamagedThisBatch}. Not charged.
                            </p>
                          </div>
                        </div>
                        <ReturnToShedBlock
                          orderKey={k}
                          lines={vehicleReturnInfo.lines.filter(
                            (l) => String(l.linkedOrderId || "") === String(apiOrderId(order))
                          )}
                          sheds={vehicleReturnInfo.sheds}
                          returnedQuantity={returnedQuantity}
                          appReturned={appShedReturnedForOrder(
                            vehicleReturnInfo.shedReturns,
                            apiOrderId(order)
                          )}
                          rows={shedReturnRowsByOrder[k]}
                          onRowsChange={handleShedReturnRowsChange}
                        />
                        <div>
                          <label className="text-[11px] font-medium text-gray-600">Nursery (expected)</label>
                          <select
                            className="mt-0.5 w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                            value={expectedNurseryByOrder[k] ?? defaultNurserySiteCode(nurserySites)}
                            onChange={(e) => handleExpectedNurseryChange(k, e.target.value)}>
                            {nurserySites.length === 0 ? (
                              <option value="RB">RB</option>
                            ) : (
                              nurserySites.map((s) => (
                                <option key={s._id} value={String(s.code || "").toUpperCase()}>
                                  {s.name} ({String(s.code || "").toUpperCase()})
                                </option>
                              ))
                            )}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <label className="text-[11px] font-medium text-gray-600">
                                {usesSowing ? "Sowing batch / shed" : "Lagwad batch / shed"}
                              </label>
                              {appLoadedLines.length ? (
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    sowingLoaded
                                      ? "bg-amber-100 text-amber-900"
                                      : "bg-emerald-100 text-emerald-800"
                                  }`}>
                                  {sowingLoaded
                                    ? "Loaded from sowing (shed app)"
                                    : usesLagwad
                                      ? "Loaded from lagwad (shed app)"
                                      : "Loaded from shed app"}
                                </span>
                              ) : useSowSelect ? (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                  {plantRowCount > 1
                                    ? `Sowing · ${displayPlantLabel(order)}`
                                    : "Select sowing date"}
                                </span>
                              ) : batchUiMode === "locked_vehicle" ? (
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                  {lockedVehicleRow?.fromDispatch
                                    ? "Selected on dispatch"
                                    : "Loaded from shed app"}
                                </span>
                              ) : batchUiMode === "pick_vehicle" ? (
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-900">
                                  {vehicleLoads.some((row) => row?.fromDispatch)
                                    ? "Selected on dispatch"
                                    : "Pick shed-app load"}
                                </span>
                              ) : usesSowing && batchUiMode === "pick_stock" ? (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                  Sowing — select date &amp; batch
                                </span>
                              ) : bananaOrder ? (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                  Banana — lagwad batch required
                                </span>
                              ) : showLagwadPick && batchManualMode ? (
                                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-800">
                                  Type or select lagwad
                                </span>
                              ) : showLagwadPick ? (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                  Lagwad — select batch / shed
                                </span>
                              ) : null}
                              {showLagwadPick && !shedStockLinked ? (
                                <button
                                  type="button"
                                  disabled={isLoading}
                                  onClick={() =>
                                    setLinkShedStockOrder(normalizeDispatchOrderPlantFields(order))
                                  }
                                  className="rounded border border-amber-400 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50">
                                  Link shed stock
                                </button>
                              ) : null}
                              {unloadLinesForOrder.some((ln) => ln?.secondaryOutwardId) ? (
                                <button
                                  type="button"
                                  disabled={isLoading}
                                  onClick={() =>
                                    handleUnlinkOrderLoad(
                                      order,
                                      unloadLinesForOrder,
                                      unlinkPlantRowIndex
                                    )
                                  }
                                  className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">
                                  <Undo2 className="mr-0.5 inline h-3 w-3" />
                                  Unlink load
                                </button>
                              ) : null}
                            </div>
                            {showLagwadPick && !shedStockLinked ? (
                              <p className="mt-1 text-[10px] leading-snug text-amber-900/90">
                                {bananaOrder
                                  ? "Banana needs an existing lagwad batch — pick below, type a batch we can find, or "
                                  : "Pick from lagwad below, type a lot if needed, or "}
                                <span className="font-semibold">Link shed stock</span>
                                {bananaOrder ? " before complete." : "."}
                              </p>
                            ) : usesSowing &&
                              batchUiMode === "pick_stock" &&
                              !useSowSelect &&
                              !appLoadedLines.length ? (
                              <p className="mt-1 text-[10px] leading-snug text-amber-950/90">
                                Load plants on the vehicle from the shed app (sowing), or pick sowing
                                date and batch below when batches are listed.
                              </p>
                            ) : null}
                            {appLoadedLines.length ? (
                              <div className="mt-1 space-y-1.5">
                                {appLoadedLines.map((line, lineIndex) => (
                                  <div
                                    key={`${line.secondaryOutwardId || line.batchId || lineIndex}`}
                                    className={`rounded border px-2 py-1.5 text-xs ${
                                      isSowingVehicleLoadLine(line)
                                        ? "border-amber-200 bg-amber-50/80 text-amber-950"
                                        : "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                                    }`}
                                  >
                                    <p
                                      className={`text-[10px] font-semibold uppercase ${
                                        isSowingVehicleLoadLine(line)
                                          ? "text-amber-800"
                                          : "text-emerald-800"
                                      }`}>
                                      {isSowingVehicleLoadLine(line)
                                        ? "Loaded from sowing. Complete does not take stock again."
                                        : "Already taken in the shed app. Complete does not take it again."}
                                    </p>
                                    {String(line.pollyhouse || "").trim() ? (
                                      <div className="mt-0.5">
                                        <span className="text-emerald-700">Shed: </span>
                                        <span className="font-medium">
                                          {String(line.pollyhouse).trim()}
                                        </span>
                                      </div>
                                    ) : null}
                                    {line.sowingDate ? (
                                      <div className="mt-0.5">
                                        <span className="text-emerald-700">Sowing date: </span>
                                        <span className="font-medium">{String(line.sowingDate)}</span>
                                      </div>
                                    ) : null}
                                    {line.sowBucket || line.batchNumber ? (
                                      <div className="mt-0.5">
                                        <span className="text-emerald-700">
                                          {line.sowingDate ? "Sowing batch: " : "Batch: "}
                                        </span>
                                        <span className="font-medium">
                                          {String(line.sowBucket || line.batchNumber)}
                                        </span>
                                      </div>
                                    ) : null}
                                    {!line.sowingDate && line.secondaryInwardDate ? (
                                      <div className="mt-0.5">
                                        <span className="text-emerald-700">Batch date: </span>
                                        <span className="font-medium">
                                          {new Date(line.secondaryInwardDate).toLocaleDateString("en-IN", {
                                            timeZone: "Asia/Kolkata",
                                            day: "numeric",
                                            month: "short",
                                            year: "numeric",
                                          })}
                                        </span>
                                      </div>
                                    ) : null}
                                    {Number(line.plants) > 0 ? (
                                      <div className="mt-0.5">
                                        <span className="text-emerald-700">Loaded: </span>
                                        <span className="font-medium">
                                          {Number(line.plants).toLocaleString("en-IN")} plants
                                        </span>
                                      </div>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            ) : useSowSelect ? (
                              <div className="mt-1 space-y-1.5">
                                {plantRowCount > 1 ? (
                                  <p className="text-[10px] font-medium leading-snug text-amber-950">
                                    {displayPlantLabel(order)} sheds and batches only
                                  </p>
                                ) : null}
                                <div>
                                  <label className="text-[10px] font-medium text-amber-900/80">
                                    Sowing date
                                  </label>
                                  <select
                                    className="mt-0.5 w-full rounded border border-amber-300 bg-white px-2 py-1 text-xs"
                                    value={sowPick.date}
                                    onChange={(e) => {
                                      const date = e.target.value
                                      setSowPickByOrder((prev) => ({
                                        ...prev,
                                        [k]: { date, batchId: "" },
                                      }))
                                    }}
                                  >
                                    <option value="">Select sowing date</option>
                                    {sowDates.map((date) => (
                                      <option key={date} value={date}>
                                        {date}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="text-[10px] font-medium text-amber-900/80">
                                    Sowing batch
                                  </label>
                                  <select
                                    className="mt-0.5 w-full rounded border border-amber-300 bg-white px-2 py-1 text-xs disabled:bg-gray-100"
                                    value={sowPick.batchId}
                                    disabled={!sowPick.date}
                                    onChange={(e) => {
                                      const batchId = e.target.value
                                      setSowPickByOrder((prev) => ({
                                        ...prev,
                                        [k]: { date: sowPick.date, batchId },
                                      }))
                                    }}
                                  >
                                    <option value="">
                                      {sowPick.date ? "Select batch" : "Select sowing date first"}
                                    </option>
                                    {sowBatchesForDate.map((batch) => (
                                      <option key={batch.batchId} value={batch.batchId}>
                                        {[
                                          batch.requestNumber,
                                          batch.shedName,
                                          Number(batch.availablePlants) > 0
                                            ? `${Number(batch.availablePlants).toLocaleString("en-IN")} plants`
                                            : "",
                                        ]
                                          .filter(Boolean)
                                          .join(" · ") || batch.batchId}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            ) : batchUiMode === "locked_vehicle" ? (
                              <div className="mt-1 rounded border border-emerald-200 bg-emerald-50/80 px-2 py-1.5 text-xs text-emerald-950">
                                <div>
                                  <span className="text-emerald-700">Batch: </span>
                                  <span className="font-medium">
                                    {String(lockedVehicleRow?.batchNumber ?? "—")}
                                  </span>
                                </div>
                                {String(lockedVehicleRow?.pollyhouse ?? "").trim() ? (
                                  <div className="mt-0.5">
                                    <span className="text-emerald-700">Shed: </span>
                                    <span className="font-medium">
                                      {String(lockedVehicleRow.pollyhouse).trim()}
                                    </span>
                                  </div>
                                ) : null}
                                {Number(lockedVehicleRow?.plants) > 0 ? (
                                  <div className="mt-0.5">
                                    <span className="text-emerald-700">Loaded: </span>
                                    <span className="font-medium">
                                      {Number(lockedVehicleRow.plants).toLocaleString("en-IN")}{" "}
                                      plants
                                    </span>
                                  </div>
                                ) : null}
                              </div>
                            ) : batchUiMode === "pick_vehicle" ? (
                              (() => {
                                const vehicleBatchOptions =
                                  uniqueBatchNumbersFromVehicleLoads(vehicleLoads)
                                const vehicleBatch =
                                  resolveBatchGroupKey(
                                    vehicleLinesFromLoads(vehicleLoads),
                                    selectedBatchNo
                                  ) ||
                                  vehicleBatchOptions[0]?.groupKey ||
                                  ""
                                const vehicleSheds = vehicleShedRollupsForBatch(
                                  vehicleLoads,
                                  vehicleBatch
                                )
                                const vehicleShedValue =
                                  selectedShed ||
                                  (vehicleSheds.length === 1
                                    ? vehicleSheds[0].pollyhouse
                                    : "")
                                return (
                                  <div className="mt-1 space-y-1.5">
                                    <div>
                                      <label className="text-[10px] font-medium text-emerald-900/80">
                                        Batch
                                      </label>
                                      <select
                                        disabled
                                        className="mt-0.5 w-full rounded border border-emerald-300 bg-gray-50 px-2 py-1 text-xs"
                                        value={vehicleBatch}
                                        onChange={(e) =>
                                          handleVehicleBatchChange(k, e.target.value, vehicleLoads)
                                        }>
                                        {vehicleBatchOptions.map((g) => (
                                          <option key={g.groupKey} value={g.groupKey}>
                                            {batchPickGroupLabel(g, vehicleLinesFromLoads(vehicleLoads))}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    {vehicleBatch && vehicleSheds.length === 1 ? (
                                      <p className="text-[11px] text-emerald-950">
                                        Shed:{" "}
                                        <span className="font-semibold">
                                          {shedPickLabel(vehicleSheds[0])}
                                        </span>
                                      </p>
                                    ) : vehicleBatch && vehicleSheds.length > 1 ? (
                                      <div>
                                        <label className="text-[10px] font-medium text-emerald-900/80">
                                          Shed
                                        </label>
                                        <select
                                          disabled
                                          className="mt-0.5 w-full rounded border border-emerald-300 bg-gray-50 px-2 py-1 text-xs"
                                          value={vehicleShedValue}
                                          onChange={(e) =>
                                            handleVehicleShedChange(
                                              k,
                                              e.target.value,
                                              vehicleLoads,
                                              vehicleBatch
                                            )
                                          }>
                                          <option value="">Select shed</option>
                                          {vehicleSheds.map((sh) => (
                                            <option key={sh.pollyhouse} value={sh.pollyhouse}>
                                              {shedPickLabel(sh)}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    ) : null}
                                  </div>
                                )
                              })()
                            ) : showLagwadPick && (batchManualMode || batchPickGroups.length === 0) ? (
                              <div className="mt-1 space-y-1.5">
                                <div>
                                  <label className="text-[10px] font-medium text-slate-700">
                                    {bananaOrder
                                      ? "Lagwad batch (select or type — must exist)"
                                      : "Lagwad batch (select or type)"}
                                  </label>
                                  <input
                                    type="text"
                                    className={`mt-0.5 w-full rounded border bg-white px-2 py-1 text-xs ${
                                      selectedBatchNo && typedBatchFound
                                        ? "border-emerald-400"
                                        : selectedBatchNo && bananaOrder
                                          ? "border-red-400"
                                          : selectedBatchNo
                                            ? "border-amber-300"
                                            : "border-slate-300"
                                    }`}
                                    placeholder={
                                      batchStockLoading
                                        ? "Loading…"
                                        : bananaOrder
                                          ? "Type an existing lagwad batch"
                                          : "e.g. SB-19 or lot number"
                                    }
                                    value={selectedBatchNo}
                                    disabled={batchStockLoading}
                                    onChange={(e) =>
                                      handleManualBatchTextChange(k, e.target.value, stockLines)
                                    }
                                  />
                                </div>
                                {typedBatchFound && typedMatchSheds.length === 1 ? (
                                  <p className="text-[11px] text-emerald-800">
                                    Found in lagwad · shed{" "}
                                    <span className="font-semibold">
                                      {shedPickLabel(typedMatchSheds[0])}
                                    </span>
                                  </p>
                                ) : typedBatchFound && typedMatchSheds.length > 1 ? (
                                  <div>
                                    <label className="text-[10px] font-medium text-emerald-900/80">
                                      Shed
                                    </label>
                                    <select
                                      className="mt-0.5 w-full rounded border border-emerald-300 bg-white px-2 py-1 text-xs"
                                      value={selectedShed}
                                      disabled={batchStockLoading}
                                      onChange={(e) => handleBatchShedChange(k, e.target.value)}>
                                      <option value="">Select shed</option>
                                      {typedMatchSheds.map((sh) => (
                                        <option key={sh.pollyhouse} value={sh.pollyhouse}>
                                          {shedPickLabel(sh)}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ) : selectedBatchNo ? (
                                  <p
                                    className={`text-[10px] leading-snug ${
                                      bananaOrder ? "font-semibold text-red-800" : "text-amber-800"
                                    }`}>
                                    {bananaOrder
                                      ? "Not in lagwad — banana must use an existing batch."
                                      : "Not in lagwad list — will save as lot number (no stock deduction)."}
                                  </p>
                                ) : bananaOrder ? (
                                  <p className="text-[10px] text-amber-900/85">
                                    Banana batch is required. Type a number we can match, or pick from the list.
                                  </p>
                                ) : (
                                  <p className="text-[10px] text-slate-600">
                                    Optional. Type a lot if needed — we check whether it exists in lagwad.
                                  </p>
                                )}
                                {!typedBatchFound ? (
                                  <div>
                                    <label className="text-[10px] font-medium text-slate-700">
                                      Shed (optional)
                                    </label>
                                    <input
                                      type="text"
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                      placeholder="Polyhouse / shed name"
                                      value={selectedShed}
                                      disabled={batchStockLoading}
                                      onChange={(e) =>
                                        handleManualShedTextChange(k, e.target.value)
                                      }
                                    />
                                  </div>
                                ) : null}
                                {batchPickGroups.length > 0 ? (
                                  <button
                                    type="button"
                                    disabled={isLoading || batchStockLoading}
                                    onClick={() => switchToLagwadBatchPick(k, stockLines)}
                                    className="w-full rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50">
                                    Pick from lagwad list instead
                                  </button>
                                ) : !batchStockLoading ? (
                                  <button
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() =>
                                      setLinkShedStockOrder(
                                        normalizeDispatchOrderPlantFields(order)
                                      )
                                    }
                                    className="w-full rounded border border-amber-400 bg-amber-100/80 px-2 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-200/80 disabled:opacity-50">
                                    Link shed stock from lagwad
                                  </button>
                                ) : null}
                              </div>
                            ) : showLagwadPick ? (
                              <div className="mt-1 space-y-1.5">
                                <div>
                                  <label className="text-[10px] font-medium text-amber-900/80">
                                    Lagwad batch
                                  </label>
                                  <select
                                    className="mt-0.5 w-full rounded border border-amber-200 bg-amber-50/50 px-2 py-1 text-xs"
                                    value={selectedGroupKey || ""}
                                    disabled={batchStockLoading}
                                    onChange={(e) =>
                                      handleBatchNumberChange(k, e.target.value, stockLines)
                                    }>
                                    <option value="">
                                      {batchStockLoading
                                        ? "Loading…"
                                        : bananaOrder
                                          ? "Select lagwad batch (required)"
                                          : "Select lagwad batch"}
                                    </option>
                                    {batchPickGroups.map((g) => (
                                      <option key={g.groupKey} value={g.groupKey}>
                                        {batchPickGroupLabel(g, stockForBatchPick)}
                                      </option>
                                    ))}
                                    <option value={MANUAL_BATCH_PICK_KEY}>
                                      {bananaOrder
                                        ? "Type batch to check…"
                                        : "Enter batch manually…"}
                                    </option>
                                  </select>
                                </div>
                                {selectedGroupKey && batchSheds.length === 1 ? (
                                  <p className="text-[11px] text-amber-950">
                                    Shed:{" "}
                                    <span className="font-semibold">
                                      {shedPickLabel(batchSheds[0])}
                                    </span>
                                  </p>
                                ) : selectedGroupKey && batchSheds.length > 1 ? (
                                  <div>
                                    <label className="text-[10px] font-medium text-amber-900/80">
                                      Shed
                                    </label>
                                    <select
                                      className="mt-0.5 w-full rounded border border-amber-200 bg-white px-2 py-1 text-xs"
                                      value={selectedShed}
                                      disabled={batchStockLoading}
                                      onChange={(e) =>
                                        handleBatchShedChange(k, e.target.value)
                                      }>
                                      <option value="">Select shed</option>
                                      {batchSheds.map((sh) => (
                                        <option key={sh.pollyhouse} value={sh.pollyhouse}>
                                          {shedPickLabel(sh)}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ) : null}
                                {selectedGroupKey && lagwadReadyInShed > 0 ? (
                                  <p
                                    className={`text-[10px] leading-snug ${
                                      lagwadOverDispatch ? "font-semibold text-red-800" : "text-amber-900/85"
                                    }`}>
                                    Lagwad ready in shed:{" "}
                                    {lagwadReadyInShed.toLocaleString("en-IN")} · this order:{" "}
                                    {totalPlants.toLocaleString("en-IN")} · after dispatch:{" "}
                                    {lagwadAfterDispatch.toLocaleString("en-IN")}
                                    {lagwadOverDispatch
                                      ? " (order exceeds lagwad in this shed)"
                                      : ""}
                                  </p>
                                ) : selectedGroupKey ? (
                                  <p className="text-[10px] text-amber-800/80">
                                    No lagwad qty listed for this batch/shed — confirm manually.
                                  </p>
                                ) : null}
                              </div>
                            ) : null}
                            {showLagwadPick && batchStockLoading ? (
                              <p className="mt-1 text-[10px] text-gray-400">Loading lagwad stock…</p>
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <label className="text-[11px] font-medium text-gray-600">Discount (₹)</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="mt-0.5 w-full rounded border border-violet-200 bg-violet-50/60 px-2 py-1 text-xs"
                              placeholder="0"
                              value={discountByOrder[k] != null ? discountByOrder[k] : "0"}
                              onChange={(e) => handleDiscountChange(k, e.target.value)}
                            />
                            <p className="mt-0.5 text-[10px] text-violet-800">
                              Accountant must approve.
                            </p>
                          </div>
                        </div>
                        <OrderCompleteFreightReadout farmerDraft={freightDraft} showSlip={false} />
                        <div className="grid grid-cols-1 gap-2">
                          <div className="min-w-0">
                            <label className="text-[11px] font-medium text-gray-600">Note</label>
                            <input
                              type="text"
                              className="mt-0.5 w-full rounded border border-gray-200 px-2 py-1 text-xs"
                              placeholder="Reason"
                              value={returnReasons[k] || ""}
                              onChange={(e) => handleReasonChange(k, e.target.value)}
                            />
                          </div>
                        </div>
                        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-800">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 rounded border-gray-300 text-green-600 focus:ring-green-500"
                            checked={isCompleteChecked}
                            onChange={(e) => handleActionChange(k, "completeOrder", e.target.checked)}
                          />
                          <Check className="h-3 w-3 shrink-0 text-green-600" />
                          <span>
                            Complete order if nothing left at nursery
                            {undispatchedAtNursery === 0
                              ? ` (${netWithFarmer} stay with this farmer)`
                              : ""}
                          </span>
                        </label>
                      </div>

                      <div className="rounded-md border border-blue-100 bg-blue-50/90 p-2 text-xs text-blue-950">
                        <h4 className="text-[11px] font-bold uppercase tracking-wide text-blue-900/90">
                          Summary
                        </h4>
                        <dl className="mt-1.5 space-y-1 text-[11px] text-blue-900/95">
                          <div className="flex justify-between gap-1 leading-tight">
                            <dt className="text-blue-800/90">At nursery</dt>
                            <dd className="shrink-0 font-semibold">{undispatchedAtNursery}</dd>
                          </div>
                          <div className="flex justify-between gap-1 leading-tight">
                            <dt className="text-blue-800/90">Delivered to this farmer</dt>
                            <dd className="shrink-0 font-semibold">{netWithFarmer}</dd>
                          </div>
                          <div className="my-1 border-t border-blue-200/70" />
                          <div className="flex justify-between gap-1 leading-tight">
                            <dt>Gross (qty×rate)</dt>
                            <dd className="text-right">
                              ₹{grossOrderValue.toLocaleString()}
                              <span className="block font-normal text-[10px] text-blue-800/80">
                                {totalPlants} pl × ₹{rate}
                                {freightAmount > 0 ? ` + freight ₹${freightAmount.toLocaleString()}` : ""}
                              </span>
                            </dd>
                          </div>
                          {additionalPlantsDelta !== 0 && (
                            <div className="flex justify-between gap-1 leading-tight text-indigo-900">
                              <dt>Δ +Add vs saved</dt>
                              <dd>
                                {additionalPlantsDelta > 0 ? "+" : ""}
                                {additionalPlantsDelta} pl → {additionalAmountDelta >= 0 ? "+" : "−"}₹
                                {Math.abs(additionalAmountDelta).toLocaleString()}
                              </dd>
                            </div>
                          )}
                          <div className="flex justify-between gap-1 leading-tight">
                            <dt>Paid (collected)</dt>
                            <dd>₹{collected.toLocaleString()}</dd>
                          </div>
                          {discountAmount > 0 && (
                            <div className="flex justify-between gap-1 leading-tight text-violet-900">
                              <dt>Discount</dt>
                              <dd>
                                −₹{discountAmount.toLocaleString()}
                                {pendingDiscountDelta > 0 ? (
                                  <span className="block text-end font-normal text-[10px] opacity-90">
                                    +₹{pendingDiscountDelta.toLocaleString()} pending approval
                                  </span>
                                ) : (
                                  <span className="block text-end font-normal text-[10px] opacity-90">
                                    already on order
                                  </span>
                                )}
                              </dd>
                            </div>
                          )}
                          {returnedQuantity > 0 ? (
                            <div className="flex justify-between gap-1 leading-tight text-green-800">
                              <dt>Return credit</dt>
                              <dd>
                                −₹{returnCreditDelta.toLocaleString()}
                                <span className="block text-end font-normal text-[10px] opacity-90">
                                  {returnedQuantity} pl × ₹{rate}
                                </span>
                              </dd>
                            </div>
                          ) : null}
                          {damagedQuantity > 0 ? (
                            <div className="flex justify-between gap-1 leading-tight text-red-800/90">
                              <dt>Damage credit</dt>
                              <dd>
                                −₹{damagedCreditDelta.toLocaleString()}
                                <span className="block text-end font-normal text-[10px] opacity-90">
                                  {damagedQuantity} pl × ₹{rate}
                                </span>
                              </dd>
                            </div>
                          ) : null}
                          {dispatchCreditsThisSubmit > 0 ? (
                            <div className="flex justify-between gap-1 border-t border-blue-200/60 pt-0.5 text-[10px] font-medium leading-tight text-blue-900/90">
                              <dt>Credits total</dt>
                              <dd>−₹{dispatchCreditsThisSubmit.toLocaleString()}</dd>
                            </div>
                          ) : null}
                          <div className="flex justify-between gap-1 font-semibold leading-tight">
                            <dt>Balance after submit</dt>
                            <dd>₹{estimatedAfterSubmit.toLocaleString()}</dd>
                          </div>
                        </dl>
                        <p className="mt-1.5 line-clamp-2 text-[10px] leading-snug text-blue-800/75">
                          Gross uses total plants (+Add). Credits use only this leg’s returned & damaged.
                          New payments stay Pending until the accountant dashboard.
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-gray-100 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentFormExpandedByOrder((prev) => ({ ...prev, [k]: !payFormExpanded }))
                        }
                        className="text-xs font-semibold text-indigo-700 hover:text-indigo-900">
                        {payFormExpanded ? "Hide payment form" : "Add Payment"}
                      </button>
                      {payDraftTotal > 0 ? (
                        <span className="ml-2 inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-900">
                          ₹{payDraftTotal.toLocaleString()} in {payDrafts.filter((d) => Number(d.paidAmount) > 0).length} payment
                          {payDrafts.filter((d) => Number(d.paidAmount) > 0).length !== 1 ? "s" : ""}
                        </span>
                      ) : null}
                      {payFormExpanded && (
                        <div className="mt-3 rounded-md border border-gray-200 bg-[#fafafa] p-3">
                          <CompactPaymentForm
                            order={order.details ? { ...order.details, ...order } : order}
                            user={user}
                            balanceDue={Math.max(0, estimatedAfterSubmit)}
                            loading={isLoading || paymentReceiptBusy || paymentOcrBusy}
                            hideSubmit
                            drafts={payDrafts}
                            onDraftsChange={(drafts) => setPaymentDraftsForOrder(k, drafts)}
                            onUploadReceiptFile={uploadPaymentReceiptFiles}
                            onApplyOcr={applyOcrToPaymentDraft}
                          />
                          <p className="mt-2 text-xs leading-snug text-gray-600">
                            Saved with delivery submit · all new payments stay{" "}
                            <span className="font-medium">Pending</span>
                          </p>
                        </div>
                      )}
                    </div>

                    {expandedRows.has(k) && (
                      <div className="mt-2 rounded-md border border-gray-200 bg-gray-50/80 p-2 text-xs text-gray-700">
                        <p className="font-semibold text-gray-900">
                          Order #{orderNoLabel} · {farmerLabel}
                        </p>
                        <p className="mt-0.5 text-[11px] text-gray-600">{plantLabel}</p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-3">
                          <div>
                            <h5 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                              Amounts
                            </h5>
                            <p className="mt-0.5">Total: {order.total ?? order.details?.total ?? "—"}</p>
                            <p>Paid: {order["Paid Amt"] ?? "—"}</p>
                            <p>Remaining: {order["remaining Amt"] ?? "—"}</p>
                          </div>
                          <div>
                            <h5 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                              Delivery
                            </h5>
                            <p className="mt-0.5">Window: {order.Delivery ?? order.details?.deliveryDate ?? "—"}</p>
                            <p>Booked: {order.orderDate ?? order.details?.orderDate ?? "—"}</p>
                          </div>
                          <div>
                            <h5 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                              Sales
                            </h5>
                            <p className="mt-0.5">{order.details?.salesPerson?.name || "—"}</p>
                            <p className="text-gray-500">{order.details?.salesPerson?.phoneNumber || ""}</p>
                          </div>
                        </div>
                        {payments.length > 0 && (
                          <div className="mt-3">
                            <h5 className="font-medium text-gray-900">Payments on file</h5>
                            <ul className="mt-1 flex flex-col gap-1.5">
                              {payments.map((p, i) => {
                                const mongoId = apiOrderId(order)
                                const canTransferLine =
                                  hasPaymentAccess &&
                                  mongoId &&
                                  isPlantFarmerOrderForPaymentTransfer(order) &&
                                  transferableFarmerPlantPayments([p]).length === 1
                                return (
                                  <li
                                    key={p._id || i}
                                    className="flex flex-wrap items-center gap-2 rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-700">
                                    <span>
                                      ₹{p.paidAmount} · {p.paymentStatus}
                                      {p.modeOfPayment ? ` · ${p.modeOfPayment}` : ""}
                                    </span>
                                    {canTransferLine && p._id ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPaymentTransferSourceId(String(mongoId))
                                          setPaymentTransferPaymentId(String(p._id))
                                          setPaymentTransferOpen(true)
                                        }}
                                        className="rounded-md border border-amber-600 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-950 shadow-sm hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
                                        Order transfer
                                      </button>
                                    ) : null}
                                  </li>
                                )
                              })}
                            </ul>
                          </div>
                        )}
                        <div className="mt-3 rounded border border-gray-100 bg-gray-50 p-2 text-xs">
                          <span className="font-medium">Status preview: </span>
                          {undispatchedAtNursery > 0
                            ? "READY_FOR_DISPATCH (plants still at nursery)"
                            : !isCompleteChecked
                              ? "PARTIALLY_COMPLETED (complete unchecked)"
                              : `COMPLETED — ${netWithFarmer} delivered to this farmer`}
                        </div>
                      </div>
                    )}
                    </>
                    ) : null}
                  </div>
                )
              })}
            </div>

            <VehiclePlantLoad dispatch={localDispatch} />
            <div className="mt-3">
              <OrderCompleteFreightReadout
                dispatchId={localDispatch?._id || dispatchData?._id}
                showFarmer={false}
              />
            </div>
          </div>

          <div className="shrink-0 border-t border-gray-200 bg-gray-50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-gray-600">
                This submit — returned to nursery:{" "}
                {Object.values(returnedPlants).reduce((s, q) => s + Number(q || 0), 0)} · damaged:{" "}
                {Object.values(damagedPlants).reduce((s, q) => s + Number(q || 0), 0)}
                . Leftover plants stay delivered to the original farmer.
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isLoading}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleOpenPrintPreview}
                  disabled={isLoading || batchStockBlocking}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50">
                  Preview / Print
                </button>
                <button
                  type="button"
                  onClick={handleCompleteOrders}
                  disabled={isLoading || batchStockBlocking}
                  className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium text-white ${
                    isLoading || batchStockBlocking
                      ? "bg-gray-400"
                      : "bg-green-600 hover:bg-green-700"
                  }`}>
                  {isLoading && (
                    <svg
                      className="-ml-1 mr-2 h-4 w-4 animate-spin text-white"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24">
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                  )}
                  Process orders
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      ) : null}

      {showAddOrderDialog && (
        <ReplaceOrderDialog
          open={showAddOrderDialog}
          onClose={handleCloseAddOrderDialog}
          dispatchId={localDispatch?._id || dispatchData?._id}
          defaultCavityId={defaultCavityId}
          defaultShadeId={defaultShadeId}
          defaultDispatchQuantity={defaultLinkQty}
          onLinked={() => {
            void refreshAfterDispatchOrderChange()
          }}
        />
      )}

      <QuickOrderDialog
        open={showQuickOrderDialog}
        onClose={() => setShowQuickOrderDialog(false)}
        dispatchId={String(localDispatch?._id || dispatchData?._id || "")}
        dispatchLabel={`Dispatch #${localDispatch?.transportId ?? dispatchData?.transportId ?? "—"}`}
        dispatchSnapshot={localDispatch || dispatchData}
        autoSlotSelection
        onSuccess={() => {
          setShowQuickOrderDialog(false)
          void refreshAfterDispatchOrderChange()
        }}
      />

      <RefusedReassignDialog
        open={showReassignDialog}
        onClose={() => setShowReassignDialog(false)}
        dispatchData={localDispatch || dispatchData}
        onSuccess={(opts) => {
          setShowReassignDialog(false)
          void refreshAfterDispatchOrderChange().then(() => {
            if (opts?.completeAfterReassign) {
              setShowCompleteAfterReassignPrompt(true)
            }
          })
        }}
      />

      <PaymentTransferDialog
        open={paymentTransferOpen}
        onClose={() => {
          setPaymentTransferOpen(false)
          setPaymentTransferSourceId(null)
          setPaymentTransferPaymentId(null)
        }}
        initialSourceOrderId={paymentTransferSourceId || undefined}
        initialPaymentId={paymentTransferPaymentId || undefined}
        onSuccess={() => {
          if (typeof onSuccess === "function") onSuccess()
        }}
      />

      <EditOrderModal
        open={Boolean(editOrderTarget)}
        order={editOrderTarget ? orderForEditModal(editOrderTarget) : null}
        onClose={() => setEditOrderTarget(null)}
        onSuccess={async () => {
          setEditOrderTarget(null)
          const rid = localDispatch?._id || dispatchData?._id
          if (rid) await refreshDispatchPayload(String(rid))
          Toast.success("Order updated")
        }}
      />

      <CompleteInvoicePDF
        open={invoicePreviewOpen}
        onClose={() => {
          setInvoicePreviewOpen(false)
          setInvoicePreviewDispatch(null)
        }}
        dispatchData={invoicePreviewDispatch}
      />

      <LinkShedStockDialog
        open={Boolean(linkShedStockOrder)}
        order={linkShedStockOrder}
        dispatchId={String(localDispatch?._id || dispatchData?._id || "")}
        dispatchSnapshot={localDispatch || dispatchData}
        defaultPlants={
          linkShedStockOrder
            ? computePlantQuantities(linkShedStockOrder, additionalPlantInputs).totalPlants
            : ""
        }
        onClose={() => setLinkShedStockOrder(null)}
        onLinked={async () => {
          const rid = String(localDispatch?._id || dispatchData?._id || "")
          if (rid) {
            await refreshDispatchPayload(rid)
          }
          setLinkShedStockOrder(null)
        }}
      />
    </>
  )
}

export default OrderCompleteDialog
