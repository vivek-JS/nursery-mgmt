import React, { useState, useEffect, useRef, useLayoutEffect, useMemo, lazy, Suspense } from "react"
import { Joyride, STATUS } from "react-joyride"

const OrderMapView = lazy(() => import("../Dispatch/components/OrderMapView"))
import ReactDOM from "react-dom"
import {
  CheckIcon,
  XIcon,
  RefreshCw,
  Search,
  ChevronDown,
  X,
  CalendarRange,
  Filter,
  ArrowUpDown,
  FileImage,
  Star,
  Truck,
} from "lucide-react"
import DatePicker from "react-datepicker"
import "react-datepicker/dist/react-datepicker.css"
import { API, NetworkManager } from "network/core"
import { PageLoader, ExcelExport } from "components"
import DrawerExportButton from "components/DrawerExportButton"
import { ordersListToTable } from "components/ExcelExport/ExcelExport"
import DeliveryDateBadge from "components/DeliveryDateBadge"
import DeliveryDateChangesInfo from "components/DeliveryDateChangesInfo"
import { VoiceNoteChip, VoiceNoteList } from "components/orders/VoiceNotes"
import { formatDeliveryDateDisplay } from "utils/deliveryDateDisplay"
import {
  formatOrderDateDisplay,
  formatWatiTemplateDate,
  formatWatiDeliveryFinalSecondDate,
  sameIstCalendarDay,
  ORDER_DATE_DISPLAY_FORMAT,
  WATI_TEMPLATE_DATE_FORMAT,
} from "utils/istDateFormat"
import {
  deliveryDateToIstMoment,
  slotDayEndMoment,
  slotDayStartMoment,
} from "utils/istSlotDate"
import {
  getAgriDeliveryChallanUrl,
  openOrGenerateAgriDeliveryChallan,
} from "utils/agriDeliveryChallan"
import SplitOrderDialog from "../Dispatch/components/SplitOrderDialog"
import { OrderStatusPickerPortal, OrderStatusTrigger } from "./OrderStatusPicker"
import moment from "moment"
import debounce from "lodash.debounce"
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Box,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Drawer,
  TextField,
  Button,
  FormControl,
  FormControlLabel,
  FormLabel,
  InputLabel,
  Select,
  MenuItem,
  Radio,
  RadioGroup,
  Switch,
  CircularProgress,
  LinearProgress
} from "@mui/material"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import DownloadPDFButton from "./OrdereRecipt"
import { getPlantLineItemsFromOrder } from "./plantLineItemsDisplay"
import DispatchForm from "./DispatchedForm"
import DispatchList from "./DispatchedList"
import FleetAssignmentPanel from "components/fleet/FleetAssignmentPanel"
import { emptyFleetAssignment } from "components/fleet/fleetPickersUtils"
import AddAgriSalesOrderForm from "../inventory/AddAgriSalesOrderForm"
import AgriOrderDetailModal from "../inventory/components/agri-order-detail/AgriOrderDetailModal"
import AgriMerchantSaleReturnDialog from "../inventory/components/agri-order-detail/AgriMerchantSaleReturnDialog"
import AgriOrdersToolbar from "./components/AgriOrdersToolbar"
import RamAgriPendingReturnsPanel from "../inventory/components/RamAgriPendingReturnsPanel"
import WhatsAppOrderPendingPanel from "../order/WhatsAppOrderPendingPanel"
import { RamAgriTableHeader, RamAgriTableRowCells } from "./RamAgriOrdersTableCells"
import {
  canEditAgriSalesOrderRow,
  formatAgriDisplayOrderKey,
  isRamAgriOrderRow,
} from "./agriSalesOrderEditPrefill"
import { isRamAgriMaster, isAgriLockedRole } from "../../../workspace/agriAccess"
import { isLinkedGiftAgriOrder } from "utils/dispatchOrderGifts"
import OrderTimeline from "components/OrderTimeline"
import { Toast } from "helpers/toasts/toastHelper"
import CompactPaymentForm from "components/payments/CompactPaymentForm"
import { defaultPaymentDraft } from "components/payments/paymentFormDefaults"
import { FaUser, FaCreditCard, FaEdit, FaFileAlt, FaWhatsapp, FaCopy, FaExchangeAlt } from "react-icons/fa"
import ConfirmDialog from "components/Modals/ConfirmDialog"
import BulkPaymentEntryDialog from "components/Modals/BulkPaymentEntryDialog"
import PaymentTransferDialog from "components/Modals/PaymentTransferDialog"
import PaymentQRModal from "components/Modals/PaymentQRModal"
import PaymentCompleteDialog, {
  paymentHasBankRef,
  paymentsFromAddResponse,
} from "components/payments/PaymentCompleteDialog"
import AttachmentViewerModal, { resolvePaymentMediaUrl } from "components/Modals/AttachmentViewerModal"
import { transferableFarmerPlantPayments } from "features/accountant-dashboard/farmerPlantPaymentTransfer.utils"
import axiosInstance from "services/axiosConfig"
import { getStatementMatchPresentation, checkOutcomeAsPaymentShape } from "lib/bankMatchLabels"
import {
  useCanAddPayment,
  useHasPaymentAccess,
  useIsOfficeAdmin,
  useIsSuperAdmin,
  useCanChangeOrderStatus,
  useIsAccountant,
  useIsAccountantAssistant,
  useIsDealer,
  useDealerWallet,
  useDealerWalletById,
  useUserData,
  useIsDispatchManager
} from "utils/roleUtils"
import { useWorkspace } from "workspace/WorkspaceContext"
import {
  isWhatsappMessagingDisabled,
  setWhatsappMessagingDisabled,
  isWhatsappUnlimitedTestEnabled,
  setWhatsappUnlimitedTestEnabled,
} from "utils/whatsappMessagingPref"
import { getCavityDisplayLabel, getCavityIdString } from "utils/cavityDisplay"
import {
  extractUpiFromReceiptImageUrl,
  mergeUpiOcrIntoPaymentState,
  ocrDataHasAmount,
  buildRemarkWithReceiptPayee
} from "utils/upiReceiptOcr"
import { watiPlantAndSubtypeParams, isMergedSubtypePlaceholder, deliveryFinalSecondPlantSubtypeParams, isBananaPlantOrder } from "utils/watiPlantDisplay"
import { TableVirtuoso, Virtuoso } from "react-virtuoso"
import { useFillViewportHeight } from "hooks/useFillViewportHeight"
import OrderEditPanel from "./OrderEditPanel"
import OrderRaisingIntakePanel from "./OrderRaisingIntakePanel"
import OrderSowingDetailsPanel from "./OrderSowingDetailsPanel"
import OrderCollectionEntries from "./OrderCollectionEntries"
import { isNotSownOrder, resolveOrderSowStatus, sowRemainingPlants } from "./orderSowStatus"
import CollectionExcessPopup, { fetchCollectionExcessWithFallback } from "../order/CollectionExcessPopup"
import OwnSowingDateChoice from "../order/OwnSowingDateChoice"
import { SOW_LABEL, fmtNum } from "../order/ExcessBatchCoverDialog"
import {
  buildOrderEditState,
  hasOrderEditChanges,
  parseDeltaInput,
  applyOrderForToPatch,
  getTrayOptionId,
  getTrayOptionLabel,
  resolveTrayLabelById,
  emptyOrderForEditShape,
  isPastCalendarDate,
  orderEditDeliveryDateChanged,
  stripUnchangedOrderEditFields,
  startOfTodayMoment,
  isSlotEndOnOrAfterToday,
  formatSplitAttributionLineage,
  pickSubtypeChangeSlot,
} from "./orderEditUtils"
import {
  buildCopyOrderPrefillFromRow,
  saveCopyOrderPrefill,
  dispatchCopyOrderOpen,
} from "utils/copyOrderPrefill"
import {
  buildTransferCancelRemark,
  buildTransferOrderPrefillFromRow,
  canTransferOrderToFarmer,
  getTransferSourceFarmerName,
} from "utils/transferOrderPrefill"
import TransferOrderToFarmerDialog from "components/Modals/TransferOrderToFarmerDialog"

/** User-visible order dates in table/modals — e.g. 15-June 2025 (IST calendar day). */
const ORDER_DATE_DISPLAY = ORDER_DATE_DISPLAY_FORMAT
/** WATI order placed/accepted template dates — e.g. 15-June-2026 */
const WATI_FARMER_MSG_DATE = WATI_TEMPLATE_DATE_FORMAT
const ORDER_DATETIME_DISPLAY = "D-MMMM YYYY HH:mm"
const DASHBOARD_ORDERS_PAGE_SIZE = 10

/** Location dropdown may pass a string or { state, stateName } object — always render a string. */
function locationFieldLabel(value) {
  if (value == null || value === "") return ""
  if (typeof value === "string" || typeof value === "number") return String(value).trim()
  if (typeof value === "object" && !Array.isArray(value)) {
    return String(value.stateName ?? value.state ?? value.label ?? value.name ?? "").trim()
  }
  return String(value).trim()
}

function normalizeOrderForLocationFields(orderFor) {
  if (!orderFor || typeof orderFor !== "object" || Array.isArray(orderFor)) return orderFor
  const o = { ...orderFor }
  for (const [idKey, nameKey] of [
    ["state", "stateName"],
    ["district", "districtName"],
    ["taluka", "talukaName"]
  ]) {
    if (o[idKey] != null && typeof o[idKey] === "object") {
      const label = locationFieldLabel(o[idKey])
      o[idKey] = label
      if (!o[nameKey]) o[nameKey] = label
    }
    if (o[nameKey] != null && typeof o[nameKey] === "object") {
      const label = locationFieldLabel(o[nameKey])
      o[nameKey] = label
      if (!o[idKey]) o[idKey] = label
    }
  }
  if (o.village != null && typeof o.village === "object") {
    o.village = locationFieldLabel(o.village)
  }
  return o
}

/** Comma-separated village → … for book-for beneficiary block on order. */
function formatBookForLocation(orderFor) {
  if (!orderFor || typeof orderFor !== "object") return ""
  const normalized = normalizeOrderForLocationFields(orderFor)
  const parts = [
    locationFieldLabel(normalized.village),
    locationFieldLabel(normalized.talukaName || normalized.taluka),
    locationFieldLabel(normalized.districtName || normalized.district),
    locationFieldLabel(normalized.stateName || normalized.state)
  ].filter((p) => p !== "")
  return parts.join(", ")
}

/** API may return orderFor as object or (legacy) JSON string. */
function normalizeOrderFor(orderFor) {
  if (orderFor == null) return null
  if (typeof orderFor === "object" && !Array.isArray(orderFor)) return orderFor
  if (typeof orderFor === "string") {
    const t = orderFor.trim()
    if (!t || t === "null" || t === "undefined") return null
    try {
      const p = JSON.parse(t)
      return p && typeof p === "object" && !Array.isArray(p) ? p : null
    } catch {
      return null
    }
  }
  return null
}

/**
 * Plants billed at `rate` after returns + damage (aligned with GET /order/payments and accountant dashboard).
 */
/** Receipt / screenshot URLs on an order payment row (same shape as accountant payments table). */
function orderPaymentReceiptUrls(payment) {
  const receipts = Array.isArray(payment?.receiptPhoto) ? payment.receiptPhoto : []
  const shots = Array.isArray(payment?.screenshots) ? payment.screenshots : []
  return [...receipts, ...shots].filter(Boolean)
}

function computeBillablePlantsForAmount({
  numberOfPlants,
  additionalPlants,
  totalPlants,
  returnedPlants,
  damagedPlants,
}) {
  const base = Number(numberOfPlants) || 0
  const add = Number(additionalPlants) || 0
  const gross =
    totalPlants != null && Number.isFinite(Number(totalPlants))
      ? Number(totalPlants)
      : base + add
  const ret = Number(returnedPlants) || 0
  const dmg = Number(damagedPlants) || 0
  return Math.max(0, gross - ret - dmg)
}

/** Shed fully loaded this order on its vehicle (order.vehicleLoaded). */
const VehicleLoadedIcon = ({ details, size = 12 }) => {
  if (!details?.vehicleLoaded) return null
  const at = details.vehicleLoadedAt ? moment(details.vehicleLoadedAt).format("DD/MM/YYYY HH:mm") : ""
  const qty = Number(details.vehicleLoadedQuantity) || 0
  return (
    <span
      className="inline-flex items-center"
      title={`Vehicle loaded${qty ? ` · ${qty} plants` : ""}${at ? ` · ${at}` : ""}`}>
      <Truck size={size} color="#15803d" />
    </span>
  )
}

/** Maps orderStatus to CSS class suffix: READY_FOR_DISPATCH → ready-for-dispatch (all underscores → hyphens). */
const toStatusBadgeCssClass = (status) => {
  if (status == null || status === "") return "unknown"
  return String(status).toLowerCase().replace(/_/g, "-")
}

/** Farmer brings seed (raising / mixed) — green corner on list rows. */
const isRaisingSeedOrder = (row) => {
  const sp = row?.details?.sowingPlan || row?.sowingPlan || null
  if (!sp) return false
  const src = String(sp.seedSource || "").toUpperCase()
  return src === "RAISING" || src === "MIXED" || Number(sp.raisingSeedPackets) > 0
}

/** Statuses where base plant quantity must not be edited (enforced in API as well). */
const STATUSES_BLOCK_QUANTITY_EDIT = new Set([
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
])

const canEditOrderPlantQuantity = (orderStatus) =>
  orderStatus != null && !STATUSES_BLOCK_QUANTITY_EDIT.has(String(orderStatus))

/** Short labels for order status chips / grid (Farmer orders table). */
const ORDER_STATUS_LABELS = {
  PENDING: "Pending",
  ACCEPTED: "Accepted",
  ASSIGNED: "Assigned",
  FARM_READY: "Ready to farm",
  READY_FOR_DISPATCH: "Ready for dispatch",
  DISPATCH_PROCESS: "Dispatch in progress",
  DISPATCHED: "Dispatched",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
  TEMPORARY_CANCELLED: "Temp. cancelled",
  PROCESSING: "Processing",
  PARTIALLY_COMPLETED: "Partially completed",
}

function formatWhatsAppInr(n) {
  const x = Number(n)
  return Number.isFinite(x) ? x.toFixed(2) : "0.00"
}

function withMrPrefix(name) {
  const raw = String(name || "").split(" · ")[0].trim()
  if (!raw || raw === "N/A") return "Mr. Farmer"
  if (/^mr\.?\s/i.test(raw)) return raw
  return `Mr. ${raw}`
}

/** WATI accept / dispatch / farm-ready preview text (dashboard). */
function buildDashboardFarmerOrdersWatiPreviewText(watiDialogOrder, watiDialogMode) {
  if (!watiDialogOrder) return ""
  const rawFarmer = watiDialogOrder.details?.farmer
  const f = Array.isArray(rawFarmer) ? rawFarmer[0] : rawFarmer
  const orderFor = normalizeOrderFor(watiDialogOrder.details?.orderFor)
  const name = withMrPrefix(
    orderFor?.name || f?.name || watiDialogOrder.farmerName?.split?.(" · ")?.[0] || "Farmer"
  )
  const village = orderFor?.village || f?.village || "N/A"
  const taluka =
    orderFor?.talukaName ||
    orderFor?.taluka ||
    f?.talukaName ||
    f?.taluka ||
    "N/A"
  const plantType =
    watiDialogOrder.plantType?.split?.(" -> ")?.[0] || watiDialogOrder.details?.plantName?.name || "Plants"
  const subtype =
    watiDialogOrder.plantType?.split?.(" -> ")?.[1] || watiDialogOrder.details?.plantSubtype?.name || "N/A"
  const { plantParam, subtypeParam } = watiPlantAndSubtypeParams(plantType, subtype)
  const isPapayaOrder = /papaya/i.test(`${plantType} ${subtype}`)
  const watiPlantBlock = isPapayaOrder
    ? `🌱 रोप: *Papaya*`
    : isMergedSubtypePlaceholder(subtypeParam)
      ? `🌱 रोप: *${plantParam}*`
      : `🌱 रोप प्रकार: *${plantParam}*
🔖 उप-प्रकार: *${subtypeParam}*`
  const orderCode =
    watiDialogOrder.order ??
    watiDialogOrder.details?.orderId ??
    watiDialogOrder.details?.publicOrderCode ??
    "N/A"
  const fmtWati = (d) => formatWatiTemplateDate(d, "N/A")
  const fmt = (d) => formatOrderDateDisplay(d, "N/A")

  if (watiDialogMode === "farmReady") {
    const delivery =
      watiDialogOrder.details?.deliveryDate ||
      watiDialogOrder.deliveryDate ||
      watiDialogOrder.Delivery ||
      null
    const { plant: frPlant, subtype: frSubtype } = deliveryFinalSecondPlantSubtypeParams(
      isPapayaOrder ? "Papaya" : plantType,
      subtype
    )
    const plantLine =
      frSubtype && frSubtype !== "N/A" ? `${frPlant} - ${frSubtype}` : frPlant
    return `नमस्कार ${name} 🌱
तुमचं शेत ${plantLine} रोप लागवडीसाठी तयार आहे का?
तुमचा ऑर्डर आयडी: ${orderCode}
तुमची डिलिव्हरी तारीख ${formatWatiDeliveryFinalSecondDate(delivery)} ही आहे.
शेत तयार असल्यास खालील "शेत तयार आहे." बटन दाबा.
तारीख बदलायची असल्यास "दुसरी तारीख निवडा" बटन दाबा.
काही अडचण किंवा अजून काही बदल असल्यास
📞 7218186452 या नंबरवर संपर्क करा.
धन्यवाद 🙏`
  }

  if (watiDialogMode === "dispatch") {
    const hist = watiDialogOrder.details?.dispatchHistory || []
    const latest = hist.length > 0 ? hist[hist.length - 1] : null
    const totalDispatched =
      hist.reduce((s, h) => s + (Number(h.quantity) || 0), 0) ||
      (watiDialogOrder.orderStatus === "DISPATCHED"
        ? watiDialogOrder.totalPlants || watiDialogOrder.quantity || 0
        : 0)
    const driverContactBlock = isPapayaOrder
      ? `कृपया ड्रायव्हरशी संपर्क साधा.
📞 ड्रायव्हर नंबर: {{3}}
धन्यवाद.`
      : `🚛 ड्रायव्हर तपशील:
👨 ड्रायव्हर नाव: ${latest?.driverName || "N/A"}
🚚 वाहन क्रमांक: ${latest?.vehicleName || "N/A"}
📅 डिस्पॅच तारीख: ${fmt(latest?.date)}
आभार! 🙏
डिलिव्हरी बाबत कृपया ड्रायव्हरशी संपर्क करावा.`
    return `🚚 नमस्कार ${name}
आपली रोपांची ऑर्डर यशस्वीरित्या रवाना करण्यात आली आहे.
📝 ऑर्डर / डिस्पॅच तपशील:
🆔 ऑर्डर आयडी: ${orderCode}
👤 नाव: *${name}*
🏡 गाव: *${village}*
📍 तालुका: *${taluka}*
${watiPlantBlock}
🌿 पाठवलेली एकूण रोपे: *${totalDispatched}*
${driverContactBlock}`
  }

  const paid =
    watiDialogOrder.details?.payment?.filter((p) => p.paymentStatus === "COLLECTED")
      .reduce((s, p) => s + (p.paidAmount || 0), 0) || 0
  const totalPlants =
    watiDialogOrder.totalPlants ??
    (watiDialogOrder.quantity || 0) + (watiDialogOrder.additionalPlants || 0)
  const total = (watiDialogOrder.rate || 0) * totalPlants
  const rem = total - paid
  const booking =
    watiDialogOrder.details?.orderBookingDate ||
    watiDialogOrder.orderBookingDate ||
    watiDialogOrder.details?.createdAt ||
    null
  const delivery =
    watiDialogOrder.details?.deliveryDate ||
    watiDialogOrder.deliveryDate ||
    watiDialogOrder.Delivery ||
    "To be confirmed"
  const bookingLine = `📅 बुकिंग तारीख:
 *${fmtWati(booking)}*`
  const deliveryLine = isPapayaOrder
    ? `🚚 डिलिव्हरी: *${fmtWati(delivery)}*`
    : `🚚 डिलिव्हरी तारीख:
 *${fmtWati(delivery)}*`
  return `👋 नमस्कार *${name}*
आपली ऑर्डर प्लेस झाली आहे!:

📝 ऑर्डर तपशील:
🆔 ऑर्डर आयडी: *${orderCode}*
👤 नाव: *${name}*
🏡 गाव: *${village}*
📍 तालुका: *${taluka}*
${watiPlantBlock}
🌿 बुक केलेली एकूण रोपे: *${totalPlants}*

💰 पेमेंट तपशील:
प्रति रोप दर: *₹${formatWhatsAppInr(watiDialogOrder.rate || 0)}*
एकूण रक्कम: *₹${formatWhatsAppInr(total)}*
प्राप्त रक्कम: *₹${formatWhatsAppInr(paid)}*
शिल्लक रक्कम: *₹${formatWhatsAppInr(rem)}*

${bookingLine}

${deliveryLine}

आपली ऑर्डर मध्ये काही बदल असल्यास आम्हाला कळवा.
आभार! 🙏
राम बायोटेक,
7276386452`
}

function defaultFarmReadyCampaignName() {
  return `Farm Ready ${moment().format("DD MMM YYYY HH:mm")}`
}

const FARM_READY_WHATSAPP_COOLDOWN_HOURS = 72

function isWithinFarmReadyWhatsappCooldown(sentAt) {
  if (!sentAt) return false
  const sent = moment(sentAt)
  if (!sent.isValid()) return false
  return moment().diff(sent, "hours", true) < FARM_READY_WHATSAPP_COOLDOWN_HOURS
}

function formatFarmReadyWhatsappResendAvailableAt(sentAt) {
  return moment(sentAt).add(FARM_READY_WHATSAPP_COOLDOWN_HOURS, "hours").format("DD/MM/YYYY HH:mm")
}

function formatWhatsappFarmerReplyAction(action) {
  const map = {
    button_farm_ready: "शेत तयार आहे",
    button_reschedule: "दुसरी तारीख निवडा",
    delivery_rescheduled: "Date rescheduled",
    farm_ready_confirmed_reply: "Farm ready confirmed",
  }
  return map[action] || action || "—"
}

function WhatsappCampaignStatsBar({ stats, plannedCount = 0 }) {
  if (!stats) return null
  const chips = [
    { key: "total", label: "Total", value: stats.total ?? 0, cls: "bg-gray-100 text-gray-800" },
    { key: "sent", label: "Sent", value: stats.sent ?? 0, cls: "bg-blue-100 text-blue-800" },
    { key: "delivered", label: "Delivered", value: stats.delivered ?? 0, cls: "bg-green-100 text-green-800" },
    { key: "read", label: "Read", value: stats.read ?? 0, cls: "bg-emerald-100 text-emerald-900" },
    { key: "replied", label: "Replied", value: stats.replied ?? 0, cls: "bg-amber-100 text-amber-900" },
    { key: "failed", label: "Failed", value: stats.failed ?? 0, cls: "bg-red-100 text-red-800" },
  ]
  return (
    <div className="flex flex-wrap gap-1.5 items-center">
      {plannedCount > 0 ? (
        <span className="text-[10px] text-gray-500 mr-1">Planned: {plannedCount}</span>
      ) : null}
      {chips.map((c) =>
        c.value > 0 || c.key === "total" ? (
          <span
            key={c.key}
            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${c.cls}`}>
            {c.label}: {c.value}
          </span>
        ) : null
      )}
    </div>
  )
}

function formatFarmReadyDateCell(farmReadyDate) {
  if (farmReadyDate == null || farmReadyDate === "" || farmReadyDate === "-") return "-"
  const raw = Array.isArray(farmReadyDate) ? farmReadyDate[0] : farmReadyDate
  if (!raw) return "-"
  return formatOrderDateDisplay(raw, "-")
}

/** Human-readable reason when farm-ready send is blocked for one row; null = allowed. */
function getFarmReadyWhatsappDisableReasonForRow(row, unlimitedResend = false) {
  if (!row) {
    return "Select an order first"
  }
  if (row?.isAgriSalesOrder || row?.details?.isRamAgriProduct) {
    return "Farm-ready WhatsApp is not available for Ram Agri / Agri Sales orders"
  }
  if (row?.details?.dealerOrder) {
    return "Farm-ready WhatsApp is not available for dealer orders"
  }

  const st = String(row?.orderStatus || "").trim()
  if (st !== "ACCEPTED") {
    const label = st.replace(/_/g, " ").toLowerCase() || "unknown"
    return `Farm-ready WhatsApp is only for Accepted orders (current: ${label})`
  }

  if (!unlimitedResend && row?.details?.whatsappFarmReadySentAt) {
    if (isWithinFarmReadyWhatsappCooldown(row.details.whatsappFarmReadySentAt)) {
      return `Farm-ready WhatsApp sent recently — can send again after ${formatFarmReadyWhatsappResendAvailableAt(row.details.whatsappFarmReadySentAt)} (72-hour wait)`
    }
  }

  const plantType =
    row.plantType?.split?.(" -> ")?.[0] ||
    row?.details?.plantName?.name ||
    row?.crop ||
    ""
  const subtype =
    row.plantType?.split?.(" -> ")?.[1] ||
    row?.details?.plantSubtype?.name ||
    ""
  if (!isBananaPlantOrder(plantType, subtype)) {
    return "Farm-ready WhatsApp is only available for Banana (केळी) orders"
  }

  return null
}

/** Amber farm-ready send icon — ACCEPTED Banana orders only (manual send). */
function rowEligibleForFarmReadyWhatsapp(row, unlimitedResend = false) {
  return getFarmReadyWhatsappDisableReasonForRow(row, unlimitedResend) == null
}

/** Rows from selection that can receive farm-ready WhatsApp. */
function getEligibleFarmReadyWhatsappRows(selectedRowsList, unlimitedResend = false) {
  return (selectedRowsList || []).filter(
    (row) => getFarmReadyWhatsappDisableReasonForRow(row, unlimitedResend) == null
  )
}

/** @param {Map} [selectedRowsMap] — uses all selected rows for bulk eligibility */
function getFarmReadyWhatsappDisableReason(selectedRowsList, unlimitedResend = false, selectedRowsMap = null) {
  const list =
    selectedRowsList?.length > 0
      ? selectedRowsList
      : selectedRowsMap instanceof Map
        ? Array.from(selectedRowsMap.values())
        : []
  if (list.length === 0) {
    return "Select an order first"
  }
  const eligible = getEligibleFarmReadyWhatsappRows(list, unlimitedResend)
  if (eligible.length === 0) {
    return (
      getFarmReadyWhatsappDisableReasonForRow(list[0], unlimitedResend) ||
      "No selected orders are eligible for farm-ready WhatsApp"
    )
  }
  return null
}

function farmReadyWhatsappBulkHint(selectedRowsList, unlimitedResend = false) {
  const list = selectedRowsList || []
  if (list.length <= 1) return null
  const eligible = getEligibleFarmReadyWhatsappRows(list, unlimitedResend)
  if (eligible.length === 0) return null
  if (eligible.length === list.length) {
    return `Will send farm-ready WhatsApp to ${eligible.length} selected orders`
  }
  return `Will send to ${eligible.length} of ${list.length} selected (${list.length - eligible.length} skipped — ineligible or already sent)`
}

function FarmerOrderWhatsappRowActions({
  row,
  whatsappMessagingEnabled,
  whatsappUnlimitedResend,
  onOpenWatiDialog,
  onOpenFarmReadyWhatsapp,
}) {
  if (row?.isAgriSalesOrder || row?.details?.isRamAgriProduct || row?.details?.dealerOrder) {
    return null
  }

  return (
    <>
      <span className="inline-flex items-center gap-0.5">
        {whatsappMessagingEnabled &&
          (whatsappUnlimitedResend || !row.details?.whatsappAcceptedSentAt) &&
          row.orderStatus === "ACCEPTED" && (
          <button
            type="button"
            title={
              row.details?.whatsappAcceptedSentAt
                ? "WhatsApp: resend accept (test)"
                : "WhatsApp: order accepted (order_accpeted_revamped)"
            }
            onClick={(e) => {
              e.stopPropagation()
              onOpenWatiDialog("accept", row)
            }}
            className="p-0.5 rounded text-green-600 hover:bg-green-50"
          >
            <FaWhatsapp className="w-4 h-4" />
          </button>
        )}
        {whatsappMessagingEnabled && rowEligibleForFarmReadyWhatsapp(row, whatsappUnlimitedResend) && (
          <button
            type="button"
            title={
              row.details?.whatsappFarmReadySentAt
                ? isWithinFarmReadyWhatsappCooldown(row.details.whatsappFarmReadySentAt)
                  ? `Farm-ready WhatsApp sent ${moment(row.details.whatsappFarmReadySentAt).format("DD/MM/YYYY HH:mm")} — resend after ${formatFarmReadyWhatsappResendAvailableAt(row.details.whatsappFarmReadySentAt)}`
                  : "WhatsApp: resend farm ready (delivery_final_second)"
                : "WhatsApp: farm ready (delivery_final_second)"
            }
            onClick={(e) => {
              e.stopPropagation()
              if (onOpenFarmReadyWhatsapp) {
                onOpenFarmReadyWhatsapp(row)
              } else {
                onOpenWatiDialog("farmReady", row)
              }
            }}
            className="p-0.5 rounded text-amber-600 hover:bg-amber-50"
          >
            <FaWhatsapp className="w-4 h-4" />
          </button>
        )}
        {whatsappMessagingEnabled &&
          (whatsappUnlimitedResend || !row.details?.whatsappDispatchSentAt) &&
          (row.orderStatus === "DISPATCHED" || row.orderStatus === "DISPATCH_PROCESS") &&
          ((row.details?.dispatchHistory || []).length > 0 || row.orderStatus === "DISPATCHED") && (
          <button
            type="button"
            title={
              row.details?.whatsappDispatchSentAt
                ? "WhatsApp: resend dispatch (test)"
                : "WhatsApp: dispatched"
            }
            onClick={(e) => {
              e.stopPropagation()
              onOpenWatiDialog("dispatch", row)
            }}
            className="p-0.5 rounded text-sky-600 hover:bg-sky-50"
          >
            <span className="text-sm leading-none" aria-hidden>🚚</span>
            <FaWhatsapp className="w-3.5 h-3.5 inline ml-px" />
          </button>
        )}
      </span>
      <span className="inline-flex items-center gap-0.5 flex-wrap">
        {row.details?.whatsappAcceptedSentAt && (
          <span
            className="text-[9px] px-1 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold"
            title={`Accept WhatsApp sent ${moment(row.details.whatsappAcceptedSentAt).format("DD/MM/YYYY HH:mm")}${
              row.details.whatsappAcceptedMessageKey
                ? ` · ${row.details.whatsappAcceptedMessageKey}`
                : ""
            }`}>
            WA✓
          </span>
        )}
        {row.details?.whatsappFarmReadySentAt && (
          <span
            className="text-[9px] px-1 py-0.5 rounded bg-amber-100 text-amber-900 font-bold"
            title={`Farm-ready WhatsApp sent ${moment(row.details.whatsappFarmReadySentAt).format("DD/MM/YYYY HH:mm")}${
              row.details.whatsappFarmReadyMessageKey
                ? ` · ${row.details.whatsappFarmReadyMessageKey}`
                : ""
            }`}>
            FR✓
          </span>
        )}
        {row.details?.farmReadyWhatsappConfirmedAt && (
          <span
            className="text-[9px] px-1 py-0.5 rounded bg-lime-100 text-lime-900 font-bold"
            title={`Farmer confirmed farm ready via WhatsApp ${moment(row.details.farmReadyWhatsappConfirmedAt).format("DD/MM/YYYY HH:mm")}`}>
            शेत✓
          </span>
        )}
        {row.details?.revivedViaFarmerWhatsappAt && (
          <span
            className="text-[9px] px-1 py-0.5 rounded bg-violet-100 text-violet-900 font-bold"
            title={`Farmer revived order via WhatsApp ${moment(row.details.revivedViaFarmerWhatsappAt).format("DD/MM/YYYY HH:mm")}${
              row.details.revivedViaFarmerWhatsappFromStatus
                ? ` (from ${row.details.revivedViaFarmerWhatsappFromStatus})`
                : ""
            }`}>
            WA↺
          </span>
        )}
        {row.details?.whatsappDispatchSentAt && (
          <span
            className="text-[9px] px-1 py-0.5 rounded bg-sky-100 text-sky-900 font-bold"
            title={`Dispatch WhatsApp sent ${moment(row.details.whatsappDispatchSentAt).format("DD/MM/YYYY HH:mm")}${
              row.details.whatsappDispatchMessageKey
                ? ` · ${row.details.whatsappDispatchMessageKey}`
                : ""
            }`}>
            🚚✓
          </span>
        )}
      </span>
    </>
  )
}

/** English label for status in Marathi dialogs/toasts (uses ORDER_STATUS_LABELS; ASSIGNED → Accepted). */
function orderStatusEnglishLabel(status) {
  const u = String(status || "").toUpperCase()
  if (!u) return "—"
  if (u === "ASSIGNED") return ORDER_STATUS_LABELS.ACCEPTED
  return (
    ORDER_STATUS_LABELS[u] ||
    String(status || "")
      .replace(/_/g, " ")
      .trim() ||
    "—"
  )
}

/** History rows for slot rollover / WhatsApp reschedule store { bookingSlot, deliveryDate }. */
function formatOrderEditHistoryValue(value) {
  if (value == null || value === "") return "Not set"
  if (value instanceof Date) return formatOrderDateDisplay(value)
  if (typeof value === "object") {
    const hasSlotPair =
      Object.prototype.hasOwnProperty.call(value, "bookingSlot") ||
      Object.prototype.hasOwnProperty.call(value, "deliveryDate")
    if (hasSlotPair) {
      const dateLabel =
        value.deliveryDate != null && value.deliveryDate !== ""
          ? formatOrderDateDisplay(value.deliveryDate, "")
          : ""
      if (dateLabel && dateLabel !== "[object Object]") return dateLabel
      return "Slot updated"
    }
    try {
      return JSON.stringify(value)
    } catch {
      return "—"
    }
  }
  return String(value)
}

/** Legacy name — keep so older edits / tooling that still reference it do not trip no-undef. */
const orderStatusMrShort = orderStatusEnglishLabel

const FARMER_ORDER_STATUS_EDIT_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "DISPATCHED", label: "Dispatched" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "TEMPORARY_CANCELLED", label: "Temp. cancelled" },
]

/** Extra workflow statuses for office / super / admin (same API gate as basic options). */
const FARMER_ORDER_STATUS_ADMIN_EXTRA_OPTIONS = [
  { value: "FARM_READY", label: "Farm ready" },
  { value: "READY_FOR_DISPATCH", label: "Ready for dispatch" },
  { value: "DISPATCH_PROCESS", label: "Dispatch process" },
  { value: "COMPLETED", label: "Completed" },
  { value: "PARTIALLY_COMPLETED", label: "Partially completed" },
]

const FARMER_ORDER_STATUS_ADMIN_EDIT_OPTIONS = [
  ...FARMER_ORDER_STATUS_EDIT_OPTIONS,
  ...FARMER_ORDER_STATUS_ADMIN_EXTRA_OPTIONS.filter(
    (o) => !FARMER_ORDER_STATUS_EDIT_OPTIONS.some((b) => b.value === o.value)
  ),
]

const FARMER_ORDER_STATUS_SELECTABLE = new Set([
  "PENDING",
  "ACCEPTED",
  "DISPATCHED",
  "CANCELLED",
  "TEMPORARY_CANCELLED",
  "FARM_READY",
  "READY_FOR_DISPATCH",
  "DISPATCH_PROCESS",
  "COMPLETED",
  "PARTIALLY_COMPLETED",
])

const DASHBOARD_STATUS_FILTER_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "ASSIGNED", label: "Assigned" },
  { value: "FARM_READY", label: "Farm ready" },
  { value: "READY_FOR_DISPATCH", label: "Ready for dispatch" },
  { value: "DISPATCH_PROCESS", label: "Dispatch process" },
  { value: "DISPATCHED", label: "Dispatched" },
  { value: "COMPLETED", label: "Completed" },
  { value: "PARTIALLY_COMPLETED", label: "Partially completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "TEMPORARY_CANCELLED", label: "Temp. cancelled" },
  { value: "REJECTED", label: "Rejected" },
]

const SPLIT_ELIGIBLE_STATUSES = new Set(["ACCEPTED", "FARM_READY", "READY_FOR_DISPATCH"])

function canShowSplitOrderAction(row) {
  if (row?.isAgriSalesOrder || row?.details?.isRamAgriProduct) return false
  if (!SPLIT_ELIGIBLE_STATUSES.has(String(row?.orderStatus || "").toUpperCase())) return false
  return (row?.details?.remainingPlants ?? row?.["remaining Plants"] ?? 0) > 1
}

function buildSplitOrderDialogPayload(row) {
  const d = row.details || {}
  return {
    _id: row.details?.orderid,
    orderId: row.order,
    farmer: row.details?.farmer,
    farmerName: row.farmerName,
    plantName: { name: row.plantType?.split(" -> ")?.[0] },
    plantSubtype: { name: row.plantType?.split(" -> ")?.[1] },
    numberOfPlants: row.quantity,
    remainingPlants: row.details?.remainingPlants ?? row["remaining Plants"],
    dealer: d.dealer,
    dealerOrder: d.dealerOrder,
    salesPerson: d.salesPerson,
    details: d,
  }
}

function splitOrderLineageTooltip(row) {
  const hist = row?.details?.splitHistory?.[0]
  if (!row?.details?.isSplit) return ""
  const parentNum = hist?.relatedOrderNumber ?? "—"
  const lineage = formatSplitAttributionLineage(hist)
  return lineage
    ? `Split from #${parentNum} · ${lineage}`
    : `Split order — parent #${parentNum}`
}

function farmerOrderStatusSelectValue(orderStatus) {
  const cur = String(orderStatus || "").toUpperCase()
  if (cur === "ASSIGNED") return "ACCEPTED"
  if (FARMER_ORDER_STATUS_SELECTABLE.has(cur)) return cur
  return ""
}

function farmerOrderStatusSelectCurrentHint(orderStatus) {
  const cur = String(orderStatus || "").toUpperCase()
  if (!cur) return "—"
  if (cur === "ASSIGNED" || FARMER_ORDER_STATUS_SELECTABLE.has(cur)) return null
  return (
    ORDER_STATUS_LABELS[cur] ||
    String(orderStatus || "")
      .replace(/_/g, " ")
      .trim() ||
    "—"
  )
}

const ORDER_CELL_PILL =
  "inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none whitespace-nowrap"

function UnsownSowButton({ disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      title="Check excess sowing, or show that plants are not available"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className="inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
      Sow
    </button>
  )
}

/** Matches `<th>` count in farmer orders table (incl. Actions). */
const getFarmerOrdersTableColumnCount = ({
  showAgriSalesOrders,
  hidePaymentDetails,
  viewMode,
}) => {
  if (showAgriSalesOrders) {
    let n = 12 // checkbox + #, order, order date, customer, products, delivery, qty, rate, dispatch, status, actions
    if (!hidePaymentDetails) n += 1 // merged amount / payment
    return n
  }
  let n = 0
  if (showAgriSalesOrders) n += 1
  if (
    viewMode !== "booking" &&
    viewMode !== "pending" &&
    viewMode !== "accepted" &&
    viewMode !== "cancelled" &&
    !showAgriSalesOrders
  )
    n += 1
  n += 8 // SR, Order, Farmer, Plant, Delivery, Qty, Rate, Amount
  if (!(showAgriSalesOrders && hidePaymentDetails)) n += 1
  if (showAgriSalesOrders) n += 1
  n += 3 // Status + Remark + Actions
  return n
}

/** Merge two API order rows by id; primary list wins on duplicate (e.g. DISPATCH_PROCESS kept over duplicate). */
const mergeOrdersByIdPrimaryFirst = (primary, secondary) => {
  const map = new Map()
  for (const row of primary || []) {
    if (row?.id != null) map.set(String(row.id), row)
  }
  for (const row of secondary || []) {
    const key = row?.id != null ? String(row.id) : null
    if (key && !map.has(key)) map.set(key, row)
  }
  return Array.from(map.values())
}

/**
 * Query params for GET /order/getOrders (Farmer orders regular tabs).
 * Keeps list fetch, load-more, refresh, and tab-count requests aligned.
 */
function buildRegularOrderListParams({
  viewMode,
  startDate,
  endDate,
  debouncedSearchTerm,
  orderDateRangeBy,
  selectedSalesPerson,
  /** True when selectedSalesPerson is a DEALER row from the All sales & dealers list. */
  selectedSalesPersonIsDealer = false,
  selectedVillage,
  selectedDistrict,
  selectedPlant,
  selectedSubtype,
  user,
  page = 1,
  limit = DASHBOARD_ORDERS_PAGE_SIZE,
  /** Ready-for-dispatch queue: narrow to rows with farm-ready signal + FIFO sort (see factory getOrders). */
  queueFarmReadyOnly = false,
  /** When non-empty, overrides tab-implied status filter. */
  selectedStatuses = [],
  /** When true, uses GET /order/getOrders needsDispatch preset (overrides selectedStatuses). */
  needsDispatchFilter = false,
  /** Nursery site code filter (RB, GH, …). */
  filterExpectedNursery = "",
  /** When true, GET /order/getOrders includes totalPlantsSum for all rows matching filters (not paginated). */
  plantTotals = false,
}) {
  const isCancelledTab = viewMode === "cancelled"
  const isBookingLikeTab =
    viewMode === "booking" ||
    viewMode === "pending" ||
    viewMode === "accepted" ||
    viewMode === "unsown" ||
    isCancelledTab
  const isReadyForDispatchTab = viewMode === "ready_for_dispatch"
  const isCompletedTab = viewMode === "completed"

  const params = {
    search: debouncedSearchTerm,
    dispatched: isBookingLikeTab ? false : true,
    limit,
    page,
  }

  if (startDate && endDate && !debouncedSearchTerm?.trim()) {
    const date = new Date(startDate)
    const formattedStartDate = moment(date).format("DD-MM-YYYY")
    const edate = new Date(endDate)
    const formattedEndtDate = moment(edate).format("DD-MM-YYYY")
    params.startDate = formattedStartDate
    params.endDate = formattedEndtDate
  }

  const job = String(user?.jobTitle || "").toUpperCase()
  const selfId = user?._id || user?.id
  if (job === "SALES" && selfId) {
    // Role scope is salesPerson=self; keep explicit for clarity.
    params.salesPerson = selfId
  } else if (job === "DEALER") {
    // Do not send salesPerson=self — BE role $or (dealer|salesPerson) already scopes;
    // an extra salesPerson-only match hid dealer-attributed orders.
  } else if (selectedSalesPerson) {
    const id = String(selectedSalesPerson)
    if (selectedSalesPersonIsDealer) {
      // BE: $or salesPerson|dealer
      params.dealer = id
    } else {
      params.salesPerson = id
    }
  }
  if (selectedVillage) {
    params.village = selectedVillage
  }
  if (selectedDistrict) {
    params.district = selectedDistrict
  }
  if (selectedPlant) {
    params.plantId = selectedPlant
  }
  if (selectedSubtype) {
    params.subtypeId = selectedSubtype
  }

  if (startDate && endDate && !debouncedSearchTerm?.trim()) {
    params.dateRangeField = orderDateRangeBy
  }

  if (filterExpectedNursery) {
    params.expectedNursery = String(filterExpectedNursery).trim().toUpperCase()
  }

  if (isCancelledTab) {
    params.status = "CANCELLED,TEMPORARY_CANCELLED"
  } else if (viewMode === "pending") {
    params.status = "PENDING"
  } else if (viewMode === "accepted" || viewMode === "unsown") {
    params.status = "ACCEPTED,ASSIGNED"
  }
  if (viewMode === "unsown") {
    params.unsown = "true"
  }

  if (viewMode === "farmready") {
    params.farmReady = "true"
    delete params.status
  }

  if (viewMode === "dispatch_process") {
    params.startDate = null
    params.endDate = null
  }

  if (isCompletedTab) {
    params.dispatched = true
    params.status = "COMPLETED,PARTIALLY_COMPLETED"
  }

  if (isReadyForDispatchTab) {
    params.ready_for_dispatch = "true"
    params.startDate = null
    params.endDate = null
    delete params.status
    if (queueFarmReadyOnly && !debouncedSearchTerm?.trim()) {
      params.farmReady = "true"
      params.sortKey = "farmReadyEnteredAt"
      params.sortOrder = "asc"
    } else if (!debouncedSearchTerm?.trim()) {
      params.sortKey = "readyForDispatchEnteredAt"
      params.sortByReadyEntered = "true"
      params.sortOrder = "asc"
    }
  }

  if (viewMode === "dispatch_process") {
    params.status = "DISPATCH_PROCESS"
    params.dispatched = false
  }

  if (plantTotals) {
    params.plantTotals = "true"
  }

  if (needsDispatchFilter) {
    params.needsDispatch = "true"
    delete params.status
  } else if (Array.isArray(selectedStatuses) && selectedStatuses.length > 0) {
    params.status = selectedStatuses.join(",")
  }

  return params
}

/** Slot-scoped order list filters (used from SlotsView stat tiles). */
function buildSlotOrderListParams({
  slotId,
  monthName,
  startDay,
  endDay,
  plantId,
  subtypeId,
  slotOrderFilter = "all_active",
  page = 1,
  limit = DASHBOARD_ORDERS_PAGE_SIZE,
  debouncedSearchTerm = "",
  plantTotals = true,
}) {
  const params = {
    slotId,
    monthName,
    startDay,
    endDay,
    page,
    limit,
  }

  if (plantId) {
    params.plantId = plantId
  }
  if (subtypeId) {
    params.subtypeId = subtypeId
  }
  if (debouncedSearchTerm?.trim()) {
    params.search = debouncedSearchTerm.trim()
  }
  if (plantTotals) {
    params.plantTotals = "true"
  }

  switch (slotOrderFilter) {
    case "dispatched_completed":
    case "dispatched_native":
      params.slotStatScope = "dispatched_native"
      break
    case "dispatched_rolled":
      params.slotStatScope = "dispatched_rolled"
      break
    case "dispatched_other":
      params.slotStatScope = "dispatched_other"
      break
    case "dispatched_all":
      params.slotStatScope = "dispatched_all"
      break
    case "remaining_dispatch":
      params.slotStatScope = "remaining"
      break
    case "remaining_native_dispatch":
      params.slotStatScope = "remaining_native"
      break
    case "remaining_rolled_dispatch":
      params.slotStatScope = "remaining_rolled"
      break
    case "all_active":
    default:
      params.slotStatScope = "booked"
      break
  }

  return params
}

function resolveSlotOrderFilter(initialViewMode, slotOrderFilter) {
  if (slotOrderFilter) return slotOrderFilter
  if (initialViewMode === "completed") return "dispatched_completed"
  if (initialViewMode === "ready_for_dispatch") return "remaining_dispatch"
  return "all_active"
}

/** Shared filter query for GET /order/dashboard-tab-counts (tab scopes applied on server). */
function buildFarmerOrdersDashboardFiltersQuery({
  startDate,
  endDate,
  debouncedSearchTerm,
  orderDateRangeBy,
  selectedSalesPerson,
  selectedSalesPersonIsDealer = false,
  selectedVillage,
  selectedDistrict,
  selectedPlant,
  selectedSubtype,
  user,
  queueFarmReadyOnly,
  selectedStatuses,
  needsDispatchFilter,
  filterExpectedNursery,
}) {
  const params = buildRegularOrderListParams({
    viewMode: "booking",
    startDate,
    endDate,
    debouncedSearchTerm,
    orderDateRangeBy,
    selectedSalesPerson,
    selectedSalesPersonIsDealer,
    selectedVillage,
    selectedDistrict,
    selectedPlant,
    selectedSubtype,
    user,
    page: 1,
    limit: 1,
    queueFarmReadyOnly: false,
    selectedStatuses,
    needsDispatchFilter,
    filterExpectedNursery,
  })
  delete params.page
  delete params.limit
  delete params.dispatched
  delete params.status
  delete params.needsDispatch
  delete params.ready_for_dispatch
  delete params.farmReady
  delete params.sortKey
  delete params.sortOrder
  if (needsDispatchFilter) {
    params.needsDispatch = "true"
  } else if (Array.isArray(selectedStatuses) && selectedStatuses.length > 0) {
    params.status = selectedStatuses.join(",")
  }
  if (queueFarmReadyOnly) {
    params.queueFarmReadyOnly = "true"
  }
  return params
}

const DISPATCH_DAY_KEY_OFFSET = { TODAY: 0, TOMORROW: 1, DAY_AFTER: 2 }

const resolveRowDispatchTargetMoment = (row) => {
  const targetDate = row?.details?.dispatchTargetDate
  if (targetDate) {
    const target = moment(targetDate).startOf("day")
    return target.isValid() ? target : null
  }
  const key = String(row?.details?.dispatchDayKey || "").toUpperCase()
  const off = DISPATCH_DAY_KEY_OFFSET[key]
  if (off === undefined) return null
  return moment().startOf("day").add(off, "days")
}

const getReadyDispatchMarathiBadge = (row) => {
  const target = resolveRowDispatchTargetMoment(row)
  if (!target) return null

  const dateStr = target.format("DD-MMM-YYYY")
  const today = moment().startOf("day")
  const diff = target.diff(today, "days")
  const isNotDispatched = !["DISPATCHED", "COMPLETED"].includes(row?.orderStatus)

  if (diff < 0 && isNotDispatched) {
    return {
      label: `Kaal · ${dateStr}`,
      className: "bg-red-100 text-red-700 border border-red-300 animate-pulse"
    }
  }
  if (diff === 0) {
    return {
      label: `Aaj · ${dateStr}`,
      className: "bg-red-100 text-red-700 border border-red-300 animate-pulse"
    }
  }
  if (diff === 1) {
    return {
      label: `Udya · ${dateStr}`,
      className: "bg-green-100 text-green-700 border border-green-300"
    }
  }
  if (diff === 2) {
    return {
      label: `Parva · ${dateStr}`,
      className: "bg-teal-100 text-teal-700 border border-teal-300"
    }
  }
  return null
}

// Custom CSS for blinking animation and enhanced dropdowns
const customStyles = `
  @keyframes paymentBlink {
    0%, 50% {
      background-color: #fef3c7;
      border-color: #f59e0b;
      box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.4);
    }
    25%, 75% {
      background-color: #fefce8;
      border-color: #fbbf24;
      box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.2);
    }
    100% {
      background-color: #fef3c7;
      border-color: #f59e0b;
      box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.4);
    }
  }
  
  @keyframes paymentGlow {
    0%, 100% {
      box-shadow: 0 0 5px rgba(245, 158, 11, 0.3);
    }
    50% {
      box-shadow: 0 0 15px rgba(245, 158, 11, 0.6), 0 0 25px rgba(245, 158, 11, 0.3);
    }
  }
  
  .payment-blink {
    animation: paymentBlink 2s ease-in-out infinite, paymentGlow 1.5s ease-in-out infinite;
  }

  /* Enhanced Dropdown Styles */
  .enhanced-select {
    background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    padding: 10px 14px;
    font-size: 14px;
    font-weight: 500;
    color: #1e293b;
    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04);
    cursor: pointer;
    outline: none;
  }

  .enhanced-select:hover {
    border-color: #5eead4;
    box-shadow: 0 4px 14px rgba(13, 148, 136, 0.12), 0 2px 4px rgba(15, 23, 42, 0.06);
  }

  .enhanced-select:focus {
    border-color: #14b8a6;
    box-shadow: 0 0 0 3px rgba(20, 184, 166, 0.22), 0 1px 2px rgba(15, 23, 42, 0.06);
  }

  .enhanced-select option {
    padding: 10px 14px;
    background: white;
    color: #1e293b;
    font-weight: 500;
  }

  .enhanced-select option:hover {
    background: #f1f5f9;
  }

  /* Material-UI Select Enhancement */
  .mui-select-enhanced .MuiOutlinedInput-root {
    border-radius: 14px;
    background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
  }

  .mui-select-enhanced .MuiOutlinedInput-root:hover {
    box-shadow: 0 4px 14px rgba(13, 148, 136, 0.1);
  }

  .mui-select-enhanced .MuiOutlinedInput-root.Mui-focused {
    box-shadow: 0 0 0 3px rgba(20, 184, 166, 0.2);
  }

  .mui-select-enhanced .MuiSelect-select {
    padding: 12px 16px;
    font-weight: 500;
    color: #1e293b;
  }

  .mui-select-enhanced .MuiMenuItem-root {
    padding: 10px 16px;
    font-weight: 500;
    border-radius: 10px;
    margin: 2px 8px;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .mui-select-enhanced .MuiMenuItem-root:hover {
    background: #f1f5f9;
  }

  .mui-select-enhanced .MuiMenuItem-root.Mui-selected {
    background: linear-gradient(135deg, #0d9488 0%, #0f766e 100%);
    color: white;
  }

  .mui-select-enhanced .MuiMenuItem-root.Mui-selected:hover {
    background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%);
  }

  /* Status Badge Enhancement */
  .status-badge-enhanced {
    background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
    border: 2px solid #e2e8f0;
    border-radius: 20px;
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 600;
    color: #374151;
    transition: all 0.3s ease;
    cursor: pointer;
    outline: none;
    min-width: 120px;
    text-align: center;
  }

  .status-badge-enhanced:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }

  .status-badge-enhanced:focus {
    box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.1);
  }

  /* Status-specific colors — pipeline at-a-glance */
  .status-accepted {
    background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
    border-color: #3b82f6;
    color: #1e40af;
  }

  .status-pending {
    background: linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%);
    border-color: #f97316;
    color: #9a3412;
  }

  .status-assigned {
    background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
    border-color: #2563eb;
    color: #1e3a8a;
  }

  .status-rejected {
    background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
    border-color: #ef4444;
    color: #991b1b;
  }

  .status-dispatched {
    background: linear-gradient(135deg, #ccfbf1 0%, #99f6e4 100%);
    border-color: #0f766e;
    color: #0f766e;
  }

  .status-completed {
    background: linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%);
    border-color: #6b7280;
    color: #374151;
  }

  .status-farm-ready {
    background: linear-gradient(135deg, #fef9c3 0%, #fde047 100%);
    border-color: #eab308;
    color: #854d0e;
  }

  .status-ready-for-dispatch {
    background: linear-gradient(135deg, #dcfce7 0%, #86efac 100%);
    border-color: #22c55e;
    color: #166534;
  }

  .status-dispatch-process {
    background: linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%);
    border-color: #06b6d4;
    color: #0e7490;
  }

  .status-temporary-cancelled {
    background: linear-gradient(135deg, #fed7aa 0%, #fdba74 100%);
    border-color: #f97316;
    color: #9a3412;
  }

  .status-cancelled {
    background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
    border-color: #ef4444;
    color: #991b1b;
  }

  .status-unknown {
    background: linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%);
    border-color: #9ca3af;
    color: #4b5563;
  }

  /* Order For highlighting */
  .order-for-highlight {
    background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
    border: 2px solid #f59e0b;
    box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.4);
    animation: orderForGlow 2s ease-in-out infinite;
    padding: 2px 8px;
  }

  @keyframes orderForGlow {
    0%, 100% {
      box-shadow: 0 0 5px rgba(245, 158, 11, 0.3);
    }
    50% {
      box-shadow: 0 0 15px rgba(245, 158, 11, 0.6), 0 0 25px rgba(245, 158, 11, 0.3);
    }
  }

  /* Farmer Name highlighting */
  .farmer-name-highlight {
    background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
    border: 2px solid #f59e0b;
    box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.4);
    animation: farmerNameGlow 2s ease-in-out infinite;
    padding: 2px 8px;
  }

  @keyframes farmerNameGlow {
    0%, 100% {
      box-shadow: 0 0 5px rgba(245, 158, 11, 0.3);
    }
    50% {
      box-shadow: 0 0 15px rgba(245, 158, 11, 0.6), 0 0 25px rgba(245, 158, 11, 0.3);
    }
  }

  @keyframes farmer-dd-fade-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  /* Searchable Dropdown Styles */
  .searchable-dropdown {
    position: relative;
    width: 100%;
  }

  .searchable-dropdown-button {
    background: linear-gradient(180deg, #ffffff 0%, #fafbfc 100%);
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    padding: 11px 16px;
    font-size: 14px;
    font-weight: 500;
    color: #1e293b;
    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04);
    cursor: pointer;
    outline: none;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 48px;
  }

  .searchable-dropdown-button:hover:not(:disabled) {
    border-color: #99f6e4;
    box-shadow: 0 4px 14px rgba(13, 148, 136, 0.12), 0 2px 4px rgba(15, 23, 42, 0.06);
    background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
  }

  .searchable-dropdown-button:focus {
    border-color: #14b8a6;
    box-shadow: 0 0 0 3px rgba(20, 184, 166, 0.22), 0 1px 2px rgba(15, 23, 42, 0.06);
  }

  .searchable-dropdown-menu {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    background: #ffffff;
    border: 1px solid rgba(148, 163, 184, 0.45);
    border-radius: 14px;
    box-shadow:
      0 22px 44px -12px rgba(15, 23, 42, 0.2),
      0 12px 24px -10px rgba(15, 23, 42, 0.12),
      0 0 0 1px rgba(255, 255, 255, 0.75) inset;
    z-index: 9999;
    max-height: 600px;
    overflow: hidden;
    margin-top: 6px;
    opacity: 1;
    transform: translateY(0);
    transition: opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    animation: farmer-dd-fade-in 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .searchable-dropdown-menu.closing {
    opacity: 0;
    pointer-events: none;
  }

  .searchable-dropdown-menu.closing:not(.searchable-dropdown-menu-portal) {
    transform: translateY(-6px);
  }

  .searchable-dropdown-search {
    padding: 10px 10px 8px;
    border-bottom: 1px solid #f1f5f9;
    position: sticky;
    top: 0;
    background: linear-gradient(180deg, #ffffff 0%, #fafbfc 100%);
    z-index: 1;
    border-radius: 14px 14px 0 0;
  }

  .searchable-dropdown-search input {
    width: 100%;
    padding: 10px 14px 10px 40px;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    font-size: 14px;
    outline: none;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
    background: #f8fafc;
    color: #0f172a;
  }

  .searchable-dropdown-search input::placeholder {
    color: #94a3b8;
  }

  .searchable-dropdown-search input:focus {
    border-color: #14b8a6;
    background: #ffffff;
    box-shadow: 0 0 0 3px rgba(20, 184, 166, 0.18);
  }

  .searchable-dropdown-options {
    max-height: 500px;
    overflow-y: auto;
    padding: 6px;
    scrollbar-gutter: stable;
  }

  .searchable-dropdown-options::-webkit-scrollbar {
    width: 8px;
  }

  .searchable-dropdown-options::-webkit-scrollbar-track {
    background: transparent;
  }

  .searchable-dropdown-options::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 999px;
    border: 2px solid transparent;
    background-clip: padding-box;
  }

  .searchable-dropdown-options::-webkit-scrollbar-thumb:hover {
    background: #94a3b8;
    border-radius: 999px;
    border: 2px solid transparent;
    background-clip: padding-box;
  }

  .searchable-dropdown-option {
    padding: 10px 14px;
    margin: 2px 0;
    border-radius: 10px;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
    border-bottom: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    color: #334155;
    font-weight: 500;
  }

  .searchable-dropdown-option:hover {
    background: #f1f5f9;
  }

  .searchable-dropdown-option.selected {
    background: linear-gradient(135deg, #0d9488 0%, #0f766e 100%);
    color: #ffffff;
    font-weight: 600;
    box-shadow: 0 2px 8px rgba(13, 148, 136, 0.35);
  }

  .searchable-dropdown-option.selected:hover {
    background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%);
  }

  .searchable-dropdown-option:last-child {
    margin-bottom: 0;
  }

  .searchable-dropdown-empty {
    padding: 20px 16px;
    text-align: center;
    color: #64748b;
    font-size: 13px;
    font-weight: 500;
  }

  .searchable-dropdown-clear {
    position: absolute;
    right: 40px;
    top: 50%;
    transform: translateY(-50%);
    background: #f1f5f9;
    color: #64748b;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    width: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    font-size: 12px;
    transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
  }

  .searchable-dropdown-clear:hover {
    background: #fee2e2;
    border-color: #fecaca;
    color: #dc2626;
    transform: translateY(-50%) scale(1.05);
  }

  .searchable-dropdown-count {
    background: linear-gradient(135deg, #0d9488 0%, #0f766e 100%);
    color: white;
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 11px;
    font-weight: 600;
    margin-left: 8px;
    box-shadow: 0 1px 3px rgba(13, 148, 136, 0.35);
  }

  .searchable-dropdown.compact .searchable-dropdown-button {
    min-height: 36px;
    padding: 6px 10px;
    font-size: 13px;
    border-radius: 10px;
  }

  .searchable-dropdown.compact .searchable-dropdown-search {
    padding: 6px 6px 4px;
  }

  .searchable-dropdown.compact .searchable-dropdown-search input {
    padding: 7px 10px 7px 32px;
    font-size: 13px;
    border-radius: 8px;
  }

  .searchable-dropdown.compact .searchable-dropdown-option {
    padding: 7px 10px;
    font-size: 13px;
    border-radius: 8px;
  }

  .searchable-dropdown.compact .searchable-dropdown-menu {
    border-radius: 10px;
    margin-top: 4px;
  }

  /* Compact status dropdown - appears above to avoid scroll */
  .searchable-dropdown.status-dropdown {
    min-width: 120px;
  }

  .searchable-dropdown.status-dropdown .searchable-dropdown-button {
    padding: 8px 12px;
    min-height: 42px;
    font-size: 12px;
    font-weight: 700;
    border-radius: 12px;
  }

  .searchable-dropdown.status-dropdown .searchable-dropdown-menu {
    min-width: 180px;
    z-index: 9999;
    top: auto;
    bottom: 100%;
    margin-top: 0;
    margin-bottom: 6px;
    transform: translateY(0);
  }

  .searchable-dropdown.status-dropdown .searchable-dropdown-menu.closing {
    opacity: 0;
  }

  .searchable-dropdown-menu.status-dropdown-menu {
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .searchable-dropdown.status-dropdown .searchable-dropdown-options {
    overflow: visible;
    max-height: none;
    padding: 4px;
  }

  .searchable-dropdown.status-dropdown .searchable-dropdown-options::-webkit-scrollbar {
    display: none;
    width: 0;
  }

  .farmer-order-status-picker {
    position: relative;
    z-index: 1;
    min-width: 120px;
    max-width: 100%;
  }

  .farmer-orders-virtuoso-scroller {
    overflow-y: auto !important;
    overflow-x: auto !important;
    overscroll-behavior: contain;
  }

  .searchable-dropdown.status-dropdown .searchable-dropdown-option {
    padding: 8px 12px;
    font-size: 12px;
    margin: 1px 0;
  }

  .farmer-order-status-select {
    box-sizing: border-box;
    line-height: 1.35;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.02em;
    min-width: 140px;
    max-width: 100%;
    padding: 9px 36px 9px 14px;
    border-radius: 12px;
    border-width: 1px;
    border-style: solid;
    cursor: pointer;
    appearance: none;
    -webkit-appearance: none;
    background-repeat: no-repeat;
    background-position: right 12px center;
    background-size: 16px 16px;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23475569' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
    transition: box-shadow 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
  }

  .farmer-order-status-select:hover:not(:disabled) {
    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
    transform: translateY(-1px);
  }

  .farmer-order-status-select:focus {
    outline: none;
    border-color: #14b8a6;
    box-shadow: 0 0 0 3px rgba(20, 184, 166, 0.25);
  }

  .farmer-order-status-select:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .farmer-order-status-select--pending {
    background: linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%);
    color: #b45309;
    border-color: #fbbf24;
  }

  .farmer-order-status-select--accepted {
    background: linear-gradient(180deg, #ecfdf5 0%, #d1fae5 100%);
    color: #047857;
    border-color: #34d399;
  }

  .farmer-order-status-select--cancelled {
    background: linear-gradient(180deg, #fef2f2 0%, #fee2e2 100%);
    color: #b91c1c;
    border-color: #f87171;
  }

  .farmer-order-status-select--dispatched {
    background: linear-gradient(180deg, #eff6ff 0%, #dbeafe 100%);
    color: #1d4ed8;
    border-color: #60a5fa;
  }

  .farmer-order-status-select--neutral {
    background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
    color: #334155;
    border-color: #cbd5e1;
  }
`

// SearchableDropdown Component
const SearchableDropdown = ({
  label,
  value,
  onChange,
  options = [],
  placeholder = "Select an option",
  showCount = false,
  maxHeight = "500px",
  isStatusDropdown = false,
  usePortal = false,
  disabled = false,
  compact = false,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const buttonRef = useRef(null)
  const [menuPosition, setMenuPosition] = useState({
    top: 0, left: 0, minWidth: 0, openAbove: true, maxHeight: 280,
  })

  const needsPortal = isStatusDropdown || usePortal
  const GAP = 6
  const PAD = 8
  const MIN_W = 180

  const computePosition = () => {
    if (!buttonRef.current) return
    const rect = buttonRef.current.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const maxH = Math.min(parseInt(String(maxHeight || "500"), 10) || 500, 500)

    if (isStatusDropdown) {
      const above = rect.top - PAD
      const below = vh - rect.bottom - PAD
      const openAbove = above >= below && above >= 100
      const available = Math.max(80, openAbove ? above : below) - GAP
      const menuMaxHeight = Math.min(maxH, available)
      const menuWidth = Math.max(rect.width, MIN_W)
      const left = Math.max(PAD, Math.min(rect.left, vw - menuWidth - PAD))
      setMenuPosition({
        top: openAbove ? rect.top - GAP : rect.bottom + GAP,
        left,
        minWidth: menuWidth,
        openAbove,
        maxHeight: menuMaxHeight,
      })
    } else {
      setMenuPosition({
        top: rect.bottom + 4,
        left: rect.left,
        minWidth: rect.width,
        openAbove: false,
        maxHeight: maxH,
      })
    }
  }

  useLayoutEffect(() => {
    if (isOpen && needsPortal) computePosition()
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || !needsPortal) return
    const onResize = () => computePosition()
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [isOpen, needsPortal])

  const closeMenu = () => {
    setIsOpen(false)
    setSearchTerm("")
  }

  const sameOptValue = (a, b) => String(a ?? "") === String(b ?? "")
  const filteredOptions = options.filter((option) =>
    String(option.label || "")
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  )
  const selectedOption = options.find((option) => sameOptValue(option.value, value))
  const displayValue = selectedOption ? selectedOption.label : placeholder

  const handleOptionSelect = (option) => {
    onChange(option.value == null ? "" : String(option.value))
    closeMenu()
  }

  const handleClear = (e) => {
    e.preventDefault()
    e.stopPropagation()
    onChange("")
    closeMenu()
  }

  const openMenu = (e) => {
    if (disabled) return
    e.preventDefault()
    computePosition()
    setIsOpen(true)
  }

  const optionsMaxHeight = isStatusDropdown ? undefined : maxHeight

  // Backdrop: transparent full-screen div that closes the menu on click
  const backdrop = isOpen && needsPortal
    ? ReactDOM.createPortal(
        <div
          style={{ position: "fixed", inset: 0, zIndex: 99998 }}
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); closeMenu() }}
        />,
        document.body
      )
    : null

  const menuContent = (
    <div
      className={`searchable-dropdown-menu ${needsPortal ? "searchable-dropdown-menu-portal" : ""} ${isStatusDropdown ? "status-dropdown-menu" : ""}`}
      style={
        needsPortal && isOpen
          ? isStatusDropdown
            ? {
                position: "fixed",
                top: menuPosition.top,
                left: menuPosition.left,
                minWidth: menuPosition.minWidth,
                maxHeight: menuPosition.maxHeight,
                overflowX: "hidden",
                overflowY: "auto",
                transform: menuPosition.openAbove ? "translateY(-100%)" : "translateY(0)",
                zIndex: 99999,
              }
            : {
                position: "fixed",
                top: menuPosition.top,
                left: menuPosition.left,
                minWidth: menuPosition.minWidth,
                zIndex: 99999,
              }
          : undefined}
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}>
      {!isStatusDropdown && (
        <div className="searchable-dropdown-search">
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4"
              autoFocus
              onFocus={(e) => e.target.select()}
            />
          </div>
        </div>
      )}

      <div
        className="searchable-dropdown-options"
        style={optionsMaxHeight ? { maxHeight: optionsMaxHeight } : undefined}>
        {filteredOptions.length === 0 ? (
          <div className="searchable-dropdown-empty">
            {searchTerm ? "No results found" : "No options available"}
          </div>
        ) : (
          filteredOptions.map((option) => (
            <div
              key={option.value}
              role="option"
              aria-selected={sameOptValue(option.value, value)}
              className={`searchable-dropdown-option ${
                sameOptValue(option.value, value) ? "selected" : ""
              }`}
              onMouseDown={(e) => {
                e.preventDefault()
                handleOptionSelect(option)
              }}>
              <span className="truncate">{option.label}</span>
              {option.value === value && <CheckIcon size={16} />}
            </div>
          ))
        )}
      </div>
    </div>
  )

  return (
    <div
      className={`searchable-dropdown ${compact ? "compact" : ""} ${isStatusDropdown ? "status-dropdown" : ""}`}>
      {label && (
        <label
          className={`block font-medium text-gray-700 ${compact ? "text-xs mb-1" : "text-sm mb-2"}`}>
          {label}
          {showCount && <span className="searchable-dropdown-count ml-2">{options.length}</span>}
        </label>
      )}

      <button
        ref={buttonRef}
        type="button"
        className={`searchable-dropdown-button ${
          isStatusDropdown
            ? `status-badge-enhanced status-${toStatusBadgeCssClass(value)}`
            : ""
        } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
        disabled={disabled}
        onMouseDown={openMenu}
        onClick={(e) => e.stopPropagation()}>
        <span className="truncate">{displayValue}</span>
        <div className="flex items-center gap-2">
          {value && !isStatusDropdown && (
            <span
              role="button"
              tabIndex={0}
              className="searchable-dropdown-clear"
              onMouseDown={handleClear}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") handleClear(e)
              }}
              title="Clear selection"
              aria-label="Clear selection">
              <X size={12} />
            </span>
          )}
          <ChevronDown
            size={compact ? 14 : 16}
            className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
          />
        </div>
      </button>

      {backdrop}
      {isOpen &&
        (needsPortal ? (
          ReactDOM.createPortal(menuContent, document.body)
        ) : (
          menuContent
        ))}
    </div>
  )
}

/** Display label + badge for row status trigger. */
function getOrderStatusTriggerMeta(row, statusOptions) {
  const v = farmerOrderStatusSelectValue(row?.orderStatus)
  const hint = farmerOrderStatusSelectCurrentHint(row?.orderStatus)
  const selectedOpt = statusOptions.find((o) => o.value === v)
  return {
    value: v,
    displayLabel: selectedOpt?.label || (hint ? `Current: ${hint}` : "Change status"),
    badgeClass: `status-${toStatusBadgeCssClass(v || row?.orderStatus)}`,
  }
}

/** Label for order filter date pickers — ignores react-datepicker `value` string on customInput. */
function formatOrderPickerLabel(dateValue, placeholder) {
  const hint = placeholder || "Pick date"
  if (dateValue == null || dateValue === "") return hint
  const formatted = formatOrderDateDisplay(dateValue, "")
  return formatted && formatted !== "" ? formatted : hint
}

/** Single-date trigger for react-datepicker */
const OrderSingleDateField = React.forwardRef(function OrderSingleDateField(
  { dateValue, onClick, onKeyDown, disabled, id, label, placeholder },
  ref
) {
  const primary = formatOrderPickerLabel(dateValue, placeholder)

  return (
    <button
      type="button"
      id={id}
      ref={ref}
      onClick={onClick}
      onKeyDown={onKeyDown}
      disabled={disabled}
      aria-label={`${label}: ${primary}`}
      className="w-full min-w-[9.5rem] flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-left shadow-sm transition hover:border-teal-400 hover:bg-teal-50/40 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-teal-100 text-teal-800">
        <CalendarRange className="h-3.5 w-3.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[9px] font-semibold uppercase tracking-wide text-gray-500">
          {label}
        </span>
        <span
          className={`block truncate text-left text-[12px] font-semibold ${
            primary === (placeholder || "Pick date") ? "text-gray-500 font-medium" : "text-gray-900"
          }`}>
          {primary}
        </span>
      </span>
    </button>
  )
})

function isAbortedRequestError(err) {
  return err?.code === "ERR_CANCELED" || err?.name === "CanceledError"
}

/** Mongo id string for nursery order linked from a Ram Agri sales row */
function getLinkedNurseryOrderIdString(row) {
  const raw = row?.details?.linkedNurseryOrderId
  if (raw == null || raw === "") return ""
  if (typeof raw === "object" && raw._id != null) return String(raw._id)
  return String(raw)
}

/** Latest plant dispatch driver/vehicle from GET_ORDER_DISPATCH_DETAILS payload */
function extractLinkedDispatchPrefill(dispatchResponseData) {
  if (!dispatchResponseData) return null
  const dispatches = Array.isArray(dispatchResponseData.dispatches)
    ? dispatchResponseData.dispatches
    : []
  const history = Array.isArray(dispatchResponseData.dispatchHistory)
    ? dispatchResponseData.dispatchHistory
    : []
  const latestDispatch = dispatches[0] || null
  const latestHistory = history.length ? history[history.length - 1] : null
  const vehicleNumber =
    latestDispatch?.vehicleNumber ||
    latestDispatch?.vehicleName ||
    latestHistory?.dispatch?.vehicleNumber ||
    latestHistory?.dispatch?.vehicleName ||
    ""
  const driverName =
    latestDispatch?.driverName || latestHistory?.dispatch?.driverName || ""
  const driverMobile =
    latestDispatch?.driverMobile || latestHistory?.dispatch?.driverMobile || ""
  const dispatchDate = latestDispatch?.dispatchDate || latestHistory?.date || null
  const transportId =
    latestDispatch?.transportId || latestHistory?.dispatch?.transportId || null
  if (!vehicleNumber && !driverName && !driverMobile) return null
  return { vehicleNumber, driverName, driverMobile, dispatchDate, transportId }
}

/** Ram Agri list: show linked nursery plant delivery / dispatch when plant row is not in this list */
function RamAgriLinkedPlantDeliveryNote({ row, linkedPlantDispatchByNurseryId, variant }) {
  const id = getLinkedNurseryOrderIdString(row)
  if (!id) return null
  const info = linkedPlantDispatchByNurseryId[id]
  if (!info) return null
  const isModal = variant === "modal"
  const base = isModal
    ? "text-[11px] mt-1 max-w-xl leading-snug"
    : "text-[10px] mt-0.5 max-w-[16rem] leading-snug"
  if (info.error) {
    return (
      <p className={`${base} ${isModal ? "text-red-200" : "text-red-600"}`}>
        Linked plant delivery could not be loaded
      </p>
    )
  }
  const bits = []
  if (info.deliveryLabel) bits.push(`Plant delivery ${info.deliveryLabel}`)
  if (info.vehicleNumber) bits.push(info.vehicleNumber)
  if (info.driverName) bits.push(info.driverName)
  if (info.driverMobile) bits.push(info.driverMobile)
  if (info.dispatchDateLabel) bits.push(`Dispatched ${info.dispatchDateLabel}`)
  if (!bits.length) {
    return (
      <p className={`${base} ${isModal ? "text-brand-100/90" : "text-gray-500"}`}>
        Linked plant order — no plant dispatch on file yet
      </p>
    )
  }
  return (
    <p
      className={`${base} ${isModal ? "text-brand-50" : "text-gray-600"}`}
      title={bits.join(" · ")}
    >
      {bits.join(" · ")}
    </p>
  )
}

const FarmerOrdersTable = ({
  slotId,
  monthName,
  startDay,
  endDay,
  plantId: slotPlantId,
  subtypeId: slotSubtypeId,
  initialViewMode,
  initialQueueFarmReadyOnly,
  /** When slotId is set: all_active | dispatched_completed | remaining_dispatch */
  slotOrderFilter: slotOrderFilterProp,
  /** Expected plant total from slot card — shown in slot embed header for parity check */
  expectedPlantsTotal = null,
  /** When set, list is restricted to these order ids (month village drill-down). */
  orderIdsFilter = null,
  /** Opens this order's details popup after the filtered list loads. */
  autoOpenOrderId = null,
  /** Hide the orders table and show only the order details popup. */
  modalOnly = false,
  onOrderModalClose = null,
  /** Opens Add Order with copied plant/slot/qty (not farmer name or payment). Falls back to session event. */
  onCopyOrder = null,
  /** Opens Add Order prefilled from a booking-group WhatsApp pending row. */
  onOpenWhatsAppPendingOrder = null,
  /** Parent Orders page opens Ram Agri Input add-order modal (header Add Order). */
  registerOpenAgriOrder = null,
}) => {
  const slotOrderFilter = resolveSlotOrderFilter(initialViewMode, slotOrderFilterProp)
  const orderIdsCsv = React.useMemo(() => {
    if (!orderIdsFilter) return ""
    if (Array.isArray(orderIdsFilter)) {
      return orderIdsFilter.map((id) => String(id).trim()).filter(Boolean).join(",")
    }
    return String(orderIdsFilter).trim()
  }, [orderIdsFilter])
  const isOrderIdsList = Boolean(orderIdsCsv)
  const isCompactEmbed = Boolean(slotId || isOrderIdsList)
  const [searchTerm, setSearchTerm] = useState("")
  const [expandedRows, setExpandedRows] = useState(new Set())
  const [editingRows, setEditingRows] = useState(new Set())
  const [selectedDateRange, setSelectedDateRange] = useState([null, null])
  const [loading, setLoading] = useState(false)
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false)
  const [orders, setOrders] = useState([])
  const [ordersPage, setOrdersPage] = useState(1)
  const [hasMoreOrders, setHasMoreOrders] = useState(false)
  /** Pagination envelope for current list (total matching filters; plants sum when plantTotals requested). */
  const [ordersListEnvelope, setOrdersListEnvelope] = useState({
    total: null,
    totalPlantsSum: null,
  })
  const [patchLoading, setpatchLoading] = useState(false)
  const [startDate, endDate] = selectedDateRange
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("")
  const [refresh, setRefresh] = useState(false)
  const [selectedRow, setSelectedRow] = useState(null)
  const [showAgriSalesOrders, setShowAgriSalesOrders] = useState(false) // Regular orders by default (true = Ram Agri Inputs)
  const [showAddAgriSalesOrderForm, setShowAddAgriSalesOrderForm] = useState(false) // Dialog for adding Agri Sales order
  const [showAgriMerchantSaleReturn, setShowAgriMerchantSaleReturn] = useState(false)
  const [agriOrderToEdit, setAgriOrderToEdit] = useState(null)
  const [agriDetailModalOpen, setAgriDetailModalOpen] = useState(false)
  const [selectedAgriOrderIdForDetail, setSelectedAgriOrderIdForDetail] = useState(null)
  const [agriDetailInitialTab, setAgriDetailInitialTab] = useState("overview")
  const [linkedAgriSourceOrder, setLinkedAgriSourceOrder] = useState(null)
  const [agriSalesPendingCount, setAgriSalesPendingCount] = useState(0) // Pending payments count for badge
  const [agriStatusCounts, setAgriStatusCounts] = useState({
    ALL: 0,
    ACCEPTED: 0,
    ASSIGNED: 0,
    DISPATCHED: 0,
    COMPLETED: 0,
    CANCELLED: 0,
  }) // Counts for each Ram Agri status tab
  
  // Ram Agri Inputs Dispatch State
  const [selectedAgriSalesOrders, setSelectedAgriSalesOrders] = useState([]) // Selected orders for dispatch
  const [showAgriDispatchModal, setShowAgriDispatchModal] = useState(false) // Dispatch modal
  const [agriDispatchForm, setAgriDispatchForm] = useState({
    dispatchMode: "VEHICLE", // VEHICLE or COURIER
    vehicleId: "",
    vehicleNumber: "",
    driverName: "",
    driverMobile: "",
    // Courier fields
    courierName: "",
    courierTrackingId: "",
    courierContact: "",
    dispatchNotes: "",
  })
  const [agriDispatchLoading, setAgriDispatchLoading] = useState(false)
  const [agriVehicles, setAgriVehicles] = useState([])
  const [agriDispatchPrefillLoading, setAgriDispatchPrefillLoading] = useState(false)
  const [agriDispatchPrefillMeta, setAgriDispatchPrefillMeta] = useState(null)
  const [ramAgriSalesUsers, setRamAgriSalesUsers] = useState([]) // Ram Agri Inputs users for "Dispatched By" filter
  const [selectedDispatchedBy, setSelectedDispatchedBy] = useState("") // Filter by who dispatched
  const [hidePaymentDetails, setHidePaymentDetails] = useState(false) // Toggle to hide payment details
  const [agriDispatchStatusFilter, setAgriDispatchStatusFilter] = useState("ALL") // ALL | ACCEPTED | ASSIGNED | DISPATCHED | PENDING_RETURNS | CANCELLED
  const [showOldAgriOrders, setShowOldAgriOrders] = useState(false) // false = new era only; true = old archive
  const [todayPendingAgriLoads, setTodayPendingAgriLoads] = useState([])
  const [agriLoadActionBusyId, setAgriLoadActionBusyId] = useState(null)
  // Complete order state (for marking dispatched orders as delivered)
  const [selectedAgriOrdersForComplete, setSelectedAgriOrdersForComplete] = useState([])
  const [showAgriCompleteModal, setShowAgriCompleteModal] = useState(false)
  const [agriCompleteForm, setAgriCompleteForm] = useState({
    returnQuantities: {}, // { orderId: returnQty }
    returnReason: "",
    returnNotes: "",
  })
  const [agriCompleteLoading, setAgriCompleteLoading] = useState(false)
  // Assignment state (Admin assigns to sales person)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [assignToUser, setAssignToUser] = useState("")
  const [assignmentNotes, setAssignmentNotes] = useState("")
  const [assignLoading, setAssignLoading] = useState(false)
  // React Joyride guided tour state
  const [joyrideRun, setJoyrideRun] = useState(false)
  const [joyrideStepIndex, setJoyrideStepIndex] = useState(0)
  const [joyrideKey, setJoyrideKey] = useState(0)
  // Bulk payment dialog (shared); accept only on /payments page
  const [showBulkPaymentDialog, setShowBulkPaymentDialog] = useState(false)
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false)
  /** Draft values edited in the filter drawer; applied to list only on "Apply filters". */
  const [filterDraft, setFilterDraft] = useState({
    searchTerm: "",
    dateRange: [null, null],
    orderDateRangeBy: "booking",
    needsDispatchPreset: false,
    selectedPlant: "",
    selectedSubtype: "",
    selectedSalesPerson: "",
    selectedVillage: "",
    selectedDistrict: "",
    filterExpectedNursery: "",
    selectedStatuses: [],
  })
  const [upiOcrLoading, setUpiOcrLoading] = useState(false)
  /** Farmer order "Add payment" accordion: upload + OCR — do not use global `loading` (submit uses that). */
  const [paymentReceiptBusy, setPaymentReceiptBusy] = useState(false)
  const [paymentQRModalOpen, setPaymentQRModalOpen] = useState(false)
  const [paymentQRModalData, setPaymentQRModalData] = useState(null)
  const [paymentAttachModal, setPaymentAttachModal] = useState(null)
  const [paymentTransferOpen, setPaymentTransferOpen] = useState(false)
  const [paymentTransferSourceId, setPaymentTransferSourceId] = useState(null)
  const [paymentTransferPaymentId, setPaymentTransferPaymentId] = useState(null)
  const [transferDialogOpen, setTransferDialogOpen] = useState(false)
  const [transferSubmitting, setTransferSubmitting] = useState(false)
  const [transferSourceRow, setTransferSourceRow] = useState(null)
  const [verifyIciciLoadingPaymentId, setVerifyIciciLoadingPaymentId] = useState(null)
  const [bankCheckLoadingPaymentId, setBankCheckLoadingPaymentId] = useState(null)
  const [bankCheckOutcomes, setBankCheckOutcomes] = useState({})
  const [paymentCompleteDialog, setPaymentCompleteDialog] = useState(null)
  const paymentBankCheckOpenRef = useRef(false)
  const [generateQRLoading, setGenerateQRLoading] = useState(false)
  const [quickRemarkRow, setQuickRemarkRow] = useState(null)
  const [quickRemarkText, setQuickRemarkText] = useState("")
  const [quickRemarkSaving, setQuickRemarkSaving] = useState(false)
  const ordersTableScrollRef = useRef(null)
  const ordersTableViewportRef = useRef(null)
  const ordersScrollCleanupRef = useRef(null)
  const statusPickerRef = useRef(null)
  const scrollLoadDepsRef = useRef({})
  const [statusPicker, setStatusPicker] = useState(null)
  const loadMoreOrdersRef = useRef(null)
  const loadMoreAtEndGuardRef = useRef(false)
  const pendingOpenAddPaymentRef = useRef(false)
  const getOrdersAbortRef = useRef(null)
  const loadMoreOrdersAbortRef = useRef(null)
  const getOrdersRequestSeqRef = useRef(0)
  const [farmerOrdersGridColumnCount, setFarmerOrdersGridColumnCount] = useState(1)
  useLayoutEffect(() => {
    const update = () => {
      const w = window.innerWidth
      if (w >= 1536) setFarmerOrdersGridColumnCount(4)
      else if (w >= 1280) setFarmerOrdersGridColumnCount(3)
      else if (w >= 768) setFarmerOrdersGridColumnCount(2)
      else setFarmerOrdersGridColumnCount(1)
    }
    update()
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])

  // React Joyride tour steps for Ram Agri dispatch workflow
  const joyrideSteps = [
    {
      target: "body",
      title: "📦 Ram Agri Inputs — Welcome!",
      content: (
        <div className="text-sm space-y-2">
          <p>तुम्ही आत्ता <strong>Ram Agri Inputs</strong> view मध्ये आहात.</p>
          <p className="text-gray-600 text-xs">हा guide तुम्हाला dispatch workflow step-by-step समजावून सांगेल. <strong>पुढे →</strong> दाबत राहा.</p>
        </div>
      ),
      disableBeacon: true,
      placement: "center",
    },
    {
      target: "body",
      title: "🚚 Dispatch चे दोन प्रकार",
      content: (
        <div className="space-y-2 text-sm">
          <p className="font-semibold">Order dispatch करण्याचे दोन मार्ग आहेत:</p>
          <div className="bg-blue-50 rounded p-2">
            <p className="font-medium text-blue-800">1. आपल्या Nursery गाडीसोबत (With Order)</p>
            <p className="text-blue-700 text-xs">Order आपल्याच nursery च्या गाडीतून जाणार असेल तर हा पर्याय निवडा.</p>
          </div>
          <div className="bg-amber-50 rounded p-2">
            <p className="font-medium text-amber-800">2. वेगळ्या गाडीने / स्वतः (By Vehicle / Courier / Office)</p>
            <p className="text-amber-700 text-xs">शेतकरी स्वतः घेऊन जाणार, वेगळ्या गाडीने जाणार, किंवा कुरिअरने पाठवणार असेल तर.</p>
          </div>
        </div>
      ),
      placement: "center",
      disableBeacon: true,
    },
    {
      target: "body",
      title: "☑️ Orders Select करा",
      content: (
        <div className="text-sm space-y-2">
          <p>प्रत्येक order च्या रांगेत असलेला <strong>checkbox</strong> दाबा म्हणजे ती order select होईल.</p>
          <p className="text-gray-600">एक किंवा अनेक orders select केल्यावर वरती <strong>Action Bar</strong> दिसेल — Dispatch, Assign, आणि Complete बटणे येतील.</p>
        </div>
      ),
      placement: "center",
      disableBeacon: true,
    },
    {
      target: "body",
      title: "🚚 Dispatch बटण",
      content: (
        <div className="text-sm space-y-2">
          <p>Orders select केल्यावर वरती <strong>🚚 Dispatch</strong> बटण येते — ते दाबा.</p>
          <p className="text-gray-600 text-xs">Dispatch modal उघडेल — तिथे dispatch mode निवडायची आहे (By Vehicle / Courier / With Order / From Office).</p>
        </div>
      ),
      placement: "center",
      disableBeacon: true,
    },
    {
      target: "body",
      title: "🚚 By Vehicle — स्वतंत्र गाडी",
      content: (
        <div className="text-sm space-y-2">
          <p><strong>By Vehicle</strong> निवडा जेव्हा order <em>वेगळ्या</em> गाडीतून जाणार असेल.</p>
          <ul className="list-disc list-inside text-gray-700 text-xs space-y-1 mt-1">
            <li>गाडी <strong>select</strong> करा (vehicle list मधून)</li>
            <li>Vehicle number, Driver नाव, Driver mobile भरा</li>
            <li>Submit केल्यावर order Dispatched होईल</li>
          </ul>
        </div>
      ),
      placement: "center",
      disableBeacon: true,
    },
    {
      target: "body",
      title: "📦 By Courier — कुरिअर",
      content: (
        <div className="text-sm space-y-2">
          <p><strong>By Courier</strong> निवडा जेव्हा order courier ने पाठवणार असेल.</p>
          <ul className="list-disc list-inside text-gray-700 text-xs space-y-1 mt-1">
            <li>Courier कंपनीचे नाव भरा</li>
            <li>Tracking ID टाका (optional)</li>
            <li>Courier contact number भरा</li>
          </ul>
        </div>
      ),
      placement: "center",
      disableBeacon: true,
    },
    {
      target: "body",
      title: "🔗 With Order — Nursery गाडीसोबत",
      content: (
        <div className="text-sm space-y-2">
          <p><strong>With Order</strong> निवडा जेव्हा agri input order आपल्याच nursery च्या plant delivery गाडीसोबत जाणार असेल.</p>
          <div className="bg-teal-50 rounded p-2 mt-1">
            <p className="text-teal-800 text-xs font-medium">🔄 Auto-fill होते</p>
            <p className="text-teal-700 text-xs">Linked regular dispatch निवडल्यावर vehicle, driver details आपोआप भरतात. Loading होताना थांबा.</p>
          </div>
          <p className="text-gray-600 text-xs">Nursery order select केल्यावर गाडीचे details prefill होतात — manually बदलता येतात.</p>
        </div>
      ),
      placement: "center",
      disableBeacon: true,
    },
    {
      target: "body",
      title: "🏢 From Office — Office मधून",
      content: (
        <div className="text-sm space-y-2">
          <p><strong>From Office</strong> निवडा जेव्हा:</p>
          <ul className="list-disc list-inside text-gray-700 text-xs space-y-1">
            <li>शेतकरी <em>स्वतः</em> office मधून घेऊन गेला, किंवा</li>
            <li>कुणाच्या मार्फत office मधून पाठवली</li>
          </ul>
          <p className="text-gray-600 text-xs mt-1">एक <strong>remark</strong> टाकणे आवश्यक आहे — कोणी नेली, कुठून गेली ते लिहा.</p>
        </div>
      ),
      placement: "center",
      disableBeacon: true,
    },
    {
      target: "body",
      title: "👤 Assign बटण",
      content: (
        <div className="text-sm space-y-2">
          <p>Orders select केल्यावर <strong>👤 Assign</strong> बटण येते.</p>
          <p className="text-gray-600 text-xs">ज्या व्यक्तीने ही order काढायची आहे त्याचे नाव निवडा. त्या व्यक्तीला हे orders assigned होतील आणि त्यांना दिसतील.</p>
          <p className="text-gray-500 text-xs mt-1">बऱ्याच वेळा order company मधून न जाता office मधून निघते — त्यासाठी आधी Assign करणे उपयुक्त आहे.</p>
        </div>
      ),
      placement: "center",
      disableBeacon: true,
    },
    {
      target: "body",
      title: "✅ Complete बटण",
      content: (
        <div className="text-sm space-y-2">
          <p>Dispatched orders select केल्यावर <strong>✅ Complete</strong> बटण येते.</p>
          <ul className="list-disc list-inside text-gray-700 text-xs space-y-1 mt-1">
            <li>प्रत्येक order साठी <strong>delivered qty</strong> confirm करा</li>
            <li>काही stock <strong>परत</strong> आले असल्यास return qty भरा</li>
            <li>Damaged असल्यास ते नोंद करा</li>
          </ul>
          <p className="text-gray-600 text-xs mt-1">Submit केल्यावर order Completed होईल आणि stock update होईल.</p>
        </div>
      ),
      placement: "center",
      disableBeacon: true,
    },
  ]

  // Inject custom CSS for blinking animation and enhanced dropdowns
  useEffect(() => {
    const styleElement = document.createElement("style")
    styleElement.textContent = customStyles
    document.head.appendChild(styleElement)

    return () => {
      document.head.removeChild(styleElement)
    }
  }, [])

  // Role-based access control
  const canAddPayment = useCanAddPayment() // Anyone can add payments
  const hasPaymentAccess = useHasPaymentAccess()
  const isOfficeAdmin = useIsOfficeAdmin()
  const isSuperAdmin = useIsSuperAdmin()
  const canExportOrders = isOfficeAdmin || isSuperAdmin
  const isAccountant = useIsAccountant()
  const isAccountantAssistant = useIsAccountantAssistant()
  /** Reassign booked-by sales / dealer (same roles as full order status changes). */
  const canReassignSalesPerson = isOfficeAdmin || isSuperAdmin
  /** Office/Super Admin: direct sow entry on unlimited order detail. */
  const canOrderSowEntry = isOfficeAdmin || isSuperAdmin
  /** Same roles as sales-person reassignment — subtype edits are admin-only. */
  const canEditPlantSubtype = canReassignSalesPerson
  const isDealer = useIsDealer()
  const isDispatchManager = useIsDispatchManager()
  const canEditOrderCore = isOfficeAdmin || isSuperAdmin || isAccountant || isDispatchManager
  const { walletData, loading: walletLoading } = useDealerWallet()
  const user = useUserData() // Get current user data
  const userJobRoleUpper = String(user?.jobTitle || user?.role || "").toUpperCase()
  const isRamAgriSalesManager =
    userJobRoleUpper === "RAM_AGRI_SALES_MANAGER" || userJobRoleUpper === "RAM_AGRI_SALES_OFFICE_MANAGER"
  const isRamAgriSalesUser =
    isRamAgriSalesManager ||
    userJobRoleUpper === "RAM_AGRI_SALES" ||
    userJobRoleUpper === "SALES"
  const isRamAgriMasterUser = isRamAgriMaster(user)
  const { isAgriMode } = useWorkspace()
  const isRamAgriWorkspaceLocked = isAgriLockedRole(user)
  /** Agri workspace or locked agri roles: plant orders hidden — Ram Agri Input only */
  const forceAgriOrdersOnly = isAgriMode || isRamAgriWorkspaceLocked
  const isAgriLoadAdmin = ["RAM_AGRI_SALES_MANAGER", "RAM_AGRI_SALES_OFFICE_MANAGER", "ADMIN", "SUPER_ADMIN"].includes(
    userJobRoleUpper
  )
  // Count of orders in the current list that have a pending rate change request
  const pendingRateApprovalCount = React.useMemo(
    () => (orders || []).filter((o) => o?.details?.pendingRateChangeRequestId).length,
    [orders]
  )

  useEffect(() => {
    if (forceAgriOrdersOnly) {
      setShowAgriSalesOrders(true)
      return
    }
    setShowAgriSalesOrders(false)
  }, [forceAgriOrdersOnly])

  const openAgriSalesOrderModal = React.useCallback(() => {
    setLinkedAgriSourceOrder(null)
    setAgriOrderToEdit(null)
    setShowAddAgriSalesOrderForm(true)
  }, [])

  useEffect(() => {
    if (typeof registerOpenAgriOrder !== "function") return undefined
    registerOpenAgriOrder(openAgriSalesOrderModal)
    return () => registerOpenAgriOrder(null)
  }, [registerOpenAgriOrder, openAgriSalesOrderModal])

  const canChangeOrderStatus = useCanChangeOrderStatus()
  const farmerOrderStatusEditOptions = canChangeOrderStatus
    ? FARMER_ORDER_STATUS_ADMIN_EDIT_OPTIONS
    : FARMER_ORDER_STATUS_EDIT_OPTIONS

  const closeQuickRemark = React.useCallback(() => {
    setQuickRemarkRow(null)
    setQuickRemarkText("")
  }, [])

  const submitQuickRemark = React.useCallback(async () => {
    const row = quickRemarkRow
    const text = quickRemarkText.trim()
    if (!row || !text) return
    const id = row.details?.orderid || row._id || row.id
    if (!id) {
      Toast.error("Missing order id")
      return
    }
    setQuickRemarkSaving(true)
    try {
      const res = await NetworkManager(API.ORDER.UPDATE_ORDER).request({ id, orderRemarks: text })
      if (res?.error || res?.data?.status !== "Success") {
        Toast.error(res?.error || res?.data?.message || "Remark not saved")
        return
      }
      Toast.success("Remark added")
      setOrders((prev) =>
        (prev || []).map((o) => {
          const oid = String(o?.details?.orderid || o?._id || o?.id || "")
          if (String(id) !== oid) return o
          return {
            ...o,
            details: {
              ...o.details,
              orderRemarks: [...(o.details?.orderRemarks || []), text]
            }
          }
        })
      )
      closeQuickRemark()
    } finally {
      setQuickRemarkSaving(false)
    }
  }, [quickRemarkRow, quickRemarkText, closeQuickRemark])

  const resolvePlantCounts = React.useCallback((order) => {
    if (!order) {
      return { base: 0, additional: 0, total: 0 }
    }

    const base =
      order.basePlants ??
      order?.details?.numberOfPlants ??
      order.quantity ??
      0

    const additional =
      order.additionalPlants ?? order?.details?.additionalPlants ?? 0

    const total =
      order.totalPlants ??
      order?.details?.totalPlants ??
      base + additional

    return { base, additional, total }
  }, [])

  // State to track dealer ID for wallet data
  const [dealerIdForWallet, setDealerIdForWallet] = useState(null)

  // Dealer wallet data for when sales person is a dealer
  const {
    walletData: dealerWalletData,
    loading: dealerWalletLoading,
    refetch: refetchDealerWallet
  } = useDealerWalletById(dealerIdForWallet)

  // Debug wallet data
  useEffect(() => {}, [dealerIdForWallet, dealerWalletData, dealerWalletLoading])


  // Filter states
  const [selectedSalesPerson, setSelectedSalesPerson] = useState("")
  const [selectedStatuses, setSelectedStatuses] = useState([])
  const [needsDispatchPreset, setNeedsDispatchPreset] = useState(false)
  const [filterExpectedNursery, setFilterExpectedNursery] = useState("")
  const [splitOrderDialog, setSplitOrderDialog] = useState({ open: false, order: null })
  const [selectedVillage, setSelectedVillage] = useState("")
  const [selectedDistrict, setSelectedDistrict] = useState("")
const [selectedPlant, setSelectedPlant] = useState("")
const [selectedSubtype, setSelectedSubtype] = useState("")
const [plants, setPlants] = useState([])
const [subtypes, setSubtypes] = useState([])
const [subtypesLoading, setSubtypesLoading] = useState(false)
  /** Subtypes for the order-edit modal only (do not reuse dashboard filter `subtypes`). */
  const [orderEditSubtypes, setOrderEditSubtypes] = useState([])
  const [orderEditSubtypesLoading, setOrderEditSubtypesLoading] = useState(false)
  const [orderEditTrays, setOrderEditTrays] = useState([])
  const [orderEditTraysLoading, setOrderEditTraysLoading] = useState(false)
  const [modalContextRefreshing, setModalContextRefreshing] = useState(false)
  const [editBookForExpanded, setEditBookForExpanded] = useState(false)

  // Filter options
  const [salesPeople, setSalesPeople] = useState([])
  const selectedSalesPersonIsDealer = React.useMemo(() => {
    if (!selectedSalesPerson) return false
    const hit = (salesPeople || []).find(
      (s) => String(s.value) === String(selectedSalesPerson)
    )
    return Boolean(hit?.isDealer)
  }, [selectedSalesPerson, salesPeople])
  const [villages, setVillages] = useState([])
  const [districts, setDistricts] = useState([])

  const [slots, setSlots] = useState([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const subtypeSlotPickSeq = useRef(0)
  const [updatedObject, setUpdatedObject] = useState(null)
  const [nurserySiteEditOptions, setNurserySiteEditOptions] = useState([])
  const [quantityDeltaInput, setQuantityDeltaInput] = useState("")
  const [viewMode, setViewMode] = useState(() =>
    typeof initialViewMode === "string" && initialViewMode.trim() ? initialViewMode.trim() : "booking"
  )
  const [queueFarmReadyOnly, setQueueFarmReadyOnly] = useState(() => Boolean(initialQueueFarmReadyOnly))
  const isCancelledTab = viewMode === "cancelled"
  const isReadyForDispatchTab = viewMode === "ready_for_dispatch"
  const isCompletedOrdersTab = viewMode === "completed"
  const [orderViewTabTotals, setOrderViewTabTotals] = useState({
    booking: 0,
    pending: 0,
    accepted: 0,
    unsown: 0,
    cancelled: 0,
    farmready: 0,
    ready_for_dispatch: 0,
    dispatch_process: 0,
    completed: 0,
  })
  /** API `dateRangeField`: booking vs delivery for date-range filter (see factory.controller getOrders). */
  // Default date-range field should be "booking" (Booking date).
  const [orderDateRangeBy, setOrderDateRangeBy] = useState("booking")
  const [viewType, setViewType] = useState("table") // "table" or "grid"
  const ordersListMaxHeight = useMemo(
    () => (isCompactEmbed ? 680 : Math.floor((typeof window !== "undefined" ? window.innerHeight : 800) * 0.58)),
    [isCompactEmbed]
  )
  const ordersListHeight = useFillViewportHeight(ordersTableViewportRef, {
    minHeight: isCompactEmbed ? 320 : 360,
    bottomGap: isCompactEmbed ? 8 : 20,
    maxHeight: ordersListMaxHeight,
    remeasureKey: `${slotId}|${orderIdsCsv}|${viewMode}|${viewType}|${showAgriSalesOrders}`,
  })
  const [selectedRows, setSelectedRows] = useState(new Map())
  const [whatsappCampaigns, setWhatsappCampaigns] = useState([])
  const [whatsappUncategorizedStats, setWhatsappUncategorizedStats] = useState(null)
  const [whatsappLogLoading, setWhatsappLogLoading] = useState(false)
  const [whatsappCampaignPage, setWhatsappCampaignPage] = useState(1)
  const [whatsappCampaignPagination, setWhatsappCampaignPagination] = useState({
    total: 0,
    totalPages: 0,
    limit: 20,
  })
  const [expandedWhatsappBatchId, setExpandedWhatsappBatchId] = useState(null)
  const [whatsappBatchRows, setWhatsappBatchRows] = useState({})
  const [whatsappBatchLoading, setWhatsappBatchLoading] = useState(null)
  const [readyDispatchGroups, setReadyDispatchGroups] = useState([])
  const [clubDialogOpen, setClubDialogOpen] = useState(false)
  const [routeMapOpen, setRouteMapOpen] = useState(false)
  const [clubCapacityMax, setClubCapacityMax] = useState(3000)
  const [clubCapacityType, setClubCapacityType] = useState("PLANTS")
  const [clubCapacityUnit, setClubCapacityUnit] = useState("plants")
  const [clubSuggestedGroups, setClubSuggestedGroups] = useState([])
  const [clubLoading, setClubLoading] = useState(false)
  const [isDispatchFormOpen, setIsDispatchFormOpen] = useState(false)
  const [dispatchSourceGroupId, setDispatchSourceGroupId] = useState(null)
  const [editTransportGroup, setEditTransportGroup] = useState(null)
  const [editTransportFleet, setEditTransportFleet] = useState(emptyFleetAssignment)
  const [editTransportSaving, setEditTransportSaving] = useState(false)
  const [isDispatchtab, setisDispatchtab] = useState(false)
  const [newRemark, setNewRemark] = useState("")
  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const [expandedAddPaymentAccordion, setExpandedAddPaymentAccordion] = useState(false)
  const [showDeliveryDateModal, setShowDeliveryDateModal] = useState(false)
  const [newPayment, setNewPayment] = useState({
    paidAmount: "",
    paymentDate: moment().format("YYYY-MM-DD"),
    modeOfPayment: "",
    bankName: "",
    transactionId: "",
    utrNumber: "",
    chequeNumber: "",
    remark: "",
    receiptPhoto: [],
    receiptPayeeName: "",
    paymentStatus: "PENDING", // Default to PENDING, will be updated based on payment type
    isWalletPayment: false
  })
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [pendingRateRequest, setPendingRateRequest] = useState(null) // {_id, previousRate, requestedRate, requestedBy, status, tokenExpiresAt}
  const [pendingRateRequestLoading, setPendingRateRequestLoading] = useState(false)
  const [rateApprovalActionLoading, setRateApprovalActionLoading] = useState(false)
  const [linkedAgriItems, setLinkedAgriItems] = useState([])
  const [linkedAgriLoading, setLinkedAgriLoading] = useState(false)
  const linkedGiftItems = useMemo(
    () => linkedAgriItems.filter(isLinkedGiftAgriOrder),
    [linkedAgriItems]
  )
  const linkedRamAgriInputItems = useMemo(
    () => linkedAgriItems.filter((item) => !isLinkedGiftAgriOrder(item)),
    [linkedAgriItems]
  )
  /** Ram Agri tab: GET_ORDER_DISPATCH_DETAILS by linkedNurseryOrderId (plant order not in agri list) */
  const [linkedPlantDispatchByNurseryId, setLinkedPlantDispatchByNurseryId] = useState({})

  const selectedOrderCounts = React.useMemo(
    () => resolvePlantCounts(selectedOrder),
    [resolvePlantCounts, selectedOrder]
  )

  const selectedOrderDispatchStats = React.useMemo(() => {
    if (!selectedOrder) {
      return {
        dispatchedPlants: 0,
        netWithFarmer: 0,
        remainingToDispatch: 0,
        total: 0
      }
    }
    const total = selectedOrderCounts?.total ?? 0
    const remainingToDispatch = Number(selectedOrder["remaining Plants"] ?? 0) || 0
    const returned = Number(selectedOrder["returned Plants"] ?? 0) || 0
    const history = selectedOrder?.details?.dispatchHistory || []
    const dispatchedFromHistory = history.reduce(
      (s, d) => s + (Number(d.quantity) || 0),
      0
    )
    const dispatchedPlants =
      dispatchedFromHistory > 0
        ? dispatchedFromHistory
        : Math.max(0, total - remainingToDispatch)
    const netWithFarmer = Math.max(0, total - returned - remainingToDispatch)
    return { dispatchedPlants, netWithFarmer, remainingToDispatch, total }
  }, [selectedOrder, selectedOrderCounts])
  const quantityDeltaParsed = React.useMemo(
    () => parseDeltaInput(quantityDeltaInput),
    [quantityDeltaInput]
  )
  const editBaseQuantity = Number(selectedOrderCounts?.base || 0)
  const editFinalQuantity = editBaseQuantity + (quantityDeltaParsed?.delta || 0)
  const orderEditHasChanges = React.useMemo(
    () =>
      hasOrderEditChanges(selectedOrder, updatedObject, quantityDeltaInput, {
        canEditPlantSubtype
      }),
    [selectedOrder, updatedObject, quantityDeltaInput, canEditPlantSubtype]
  )
  const isPlantOrderEdit =
    selectedOrder &&
    !selectedOrder?.isAgriSalesOrder &&
    !selectedOrder?.details?.isRamAgriProduct
  const [activeTab, setActiveTab] = useState("overview")
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: "",
    description: "",
    onConfirm: null
  })
  const [acceptCover, setAcceptCover] = useState({
    open: false,
    row: null,
    preview: null,
    need: 0,
    saving: false
  })
  const [sowDateChoice, setSowDateChoice] = useState({
    open: false,
    row: null,
    patch: null,
    offsetDays: 0
  })
  const [statusRemarkDialog, setStatusRemarkDialog] = useState({
    open: false,
    title: "",
    description: "",
    remark: "",
    confirmLabel: "Apply",
    onSubmit: null
  })
  const [readyDispatchDialog, setReadyDispatchDialog] = useState({
    open: false,
    row: null,
    newStatus: "READY_FOR_DISPATCH",
    dispatchDayKey: ""
  })
  const [watiDialogOpen, setWatiDialogOpen] = useState(false)
  const [watiFromRowSelection, setWatiFromRowSelection] = useState(false)
  const [watiDialogOrder, setWatiDialogOrder] = useState(null)
  const [watiDialogMode, setWatiDialogMode] = useState("accept")
  const [watiCampaignName, setWatiCampaignName] = useState("")
  const [campaignNameDialogOpen, setCampaignNameDialogOpen] = useState(false)
  const [pendingFarmReadyRows, setPendingFarmReadyRows] = useState([])
  const [pendingFarmReadyBulkCount, setPendingFarmReadyBulkCount] = useState(0)
  const [farmReadyCampaignSending, setFarmReadyCampaignSending] = useState(false)
  const [watiSending, setWatiSending] = useState(false)
  const [recentQtyEditsOpen, setRecentQtyEditsOpen] = useState(false)
  const [whatsappMessagingEnabled, setWhatsappMessagingEnabled] = useState(
    () => !isWhatsappMessagingDisabled()
  )
  const [whatsappUnlimitedResend, setWhatsappUnlimitedResend] = useState(() =>
    isWhatsappUnlimitedTestEnabled()
  )

  const recentPlantQuantityEdits = React.useMemo(() => {
    const rows = []
    for (const o of orders || []) {
      if (o?.isAgriSalesOrder) continue
      const hist = o?.details?.orderEditHistory || []
      for (const e of hist) {
        if (e?.field !== "numberOfPlants") continue
        const when = e.createdAt || e.updatedAt
        rows.push({
          key: `${o.details?.orderid || o.order}-${when || ""}-${e.newValue}-${e.previousValue}`,
          orderRef: o.order,
          farmer: o.farmerName,
          when,
          prev: e.previousValue,
          next: e.newValue,
          notes: e.notes || "",
          byName: e.changedBy?.name || null,
        })
      }
    }
    rows.sort((a, b) => {
      const ta = a.when ? new Date(a.when).getTime() : 0
      const tb = b.when ? new Date(b.when).getTime() : 0
      return tb - ta
    })
    return rows.slice(0, 120)
  }, [orders])
  const showPageLoader = loading && orders.length === 0
  // Add these handler functions
  const handleAddRemark = (orderId) => {
    if (!newRemark.trim()) return

    pacthOrders(
      {
        id: orderId,
        orderRemarks: newRemark
      },
      selectedRow
    ).then(async () => {
      await refreshModalData()
    })

    setNewRemark("")
  }

  const handleCopyOrder = (row, event) => {
    event?.stopPropagation?.()
    if (row?.isAgriSalesOrder || row?.details?.isRamAgriProduct) {
      Toast.error("Copy order is only available for plant bookings")
      return
    }
    const prefill = buildCopyOrderPrefillFromRow(row)
    if (!prefill) {
      Toast.error("Could not copy this order — plant or subtype missing")
      return
    }
    if (typeof onCopyOrder === "function") {
      onCopyOrder(prefill)
      Toast.success("Opening new order with copied details…")
      return
    }
    saveCopyOrderPrefill(prefill)
    dispatchCopyOrderOpen()
    Toast.success("Opening new order with copied details…")
  }

  const openTransferOrderDialog = (row, event) => {
    event?.stopPropagation?.()
    if (!canTransferOrderToFarmer(row)) {
      Toast.error("This order cannot be transferred")
      return
    }
    setTransferSourceRow(row)
    setTransferDialogOpen(true)
  }

  const closeTransferOrderDialog = () => {
    if (transferSubmitting) return
    setTransferDialogOpen(false)
    setTransferSourceRow(null)
  }

  const openTransferPrefill = (prefill) => {
    if (typeof onCopyOrder === "function") {
      onCopyOrder(prefill)
      return
    }
    saveCopyOrderPrefill(prefill)
    dispatchCopyOrderOpen()
  }

  const handleTransferOrderSubmit = async (newFarmer) => {
    const row = transferSourceRow
    if (!row) return
    const prefill = buildTransferOrderPrefillFromRow(row, newFarmer)
    if (!prefill) {
      Toast.error("Could not prepare new order — plant or subtype missing")
      return
    }
    setTransferSubmitting(true)
    try {
      const instance = NetworkManager(API.ORDER.UPDATE_ORDER)
      const response = await instance.request({
        id: row?.details?.orderid,
        orderStatus: "CANCELLED",
        orderRemarks: buildTransferCancelRemark(newFarmer, row.order),
      })
      if (response?.error) {
        Toast.error(response.error)
        return
      }
      setTransferDialogOpen(false)
      setTransferSourceRow(null)
      setIsOrderModalOpen(false)
      setSelectedOrder(null)
      openTransferPrefill(prefill)
      Toast.success("Original order cancelled — complete the new booking")
      await getOrders()
      refreshComponent()
    } catch (error) {
      Toast.error(error?.response?.data?.message || error?.message || "Transfer failed")
    } finally {
      setTransferSubmitting(false)
    }
  }

  const handleCopyLinkedOrderCode = async (linkedOrderCode, event) => {
    if (event?.stopPropagation) event.stopPropagation()
    if (!linkedOrderCode) return
    try {
      await navigator.clipboard.writeText(String(linkedOrderCode))
      Toast.success(`Linked order ID copied: ${linkedOrderCode}`)
    } catch (err) {
      Toast.error("Unable to copy linked order ID")
    }
  }

  const handleAddPayment = async (orderId) => {
    if (!newPayment.paidAmount) {
      Toast.error("Please fill in payment amount")
      return
    }

    // Check if this is an Agri Sales order
    const isAgriSalesOrder = selectedOrder?.isAgriSalesOrder || orders.find(o => o.details?.orderid === orderId)?.isAgriSalesOrder

    // For Agri Sales orders, wallet payment is not available (simpler flow)
    if (isAgriSalesOrder && newPayment.isWalletPayment) {
      Toast.error("Wallet payment is not available for Agri Sales orders")
      return
    }

    // Only require modeOfPayment if not using wallet payment
    if (!newPayment.isWalletPayment && !newPayment.modeOfPayment) {
      Toast.error("Please select payment mode")
      return
    }

    // Validate image requirement for non-Cash payments (except NEFT/RTGS and Cheque)
    if (
      newPayment.paidAmount &&
      newPayment.modeOfPayment &&
      newPayment.modeOfPayment !== "Cash" &&
      newPayment.modeOfPayment !== "NEFT/RTGS" &&
      newPayment.modeOfPayment !== "Cheque" &&
      newPayment.modeOfPayment !== "Discount"
    ) {
      if (!newPayment.receiptPhoto || newPayment.receiptPhoto.length === 0) {
        Toast.error(`Payment image is mandatory for ${newPayment.modeOfPayment} payments`)
        return
      }
    }

    // Validate wallet payment for dealers
    if (isDealer && newPayment.isWalletPayment) {
      const availableAmount = walletData?.financial?.availableAmount || 0
      const paymentAmount = Number(newPayment.paidAmount)

      if (paymentAmount > availableAmount) {
        Toast.error(`Insufficient wallet balance. Available: ₹${availableAmount.toLocaleString()}`)
        return
      }
    }

    // Validate dealer wallet payment for accountants (when sales person is dealer)
    if (
      !isDealer &&
      selectedOrder?.details?.salesPerson?.jobTitle === "DEALER" &&
      newPayment.isWalletPayment
    ) {
      const availableAmount = dealerWalletData?.financial?.availableAmount || 0
      const paymentAmount = Number(newPayment.paidAmount)

      if (paymentAmount > availableAmount) {
        Toast.error(
          `Insufficient dealer wallet balance. Available: ₹${availableAmount.toLocaleString()}`
        )
        return
      }
    }

    // Validate dealer wallet payment for any user when dealer is present in order
    if (selectedOrder?.details?.salesPerson?.jobTitle === "DEALER" && newPayment.isWalletPayment) {
      const availableAmount = dealerWalletData?.financial?.availableAmount || 0
      const paymentAmount = Number(newPayment.paidAmount)

      if (paymentAmount > availableAmount) {
        Toast.error(
          `Insufficient dealer wallet balance. Available: ₹${availableAmount.toLocaleString()}`
        )
        return
      }
    }

    // Process dealer wallet payment if applicable
    if (
      selectedOrder?.details?.salesPerson?.jobTitle === "DEALER" &&
      newPayment.isWalletPayment &&
      dealerWalletData
    ) {
      console.log("Processing dealer wallet payment")
      const paymentAmount = Number(newPayment.paidAmount)
      const isValid = await processDealerWalletPayment(orderId, paymentAmount)

      if (!isValid) {
        return
      }
    }

    setLoading(true)
    try {
      // Handle Agri Sales orders differently
      if (isAgriSalesOrder) {
        const instance = NetworkManager(API.INVENTORY.ADD_AGRI_SALES_ORDER_PAYMENT)
        const payload = {
          paidAmount: newPayment.paidAmount,
          paymentDate: newPayment.paymentDate,
          modeOfPayment: newPayment.isWalletPayment ? "Wallet" : newPayment.modeOfPayment,
          bankName: newPayment.bankName || "",
          transactionId: newPayment.transactionId || "",
          utrNumber: newPayment.utrNumber?.trim() || "",
          chequeNumber: newPayment.chequeNumber?.trim() || "",
          receiptPhoto: newPayment.receiptPhoto || [],
          remark: buildRemarkWithReceiptPayee(newPayment.remark, newPayment.receiptPayeeName) || "",
          isWalletPayment: false, // Agri Sales orders don't support wallet payments
          paymentStatus: "PENDING",
        }

        const response = await instance.request(payload, [`${orderId}/payment`])
        
        if (response?.data) {
          Toast.success(response?.data?.message || "Payment added successfully")
          setShowPaymentForm(false)
          setExpandedAddPaymentAccordion(false)
          resetPaymentForm(false)
          
          await checkSavedPaymentsAgainstBank(
            paymentsFromAddResponse(response.data, 1),
            true,
            selectedOrder?.details?._id || selectedOrder?._id
          )
          refreshComponent()
          if (selectedOrder) {
            await refreshModalData()
          } else {
            await getOrders()
          }
        } else {
          Toast.error("Failed to add payment")
        }
        setLoading(false)
        return
      }

      // Handle regular orders (existing flow)
      const instance = NetworkManager(API.ORDER.ADD_PAYMENT)

      // Ensure isWalletPayment is a boolean and construct payload explicitly
      const isWalletPayment = Boolean(newPayment.isWalletPayment)

      // Set payment status - use the status from newPayment, default to PENDING
      const paymentStatus = newPayment.paymentStatus || "PENDING"

      const payload = {
        paidAmount: newPayment.paidAmount,
        paymentDate: newPayment.paymentDate,
        modeOfPayment: newPayment.modeOfPayment,
        bankName: newPayment.bankName,
        transactionId: newPayment.transactionId || "",
        utrNumber: newPayment.utrNumber?.trim() || "",
        chequeNumber: newPayment.chequeNumber?.trim() || "",
        remark: buildRemarkWithReceiptPayee(newPayment.remark, newPayment.receiptPayeeName),
        receiptPhoto: newPayment.receiptPhoto || [],
        isWalletPayment: isWalletPayment,
        paymentStatus: paymentStatus
      }

      console.log("Payment payload:", payload)
      console.log("isWalletPayment value:", isWalletPayment)
      console.log("newPayment.isWalletPayment:", newPayment.isWalletPayment)

      const response = await instance.request(payload, [orderId])

      if (response?.data) {
        // Log dealer wallet payment processing
        if (
          selectedOrder?.details?.salesPerson?.jobTitle === "DEALER" &&
          newPayment.isWalletPayment
        ) {
          console.log("Dealer wallet payment processed successfully")
          console.log("Payment response:", response?.data)
        }
        Toast.success(response?.data?.message || "Payment added successfully")
        setShowPaymentForm(false)
        setExpandedAddPaymentAccordion(false)
        resetPaymentForm(false)

        await checkSavedPaymentsAgainstBank(
          paymentsFromAddResponse(response.data, 1),
          false,
          selectedOrder?.details?._id || selectedOrder?._id
        )

        // Refresh wallet data if it was a wallet payment
        if (newPayment.isWalletPayment) {
          if (selectedOrder?.details?.salesPerson?.jobTitle === "DEALER") {
            await refetchDealerWallet()
          }
        }

        // Set pending update and force refresh
        setPendingOrderUpdate(orderId)

        // Direct API call to refresh orders data
        try {
          const instance = NetworkManager(API.ORDER.GET_ORDERS)
          const params = buildRegularOrderListParams({
            viewMode,
            startDate,
            endDate,
            debouncedSearchTerm,
            orderDateRangeBy,
            selectedSalesPerson,
            selectedSalesPersonIsDealer,
            selectedVillage,
            selectedDistrict,
            selectedPlant,
            selectedSubtype,
            user,
            page: 1,
            limit: DASHBOARD_ORDERS_PAGE_SIZE,
            queueFarmReadyOnly: viewMode === "ready_for_dispatch" ? queueFarmReadyOnly : false,
            selectedStatuses,
            needsDispatchFilter: needsDispatchPreset,
            filterExpectedNursery,
          })

          let ordersData = []
          if (viewMode === "dispatch_process") {
            const paramsInProcess = { ...params }
            const paramsDispatchedTab = {
              ...params,
              dispatched: true,
              status: "ACCEPTED,FARM_READY",
            }
            delete paramsDispatchedTab.startDate
            delete paramsDispatchedTab.endDate
            const refreshParallel = new AbortController()
            const refreshSig = refreshParallel.signal
            const [resInProcess, resDispatched] = await Promise.all([
              instance.request({}, paramsInProcess, { signal: refreshSig }),
              instance.request({}, paramsDispatchedTab, { signal: refreshSig }),
            ])
            ordersData = mergeOrdersByIdPrimaryFirst(
              resInProcess?.data?.data?.data || [],
              resDispatched?.data?.data?.data || []
            )
          } else {
            const response = await instance.request({}, params)
            ordersData = response?.data?.data?.data || []
          }

          // Process the fresh orders data
          const freshOrders = (ordersData || [])
            .map((data) => {
              const {
                farmer,
                numberOfPlants,
                additionalPlants = 0,
                totalPlants,
                rate,
                salesPerson,
                createdAt,
                orderStatus,
                id,
                payment,
                bookingSlot,
                orderId,
                publicOrderCode,
                whatsappAcceptedSentAt,
                whatsappAcceptedMessageKey,
                whatsappDispatchSentAt,
                whatsappDispatchMessageKey,
                vehicleLoaded,
                vehicleLoadedAt,
                vehicleLoadedQuantity,
                whatsappFarmReadySentAt,
                whatsappFarmReadyMessageKey,
                farmReadyWhatsappConfirmedAt,
                revivedViaFarmerWhatsappAt,
                revivedViaFarmerWhatsappFromStatus,
                whatsappCancelActivityLog,
                whatsappFarmReadyActivityLog,
                plantType,
                plantSubtype,
                plantLineItems,
                remainingPlants,
                returnedPlants,
                damagedPlants,
                statusChanges,
                orderRemarks,
                dealerOrder,
                farmReadyDate,
                orderBookingDate,
                deliveryDate,
                oldDeliveryDate,
                dispatchedFromAnotherSlot,
                pastDueSlotRollover,
                orderFor: orderForRaw,
                expectedNursery
              } = data || {}
              const orderFor = normalizeOrderFor(orderForRaw)
              const deliveryDisplay = formatDeliveryDateDisplay(
                {
                  deliveryDate,
                  oldDeliveryDate,
                  dispatchedFromAnotherSlot,
                  pastDueSlotRollover,
                },
                ORDER_DATE_DISPLAY
              )
              const basePlants = numberOfPlants || 0
              const extraPlants = additionalPlants || 0
              const totalPlantCount =
                typeof totalPlants === "number" ? totalPlants : basePlants + extraPlants
              const remainingPlantCount =
                typeof remainingPlants === "number" ? remainingPlants : totalPlantCount
              const billablePlantCount = computeBillablePlantsForAmount({
                numberOfPlants: basePlants,
                additionalPlants: extraPlants,
                totalPlants,
                returnedPlants,
                damagedPlants,
              })
              const lineItemsAmount =
                Array.isArray(plantLineItems) && plantLineItems.length > 0
                  ? plantLineItems.reduce(
                      (s, l) =>
                        s + (Number(l.numberOfPlants) || 0) * (Number(l.rate) || 0),
                      0
                    ) +
                    (Number(extraPlants) || 0) * (Number(rate) || 0)
                  : null
              const totalOrderAmount = Number(
                lineItemsAmount != null ? lineItemsAmount : rate * billablePlantCount
              )
              const latestSlot = mapSlotForUi(bookingSlot)
              const { startDay, endDay } = latestSlot || {}
              const start = startDay ? moment(startDay, "DD-MM-YYYY").format("D") : "N/A"
              const end = endDay ? moment(endDay, "DD-MM-YYYY").format("D") : "N/A"
              const monthYear = startDay
                ? moment(startDay, "DD-MM-YYYY").format("MMMM, YYYY")
                : "N/A"
              return {
                order: orderId != null && orderId !== "" ? orderId : publicOrderCode,
                farmerName: orderFor
                  ? `${orderFor.name} · Booking: ${farmer?.name || "Unknown"}`
                  : dealerOrder
                  ? `via ${salesPerson?.name || "Unknown"}`
                  : farmer?.name || "Unknown",
                plantType: (() => {
                  if (Array.isArray(plantLineItems) && plantLineItems.length > 0) {
                    const first = plantLineItems[0]
                    const head = `${first?.plantNameSnapshot || plantType?.name || "Unknown"} -> ${
                      first?.plantSubtypeSnapshot || plantSubtype?.name || "Unknown"
                    }`
                    return plantLineItems.length > 1
                      ? `${head} +${plantLineItems.length - 1} more`
                      : head
                  }
                  return `${plantType?.name || "Unknown"} -> ${plantSubtype?.name || "Unknown"}`
                })(),
                quantity: basePlants,
                totalPlants: totalPlantCount,
                billablePlants: billablePlantCount,
                additionalPlants: extraPlants,
                basePlants,
                orderDate: formatOrderDateDisplay(orderBookingDate || createdAt),
                deliveryDate: deliveryDisplay.current,
                oldDeliveryDate: oldDeliveryDate || null,
                dispatchedFromAnotherSlot: !!dispatchedFromAnotherSlot,
                pastDueSlotRollover: !!pastDueSlotRollover,
                deliveryDateDisplay: deliveryDisplay,
                rate,
                total: `₹ ${Number(totalOrderAmount).toFixed(2)}`,
                "Paid Amt": `₹ ${Number(getTotalPaidAmount(payment)).toFixed(2)}`,
                "remaining Amt": `₹ ${(totalOrderAmount - Number(getTotalPaidAmount(payment))).toFixed(2)}`,
                "remaining Plants": remainingPlantCount,
                "returned Plants": returnedPlants || 0,
                orderStatus: orderStatus,
                deliveryChallanInvoiceNumber: data?.deliveryChallanInvoiceNumber || null,
                officialDeliveryChallanNumber: data?.officialDeliveryChallanNumber || null,
                Delivery: `${start} - ${end} ${monthYear}`,
                "Farm Ready": formatFarmReadyDateCell(farmReadyDate),
              details: {
                farmer,
                contact: farmer?.mobileNumber,
                orderNotes: "Premium quality seed potatoes",
                soilType: "Sandy loam",
                irrigationType: "Sprinkler system",
                lastDelivery: "2024-11-05",
                payment,
                orderid: id,
                salesPerson,
                plantID: plantType?.id,
                plantSubtypeID: plantSubtype?.id,
                plantLineItems: Array.isArray(plantLineItems) ? plantLineItems : [],
                bookingSlot: latestSlot,
                slotHistory: Array.isArray(bookingSlot)
                  ? bookingSlot.filter(Boolean)
                  : bookingSlot
                  ? [bookingSlot]
                  : [],
                rate: rate,
                numberOfPlants: basePlants,
                additionalPlants: extraPlants,
                totalPlants: totalPlantCount,
                billablePlants: billablePlantCount,
                remainingPlants: remainingPlantCount,
                returnedPlants: Number(returnedPlants) || 0,
                damagedPlants: Number(damagedPlants) || 0,
                orderFor: orderFor || null,
                expectedNursery: expectedNursery != null ? String(expectedNursery).trim() : null,
                statusChanges: statusChanges || [],
                orderRemarks: orderRemarks || [],
                voiceNotes: data?.voiceNotes || [],
                deliveryChanges: data.deliveryChanges || [],
                returnHistory: data?.returnHistory || [],
                dispatchHistory: data?.dispatchHistory || [],
                orderEditHistory: data?.orderEditHistory || [], // Include order edit history
                publicOrderCode: publicOrderCode || null,
                whatsappAcceptedSentAt: whatsappAcceptedSentAt || null,
                whatsappAcceptedMessageKey: whatsappAcceptedMessageKey || null,
                whatsappDispatchSentAt: whatsappDispatchSentAt || null,
                whatsappDispatchMessageKey: whatsappDispatchMessageKey || null,
                vehicleLoaded: Boolean(vehicleLoaded),
                vehicleLoadedAt: vehicleLoadedAt || null,
                vehicleLoadedQuantity: vehicleLoadedQuantity || 0,
                whatsappFarmReadySentAt: whatsappFarmReadySentAt || null,
                whatsappFarmReadyMessageKey: whatsappFarmReadyMessageKey || null,
                farmReadyWhatsappConfirmedAt: farmReadyWhatsappConfirmedAt || null,
                revivedViaFarmerWhatsappAt: revivedViaFarmerWhatsappAt || null,
                revivedViaFarmerWhatsappFromStatus: revivedViaFarmerWhatsappFromStatus || null,
                whatsappCancelActivityLog: Array.isArray(whatsappCancelActivityLog)
                  ? whatsappCancelActivityLog
                  : [],
                whatsappFarmReadyActivityLog: Array.isArray(whatsappFarmReadyActivityLog)
                  ? whatsappFarmReadyActivityLog
                  : [],
                dealerOrder: dealerOrder || false,
                farmReadyDate: farmReadyDate,
                deliveryDate: deliveryDate || null, // Include deliveryDate in details
                oldDeliveryDate: oldDeliveryDate || null,
                dispatchedFromAnotherSlot: !!dispatchedFromAnotherSlot,
                pastDueSlotRollover: !!pastDueSlotRollover,
                pastDueSlotRolloverAt: data?.pastDueSlotRolloverAt || null,
                dispatchDayKey: data?.dispatchDayKey || null,
                dispatchTargetDate: data?.dispatchTargetDate || null,
                deliveryChallanInvoiceNumber: data?.deliveryChallanInvoiceNumber || null,
                officialDeliveryChallanNumber: data?.officialDeliveryChallanNumber || null,
              },
            }
            })
            .filter((order) => order != null && order.order != null && order.order !== "")

          // Update the orders state with fresh data
          setOrders(freshOrders)

          // Find and update the selected order
          const updatedOrder = freshOrders.find((order) => order.details.orderid === orderId)
          if (updatedOrder) {
            setSelectedOrder(updatedOrder)
          }
        } catch (error) {
          console.error("Error refreshing orders after payment:", error)
          // Fallback to the original refresh method
          setRefresh(!refresh)
        }
      } else {
        Toast.error("Failed to add payment")
      }
    } catch (error) {
      console.error("Error adding payment:", error)
      Toast.error(error?.response?.data?.message || error?.message || "Failed to add payment")
    } finally {
      setLoading(false)
    }
  }

  const handlePaymentInputChange = (field, value) => {
    setNewPayment((prev) => {
      const updatedPayment = {
        ...prev,
        [field]: value
      }

      // Update payment status when wallet payment is toggled
      if (field === "isWalletPayment") {
        // Ensure value is a boolean
        const isWalletPayment = Boolean(value)
        updatedPayment.isWalletPayment = isWalletPayment

        // For OFFICE_ADMIN, always keep payment status as PENDING
        // For other roles, keep as PENDING by default - only COLLECTED payments impact wallet
        if (user?.role === "OFFICE_ADMIN") {
          updatedPayment.paymentStatus = "PENDING"
          console.log("OFFICE_ADMIN wallet payment - status set to PENDING")
        } else {
          updatedPayment.paymentStatus = "PENDING" // Default to PENDING for all roles
          console.log(
            "Wallet payment toggled:",
            value,
            "Boolean value:",
            isWalletPayment,
            "Payment status set to:",
            updatedPayment.paymentStatus
          )
        }
      }

      return updatedPayment
    })
  }

  /** Scan / rescan receipt — fills payee, date, UTR; amount only when OCR returns it. */
  const applyPaymentReceiptOcr = React.useCallback(async (imageUrl, { overwrite = false } = {}) => {
    if (!imageUrl || !/^https?:\/\//i.test(String(imageUrl))) return false
    setUpiOcrLoading(true)
    try {
      const ocr = await extractUpiFromReceiptImageUrl(imageUrl)
      if (ocr?.success && ocr?.data) {
        const d = ocr.data
        const hasAmount = ocrDataHasAmount(d)
        setNewPayment((prev) =>
          mergeUpiOcrIntoPaymentState(prev, d, { fillAmount: true, overwrite })
        )
        const verifyHint = d.needs_review ? " — please verify all fields" : ""
        Toast.success(
          overwrite
            ? hasAmount
              ? `Receipt rescanned — amount & details updated${verifyHint}`
              : `Receipt rescanned — no amount on receipt; enter amount${verifyHint}`
            : hasAmount
              ? `Receipt scanned — amount & details filled${verifyHint}`
              : `Receipt scanned — enter amount (not detected on receipt)${verifyHint}`
        )
        return true
      }
      Toast.error("Could not read receipt — enter payment details manually")
      return false
    } catch (err) {
      console.warn("UPI OCR:", err)
      Toast.error(err?.message || "Could not read receipt")
      return false
    } finally {
      setUpiOcrLoading(false)
    }
  }, [])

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
    } catch (err) {
      console.error("Receipt upload:", err)
      Toast.error("Failed to upload receipt")
      return []
    } finally {
      setPaymentReceiptBusy(false)
    }
  }

  const applyOcrToPaymentDraft = async (imageUrl, draft, { overwrite = false } = {}) => {
    if (!imageUrl || !/^https?:\/\//i.test(String(imageUrl))) return null
    setUpiOcrLoading(true)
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
      setUpiOcrLoading(false)
    }
  }

  const refreshAfterPaymentSaved = async (orderId, payments) => {
    setShowPaymentForm(false)
    setExpandedAddPaymentAccordion(false)
    resetPaymentForm(false)
    if (payments.some((p) => p.isWalletPayment)) {
      if (selectedOrder?.details?.salesPerson?.jobTitle === "DEALER") {
        await refetchDealerWallet()
      }
    }
    setPendingOrderUpdate(orderId)
    if (selectedOrder) {
      await refreshModalData()
    } else {
      await getOrders()
    }
  }

  const handleAddPaymentsBatch = async (orderId, payments) => {
    if (!payments?.length) {
      Toast.error("Add at least one payment")
      return
    }

    const isAgriSalesOrder =
      selectedOrder?.isAgriSalesOrder ||
      orders.find((o) => o.details?.orderid === orderId)?.isAgriSalesOrder

    if (isAgriSalesOrder && payments.some((p) => p.isWalletPayment)) {
      Toast.error("Wallet payment is not available for Agri Sales orders")
      return
    }

    setLoading(true)
    try {
      if (isAgriSalesOrder) {
        const instance = NetworkManager(API.INVENTORY.ADD_AGRI_SALES_ORDER_PAYMENT)
        const savedFromApi = []
        let lastMessage = ""
        for (const payload of payments) {
          const body = {
            ...payload,
            isWalletPayment: false,
            paymentStatus: "PENDING",
          }
          const response = await instance.request(body, [`${orderId}/payment`])
          if (!response?.data) {
            Toast.error("Failed to add payment")
            return
          }
          lastMessage = response.data.message || lastMessage
          savedFromApi.push(...paymentsFromAddResponse(response.data, 1))
        }
        Toast.success(
          lastMessage ||
            (payments.length === 1
              ? "Payment added successfully"
              : `${payments.length} payments added successfully`)
        )
        await checkSavedPaymentsAgainstBank(
          savedFromApi,
          true,
          selectedOrder?.details?._id || selectedOrder?._id
        )
        await refreshAfterPaymentSaved(orderId, payments)
        return
      }

      const instance = NetworkManager(API.ORDER.ADD_PAYMENTS_BATCH)
      const response = await instance.request({ payments }, [orderId])
      if (response?.data) {
        Toast.success(
          response?.data?.message ||
            (payments.length === 1
              ? "Payment added successfully"
              : `${payments.length} payments added successfully`)
        )
        await checkSavedPaymentsAgainstBank(
          paymentsFromAddResponse(response.data, payments.length),
          false,
          selectedOrder?.details?._id || selectedOrder?._id
        )
        await refreshAfterPaymentSaved(orderId, payments)
      } else {
        Toast.error("Failed to add payments")
      }
    } catch (error) {
      console.error("Error adding payments:", error)
      Toast.error(error?.response?.data?.message || error?.message || "Failed to add payments")
    } finally {
      setLoading(false)
    }
  }

  // Function to get dealer wallet balance for payment validation
  const getDealerWalletBalance = () => {
    if (selectedOrder?.details?.salesPerson?.jobTitle === "DEALER") {
      return dealerWalletData?.financial?.availableAmount || 0
    }
    return walletData?.financial?.availableAmount || 0
  }

  // Function to check if dealer wallet payment is available
  const isDealerWalletPaymentAvailable = () => {
    return selectedOrder?.details?.salesPerson?.jobTitle === "DEALER" && dealerWalletData
  }

  // Function to process dealer wallet payment
  const processDealerWalletPayment = async (orderId, paymentAmount) => {
    try {
      console.log("=== processDealerWalletPayment DEBUG ===")
      console.log("Processing dealer wallet payment for order:", orderId)
      console.log("Payment amount:", paymentAmount)
      console.log("Dealer wallet data:", dealerWalletData)

      if (!dealerWalletData?.financial) {
        console.error("No dealer wallet data available")
        return false
      }

      const availableAmount = dealerWalletData.financial.availableAmount || 0

      if (paymentAmount > availableAmount) {
        console.error("Insufficient dealer wallet balance")
        Toast.error(
          `Insufficient dealer wallet balance. Available: ₹${availableAmount.toLocaleString()}`
        )
        return false
      }

      console.log("Dealer wallet payment validation passed")
      return true
    } catch (error) {
      console.error("Error processing dealer wallet payment:", error)
      return false
    }
  }

  // Function to get payment status display text
  const getPaymentStatusDisplay = () => {
    const isWalletPayment = Boolean(newPayment.isWalletPayment)
    const paymentStatus = newPayment.paymentStatus || "PENDING"

    console.log("getPaymentStatusDisplay - newPayment.isWalletPayment:", newPayment.isWalletPayment)
    console.log("getPaymentStatusDisplay - isWalletPayment:", isWalletPayment)
    console.log("getPaymentStatusDisplay - paymentStatus:", paymentStatus)

    if (paymentStatus === "COLLECTED") {
      return {
        status: "COLLECTED",
        color: "text-green-700",
        bgColor: "bg-green-100",
        borderColor: "border-green-200",
        message: isWalletPayment ? "Wallet Payment (Collected)" : "Payment Collected"
      }
    } else {
      return {
        status: "PENDING",
        color: "text-gray-600",
        bgColor: "bg-gray-100",
        borderColor: "border-gray-200",
        message: isWalletPayment
          ? "Wallet Payment (Pending)"
          : "Contact Accountant to change status"
      }
    }
  }

  // Function to reset payment form with correct status
  const resetPaymentForm = (isWalletPayment = false) => {
    // Always default to PENDING - only COLLECTED payments impact wallet
    const paymentStatus = "PENDING"

    console.log("Resetting payment form:")
    console.log("isWalletPayment parameter:", isWalletPayment)
    console.log("paymentStatus:", paymentStatus)

    setNewPayment({
      paidAmount: "",
      paymentDate: moment().format("YYYY-MM-DD"),
      modeOfPayment: "",
      bankName: "",
      transactionId: "",
      utrNumber: "",
      chequeNumber: "",
      remark: "",
      receiptPhoto: [],
      receiptPayeeName: "",
      paymentStatus: paymentStatus,
      isWalletPayment: Boolean(isWalletPayment)
    })
  }

  // Function to initialize payment form when opened
  const initializePaymentForm = () => {
    // Always default to false for wallet payment - user must explicitly choose
    const shouldUseWalletPayment = false

    console.log("Initializing payment form:")
    console.log("shouldUseWalletPayment:", shouldUseWalletPayment)

    resetPaymentForm(shouldUseWalletPayment)
  }

  const openAddPaymentForm = () => {
    if (!showPaymentForm) initializePaymentForm()
    setShowPaymentForm(true)
    setExpandedAddPaymentAccordion(true)
  }

  const openOrderForAddPayment = React.useCallback((row, e) => {
    e?.stopPropagation?.()
    if (!row) return
    setSelectedOrder(row)
    setActiveTab("payments")
    setIsOrderModalOpen(true)
    pendingOpenAddPaymentRef.current = true
  }, [])

  const openAgriOrderEdit = React.useCallback((row, e) => {
    e?.stopPropagation?.()
    if (!row) return
    if (
      !canEditAgriSalesOrderRow(row, {
        canEditOrderCore,
        isRamAgriSalesUser,
        isRamAgriMasterUser,
      })
    ) {
      Toast.error("This Ram Agri order cannot be edited")
      return
    }
    setActiveTab("overview")
    setIsOrderModalOpen(false)
    setUpdatedObject(null)
    setQuantityDeltaInput("")
    setAgriOrderToEdit(row)
    setLinkedAgriSourceOrder(null)
    setShowAddAgriSalesOrderForm(true)
  }, [canEditOrderCore, isRamAgriSalesUser, isRamAgriMasterUser])

  const openOrderDetailsModal = React.useCallback((row, { tab = "overview" } = {}) => {
    if (!row) return
    if (row.isAgriSalesOrder || row.details?.isRamAgriProduct) {
      const oid = row.details?.orderid || row.details?._id || row.details?.mongoId
      if (oid) {
        setSelectedAgriOrderIdForDetail(String(oid))
        setAgriDetailInitialTab(tab === "payments" ? "collections" : tab === "activity" ? "overview" : tab)
        setAgriDetailModalOpen(true)
      }
      return
    }
    setSelectedOrder(row)
    setActiveTab(tab)
    setIsOrderModalOpen(true)
  }, [])

  const autoOpenedOrderRef = React.useRef("")
  const sawOrderLoadRef = React.useRef(false)
  React.useEffect(() => {
    if (!autoOpenOrderId) {
      autoOpenedOrderRef.current = ""
      sawOrderLoadRef.current = false
      return
    }
    if (loading) {
      sawOrderLoadRef.current = true
      return
    }
    if (!sawOrderLoadRef.current) return
    const id = String(autoOpenOrderId)
    if (autoOpenedOrderRef.current === id) return
    const match = (orders || []).find((row) => String(row?.details?.orderid || "") === id)
    if (!match) {
      onOrderModalClose?.()
      return
    }
    autoOpenedOrderRef.current = id
    openOrderDetailsModal(match)
  }, [autoOpenOrderId, orders, loading, openOrderDetailsModal, onOrderModalClose])

  const orderModalWasOpenRef = React.useRef(false)
  React.useEffect(() => {
    if (isOrderModalOpen) {
      orderModalWasOpenRef.current = true
      return
    }
    if (!orderModalWasOpenRef.current) return
    orderModalWasOpenRef.current = false
    onOrderModalClose?.()
  }, [isOrderModalOpen, onOrderModalClose])

  useEffect(() => {
    if (
      !pendingOpenAddPaymentRef.current ||
      !isOrderModalOpen ||
      !selectedOrder ||
      activeTab !== "payments"
    ) {
      return
    }
    pendingOpenAddPaymentRef.current = false
    openAddPaymentForm()
  }, [isOrderModalOpen, selectedOrder?.details?.orderid, activeTab])

  const fetchPendingRateRequestForOrder = React.useCallback(async (orderRow) => {
    const mongoId = orderRow?.details?._id || orderRow?.details?.mongoId
    const hasPending = orderRow?.details?.pendingRateChangeRequestId
    if (!mongoId || !hasPending) {
      setPendingRateRequest(null)
      return
    }
    setPendingRateRequestLoading(true)
    try {
      const instance = NetworkManager(API.RATE_CHANGE_REQUEST.GET_ALL)
      const res = await instance.request(null, { orderId: mongoId, status: "PENDING" })
      const list = res?.data?.data || []
      setPendingRateRequest(list.length > 0 ? list[0] : null)
    } catch {
      setPendingRateRequest(null)
    } finally {
      setPendingRateRequestLoading(false)
    }
  }, [])

  const refreshOrderModalContext = React.useCallback(
    async ({ resetEditForm = false } = {}) => {
      const oid = selectedOrder?.details?.orderid
      if (!oid) return
      setModalContextRefreshing(true)
      try {
        const list = await getOrders()
        let freshOrder = selectedOrder
        if (Array.isArray(list)) {
          const updatedOrder = list.find(
            (order) => String(order?.details?.orderid) === String(oid)
          )
          if (updatedOrder) {
            freshOrder = updatedOrder
            setSelectedOrder(updatedOrder)
          }
        }

        const isPlantOrder =
          freshOrder &&
          !freshOrder.isAgriSalesOrder &&
          !freshOrder?.details?.isRamAgriProduct
        if (isPlantOrder && freshOrder.details?.plantID) {
          const subtypeId = freshOrder.details?.plantSubtypeID
          if (subtypeId) {
            getSlots(freshOrder.details.plantID, subtypeId)
          }
          loadOrderEditSubtypes(freshOrder.details.plantID)
          loadOrderEditTrays()
        }

        await fetchPendingRateRequestForOrder(freshOrder)

        if (resetEditForm && activeTab === "edit" && freshOrder && canEditOrderCore) {
          setUpdatedObject(
            buildOrderEditState(freshOrder, { resolvePlantCounts, canEditPlantSubtype })
          )
          setQuantityDeltaInput("")
        }
      } catch (error) {
        console.error("Error refreshing modal context:", error)
      } finally {
        setModalContextRefreshing(false)
      }
    },
    [
      selectedOrder?.details?.orderid,
      selectedOrder,
      activeTab,
      canEditOrderCore,
      canEditPlantSubtype,
      resolvePlantCounts,
      fetchPendingRateRequestForOrder
    ]
  )

  const refreshModalData = refreshOrderModalContext

  // Add function to handle row selection
  const toggleRowSelection = (orderId, rowData) => {
    setSelectedRows((prevSelectedRows) => {
      const newSelectedRows = new Map(prevSelectedRows)

      // If row is already selected, remove it
      if (newSelectedRows.has(orderId)) {
        newSelectedRows.delete(orderId)
      } else {
        // Add the full row data to the map
        newSelectedRows.set(orderId, {
          ...rowData,
          details: {
            ...rowData.details,
            orderid: orderId
          }
        })
      }

      return newSelectedRows
    })
  }
  // Add function to handle "Select All" functionality
  const toggleSelectAll = () => {
    if (!orders || orders.length === 0) return

    if (selectedRows.size === orders.length) {
      setSelectedRows(new Map())
    } else {
      const next = new Map()
      orders.forEach((order) => {
        next.set(order.details.orderid, {
          ...order,
          details: { ...order.details, orderid: order.details.orderid },
        })
      })
      setSelectedRows(next)
    }
  }

  const getSelectedOrderRowsList = React.useCallback(() => {
    if (selectedRows instanceof Map) return Array.from(selectedRows.values())
    return (orders || []).filter((o) => selectedRows.has(o.details.orderid))
  }, [selectedRows, orders])

  const fetchWhatsappOutboundForBatch = React.useCallback(async (batchId) => {
    if (!batchId) return
    setWhatsappBatchLoading(batchId)
    try {
      const instance = NetworkManager(API.ORDER.WHATSAPP_OUTBOUND_LOG)
      const res = await instance.request(
        {},
        { batchId, limit: 200, templateType: "farm_ready", _: Date.now() }
      )
      const payload = res?.data?.data || res?.data
      const rows = Array.isArray(payload?.data) ? payload.data : []
      setWhatsappBatchRows((prev) => ({ ...prev, [batchId]: rows }))
    } catch (err) {
      console.error("WhatsApp batch log fetch failed:", err)
      Toast.error("Failed to load campaign details")
    } finally {
      setWhatsappBatchLoading(null)
    }
  }, [])

  const fetchWhatsappCampaigns = React.useCallback(async (page = 1, { expandBatchId = null } = {}) => {
    setWhatsappLogLoading(true)
    try {
      const instance = NetworkManager(API.ORDER.WHATSAPP_CAMPAIGNS)
      const res = await instance.request(
        {},
        { page, limit: 20, templateType: "farm_ready", _: Date.now() }
      )
      const payload = res?.data?.data || res?.data
      setWhatsappCampaigns(Array.isArray(payload?.data) ? payload.data : [])
      setWhatsappUncategorizedStats(payload?.uncategorizedStats || null)
      setWhatsappCampaignPagination(payload?.pagination || { total: 0, totalPages: 0, limit: 20 })
      setWhatsappCampaignPage(page)
      const openId = expandBatchId || expandedWhatsappBatchId
      if (openId) {
        await fetchWhatsappOutboundForBatch(openId)
      }
    } catch (err) {
      console.error("WhatsApp campaigns fetch failed:", err)
      Toast.error("Failed to load WhatsApp campaigns")
      setWhatsappCampaigns([])
    } finally {
      setWhatsappLogLoading(false)
    }
  }, [expandedWhatsappBatchId, fetchWhatsappOutboundForBatch])

  const resetFarmReadyCampaignDialog = () => {
    setCampaignNameDialogOpen(false)
    setPendingFarmReadyRows([])
    setPendingFarmReadyBulkCount(0)
    setWatiCampaignName("")
  }

  const openFarmReadyWhatsappForRows = (rows) => {
    const list = Array.isArray(rows) ? rows.filter(Boolean) : []
    if (list.length === 0) {
      Toast.error("Select an order first")
      return
    }
    const eligible = getEligibleFarmReadyWhatsappRows(list, whatsappUnlimitedResend)
    const disableReason =
      list.length === 1
        ? getFarmReadyWhatsappDisableReasonForRow(list[0], whatsappUnlimitedResend)
        : getFarmReadyWhatsappDisableReason(list, whatsappUnlimitedResend, selectedRows)
    if (eligible.length === 0) {
      Toast.error(
        disableReason || "No selected orders are eligible for farm-ready WhatsApp"
      )
      return
    }
    if (!whatsappMessagingEnabled) {
      Toast.error("WhatsApp messaging is turned off")
      return
    }
    setPendingFarmReadyRows(eligible)
    setPendingFarmReadyBulkCount(eligible.length)
    setWatiCampaignName(defaultFarmReadyCampaignName())
    setCampaignNameDialogOpen(true)
  }

  const openFarmReadyWhatsappForSelection = () => {
    openFarmReadyWhatsappForRows(getSelectedOrderRowsList())
  }

  const sendFarmReadyWhatsappCampaign = async () => {
    const campaignName = String(watiCampaignName || "").trim()
    if (!campaignName) {
      Toast.error("Enter a campaign name")
      return
    }
    const eligible =
      pendingFarmReadyRows.length > 0
        ? pendingFarmReadyRows
        : getEligibleFarmReadyWhatsappRows(getSelectedOrderRowsList(), whatsappUnlimitedResend)
    const orderIds = eligible
      .map((row) => String(row?.details?.orderid || row?.details?._id))
      .filter(Boolean)
    if (orderIds.length === 0) {
      Toast.error("No eligible orders to send")
      return
    }
    setFarmReadyCampaignSending(true)
    try {
      const instance = NetworkManager(API.ORDER.WHATSAPP_SEND_SELECTED)
      const res = await instance.request(
        {
          orderIds,
          templateType: "farm_ready",
          campaignName,
        },
        whatsappUnlimitedResend ? { forceResend: "1" } : {}
      )
      const body = res?.data
      if (body?.status === "Success") {
        const d = body?.data
        const bulkResults = Array.isArray(d?.results) ? d.results : null
        const summary = d?.summary || {}
        Toast.success(
          body?.message ||
            `Campaign "${d?.campaignName || campaignName}": ${summary.sent ?? bulkResults?.filter((r) => r.success).length ?? 0} sent`
        )
        if (d?.batchId) {
          const openCampaignBatchId = String(d.batchId)
          setViewMode("whatsapp_log")
          setExpandedWhatsappBatchId(openCampaignBatchId)
          void fetchWhatsappCampaigns(1, { expandBatchId: openCampaignBatchId })
        } else if (viewMode === "whatsapp_log") {
          void fetchWhatsappCampaigns(whatsappCampaignPage)
        }
        setOrders((prev) =>
          (prev || []).map((o) => {
            const oidStr = String(o?.details?.orderid || o?.details?._id)
            const hit = (bulkResults || []).find((r) => String(r.orderId) === oidStr && r.success)
            if (!hit) return o
            const ts =
              hit.whatsappFarmReadySentAt ||
              hit.stored?.whatsappFarmReadySentAt ||
              new Date().toISOString()
            const msgKey =
              hit.whatsappFarmReadyMessageKey ||
              hit.stored?.whatsappFarmReadyMessageKey ||
              null
            return {
              ...o,
              details: {
                ...o.details,
                whatsappFarmReadySentAt: ts,
                ...(msgKey ? { whatsappFarmReadyMessageKey: String(msgKey) } : {}),
              },
            }
          })
        )
        resetFarmReadyCampaignDialog()
      } else {
        Toast.error(body?.message || "Failed to send farm-ready WhatsApp")
      }
    } catch (err) {
      Toast.error(err?.response?.data?.message || "Failed to send farm-ready WhatsApp")
    } finally {
      setFarmReadyCampaignSending(false)
    }
  }

  const getReadyDispatchGroups = async () => {
    if (!isReadyForDispatchTab || showAgriSalesOrders) return
    try {
      const [draftRes, lockedRes, dispatchedRes] = await Promise.all([
        NetworkManager(API.READY_DISPATCH_GROUP.GET_ALL, false, { abortScope: "draft" }).request(
          {},
          { status: "DRAFT" }
        ),
        NetworkManager(API.READY_DISPATCH_GROUP.GET_ALL, false, { abortScope: "locked" }).request(
          {},
          { status: "LOCKED" }
        ),
        NetworkManager(API.READY_DISPATCH_GROUP.GET_ALL, false, { abortScope: "dispatched" }).request(
          {},
          { status: "DISPATCHED" }
        ),
      ])
      const draftList = Array.isArray(draftRes?.data?.data) ? draftRes.data.data : []
      const lockedList = Array.isArray(lockedRes?.data?.data) ? lockedRes.data.data : []
      const dispatchedList = Array.isArray(dispatchedRes?.data?.data)
        ? dispatchedRes.data.data
        : []
      const seen = new Set()
      const merged = []
      for (const g of [...draftList, ...lockedList, ...dispatchedList]) {
        const id = g?._id || g?.id
        const key = id != null ? String(id) : null
        if (!key || seen.has(key)) continue
        seen.add(key)
        merged.push(g)
      }
      merged.sort((a, b) => {
        const ta = new Date(a?.createdAt || 0).getTime()
        const tb = new Date(b?.createdAt || 0).getTime()
        return tb - ta
      })
      setReadyDispatchGroups(merged)
    } catch (error) {
      console.error("Error fetching ready dispatch groups:", error)
      setReadyDispatchGroups([])
    }
  }

  const handleSuggestClubGroups = async () => {
    if (!Number(clubCapacityMax) || Number(clubCapacityMax) <= 0) {
      Toast.error("Please enter valid vehicle capacity")
      return
    }

    const selectedFromMap = selectedRows instanceof Map ? Array.from(selectedRows.values()) : []
    const readyRows = selectedFromMap.length > 0
      ? selectedFromMap
      : (orders || []).filter((r) => !r?.isAgriSalesOrder && r?.orderStatus === "READY_FOR_DISPATCH")

    if (!readyRows.length) {
      Toast.error("No ready-for-dispatch orders available for clubbing")
      return
    }

    setClubLoading(true)
    try {
      const instance = NetworkManager(API.READY_DISPATCH_GROUP.SUGGEST)
      const response = await instance.request({
        orderIds: readyRows.map((r) => r?.details?.orderid).filter(Boolean),
        capacityMeta: {
          type: clubCapacityType,
          unit: clubCapacityUnit,
          max: Number(clubCapacityMax),
        },
      })
      const groups = response?.data?.data?.groups || []
      setClubSuggestedGroups(Array.isArray(groups) ? groups : [])
    } catch (error) {
      console.error("Error suggesting club groups:", error)
      Toast.error(error?.response?.data?.message || "Failed to suggest club groups")
    } finally {
      setClubLoading(false)
    }
  }

  const handleSaveClubGroups = async () => {
    if (!clubSuggestedGroups.length) {
      Toast.error("No suggested groups to save")
      return
    }

    setClubLoading(true)
    try {
      const instance = NetworkManager(API.READY_DISPATCH_GROUP.CREATE)
      await instance.request({
        groups: clubSuggestedGroups.map((g) => ({
          orderIds: g.orderIds,
          capacityMeta: g.capacityMeta,
        })),
      })
      Toast.success("Clubbed groups saved")
      setClubDialogOpen(false)
      setClubSuggestedGroups([])
      await getReadyDispatchGroups()
    } catch (error) {
      console.error("Error saving club groups:", error)
      Toast.error(error?.response?.data?.message || "Failed to save club groups")
    } finally {
      setClubLoading(false)
    }
  }

  const openEditGroupTransport = (group) => {
    const gid = group?._id || group?.id
    if (!gid) return
    const ownerId =
      group?.ownerId?._id || group?.ownerId?.id || group?.ownerId || ""
    const driverId =
      group?.driverId?._id || group?.driverId?.id || group?.driverId || ""
    const vehicleId =
      group?.vehicleId?._id || group?.vehicleId?.id || group?.vehicleId || ""
    setEditTransportGroup(group)
    setEditTransportFleet({
      ownerId: ownerId ? String(ownerId) : "",
      driverId: driverId ? String(driverId) : "",
      vehicleId: vehicleId ? String(vehicleId) : "",
      routeNotes: group?.routeNotes || "",
      driverRemark: group?.driverRemark || "",
      vehicleRemark: group?.vehicleRemark || "",
    })
  }

  const saveEditGroupTransport = async () => {
    const gid = editTransportGroup?._id || editTransportGroup?.id
    if (!gid) return
    setEditTransportSaving(true)
    try {
      const inst = NetworkManager(API.READY_DISPATCH_GROUP.UPDATE)
      await inst.request(
        {
          ownerId: editTransportFleet.ownerId || null,
          driverId: editTransportFleet.driverId || null,
          vehicleId: editTransportFleet.vehicleId || null,
          routeNotes: editTransportFleet.routeNotes || "",
          driverRemark: editTransportFleet.driverRemark || "",
          vehicleRemark: editTransportFleet.vehicleRemark || "",
        },
        { pathParams: [String(gid)] }
      )
      Toast.success("Transport details updated")
      setEditTransportGroup(null)
      setEditTransportFleet(emptyFleetAssignment())
      await getReadyDispatchGroups()
    } catch (e) {
      Toast.error(e?.response?.data?.message || e?.message || "Update failed")
    } finally {
      setEditTransportSaving(false)
    }
  }

  const handleConvertGroupToDispatch = async (group) => {
    try {
      const gid = group?._id || group?.id
      if (!gid) return
      const instance = NetworkManager(API.READY_DISPATCH_GROUP.CONVERT_TO_DISPATCH)
      await instance.request({}, [gid])

      const groupedOrderIds = (group?.orderIds || [])
        .map((o) => (typeof o === "string" ? o : o?._id))
        .filter(Boolean)
        .map(String)

      const preselected = new Map()
      ;(orders || []).forEach((row) => {
        const oid = String(row?.details?.orderid || "")
        if (groupedOrderIds.includes(oid)) {
          preselected.set(oid, row)
        }
      })

      if (!preselected.size) {
        Toast.error("No valid orders found for this group in current list")
        return
      }

      setSelectedRows(preselected)
      setDispatchSourceGroupId(String(gid))
      setIsDispatchFormOpen(true)
    } catch (error) {
      console.error("Error converting group to dispatch:", error)
      Toast.error(error?.response?.data?.message || "Failed to open group for dispatch")
    }
  }

  // Tab badges: GET /order/dashboard-tab-counts (one round-trip; server runs count-only getOrders per tab).
  useEffect(() => {
    if (showAgriSalesOrders) return
    if (slotId) {
      setOrderViewTabTotals({
        booking: 0,
        pending: 0,
        accepted: 0,
        unsown: 0,
        cancelled: 0,
        farmready: 0,
        ready_for_dispatch: 0,
        dispatch_process: 0,
        completed: 0,
      })
      return
    }
    const ac = new AbortController()
    const { signal } = ac
    const run = async () => {
      try {
        const instance = NetworkManager(API.ORDER.DASHBOARD_TAB_COUNTS)
        const res = await instance.request(
          {},
          buildFarmerOrdersDashboardFiltersQuery({
            startDate,
            endDate,
            debouncedSearchTerm,
            orderDateRangeBy,
            selectedSalesPerson,
            selectedSalesPersonIsDealer,
            selectedVillage,
            selectedDistrict,
            selectedPlant,
            selectedSubtype,
            user,
            queueFarmReadyOnly,
            selectedStatuses,
            needsDispatchFilter: needsDispatchPreset,
            filterExpectedNursery,
          }),
          { signal }
        )
        const d = res?.data?.data
        if (!d || typeof d !== "object") return
        setOrderViewTabTotals({
          booking: Number(d.booking) || 0,
          pending: Number(d.pending) || 0,
          accepted: Number(d.accepted) || 0,
          unsown: Number(d.unsown) || 0,
          cancelled: Number(d.cancelled) || 0,
          farmready: Number(d.farmready) || 0,
          ready_for_dispatch: Number(d.ready_for_dispatch) || 0,
          dispatch_process: Number(d.dispatch_process) || 0,
          completed: Number(d.completed) || 0,
        })
      } catch (e) {
        if (isAbortedRequestError(e)) return
        console.error("Error fetching farmer order tab totals:", e)
      }
    }
    run()
    return () => ac.abort()
  }, [
    showAgriSalesOrders,
    slotId,
    debouncedSearchTerm,
    refresh,
    startDate,
    endDate,
    orderDateRangeBy,
    selectedSalesPerson,
    selectedVillage,
    selectedDistrict,
    selectedPlant,
    selectedSubtype,
    user,
    queueFarmReadyOnly,
    selectedStatuses,
    needsDispatchPreset,
    filterExpectedNursery,
  ])

  const fetchOrdersForExport = React.useCallback(async () => {
    if (showAgriSalesOrders) {
      Toast.error("Switch to plant orders (turn off Ram Agri) to export this list.")
      return []
    }
    const exportFlags = { exportAll: "true", page: "1", limit: "200000" }
    if (orderIdsCsv) {
      // Village / sales-person drawers: the list is a fixed set of orders.
      const res = await NetworkManager(API.ORDER.GET_ORDERS).request(
        {},
        { orderIds: orderIdsCsv, ...exportFlags }
      )
      return res?.data?.data?.data || []
    }
    if (slotId) {
      const res = await NetworkManager(API.ORDER.GET_ORDERS_SLOTS).request(
        {},
        {
          ...buildSlotOrderListParams({
            slotId,
            monthName,
            startDay,
            endDay,
            plantId: slotPlantId,
            subtypeId: slotSubtypeId,
            slotOrderFilter,
            page: 1,
            limit: 200000,
            debouncedSearchTerm,
            plantTotals: false,
          }),
          ...exportFlags,
        }
      )
      return res?.data?.data?.data || []
    }
    const instance = NetworkManager(API.ORDER.GET_ORDERS)
    const base = buildRegularOrderListParams({
      viewMode,
      startDate,
      endDate,
      debouncedSearchTerm,
      orderDateRangeBy,
      selectedSalesPerson,
      selectedSalesPersonIsDealer,
      selectedVillage,
      selectedDistrict,
      selectedPlant,
      selectedSubtype,
      user,
      page: 1,
      limit: 200000,
      queueFarmReadyOnly: viewMode === "ready_for_dispatch" ? queueFarmReadyOnly : false,
      selectedStatuses,
      needsDispatchFilter: needsDispatchPreset,
      filterExpectedNursery,
    })
    const params = { ...base, ...exportFlags }

    if (viewMode === "dispatch_process") {
      const paramsInProcess = { ...params }
      const paramsDispatchedTab = {
        ...params,
        dispatched: true,
        status: "ACCEPTED,FARM_READY",
      }
      delete paramsDispatchedTab.startDate
      delete paramsDispatchedTab.endDate
      const [resInProcess, resDispatched] = await Promise.all([
        instance.request({}, paramsInProcess),
        instance.request({}, paramsDispatchedTab),
      ])
      const a = resInProcess?.data?.data?.data || []
      const b = resDispatched?.data?.data?.data || []
      return mergeOrdersByIdPrimaryFirst(a, b)
    }

    const response = await instance.request({}, params)
    return response?.data?.data?.data || []
  }, [
    orderIdsCsv,
    showAgriSalesOrders,
    viewMode,
    startDate,
    endDate,
    debouncedSearchTerm,
    orderDateRangeBy,
    selectedSalesPerson,
    selectedVillage,
    selectedDistrict,
    selectedPlant,
    selectedSubtype,
    user,
    slotId,
    monthName,
    startDay,
    endDay,
    slotPlantId,
    slotSubtypeId,
    slotOrderFilter,
    queueFarmReadyOnly,
    selectedStatuses,
    needsDispatchPreset,
    filterExpectedNursery,
  ])

  const exportActiveFilterCount = React.useMemo(() => {
    let n = 0
    if (startDate && endDate) n += 1
    if (selectedPlant) n += 1
    if (selectedSubtype) n += 1
    if (selectedSalesPerson) n += 1
    if (selectedVillage) n += 1
    if (selectedDistrict) n += 1
    if (Array.isArray(selectedStatuses) && selectedStatuses.length) n += 1
    if (needsDispatchPreset) n += 1
    if (filterExpectedNursery) n += 1
    if (debouncedSearchTerm?.trim()) n += 1
    return n
  }, [
    startDate,
    endDate,
    selectedPlant,
    selectedSubtype,
    selectedSalesPerson,
    selectedVillage,
    selectedDistrict,
    selectedStatuses,
    needsDispatchPreset,
    filterExpectedNursery,
    debouncedSearchTerm,
  ])

  // Load initial data
  useEffect(() => {
    if (viewMode === "dispatch_process" && !showAgriSalesOrders) {
      setOrders([])
      setLoading(false)
      setHasMoreOrders(false)
      setOrdersListEnvelope({ total: null, totalPlantsSum: null })
      if (showAgriSalesOrders) {
        fetchAgriStatusCounts()
      }
      return
    }
    if (viewMode === "whatsapp_log") {
      fetchWhatsappCampaigns(1)
      return
    }
    if (viewMode === "whatsapp_order") {
      return
    }
    getOrders()
    if (showAgriSalesOrders) {
      fetchAgriStatusCounts()
      fetchAgriPendingPaymentsCount()
    }
  }, [
    debouncedSearchTerm,
    refresh,
    startDate,
    endDate,
    viewMode,
    selectedSalesPerson,
    selectedVillage,
    selectedDistrict,
    selectedPlant,
    selectedSubtype,
    selectedStatuses,
    needsDispatchPreset,
    filterExpectedNursery,
    showAgriSalesOrders, // Reload when switching between regular and Agri Sales orders
    selectedDispatchedBy, // Filter by who dispatched (Ram Agri Inputs)
    agriDispatchStatusFilter, // Reload when status filter tab changes (Ram Agri Inputs)
    showOldAgriOrders,
    orderDateRangeBy,
    queueFarmReadyOnly,
    slotId,
    monthName,
    startDay,
    endDay,
    slotPlantId,
    slotSubtypeId,
    slotOrderFilter,
    orderIdsCsv,
  ])

  useEffect(() => {
    if (viewMode !== "whatsapp_log") return undefined
    const timer = setInterval(() => fetchWhatsappCampaigns(whatsappCampaignPage), 15000)
    return () => clearInterval(timer)
  }, [viewMode, whatsappCampaignPage, fetchWhatsappCampaigns])

  useEffect(() => {
    getReadyDispatchGroups()
  }, [viewMode, showAgriSalesOrders, refresh])

  // Function to fetch sales person data

  // State to track if we need to update modal after payment
  const [pendingOrderUpdate, setPendingOrderUpdate] = useState(null)

  // Update dealer ID for wallet when selectedOrder changes
  useEffect(() => {
    const salesPerson = selectedOrder?.details?.salesPerson

    if (salesPerson?.jobTitle === "DEALER" && salesPerson?._id) {
      console.log("Setting dealer ID for wallet:", salesPerson._id)
      setDealerIdForWallet(salesPerson._id)
    } else {
      console.log("Clearing dealer ID for wallet")
      setDealerIdForWallet(null)
    }
  }, [selectedOrder])

  // Load dealer wallet data when dealer ID changes
  useEffect(() => {
    if (dealerIdForWallet) {
      console.log("Loading dealer wallet for dealer ID:", dealerIdForWallet)
      refetchDealerWallet()
    }
  }, [dealerIdForWallet, refetchDealerWallet])

  // Effect to update modal when orders change and we have a pending update
  useEffect(() => {
    if (pendingOrderUpdate && orders.length > 0) {
      const updatedOrder = orders.find((order) => order.details.orderid === pendingOrderUpdate)
      if (updatedOrder) {
        setSelectedOrder(updatedOrder)
        setPendingOrderUpdate(null) // Clear the pending update
      }
    }
  }, [orders, pendingOrderUpdate])

  // Load filter options on component mount
  useEffect(() => {
    loadFilterOptions()
  }, [])

  const plantIdForSubtypeOptions = filtersSheetOpen ? filterDraft.selectedPlant : selectedPlant

  useEffect(() => {
    if (!plantIdForSubtypeOptions) {
      setSubtypes([])
      return
    }
    loadSubtypeOptions(plantIdForSubtypeOptions)
  }, [plantIdForSubtypeOptions])

  useEffect(() => {
    if (!selectedPlant) setSelectedSubtype("")
  }, [selectedPlant])

  // Listen for dispatch creation events to refresh the list
  useEffect(() => {
    const handleDispatchCreated = () => {
      getOrders()
      getReadyDispatchGroups()
    }

    window.addEventListener("dispatchCreated", handleDispatchCreated)

    return () => {
      window.removeEventListener("dispatchCreated", handleDispatchCreated)
    }
  }, [])

  // Load slots when selectedOrder changes (for modal edit functionality)
  useEffect(() => {
    if (selectedOrder?.details?.plantID && selectedOrder?.details?.plantSubtypeID) {
      getSlots(selectedOrder?.details?.plantID, selectedOrder?.details?.plantSubtypeID)
    }
  }, [selectedOrder])

  // Fetch pending rate change request for the selected order (if any)
  useEffect(() => {
    const mongoId = selectedOrder?.details?._id || selectedOrder?.details?.mongoId
    const hasPending = selectedOrder?.details?.pendingRateChangeRequestId
    if (!mongoId || !hasPending) {
      setPendingRateRequest(null)
      return
    }
    let cancelled = false
    const fetchPending = async () => {
      setPendingRateRequestLoading(true)
      try {
        const instance = NetworkManager(API.RATE_CHANGE_REQUEST.GET_ALL)
        const res = await instance.request(null, { orderId: mongoId, status: "PENDING" })
        const list = res?.data?.data || []
        if (!cancelled) {
          setPendingRateRequest(list.length > 0 ? list[0] : null)
        }
      } catch (e) {
        if (!cancelled) setPendingRateRequest(null)
      } finally {
        if (!cancelled) setPendingRateRequestLoading(false)
      }
    }
    fetchPending()
    return () => { cancelled = true }
  }, [selectedOrder])

  useEffect(() => {
    const orderId = selectedOrder?.details?.orderid
    if (!isOrderModalOpen || !orderId || selectedOrder?.isAgriSalesOrder || selectedOrder?.details?.isRamAgriProduct) {
      setLinkedAgriItems([])
      setLinkedAgriLoading(false)
      return
    }

    let mounted = true
    const fetchLinkedAgriItems = async () => {
      try {
        setLinkedAgriLoading(true)
        const instance = NetworkManager(API.INVENTORY.GET_LINKED_AGRI_BY_NURSERY_ORDER)
        const response = await instance.request({}, [orderId])
        const rows = response?.data?.data || []
        if (mounted) {
          setLinkedAgriItems(Array.isArray(rows) ? rows : [])
        }
      } catch (error) {
        if (mounted) setLinkedAgriItems([])
      } finally {
        if (mounted) setLinkedAgriLoading(false)
      }
    }

    fetchLinkedAgriItems()
    return () => {
      mounted = false
    }
  }, [isOrderModalOpen, selectedOrder])

  // Ram Agri list: fetch linked nursery plant dispatch + delivery (plant rows are not in this list)
  useEffect(() => {
    if (!showAgriSalesOrders) {
      setLinkedPlantDispatchByNurseryId({})
      return
    }
    const ids = new Set()
    for (const row of orders || []) {
      const id = getLinkedNurseryOrderIdString(row)
      if (id) ids.add(id)
    }
    if (!ids.size) {
      setLinkedPlantDispatchByNurseryId({})
      return
    }
    let cancelled = false
    ;(async () => {
      const fresh = {}
      await Promise.all(
        [...ids].map(async (orderId) => {
          try {
            const instance = NetworkManager(API.ORDER.GET_ORDER_DISPATCH_DETAILS)
            const res = await instance.request({}, [orderId])
            const data = res?.data?.data
            const prefill = extractLinkedDispatchPrefill(data)
            const deliveryRaw = data?.order?.deliveryDate
            const deliveryLabel =
              deliveryRaw != null && deliveryRaw !== ""
                ? formatOrderDateDisplay(deliveryRaw)
                : null
            const dispatchDateLabel =
              prefill?.dispatchDate != null && prefill.dispatchDate !== ""
                ? moment(prefill.dispatchDate).format(ORDER_DATETIME_DISPLAY)
                : null
            fresh[orderId] = {
              deliveryLabel,
              vehicleNumber: prefill?.vehicleNumber || "",
              driverName: prefill?.driverName || "",
              driverMobile: prefill?.driverMobile || "",
              dispatchDateLabel,
            }
          } catch {
            fresh[orderId] = { error: true }
          }
        })
      )
      if (!cancelled) setLinkedPlantDispatchByNurseryId(fresh)
    })()
    return () => {
      cancelled = true
    }
  }, [showAgriSalesOrders, orders])

  // Load slots when selectedRow changes (for inline editing)
  useEffect(() => {
    if (selectedRow?.details?.plantID && selectedRow?.details?.plantSubtypeID) {
      getSlots(selectedRow?.details?.plantID, selectedRow?.details?.plantSubtypeID)
    }
  }, [selectedRow])

  // Initialize updatedObject when edit tab is active and selectedOrder changes
  useEffect(() => {
    if (activeTab === "edit" && !canEditOrderCore) {
      setActiveTab("overview")
    }
  }, [activeTab, canEditOrderCore])

  useEffect(() => {
    if (!isOrderModalOpen || !selectedOrder || activeTab !== "edit") return
    if (!isRamAgriOrderRow(selectedOrder)) return
    openAgriOrderEdit(selectedOrder)
  }, [
    activeTab,
    isOrderModalOpen,
    selectedOrder?.details?.orderid,
    openAgriOrderEdit,
  ])

  const showOrderSowingDetailsTab = Boolean(
    selectedOrder &&
      !(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) &&
      (selectedOrder.details?.sowingAllowed ||
        selectedOrder.details?.sowingDone ||
        plants.some(
          (p) =>
            String(p.value || p.id || "") === String(selectedOrder.details?.plantID || "") &&
            p.sowingAllowed
        ))
  )

  useEffect(() => {
    if (activeTab === "sowingDetails" && !showOrderSowingDetailsTab) {
      setActiveTab("overview")
    }
  }, [activeTab, showOrderSowingDetailsTab])

  useEffect(() => {
    if (activeTab !== "edit" || !selectedOrder || !canEditOrderCore) return
    if (isRamAgriOrderRow(selectedOrder)) return
    if (!selectedOrder?.details?.orderid) return
    setUpdatedObject(
      buildOrderEditState(selectedOrder, { resolvePlantCounts, canEditPlantSubtype })
    )
    setQuantityDeltaInput("")
    const rofName = normalizeOrderFor(selectedOrder.details?.orderFor)?.name
    setEditBookForExpanded(Boolean(String(rofName || "").trim()))
    // Only re-run when the opened order id or edit eligibility changes — not on every
    // selectedOrder reference refresh (which was wiping in-progress book-for edits).
  }, [
    activeTab,
    selectedOrder?.details?.orderid,
    resolvePlantCounts,
    canEditOrderCore,
    canEditPlantSubtype
  ])

  useEffect(() => {
    if ((activeTab !== "edit" || !canEditOrderCore) && !filtersSheetOpen) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const inst = NetworkManager(API.NURSERY_SITE.LIST)
        const res = await inst.request({}, { activeOnly: "true" })
        const raw = res?.data?.data
        if (!cancelled) setNurserySiteEditOptions(Array.isArray(raw) ? raw : [])
      } catch {
        if (!cancelled) setNurserySiteEditOptions([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [activeTab, canEditOrderCore, filtersSheetOpen])

  useEffect(() => {
    if (
      activeTab !== "edit" ||
      !selectedOrder?.details?.plantID ||
      selectedOrder?.isAgriSalesOrder ||
      selectedOrder?.details?.isRamAgriProduct
    ) {
      return
    }
    loadOrderEditSubtypes(selectedOrder.details.plantID)
    loadOrderEditTrays()
  }, [
    activeTab,
    selectedOrder?.details?.plantID,
    selectedOrder?.isAgriSalesOrder,
    selectedOrder?.details?.isRamAgriProduct
  ])

const loadPlantOptions = async () => {
  try {
    const instance = NetworkManager(API.slots.GET_PLANTS)
    const response = await instance.request()
    const rawPlants = response?.data || response?.data?.data || []

    const formattedPlants = (rawPlants || [])
      .map((plant) => {
        const id = plant.plantId || plant._id || plant.id || ""
        return {
          label: plant.name,
          value: id ? String(id) : "",
          sowingAllowed: plant.sowingAllowed || false // Track if sowing is allowed (same as AddOrderForm)
        }
      })
      .filter((plant) => plant.value)

    setPlants(formattedPlants)
  } catch (error) {
    console.error("Error loading plants:", error)
    setPlants([])
  }
}

const loadSubtypeOptions = async (plantId) => {
  if (!plantId) {
    setSubtypes([])
    return
  }

  setSubtypesLoading(true)
  try {
    const instance = NetworkManager(API.slots.GET_PLANTS_SUBTYPE)
    const response = await instance.request(null, {
      plantId,
      year: currentYear
    })

    const rawSubtypes = response?.data?.subtypes || []
    const formattedSubtypes = rawSubtypes
      .map((subtype) => {
        const id = subtype.subtypeId || subtype._id || ""
        return {
          label: subtype.subtypeName || subtype.name,
          value: id ? String(id) : ""
        }
      })
      .filter((subtype) => subtype.value)

    setSubtypes(formattedSubtypes)
  } catch (error) {
    console.error("Error loading subtypes:", error)
    setSubtypes([])
  } finally {
    setSubtypesLoading(false)
  }
}

const loadOrderEditSubtypes = async (plantId) => {
  if (!plantId) {
    setOrderEditSubtypes([])
    return
  }
  setOrderEditSubtypesLoading(true)
  try {
    const instance = NetworkManager(API.slots.GET_PLANTS_SUBTYPE)
    const response = await instance.request(null, {
      plantId,
      year: new Date().getFullYear()
    })
    const rawSubtypes = response?.data?.subtypes || []
    const formattedSubtypes = rawSubtypes
      .map((subtype) => {
        const id = subtype.subtypeId || subtype._id || ""
        return {
          label: subtype.subtypeName || subtype.name,
          value: id ? String(id) : ""
        }
      })
      .filter((subtype) => subtype.value)
    setOrderEditSubtypes(formattedSubtypes)
  } catch (error) {
    console.error("Error loading order edit subtypes:", error)
    setOrderEditSubtypes([])
  } finally {
    setOrderEditSubtypesLoading(false)
  }
}

const loadOrderEditTrays = async () => {
  setOrderEditTraysLoading(true)
  try {
    const instance = NetworkManager(API.TRAY.GET_TRAYS)
    const response = await instance.request({}, {})
    const raw = response?.data?.data?.data
    setOrderEditTrays(Array.isArray(raw) ? raw : [])
  } catch (error) {
    console.error("Error loading trays for order edit:", error)
    setOrderEditTrays([])
  } finally {
    setOrderEditTraysLoading(false)
  }
}

const loadFilterOptions = async () => {
    try {
    await loadPlantOptions()
      // Sales and dispatch managers (still booked as sales person), then dealers.
      // Separate requests: older APIs treat a comma-joined jobTitle as one exact title.
      const salesInstance = NetworkManager(API.USER.GET_USERS)
      const dispatchInstance = NetworkManager(API.USER.GET_USERS)
      const dealersInstance = NetworkManager(API.USER.GET_DEALERS)
      const [salesResponse, dispatchResponse, dealersResponse] = await Promise.all([
        salesInstance.request(null, { jobTitle: "SALES" }),
        dispatchInstance.request(null, { jobTitle: "DISPATCH_MANAGER" }),
        dealersInstance.request(),
      ])

      // Combine: sales + dispatch managers (A–Z), then dealers (A–Z)
      const salesRows = []
      const dealerRows = []
      const seenIds = new Set()

      const pushPerson = (person, isDispatchManager) => {
        const id = person?._id != null ? String(person._id) : ""
        if (!id || seenIds.has(id)) return
        seenIds.add(id)
        const name = person.name || (isDispatchManager ? "Dispatch manager" : "Sales")
        salesRows.push({
          label: isDispatchManager ? `${name} (Dispatch manager)` : name,
          value: id,
          isDealer: false,
          isDispatchManager,
        })
      }

      if (Array.isArray(salesResponse?.data?.data)) {
        salesResponse.data.data.forEach((person) => pushPerson(person, false))
      }
      if (Array.isArray(dispatchResponse?.data?.data)) {
        dispatchResponse.data.data.forEach((person) => pushPerson(person, true))
      }

      if (Array.isArray(dealersResponse?.data?.data)) {
        dealersResponse.data.data.forEach((dealer) => {
          const id = dealer?._id != null ? String(dealer._id) : ""
          if (!id) return
          dealerRows.push({
            label: `${dealer.name || "Dealer"} (Dealer)`,
            value: id,
            isDealer: true,
          })
        })
      }

      const byLabel = (a, b) =>
        String(a.label || "").localeCompare(String(b.label || ""), undefined, {
          sensitivity: "base",
        })
      salesRows.sort(byLabel)
      dealerRows.sort(byLabel)
      setSalesPeople([...salesRows, ...dealerRows])

      // Load villages
      const villagesInstance = NetworkManager(API.ORDER.GET_VILLAGES)
      const villagesResponse = await villagesInstance.request()
      if (villagesResponse?.data?.data) {
        setVillages(villagesResponse.data.data || [])
      }

      // Load districts
      const districtsInstance = NetworkManager(API.ORDER.GET_DISTRICTS)
      const districtsResponse = await districtsInstance.request()
      if (districtsResponse?.data?.data) {
        setDistricts(districtsResponse.data.data || [])
      }
    } catch (error) {
      console.error("Error loading filter options:", error)
    }
  }

  // Load Ram Agri Inputs users for "Dispatched By" filter
  const loadRamAgriSalesUsers = async () => {
    try {
      const instance = NetworkManager(API.USER.GET_USERS)
      const response = await instance.request(null, { jobTitle: "RAM_AGRI_SALES" })
      if (response?.data?.data) {
        const users = response.data.data.map((user) => ({
          label: user.name,
          value: user._id,
          phoneNumber: user.phoneNumber,
        }))
        setRamAgriSalesUsers(users)
      }
    } catch (error) {
      console.error("Error loading Ram Agri Inputs users:", error)
    }
  }

  // Fetch vehicles for dispatch
  const fetchAgriVehicles = async () => {
    try {
      const instance = NetworkManager(API.VEHICLE.GET_ACTIVE_VEHICLES)
      const response = await instance.request()
      // Ensure we always set an array
      const vehiclesData = response?.data?.data || response?.data || []
      setAgriVehicles(Array.isArray(vehiclesData) ? vehiclesData : [])
    } catch (error) {
      console.error("Error fetching vehicles:", error)
      setAgriVehicles([]) // Reset to empty array on error
    }
  }

  const prefillAgriDispatchFromLinkedRegularOrder = async (selectedOrderIds = []) => {
    const selectedRows = (orders || []).filter((row) =>
      selectedOrderIds.includes(row?.details?.orderid)
    )
    const linkedOrderMap = new Map()
    selectedRows.forEach((row) => {
      const linkedIdRaw = row?.details?.linkedNurseryOrderId
      const linkedId =
        typeof linkedIdRaw === "object" && linkedIdRaw?._id
          ? String(linkedIdRaw._id)
          : linkedIdRaw
          ? String(linkedIdRaw)
          : ""
      if (!linkedId) return
      if (!linkedOrderMap.has(linkedId)) {
        linkedOrderMap.set(linkedId, row?.details?.linkedNurseryOrderCode || "")
      }
    })
    const linkedOrderIds = Array.from(linkedOrderMap.keys())
    if (!linkedOrderIds.length) {
      setAgriDispatchPrefillMeta(null)
      return
    }

    setAgriDispatchPrefillLoading(true)
    try {
      const instance = NetworkManager(API.ORDER.GET_ORDER_DISPATCH_DETAILS)
      const responses = await Promise.allSettled(
        linkedOrderIds.map((orderId) => instance.request({}, [orderId]))
      )
      const candidates = responses
        .map((res, idx) => {
          if (res.status !== "fulfilled") return null
          const prefill = extractLinkedDispatchPrefill(res.value?.data?.data)
          if (!prefill) return null
          return {
            ...prefill,
            linkedOrderId: linkedOrderIds[idx],
            linkedOrderCode: linkedOrderMap.get(linkedOrderIds[idx]) || "",
          }
        })
        .filter(Boolean)

      if (!candidates.length) {
        setAgriDispatchPrefillMeta(null)
        return
      }

      const sortedByLatest = [...candidates].sort(
        (a, b) => new Date(b.dispatchDate || 0).getTime() - new Date(a.dispatchDate || 0).getTime()
      )
      const best = sortedByLatest[0]
      const vehicleVariants = new Set(candidates.map((c) => c.vehicleNumber).filter(Boolean))
      const hasVehicleConflict = vehicleVariants.size > 1

      setAgriDispatchForm((prev) => ({
        ...prev,
        vehicleNumber: best.vehicleNumber || prev.vehicleNumber,
        driverName: best.driverName || prev.driverName,
        driverMobile: best.driverMobile || prev.driverMobile,
      }))
      setAgriDispatchPrefillMeta({
        ...best,
        candidatesCount: candidates.length,
        hasVehicleConflict,
      })
    } catch (error) {
      setAgriDispatchPrefillMeta(null)
    } finally {
      setAgriDispatchPrefillLoading(false)
    }
  }

  // Handle vehicle selection for dispatch
  const handleAgriVehicleSelect = (vehicleId) => {
    const vehiclesArray = Array.isArray(agriVehicles) ? agriVehicles : []
    const vehicle = vehiclesArray.find((v) => v._id === vehicleId || v.id === vehicleId)
    if (vehicle) {
      setAgriDispatchForm((prev) => ({
        ...prev,
        vehicleId: vehicleId,
        vehicleNumber: vehicle.number || "",
        driverName: vehicle.driverName || prev.driverName,
        driverMobile: vehicle.driverMobile || prev.driverMobile,
      }))
    } else {
      setAgriDispatchForm((prev) => ({
        ...prev,
        vehicleId: vehicleId,
      }))
    }
  }

  // Toggle order selection for dispatch
  const toggleAgriOrderSelection = (orderId) => {
    setSelectedAgriSalesOrders((prev) => {
      if (prev.includes(orderId)) {
        return prev.filter((id) => id !== orderId)
      } else {
        return [...prev, orderId]
      }
    })
  }

  // Select all dispatchable orders (ACCEPTED or ASSIGNED — matches dispatch API)
  const selectAllAgriOrders = () => {
    const dispatchableOrders = orders.filter(
      (order) =>
        order.isAgriSalesOrder &&
        (order.orderStatus === "ACCEPTED" || order.orderStatus === "ASSIGNED")
    )
    setSelectedAgriSalesOrders(dispatchableOrders.map((o) => o.details.orderid))
  }

  // Clear all selections
  const clearAgriOrderSelections = () => {
    setSelectedAgriSalesOrders([])
  }

  // Open dispatch modal
  const openAgriDispatchModal = async () => {
    if (selectedAgriSalesOrders.length === 0) {
      Toast.error("Please select at least one order to dispatch")
      return
    }
    fetchAgriVehicles()
    setAgriDispatchPrefillMeta(null)
    setShowAgriDispatchModal(true)
  }

  const handleAgriDispatchModeChange = async (mode) => {
    setAgriDispatchForm((prev) => ({ ...prev, dispatchMode: mode }))
    if (mode === "WITH_ORDER") {
      await prefillAgriDispatchFromLinkedRegularOrder(selectedAgriSalesOrders)
    }
  }

  // Handle dispatch submission
  const handleAgriDispatch = async () => {
    // Validate based on dispatch mode
    if (agriDispatchForm.dispatchMode === "VEHICLE" || agriDispatchForm.dispatchMode === "WITH_ORDER") {
      if (agriDispatchForm.dispatchMode === "WITH_ORDER" && !agriDispatchPrefillMeta) {
        Toast.error("No linked regular dispatch found for 'With Order' mode")
        return
      }
      if (!agriDispatchForm.driverName) {
        Toast.error("Driver name is required")
        return
      }
      if (!agriDispatchForm.vehicleNumber && !agriDispatchForm.vehicleId) {
        Toast.error("Please select a vehicle or enter vehicle number")
        return
      }
      if (agriDispatchForm.driverMobile && agriDispatchForm.driverMobile.length !== 10) {
        Toast.error("Driver mobile must be 10 digits")
        return
      }
    } else if (agriDispatchForm.dispatchMode === "COURIER") {
      if (!agriDispatchForm.courierName) {
        Toast.error("Courier service name is required")
        return
      }
    } else if (agriDispatchForm.dispatchMode === "OFFICE") {
      if (!agriDispatchForm.dispatchNotes || !String(agriDispatchForm.dispatchNotes).trim()) {
        Toast.error("Remark is required when dispatching from office")
        return
      }
    }

    try {
      setAgriDispatchLoading(true)
      const instance = NetworkManager(API.INVENTORY.DISPATCH_AGRI_SALES_ORDERS)
      
      const payload = {
        orderIds: selectedAgriSalesOrders,
        dispatchMode: agriDispatchForm.dispatchMode,
        dispatchNotes: agriDispatchForm.dispatchNotes || "",
      }

      // Add mode-specific fields
      if (agriDispatchForm.dispatchMode === "VEHICLE" || agriDispatchForm.dispatchMode === "WITH_ORDER") {
        payload.vehicleId = agriDispatchForm.vehicleId || null
        payload.vehicleNumber = agriDispatchForm.vehicleNumber
        payload.driverName = agriDispatchForm.driverName
        payload.driverMobile = agriDispatchForm.driverMobile
      } else if (agriDispatchForm.dispatchMode === "COURIER") {
        payload.courierName = agriDispatchForm.courierName
        payload.courierTrackingId = agriDispatchForm.courierTrackingId || ""
        payload.courierContact = agriDispatchForm.courierContact || ""
      }

      const response = await instance.request(payload)

      if (response?.data) {
        const dispatchedIds = [...selectedAgriSalesOrders]
        Toast.success(
          `${dispatchedIds.length} order(s) dispatched successfully via ${
            agriDispatchForm.dispatchMode === "COURIER"
              ? "courier"
              : agriDispatchForm.dispatchMode === "WITH_ORDER"
              ? "linked order"
              : agriDispatchForm.dispatchMode === "OFFICE"
              ? "office"
              : "vehicle"
          }`
        )
        setShowAgriDispatchModal(false)
        setSelectedAgriSalesOrders([])
        setAgriDispatchPrefillMeta(null)
        setAgriDispatchForm({
          dispatchMode: "VEHICLE",
          vehicleId: "",
          vehicleNumber: "",
          driverName: "",
          driverMobile: "",
          courierName: "",
          courierTrackingId: "",
          courierContact: "",
          dispatchNotes: "",
        })
        setAgriDispatchStatusFilter("DISPATCHED")
        getOrders()
        fetchAgriStatusCounts() // Refresh counts after dispatch

        // A5 DC is scheduled server-side; soft-open first challan after a short delay
        if (dispatchedIds.length > 0) {
          const firstId = dispatchedIds[0]
          setTimeout(async () => {
            try {
              const url = await openOrGenerateAgriDeliveryChallan(firstId, {
                open: dispatchedIds.length === 1,
              })
              if (url && dispatchedIds.length === 1) {
                Toast.success("Delivery challan ready — opened in new tab")
              } else if (url && dispatchedIds.length > 1) {
                Toast.success("Delivery challans generating — use Open DC on each order")
              }
            } catch {
              /* non-blocking */
            }
          }, 2500)
        }
      } else {
        Toast.error("Failed to dispatch orders")
      }
    } catch (error) {
      console.error("Error dispatching orders:", error)
      Toast.error(error?.response?.data?.message || "Failed to dispatch orders")
    } finally {
      setAgriDispatchLoading(false)
    }
  }

  // ==================== COMPLETE ORDER HANDLERS ====================
  
  // Toggle order selection for complete
  const toggleAgriCompleteOrderSelection = (orderId) => {
    setSelectedAgriOrdersForComplete((prev) => {
      if (prev.includes(orderId)) {
        // Remove from selection and clear return quantity
        const newReturnQuantities = { ...agriCompleteForm.returnQuantities }
        delete newReturnQuantities[orderId]
        setAgriCompleteForm((f) => ({ ...f, returnQuantities: newReturnQuantities }))
        return prev.filter((id) => id !== orderId)
      } else {
        return [...prev, orderId]
      }
    })
  }

  // Select all dispatched orders for complete
  const selectAllDispatchedOrders = () => {
    const dispatchedOrders = orders.filter(
      (o) => o.orderStatus === "DISPATCHED" || o.details?.dispatchStatus === "DISPATCHED"
    )
    setSelectedAgriOrdersForComplete(dispatchedOrders.map((o) => o.details?.orderid || o.id || o._id))
  }

  // Clear complete selections
  const clearAgriCompleteSelections = () => {
    setSelectedAgriOrdersForComplete([])
    setAgriCompleteForm({
      returnQuantities: {},
      returnReason: "",
      returnNotes: "",
    })
  }

  // Open complete modal
  const openAgriCompleteModal = () => {
    if (selectedAgriOrdersForComplete.length === 0) {
      Toast.error("Please select at least one dispatched order to complete")
      return
    }
    // Initialize return quantities to 0 for all selected orders
    const initialReturnQty = {}
    selectedAgriOrdersForComplete.forEach((id) => {
      initialReturnQty[id] = 0
    })
    setAgriCompleteForm({
      returnQuantities: initialReturnQty,
      returnReason: "",
      returnNotes: "",
    })
    setShowAgriCompleteModal(true)
  }

  // Handle complete order submission
  const handleAgriCompleteOrders = async () => {
    try {
      setAgriCompleteLoading(true)
      const instance = NetworkManager(API.INVENTORY.COMPLETE_AGRI_SALES_ORDERS)
      const payload = {
        orderIds: selectedAgriOrdersForComplete,
        returnQuantities: agriCompleteForm.returnQuantities,
        returnReason: agriCompleteForm.returnReason || "",
        returnNotes: agriCompleteForm.returnNotes || "",
      }

      const response = await instance.request(payload)

      if (response?.data) {
        const totalReturns = Object.values(agriCompleteForm.returnQuantities).filter((q) => q > 0).length
        Toast.success(
          `${selectedAgriOrdersForComplete.length} order(s) completed${totalReturns > 0 ? ` (${totalReturns} with returns)` : ""}`
        )
        setShowAgriCompleteModal(false)
        setSelectedAgriOrdersForComplete([])
        setAgriCompleteForm({
          returnQuantities: {},
          returnReason: "",
          returnNotes: "",
        })
        setAgriDispatchStatusFilter("DISPATCHED")
        getOrders()
        fetchAgriStatusCounts() // Refresh counts after complete
      } else {
        Toast.error("Failed to complete orders")
      }
    } catch (error) {
      console.error("Error completing orders:", error)
      Toast.error(error?.response?.data?.message || "Failed to complete orders")
    } finally {
      setAgriCompleteLoading(false)
    }
  }

  // ==================== ASSIGNMENT HANDLERS ====================
  
  // Open assign modal
  const openAssignModal = () => {
    if (selectedAgriSalesOrders.length === 0) {
      Toast.error("Please select at least one order to assign")
      return
    }
    setShowAssignModal(true)
  }

  const getAgriOrdersInCurrentSelection = () =>
    orders.filter(
      (o) =>
        o.isAgriSalesOrder &&
        selectedAgriSalesOrders.includes(o.details?.orderid)
    )

  const selectedAgriOrdersAreAllAccepted = () => {
    const sel = getAgriOrdersInCurrentSelection()
    return sel.length > 0 && sel.every((o) => o.orderStatus === "ACCEPTED")
  }

  const handleAgriBulkCancel = () => {
    const sel = getAgriOrdersInCurrentSelection()
    if (!sel.length) return
    if (!sel.every((o) => o.orderStatus === "ACCEPTED")) {
      Toast.error("Cancel only applies to Accepted orders. Adjust your selection.")
      return
    }
    const n = sel.length
    setStatusRemarkDialog({
      open: true,
      title: n === 1 ? "Cancel order" : `Cancel ${n} orders`,
      description: "Enter a cancellation remark. This same remark is used as cancel reason.",
      remark: "",
      confirmLabel: "Cancel order(s)",
      onSubmit: async (remarkText) => {
        setpatchLoading(true)
        try {
          for (const row of sel) {
            const orderId = row?.details?.orderid || row?.details?._id
            if (!orderId) continue
            const instance = NetworkManager(API.INVENTORY.CANCEL_AGRI_SALES_ORDER)
            await instance.request({ reason: remarkText }, [orderId])
          }
          Toast.success(n === 1 ? "Order cancelled successfully" : `${n} orders cancelled`)
          clearAgriOrderSelections()
          setAgriDispatchStatusFilter("CANCELLED")
          await getOrders()
          fetchAgriStatusCounts()
          refreshComponent()
        } catch (error) {
          console.error("Error cancelling agri order(s):", error)
          const errorMessage =
            error.response?.data?.message || error.message || "Failed to cancel order(s)"
          Toast.error(errorMessage)
        } finally {
          setpatchLoading(false)
        }
      }
    })
  }

  // Handle assign to sales person
  const handleAssignToSalesPerson = async () => {
    if (!assignToUser) {
      Toast.error("Please select a sales person")
      return
    }

    try {
      setAssignLoading(true)
      const instance = NetworkManager(API.INVENTORY.ASSIGN_AGRI_SALES_ORDERS)
      const payload = {
        orderIds: selectedAgriSalesOrders,
        assignToUserId: assignToUser,
        assignmentNotes: assignmentNotes || "",
      }

      const response = await instance.request(payload)

      if (response?.data) {
        Toast.success(response.message || `${selectedAgriSalesOrders.length} order(s) assigned successfully`)
        setShowAssignModal(false)
        setSelectedAgriSalesOrders([])
        setAssignToUser("")
        setAssignmentNotes("")
        setAgriDispatchStatusFilter("ASSIGNED")
        getOrders()
        fetchAgriStatusCounts() // Refresh counts after assign
      } else {
        Toast.error("Failed to assign orders")
      }
    } catch (error) {
      console.error("Error assigning orders:", error)
      Toast.error(error?.response?.data?.message || "Failed to assign orders")
    } finally {
      setAssignLoading(false)
    }
  }

  // Load Ram Agri Inputs users when component mounts or when showing Agri Sales orders
  useEffect(() => {
    if (showAgriSalesOrders) {
      loadRamAgriSalesUsers()
      fetchTodayPendingAgriLoads()
    }
  }, [showAgriSalesOrders])

  const debouncedSearch = React.useCallback(
    debounce((searchValue) => {
      setDebouncedSearchTerm(searchValue)
    }, 500), // 500ms delay
    [] // Empty dependency array to ensure the debounced function doesn't change
  )
  const handleSearchChange = (val) => {
    setSearchTerm(val)
    debouncedSearch(val)
  }

  const clearSearch = () => {
    debouncedSearch.cancel()
    setSearchTerm("")
    setDebouncedSearchTerm("")
  }

  const emptyFilterDraft = React.useCallback(
    () => ({
      searchTerm: "",
      dateRange: [null, null],
      orderDateRangeBy: "booking",
      needsDispatchPreset: false,
      selectedPlant: "",
      selectedSubtype: "",
      selectedSalesPerson: "",
      selectedVillage: "",
      selectedDistrict: "",
      filterExpectedNursery: "",
      selectedStatuses: [],
    }),
    []
  )

  const buildAppliedFilterSnapshot = React.useCallback(
    () => ({
      searchTerm,
      dateRange: [startDate, endDate],
      orderDateRangeBy,
      needsDispatchPreset,
      selectedPlant,
      selectedSubtype,
      selectedSalesPerson,
      selectedSalesPersonIsDealer,
      selectedVillage,
      selectedDistrict,
      filterExpectedNursery,
      selectedStatuses: Array.isArray(selectedStatuses) ? [...selectedStatuses] : [],
    }),
    [
      searchTerm,
      startDate,
      endDate,
      orderDateRangeBy,
      needsDispatchPreset,
      selectedPlant,
      selectedSubtype,
      selectedSalesPerson,
      selectedSalesPersonIsDealer,
      selectedVillage,
      selectedDistrict,
      filterExpectedNursery,
      selectedStatuses,
    ]
  )

  const patchFilterDraft = React.useCallback((patch) => {
    setFilterDraft((prev) => ({ ...prev, ...patch }))
  }, [])

  const openFiltersSheet = React.useCallback(() => {
    setFilterDraft(buildAppliedFilterSnapshot())
    setFiltersSheetOpen(true)
  }, [buildAppliedFilterSnapshot])

  const applyFiltersFromDraft = React.useCallback(() => {
    const d = filterDraft
    debouncedSearch.cancel()
    setSearchTerm(d.searchTerm)
    setDebouncedSearchTerm(String(d.searchTerm || "").trim())
    setSelectedDateRange(d.dateRange || [null, null])
    setOrderDateRangeBy(d.orderDateRangeBy || "booking")
    setNeedsDispatchPreset(Boolean(d.needsDispatchPreset))
    setSelectedPlant(d.selectedPlant || "")
    setSelectedSubtype(d.selectedSubtype || "")
    setSelectedSalesPerson(d.selectedSalesPerson || "")
    setSelectedVillage(d.selectedVillage || "")
    setSelectedDistrict(d.selectedDistrict || "")
    setFilterExpectedNursery(d.filterExpectedNursery || "")
    setSelectedStatuses(Array.isArray(d.selectedStatuses) ? [...d.selectedStatuses] : [])
    setFiltersSheetOpen(false)
  }, [filterDraft, debouncedSearch])

  const filtersDraftDirty = React.useMemo(() => {
    if (!filtersSheetOpen) return false
    const applied = buildAppliedFilterSnapshot()
    const draft = filterDraft
    if (String(applied.searchTerm || "") !== String(draft.searchTerm || "")) return true
    if (applied.orderDateRangeBy !== draft.orderDateRangeBy) return true
    if (Boolean(applied.needsDispatchPreset) !== Boolean(draft.needsDispatchPreset)) return true
    if (applied.selectedPlant !== draft.selectedPlant) return true
    if (applied.selectedSubtype !== draft.selectedSubtype) return true
    if (applied.selectedSalesPerson !== draft.selectedSalesPerson) return true
    if (applied.selectedVillage !== draft.selectedVillage) return true
    if (applied.selectedDistrict !== draft.selectedDistrict) return true
    if (applied.filterExpectedNursery !== draft.filterExpectedNursery) return true
    const aStart = applied.dateRange?.[0] ? moment(applied.dateRange[0]).format("YYYY-MM-DD") : ""
    const aEnd = applied.dateRange?.[1] ? moment(applied.dateRange[1]).format("YYYY-MM-DD") : ""
    const dStart = draft.dateRange?.[0] ? moment(draft.dateRange[0]).format("YYYY-MM-DD") : ""
    const dEnd = draft.dateRange?.[1] ? moment(draft.dateRange[1]).format("YYYY-MM-DD") : ""
    if (aStart !== dStart || aEnd !== dEnd) return true
    const aSt = [...(applied.selectedStatuses || [])].sort().join(",")
    const dSt = [...(draft.selectedStatuses || [])].sort().join(",")
    if (aSt !== dSt) return true
    return false
  }, [filtersSheetOpen, buildAppliedFilterSnapshot, filterDraft])

  const clearAllOrderFilters = React.useCallback(() => {
    const empty = emptyFilterDraft()
    debouncedSearch.cancel()
    setSearchTerm("")
    setDebouncedSearchTerm("")
    setSelectedSalesPerson("")
    setSelectedVillage("")
    setSelectedDistrict("")
    setSelectedPlant("")
    setSelectedSubtype("")
    setSelectedStatuses([])
    setNeedsDispatchPreset(false)
    setFilterExpectedNursery("")
    setSubtypes([])
    setSelectedDateRange([null, null])
    setOrderDateRangeBy("booking")
    setFilterDraft(empty)
    setFiltersSheetOpen(false)
  }, [debouncedSearch, emptyFilterDraft])

  const clearFilterDraftOnly = React.useCallback(() => {
    setFilterDraft(emptyFilterDraft())
    setSubtypes([])
  }, [emptyFilterDraft])

  const [draftStartDate, draftEndDate] = filterDraft.dateRange || [null, null]

  const applyDraftOrderDatePreset = React.useCallback((preset) => {
    if (preset === "all") {
      patchFilterDraft({ dateRange: [null, null] })
      return
    }
    const end = moment().startOf("day").toDate()
    if (preset === "today") {
      patchFilterDraft({ dateRange: [end, end] })
      return
    }
    const days = preset === "7" ? 7 : 30
    const from = moment(end)
      .subtract(days - 1, "days")
      .startOf("day")
      .toDate()
    patchFilterDraft({ dateRange: [from, end] })
  }, [patchFilterDraft])

  const activeDraftOrderDatePreset = React.useMemo(() => {
    if (!draftStartDate && !draftEndDate) return "all"
    if (!draftStartDate || !draftEndDate) return null
    const s = moment(draftStartDate).startOf("day")
    const e = moment(draftEndDate).startOf("day")
    const t = moment().startOf("day")
    if (s.isSame(e, "day") && s.isSame(t, "day")) return "today"
    if (e.isSame(t, "day")) {
      const span = e.diff(s, "days") + 1
      if (span === 7) return "7"
      if (span === 30) return "30"
    }
    return null
  }, [draftStartDate, draftEndDate])

  const draftDatePresetChipClass = (preset) =>
    `shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
      activeDraftOrderDatePreset === preset
        ? "border-teal-500 bg-teal-600 text-white"
        : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
    }`

  const applyOrderDatePreset = React.useCallback((preset) => {
    if (preset === "all") {
      setSelectedDateRange([null, null])
      return
    }
    const end = moment().startOf("day").toDate()
    if (preset === "today") {
      setSelectedDateRange([end, end])
      return
    }
    const days = preset === "7" ? 7 : 30
    const from = moment(end)
      .subtract(days - 1, "days")
      .startOf("day")
      .toDate()
    setSelectedDateRange([from, end])
  }, [])

  const activeOrderDatePreset = React.useMemo(() => {
    if (!startDate && !endDate) return "all"
    if (!startDate || !endDate) return null
    const s = moment(startDate).startOf("day")
    const e = moment(endDate).startOf("day")
    const t = moment().startOf("day")
    if (s.isSame(e, "day") && s.isSame(t, "day")) return "today"
    if (e.isSame(t, "day")) {
      const span = e.diff(s, "days") + 1
      if (span === 7) return "7"
      if (span === 30) return "30"
    }
    return null
  }, [startDate, endDate])

  const datePresetChipClass = (preset) =>
    `shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
      activeOrderDatePreset === preset
        ? "border-teal-500 bg-teal-600 text-white"
        : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
    }`
  const getTotalPaidAmount = (payments) => {
    if (!payments || !Array.isArray(payments)) return 0
    return payments.reduce(
      (total, payment) => total + (payment?.paymentStatus == "COLLECTED" ? payment.paidAmount : 0),
      0
    )
  }
  const paymentSummary = React.useMemo(() => {
    if (!selectedOrder) return { total: 0, paid: 0, balance: 0 }
    const isAgri = selectedOrder?.isAgriSalesOrder || selectedOrder?.details?.isRamAgriProduct
    const billablePlantsForPay =
      selectedOrder.billablePlants != null && Number.isFinite(Number(selectedOrder.billablePlants))
        ? Math.max(0, Number(selectedOrder.billablePlants))
        : Math.max(
            0,
            (selectedOrderCounts?.total ?? 0) -
              (Number(selectedOrder["returned Plants"]) || 0) -
              (Number(selectedOrder?.details?.damagedPlants) || 0)
          )
    const total = isAgri
      ? Number(selectedOrder?.details?.totalAmount) || 0
      : (selectedOrder?.rate || 0) * billablePlantsForPay
    const paid = isAgri
      ? Number(selectedOrder?.details?.totalPaidAmount) || getTotalPaidAmount(selectedOrder?.details?.payment || [])
      : getTotalPaidAmount(selectedOrder?.details?.payment || [])
    return { total, paid, balance: Math.max(0, total - paid) }
  }, [selectedOrder, selectedOrderCounts])

  const hasActiveQR = React.useMemo(() => {
    const payments = selectedOrder?.details?.payment || []
    const now = new Date()
    return payments.some((p) => p.paymentStatus === "PENDING" && p.qrReferenceId && p.qrExpiresAt && new Date(p.qrExpiresAt) > now)
  }, [selectedOrder?.details?.payment])

  const activeQrPayment = React.useMemo(() => {
    const payments = selectedOrder?.details?.payment || []
    const now = new Date()
    return (
      payments.find(
        (p) =>
          p.paymentStatus === "PENDING" &&
          p.qrReferenceId &&
          p.qrExpiresAt &&
          new Date(p.qrExpiresAt) > now
      ) || null
    )
  }, [selectedOrder?.details?.payment])

  const openStoredPaymentQR = () => {
    if (!activeQrPayment) return
    const refId = activeQrPayment.merchantTranId || activeQrPayment.qrReferenceId
    setPaymentQRModalData({
      qrImageOrString: activeQrPayment.qrImage || activeQrPayment.qrPayload || "",
      amount: activeQrPayment.paidAmount,
      orderId: selectedOrder?.details?.orderId || selectedOrder?.order,
      customerName: selectedOrder?.farmerName || selectedOrder?.details?.farmer?.name,
      mobileNumber: selectedOrder?.details?.farmer?.mobileNumber,
      expiresAt: activeQrPayment.qrExpiresAt,
      qrReferenceId: refId,
      merchantTranId: refId,
    })
    setPaymentQRModalOpen(true)
  }

  const handleGeneratePaymentQR = async () => {
    // Mongo _id lives in details.orderid for table rows (see getOrders map); some payloads use details._id
    const orderId =
      selectedOrder?.details?._id ??
      selectedOrder?.details?.orderid ??
      selectedOrder?.details?.id
    if (orderId == null || String(orderId).trim() === "") {
      Toast.error("Order not found — open the order again or refresh the list")
      return
    }
    const isAgri = selectedOrder?.isAgriSalesOrder || selectedOrder?.details?.isRamAgriProduct
    setGenerateQRLoading(true)
    try {
      const api = isAgri ? API.INVENTORY.GENERATE_PAYMENT_QR_AGRI : API.ORDER.GENERATE_PAYMENT_QR
      const instance = NetworkManager(api)
      const res = await instance.request({}, [orderId])
      const data = res?.data
      if (data?.success && data?.qrImageOrString != null) {
        const refId = data.qrReferenceId || data.merchantTranId
        setPaymentQRModalData({
          qrImageOrString: data.qrImageOrString,
          amount: data.amount,
          orderId: data.orderId,
          customerName: data.customerName,
          mobileNumber: data.mobileNumber,
          expiresAt: data.expiresAt,
          qrReferenceId: refId,
          merchantTranId: refId,
        })
        setPaymentQRModalOpen(true)
        Toast.success("QR generated")
        refreshModalData()
      } else {
        Toast.error(data?.message || "Failed to generate QR")
      }
    } catch (err) {
      Toast.error(err?.response?.data?.message || "Failed to generate payment QR")
    } finally {
      setGenerateQRLoading(false)
    }
  }

  const handleVerifyIciciForPayment = async (payment) => {
    const mtid = payment?.merchantTranId || payment?.qrReferenceId
    if (!mtid || String(mtid).trim() === "") {
      Toast.error("No ICICI transaction reference on this payment")
      return
    }
    const pid = payment?._id != null ? String(payment._id) : ""
    setVerifyIciciLoadingPaymentId(pid || "modal")
    try {
      await axiosInstance.get(`/api/payments/icici/status/${encodeURIComponent(String(mtid).trim())}`)
      Toast.success("ICICI payment status checked — bank fields updated if matched")
      await refreshModalData()
    } catch (e) {
      const msg =
        e?.response?.data?.message ||
        e?.response?.data?.error ||
        e?.message ||
        "ICICI status check failed"
      Toast.error(msg)
    } finally {
      setVerifyIciciLoadingPaymentId(null)
    }
  }

  const resolveOrderMongoId = (hint) =>
    hint || selectedOrder?.details?._id || selectedOrder?._id || selectedOrder?.details?.orderid || ""

  const openPaymentBankCheck = (payload) => {
    paymentBankCheckOpenRef.current = true
    setPaymentCompleteDialog(payload)
  }

  const closePaymentBankCheck = () => {
    paymentBankCheckOpenRef.current = false
    setPaymentCompleteDialog(null)
  }

  const patchPaymentBankCheck = (updater) => {
    if (!paymentBankCheckOpenRef.current) return
    setPaymentCompleteDialog(updater)
  }

  const rowFromCheck = (p, outcome = {}, extra = {}) => ({
    _id: String(p._id || extra.paymentId || ""),
    paidAmount: p.paidAmount,
    utrNumber: p.utrNumber || outcome.utr || "",
    transactionId: p.transactionId || "",
    result: extra.result || outcome.result || null,
    message: extra.message || outcome.message || (extra.checking ? "Checking with bank…" : ""),
  })

  /**
   * Match one saved payment against the bank statement. Only an exact UTR and
   * amount match clears it; anything else is routed to suspense for an
   * accountant to confirm. After add (and Check bank) the outcome is always
   * shown in the dialog — a match is not required to open it.
   */
  const handleCheckBankForPayment = async (payment) => {
    const paymentId = payment?._id ? String(payment._id) : ""
    if (!paymentId) {
      Toast.error("Save the payment before checking it against the bank")
      return
    }
    const orderMongoId = resolveOrderMongoId()
    if (!orderMongoId) {
      Toast.error("Could not work out which order this payment belongs to")
      return
    }

    setBankCheckLoadingPaymentId(paymentId)
    openPaymentBankCheck({
      checking: true,
      payments: [rowFromCheck(payment, {}, { paymentId, checking: true })],
      orderPaidOff: false,
      skipReason: null,
    })
    try {
      const res = await NetworkManager(API.BANKING.POST_VERIFY_PAYMENT).request({
        source: selectedOrder?.isAgriSalesOrder ? "agriSales" : "order",
        orderMongoId: String(orderMongoId),
        paymentId,
      })
      const outcome = res?.data?.data ?? {}
      setBankCheckOutcomes((prev) => ({ ...prev, [paymentId]: outcome }))
      if (outcome.result === "VERIFIED") {
        await refreshModalData()
      }
      patchPaymentBankCheck({
        checking: false,
        payments: [rowFromCheck(payment, outcome, { paymentId })],
        orderPaidOff: paymentSummary?.balance === 0 && outcome.result === "VERIFIED",
        skipReason: null,
      })
    } catch (e) {
      const msg =
        e?.response?.data?.message || e?.response?.data?.error || e?.message || "Bank check failed"
      patchPaymentBankCheck({
        checking: false,
        payments: [
          rowFromCheck(payment, {}, { paymentId, result: "ERROR", message: msg }),
        ],
        orderPaidOff: false,
        skipReason: null,
      })
    } finally {
      setBankCheckLoadingPaymentId(null)
    }
  }

  const checkSavedPaymentsAgainstBank = async (savedPayments, isAgri, orderMongoIdHint) => {
    const listed = savedPayments || []
    const withId = listed.filter((p) => p && p._id)
    const toCheck = withId.filter(paymentHasBankRef)
    const hadBankRefWithoutId = listed.some((p) => paymentHasBankRef(p) && !p._id)

    if (!toCheck.length) {
      if (hadBankRefWithoutId) {
        openPaymentBankCheck({
          checking: false,
          payments: [],
          orderPaidOff: false,
          skipReason: "no-id",
        })
      }
      return
    }

    const orderMongoId = resolveOrderMongoId(orderMongoIdHint)
    if (!orderMongoId) {
      openPaymentBankCheck({
        checking: false,
        payments: toCheck.map((p) =>
          rowFromCheck(p, {}, { result: "ERROR", message: "Could not work out which order this payment belongs to" })
        ),
        orderPaidOff: false,
        skipReason: "no-order",
      })
      return
    }

    openPaymentBankCheck({
      checking: true,
      payments: toCheck.map((p) => rowFromCheck(p, {}, { checking: true })),
      orderPaidOff: false,
      skipReason: null,
    })

    const rows = []
    let anyVerified = false
    for (const p of toCheck) {
      const paymentId = String(p._id)
      setBankCheckLoadingPaymentId(paymentId)
      try {
        const res = await NetworkManager(API.BANKING.POST_VERIFY_PAYMENT).request({
          source: isAgri ? "agriSales" : "order",
          orderMongoId: String(orderMongoId),
          paymentId,
          allowLiveLookup: false,
        })
        const outcome = res?.data?.data ?? {}
        setBankCheckOutcomes((prev) => ({ ...prev, [paymentId]: outcome }))
        if (outcome.result === "VERIFIED") anyVerified = true
        rows.push(rowFromCheck(p, outcome, { paymentId }))
      } catch (e) {
        rows.push(
          rowFromCheck(p, {}, {
            paymentId,
            result: "ERROR",
            message: e?.response?.data?.message || e?.message || "Bank check failed for the new payment",
          })
        )
      } finally {
        setBankCheckLoadingPaymentId(null)
      }
      patchPaymentBankCheck((prev) =>
        prev
          ? {
              ...prev,
              payments: [
                ...rows,
                ...toCheck.slice(rows.length).map((rest) => rowFromCheck(rest, {}, { checking: true })),
              ],
            }
          : prev
      )
    }

    if (anyVerified) await refreshModalData()
    patchPaymentBankCheck({
      checking: false,
      payments: rows,
      orderPaidOff: paymentSummary?.balance === 0 && anyVerified,
      skipReason: null,
    })
  }

const currentYear = new Date().getFullYear()

const getLatestSlot = (slotData) => {
  if (!slotData) return null
  if (Array.isArray(slotData)) {
    const filtered = slotData.filter(Boolean)
    if (!filtered.length) return null
    return filtered[filtered.length - 1]
  }
  return slotData
}

const mapSlotForUi = (slotData) => {
  const latestSlot = getLatestSlot(slotData)
  if (!latestSlot) return null
  const slotId =
    latestSlot.slotId ||
    latestSlot.id ||
    latestSlot._id ||
    latestSlot.value ||
    latestSlot.slot_id ||
    latestSlot.slotID
  return { ...latestSlot, slotId }
}

  // Helper function to get slot ID for a specific date
  const getSlotIdForDate = (selectedDate) => {
    if (!selectedDate || slots.length === 0) return null

    const selectedMoment = deliveryDateToIstMoment(selectedDate)
    if (!selectedMoment) return null

    for (const slot of slots) {
      if (!slot.startDay || !slot.endDay) continue

      const slotStart = slotDayStartMoment(slot.startDay)
      const slotEnd = slotDayEndMoment(slot.endDay)
      if (!slotStart || !slotEnd) continue

      if (
        selectedMoment.isSameOrAfter(slotStart, "day") &&
        selectedMoment.isSameOrBefore(slotEnd, "day")
      ) {
        return slot.value
      }
    }

    return null
  }

  // Helper function to check if a date should be disabled (not in any slot)
  const isDateDisabled = (date) => {
    if (!date || slots.length === 0) return true

    const dateMoment = deliveryDateToIstMoment(date)
    if (!dateMoment || dateMoment.isBefore(startOfTodayMoment(), "day")) return true

    for (const slot of slots) {
      if (!slot.startDay || !slot.endDay) continue

      const slotStart = slotDayStartMoment(slot.startDay)
      const slotEnd = slotDayEndMoment(slot.endDay)
      if (!slotStart || !slotEnd) continue

      if (dateMoment.isSameOrAfter(slotStart, "day") && dateMoment.isSameOrBefore(slotEnd, "day")) {
        return false
      }
    }

    return true
  }

  // Helper function to get available quantity for a specific date
  const getAvailableQuantityForDate = (selectedDate) => {
    const slotId = getSlotIdForDate(selectedDate)
    if (!slotId) return null

    const slot = slots.find((s) => s.value === slotId)
    return slot?.available || null
  }

  // Helper function to get slot details for a specific date
  const getSlotDetailsForDate = (selectedDate) => {
    const slotId = getSlotIdForDate(selectedDate)
    if (!slotId) return null

    return slots.find((s) => s.value === slotId)
  }
  React.useEffect(() => {
    // Cleanup the debounced function when component unmounts
    return () => {
      debouncedSearch.cancel()
    }
  }, [debouncedSearch])

  const getSlots = async (plantId, subtypeId) => {
    setSlotsLoading(true)
    try {
      // Per-year abortScope so parallel /slots/simple calls do not cancel each other
      const years = [currentYear, currentYear + 1]
      const responses = await Promise.all(
        years.map((year) =>
          NetworkManager(API.slots.GET_SIMPLE_SLOTS, false, { abortScope: `y${year}` }).request(
            {},
            { plantId, subtypeId, year }
          )
        )
      )

      // Combine slots from both years
      let allSlotsData = []
      
      responses.forEach((response) => {
        const rawSlots =
          response?.data?.data?.slots ||
          response?.data?.slots ||
          response?.data?.data ||
          []

        const slotsData = Array.isArray(rawSlots)
          ? rawSlots
          : Array.isArray(rawSlots?.slots)
          ? rawSlots.slots
          : []

        allSlotsData = [...allSlotsData, ...slotsData]
      })

      if (allSlotsData.length > 0) {
        // Check if this plant has sowing allowed
        const selectedPlant = plants.find((p) => p.value === plantId)
        const isSowingAllowedPlant = selectedPlant?.sowingAllowed || false

        const processedSlots = allSlotsData
          .map((slot) => {
            const {
              startDay,
              endDay,
              month,
              totalBookedPlants,
              totalPlants,
              status,
              _id,
              availablePlants
            } = slot || {}

            if (!startDay || !endDay) return null

            // Validate date format
            const startDateValid = moment(startDay, "DD-MM-YYYY", true).isValid()
            const endDateValid = moment(endDay, "DD-MM-YYYY", true).isValid()

            if (!startDateValid || !endDateValid) return null

            const start = moment(startDay, "DD-MM-YYYY").format("D")
            const end = moment(endDay, "DD-MM-YYYY").format("D")
            const monthYear = moment(startDay, "DD-MM-YYYY").format("MMMM, YYYY")

            const available = availablePlants !== undefined ? availablePlants : totalPlants - (totalBookedPlants || 0)

            return {
              label: `${start} - ${end} ${monthYear} (${available} available)`,
              value: _id,
              available: available,
              availableQuantity: available, // Keep for compatibility
              totalPlants: totalPlants,
              totalBookedPlants: totalBookedPlants || 0,
              startDay: startDay,
              endDay: endDay
            }
          })
          .filter((slot) => {
            // For sowing-allowed plants, show all slots (even with negative availability)
            // For regular plants, only show slots with positive availability
            return slot !== null && (isSowingAllowedPlant || slot.available > 0)
          })

        setSlots(processedSlots)
        return processedSlots
      }
      setSlots([])
      return []
    } catch (error) {
      console.error("Error loading slots:", error)
      Toast.error("Failed to load available slots")
      setSlots([])
      return []
    } finally {
      setSlotsLoading(false)
    }
  }

  const handleOrderEditPlantSubtypeChange = async (newSubtypeId) => {
    const d = selectedOrder?.details
    const plantId = d?.plantID
    const seq = ++subtypeSlotPickSeq.current
    const isOriginal = String(newSubtypeId || "") === String(d?.plantSubtypeID || "")
    setUpdatedObject((prev) => ({
      ...(prev || {}),
      plantSubtype: newSubtypeId,
      bookingSlot: isOriginal ? d?.bookingSlot?.slotId : undefined,
      deliveryDate: isOriginal && d?.deliveryDate ? new Date(d.deliveryDate) : null
    }))
    if (!plantId || !newSubtypeId) {
      setSlots([])
      return
    }
    const loaded = await getSlots(plantId, newSubtypeId)
    if (seq !== subtypeSlotPickSeq.current || isOriginal) return

    const sowingAllowed =
      Boolean(d?.sowingAllowed) ||
      plants.some((p) => String(p.value || p.id || "") === String(plantId) && p.sowingAllowed)
    const pick = pickSubtypeChangeSlot({
      slots: loaded,
      deliveryDate: d?.deliveryDate,
      need: editFinalQuantity,
      sowingAllowed
    })
    if (!pick) {
      Toast.warn("The new subtype has no delivery slots — add slots for it first")
      return
    }
    setUpdatedObject((prev) => ({
      ...(prev || {}),
      bookingSlot: pick.slot.value,
      deliveryDate: pick.date
    }))
    if (pick.short) {
      Toast.warn(
        `Only ${fmtNum(pick.slot.available)} plants available in the new subtype's slot — save may be refused`
      )
    }
  }

  // Function to fetch counts for all statuses (without status filter)
  const fetchAgriStatusCounts = async () => {
    if (!showAgriSalesOrders) return
    
    try {
      // Fetch all orders for Ram Agri tab counts
      const instance = NetworkManager(API.INVENTORY.GET_ALL_AGRI_SALES_ORDERS)
      const params = {
        search: debouncedSearchTerm,
        limit: 10000,
        page: 1,
        isOld: showOldAgriOrders ? "true" : "false",
      }

      if (startDate && endDate && !debouncedSearchTerm?.trim()) {
        params.startDate = moment(startDate).format("YYYY-MM-DD")
        params.endDate = moment(endDate).format("YYYY-MM-DD")
      }

      // Don't apply status filter - fetch all orders to calculate counts
      if (selectedSalesPerson) {
        params.salesPerson = selectedSalesPerson
      }

      const response = await instance.request({}, params)
      const ordersData = response?.data?.data?.data || response?.data?.data || []

      const counts = {
        ALL: ordersData.filter(
          (o) => o.orderStatus !== "COMPLETED" && o.orderStatus !== "CANCELLED"
        ).length,
        ACCEPTED: ordersData.filter((o) => o.orderStatus === "ACCEPTED").length,
        ASSIGNED: ordersData.filter((o) => o.orderStatus === "ASSIGNED").length,
        DISPATCHED: ordersData.filter(
          (o) => o.orderStatus === "DISPATCHED" || o.dispatchStatus === "DISPATCHED"
        ).length,
        CANCELLED: ordersData.filter((o) => o.orderStatus === "CANCELLED").length,
      }

      setAgriStatusCounts(counts)
    } catch (error) {
      console.error("Error fetching status counts:", error)
    }
  }

  const fetchAgriPendingPaymentsCount = async () => {
    if (!showAgriSalesOrders) {
      setAgriSalesPendingCount(0)
      return
    }
    try {
      const instance = NetworkManager(API.INVENTORY.GET_AGRI_SALES_PENDING_PAYMENTS_COUNT)
      const response = await instance.request({}, { isOld: showOldAgriOrders ? "true" : "false" })
      const count = response?.data?.data?.count ?? response?.data?.count ?? 0
      setAgriSalesPendingCount(Number(count) || 0)
    } catch {
      setAgriSalesPendingCount(0)
    }
  }

  const fetchTodayPendingAgriLoads = async () => {
    if (!showAgriSalesOrders || !isAgriLoadAdmin) {
      setTodayPendingAgriLoads([])
      return
    }
    try {
      const instance = NetworkManager(API.INVENTORY.GET_TODAY_PENDING_LINKED_AGRI_LOAD)
      const response = await instance.request()
      const rows = response?.data?.data || []
      setTodayPendingAgriLoads(Array.isArray(rows) ? rows : [])
    } catch (error) {
      setTodayPendingAgriLoads([])
    }
  }

  const markLinkedAgriLoaded = async (agriOrderId) => {
    if (!agriOrderId) return
    try {
      setAgriLoadActionBusyId(agriOrderId)
      const instance = NetworkManager(API.INVENTORY.MARK_LINKED_AGRI_LOADED)
      await instance.request({}, [agriOrderId])
      Toast.success("Marked as loaded")
      fetchTodayPendingAgriLoads()
      getOrders()
    } catch (error) {
      Toast.error(error?.response?.data?.message || "Failed to mark loaded")
    } finally {
      setAgriLoadActionBusyId(null)
    }
  }

  const mapRegularOrdersForUi = (ordersData = []) => {
    const source =
      viewMode === "unsown"
        ? (ordersData || []).filter((row) => isNotSownOrder(row))
        : ordersData || []
    return source
      .map((data) => {
        const {
          farmer,
          numberOfPlants,
          additionalPlants = 0,
          totalPlants,
          rate,
          salesPerson,
          createdAt,
          orderStatus,
          id,
          payment,
          bookingSlot,
          orderId,
          publicOrderCode,
          whatsappAcceptedSentAt,
          whatsappAcceptedMessageKey,
          whatsappDispatchSentAt,
          whatsappDispatchMessageKey,
          vehicleLoaded,
          vehicleLoadedAt,
          vehicleLoadedQuantity,
          whatsappFarmReadySentAt,
          whatsappFarmReadyMessageKey,
          farmReadyWhatsappConfirmedAt,
          revivedViaFarmerWhatsappAt,
          revivedViaFarmerWhatsappFromStatus,
          whatsappCancelActivityLog,
          whatsappFarmReadyActivityLog,
          plantType,
          plantSubtype,
          plantLineItems,
          remainingPlants,
          returnedPlants,
          damagedPlants,
          statusChanges,
          orderRemarks,
          dealerOrder,
          farmReadyDate,
          farmReadyDateChanges,
          orderBookingDate,
          deliveryDate,
          oldDeliveryDate,
          dispatchedFromAnotherSlot,
          pastDueSlotRollover,
          orderFor: orderForRaw,
          expectedNursery,
          cavity,
          isSplit,
          splitOrderIds,
          splitHistory,
          sowingPlan,
          sowingDone,
          sowingDoneAt,
          sowingDoneRequestId,
          sowingCoverSources,
          sowingCoverReversedAt,
          sowingPartialCover,
          leftoverFromIncomplete,
          sowBatchLinks,
          sowingDispatchFrom,
        } = data || {}
        const orderFor = normalizeOrderFor(orderForRaw)
        const deliveryDisplay = formatDeliveryDateDisplay(
          {
            deliveryDate,
            oldDeliveryDate,
            dispatchedFromAnotherSlot,
            pastDueSlotRollover,
          },
          ORDER_DATE_DISPLAY
        )
        const basePlants = numberOfPlants || 0
        const extraPlants = additionalPlants || 0
        const totalPlantCount =
          typeof totalPlants === "number" ? totalPlants : basePlants + extraPlants
        const remainingPlantCount =
          typeof remainingPlants === "number" ? remainingPlants : totalPlantCount
        const billablePlantCount = computeBillablePlantsForAmount({
          numberOfPlants: basePlants,
          additionalPlants: extraPlants,
          totalPlants,
          returnedPlants,
          damagedPlants,
        })
        const lineItemsAmount =
          Array.isArray(plantLineItems) && plantLineItems.length > 0
            ? plantLineItems.reduce(
                (s, l) =>
                  s + (Number(l.numberOfPlants) || 0) * (Number(l.rate) || 0),
                0
              ) +
              (Number(extraPlants) || 0) * (Number(rate) || 0)
            : null
        const totalOrderAmount = Number(
          lineItemsAmount != null ? lineItemsAmount : rate * billablePlantCount
        )

        const latestSlot = mapSlotForUi(bookingSlot)
        const { startDay, endDay } = latestSlot || {}
        const start = startDay ? moment(startDay, "DD-MM-YYYY").format("D") : "N/A"
        const end = endDay ? moment(endDay, "DD-MM-YYYY").format("D") : "N/A"
        const monthYear = startDay ? moment(startDay, "DD-MM-YYYY").format("MMMM, YYYY") : "N/A"
        return {
          order: orderId != null && orderId !== "" ? orderId : publicOrderCode,
          farmerName: orderFor
            ? `${orderFor.name} · Booking: ${farmer?.name || "Unknown"}`
            : dealerOrder
            ? `via ${salesPerson?.name || "Unknown"}`
            : farmer?.name || "Unknown",
          plantType: (() => {
            if (Array.isArray(plantLineItems) && plantLineItems.length > 0) {
              const first = plantLineItems[0]
              const head = `${first?.plantNameSnapshot || plantType?.name || "Unknown"} -> ${
                first?.plantSubtypeSnapshot || plantSubtype?.name || "Unknown"
              }`
              return plantLineItems.length > 1
                ? `${head} +${plantLineItems.length - 1} more`
                : head
            }
            return `${plantType?.name || "Unknown"} -> ${plantSubtype?.name || "Unknown"}`
          })(),
          quantity: basePlants,
          totalPlants: totalPlantCount,
          billablePlants: billablePlantCount,
          additionalPlants: extraPlants,
          basePlants,
          orderDate: formatOrderDateDisplay(orderBookingDate || createdAt),
          deliveryDate: deliveryDisplay.current,
          oldDeliveryDate: oldDeliveryDate || null,
          dispatchedFromAnotherSlot: !!dispatchedFromAnotherSlot,
          pastDueSlotRollover: !!pastDueSlotRollover,
          deliveryDateDisplay: deliveryDisplay,
          rate,
          total: `₹ ${Number(totalOrderAmount).toFixed(2)}`,
          "Paid Amt": `₹ ${Number(getTotalPaidAmount(payment)).toFixed(2)}`,
          "remaining Amt": `₹ ${(totalOrderAmount - Number(getTotalPaidAmount(payment))).toFixed(2)}`,
          "remaining Plants": remainingPlantCount,
          "returned Plants": returnedPlants || 0,
          orderStatus: orderStatus,
          deliveryChallanInvoiceNumber: data?.deliveryChallanInvoiceNumber || null,
          officialDeliveryChallanNumber: data?.officialDeliveryChallanNumber || null,
          Delivery: `${start} - ${end} ${monthYear}`,
          "Farm Ready": formatFarmReadyDateCell(farmReadyDate),
          details: {
            farmer,
            contact: farmer?.mobileNumber,
            orderNotes: "Premium quality seed potatoes",
            soilType: "Sandy loam",
            irrigationType: "Sprinkler system",
            lastDelivery: "2024-11-05",
            payment,
            orderid: id,
            salesPerson,
            plantID: plantType?.id,
            plantSubtypeID: plantSubtype?.id,
            sowingAllowed: Boolean(plantType?.sowingAllowed),
            plantLineItems: Array.isArray(plantLineItems) ? plantLineItems : [],
            bookingSlot: latestSlot,
            rate: rate,
            numberOfPlants: basePlants,
            additionalPlants: extraPlants,
            totalPlants: totalPlantCount,
            billablePlants: billablePlantCount,
            remainingPlants: remainingPlantCount,
            returnedPlants: Number(returnedPlants) || 0,
            damagedPlants: Number(damagedPlants) || 0,
            orderFor: orderFor || null,
            expectedNursery: expectedNursery != null ? String(expectedNursery).trim() : null,
            statusChanges: statusChanges || [],
            orderRemarks: orderRemarks || [],
            voiceNotes: data?.voiceNotes || [],
            deliveryChanges: data.deliveryChanges || [],
            returnHistory: data?.returnHistory || [],
            dispatchHistory: data?.dispatchHistory || [],
            orderEditHistory: data?.orderEditHistory || [],
            publicOrderCode: publicOrderCode || null,
            whatsappAcceptedSentAt: whatsappAcceptedSentAt || null,
            whatsappAcceptedMessageKey: whatsappAcceptedMessageKey || null,
            whatsappDispatchSentAt: whatsappDispatchSentAt || null,
            whatsappDispatchMessageKey: whatsappDispatchMessageKey || null,
            vehicleLoaded: Boolean(vehicleLoaded),
            vehicleLoadedAt: vehicleLoadedAt || null,
            vehicleLoadedQuantity: vehicleLoadedQuantity || 0,
            whatsappFarmReadySentAt: whatsappFarmReadySentAt || null,
            whatsappFarmReadyMessageKey: whatsappFarmReadyMessageKey || null,
            farmReadyWhatsappConfirmedAt: farmReadyWhatsappConfirmedAt || null,
            revivedViaFarmerWhatsappAt: revivedViaFarmerWhatsappAt || null,
            revivedViaFarmerWhatsappFromStatus: revivedViaFarmerWhatsappFromStatus || null,
            whatsappCancelActivityLog: Array.isArray(whatsappCancelActivityLog)
              ? whatsappCancelActivityLog
              : [],
            whatsappFarmReadyActivityLog: Array.isArray(whatsappFarmReadyActivityLog)
              ? whatsappFarmReadyActivityLog
              : [],
            dealerOrder: !!dealerOrder,
            farmReadyDate: farmReadyDate,
            farmReadyDateChanges: farmReadyDateChanges || [],
            deliveryDate: deliveryDate || null,
            oldDeliveryDate: oldDeliveryDate || null,
            dispatchedFromAnotherSlot: !!dispatchedFromAnotherSlot,
            pastDueSlotRollover: !!pastDueSlotRollover,
            pastDueSlotRolloverAt: data?.pastDueSlotRolloverAt || null,
            dispatchDayKey: data?.dispatchDayKey || null,
            dispatchTargetDate: data?.dispatchTargetDate || null,
            cavity: cavity || null,
            cavityName: getCavityDisplayLabel(cavity),
            cavityId: getCavityIdString(cavity) || null,
            deliveryChallanInvoiceNumber: data?.deliveryChallanInvoiceNumber || null,
            officialDeliveryChallanNumber: data?.officialDeliveryChallanNumber || null,
            isSplit: Boolean(isSplit),
            splitOrderIds: Array.isArray(splitOrderIds) ? splitOrderIds : [],
            splitHistory: Array.isArray(splitHistory) ? splitHistory : [],
            sowingPlan: sowingPlan || null,
            sowingDone: Boolean(sowingDone),
            sowingDoneAt: sowingDoneAt || null,
            sowingDoneRequestId: sowingDoneRequestId || null,
            sowingCoverSources: Array.isArray(sowingCoverSources) ? sowingCoverSources : [],
            sowingCoverReversedAt: sowingCoverReversedAt || null,
            sowingPartialCover: Array.isArray(sowingPartialCover) ? sowingPartialCover : [],
            leftoverFromIncomplete: Boolean(leftoverFromIncomplete),
            sowBatchLinks: Array.isArray(sowBatchLinks) ? sowBatchLinks : [],
            sowingDispatchFrom: Array.isArray(sowingDispatchFrom) ? sowingDispatchFrom : [],
            productMappingId: data?.productMappingId || null,
            slotHistory: Array.isArray(bookingSlot)
              ? bookingSlot.filter(Boolean)
              : bookingSlot
              ? [bookingSlot]
              : [],
          },
        }
      })
      .filter((order) => order != null && order.order != null && order.order !== "")
  }

  const getOrders = async () => {
    getOrdersAbortRef.current?.abort()
    loadMoreOrdersAbortRef.current?.abort()
    const listAbort = new AbortController()
    getOrdersAbortRef.current = listAbort
    const signal = listAbort.signal
    const reqSeq = ++getOrdersRequestSeqRef.current

    setLoading(true)

    // If showing Agri Sales orders, use different endpoint
    if (showAgriSalesOrders) {
      try {
        const instance = NetworkManager(API.INVENTORY.GET_ALL_AGRI_SALES_ORDERS)

        const params = {
          search: debouncedSearchTerm || "",
          limit: DASHBOARD_ORDERS_PAGE_SIZE,
          page: 1,
          isOld: showOldAgriOrders ? "true" : "false",
        }

        if (startDate && endDate && !debouncedSearchTerm?.trim()) {
          params.startDate = moment(startDate).format("YYYY-MM-DD")
          params.endDate = moment(endDate).format("YYYY-MM-DD")
        }

        if (agriDispatchStatusFilter === "ACCEPTED") {
          params.orderStatus = "ACCEPTED"
        } else if (agriDispatchStatusFilter === "ASSIGNED") {
          params.orderStatus = "ASSIGNED"
        } else if (agriDispatchStatusFilter === "DISPATCHED") {
          params.orderStatus = "DISPATCHED"
          params.dispatchStatus = "DISPATCHED"
        } else if (agriDispatchStatusFilter === "CANCELLED") {
          params.orderStatus = "CANCELLED"
        }
        // ALL / PENDING_RETURNS: omit status — All list hides COMPLETED on client

        if (selectedSalesPerson) {
          params.salesPerson = selectedSalesPerson
        }

        const response = await instance.request({}, params, { signal })
        let ordersData = response?.data?.data?.data || response?.data?.data || []
        
        // Fetch counts in parallel (without blocking)
        fetchAgriStatusCounts()

        // Transform Agri Sales orders to match the expected format
        const transformedOrders = ordersData.map((order) => {
          const {
            orderNumber,
            customerName,
            customerMobile,
            customerVillage,
            customerTaluka,
            customerDistrict,
            productName,
            quantity,
            unit,
            rate,
            totalAmount,
            orderStatus,
            payment,
            totalPaidAmount,
            balanceAmount,
            orderDate,
            deliveryDate,
            createdAt,
            notes,
            createdBy,
            salesPerson,
            productId,
            _id,
            // Dispatch fields
            dispatchStatus,
            dispatchMode,
            vehicleNumber,
            driverName,
            driverMobile,
            dispatchedAt,
            dispatchedBy,
            dispatchNotes,
            // Courier fields
            courierName,
            courierTrackingId,
            courierContact,
            // Assignment fields
            assignedTo,
            assignedAt,
            assignedBy,
            assignmentNotes,
            // Return and delivery fields
            returnQuantity,
            deliveredQuantity,
            returnReason,
            returnNotes,
            linkedNurseryOrderId,
            linkedNurseryOrderCode,
            lineItems,
            isOld,
            displayOrderKey,
            isDealerSelfOrder,
            orderSource,
            dealer,
            deliveryChallanPdfUrl,
            dcNumber,
            dcGeneratedAt,
          } = order

          // Handle populated fields (productId, createdBy, assignedTo can be objects)
          const productIdValue = productId?._id || productId || null
          const productNameValue = productName || productId?.name || ""
          const createdByValue = createdBy?._id || createdBy || null
          const createdByName = createdBy?.name || ""
          const salesPersonObj =
            (salesPerson && typeof salesPerson === "object" && salesPerson._id
              ? salesPerson
              : null) ||
            (createdBy &&
            typeof createdBy === "object" &&
            createdBy._id &&
            ["RAM_AGRI_SALES", "SALES"].includes(String(createdBy.jobTitle || createdBy.role || "").toUpperCase())
              ? createdBy
              : null)
          const assignedToValue = assignedTo?._id || assignedTo || null
          const assignedToName = assignedTo?.name || ""

          // For completed orders, use deliveredQuantity for display; otherwise use quantity
          const displayQuantity = (orderStatus === "COMPLETED" && deliveredQuantity > 0) ? deliveredQuantity : quantity

          return {
            order: displayOrderKey != null ? displayOrderKey : orderNumber,
            farmerName: customerName,
            plantType: productNameValue,
            quantity: quantity, // Original quantity
            deliveredQuantity: deliveredQuantity || quantity, // Final delivered quantity
            totalPlants: displayQuantity, // Display quantity (final for completed orders)
            additionalPlants: 0,
            basePlants: quantity,
            orderDate: formatOrderDateDisplay(orderDate || createdAt),
            deliveryDate: deliveryDate ? formatOrderDateDisplay(deliveryDate) : "-",
            rate: rate,
            total: `₹ ${Number(totalAmount || 0).toFixed(2)}`,
            "Paid Amt": `₹ ${Number(totalPaidAmount || 0).toFixed(2)}`,
            "remaining Amt": `₹ ${Number(balanceAmount || totalAmount - (totalPaidAmount || 0)).toFixed(2)}`,
            "remaining Plants": displayQuantity, // For Agri Sales, remaining is same as quantity until accepted
            "returned Plants": returnQuantity || 0,
            orderStatus: orderStatus,
            dispatchStatus: dispatchStatus || "NOT_DISPATCHED",
            Delivery: "-", // Agri Sales orders don't have slots
            "Farm Ready": "-",
            isAgriSalesOrder: true, // Flag to identify Agri Sales orders
            isOld: Boolean(isOld),
            deliveryChallanPdfUrl: deliveryChallanPdfUrl || "",
            dcNumber: dcNumber || "",
            details: {
              customerName,
              customerMobile,
              customerVillage,
                customerTaluka,
                customerDistrict,
                productName: productNameValue,
                productId: productIdValue,
              quantity,
              deliveredQuantity: deliveredQuantity || quantity,
              returnQuantity: returnQuantity || 0,
              unit,
              rate,
              totalAmount,
              orderStatus,
              payment: payment || [],
              totalPaidAmount: totalPaidAmount || 0,
              balanceAmount: balanceAmount || totalAmount,
              orderDate,
              deliveryDate,
                notes,
                createdBy: createdByValue,
                createdByName: createdByName,
                salesPerson: salesPersonObj,
                orderid: _id,
              orderNumber,
              displayOrderKey: displayOrderKey ?? null,
              isOld: Boolean(isOld),
              deliveryChallanPdfUrl: deliveryChallanPdfUrl || "",
              dcNumber: dcNumber || "",
              dcGeneratedAt: dcGeneratedAt || null,
              // Dispatch details
              dispatchStatus: dispatchStatus || "NOT_DISPATCHED",
              dispatchMode: dispatchMode || "VEHICLE",
              vehicleNumber,
              driverName,
              driverMobile,
              dispatchedAt,
              dispatchedBy,
              dispatchNotes,
              // Courier details
              courierName,
              courierTrackingId,
              courierContact,
              // Assignment details
              assignedTo: assignedToValue,
              assignedToName: assignedToName,
              assignedAt,
              assignedBy,
              assignmentNotes,
              // Return details
              returnReason,
              returnNotes,
              linkedNurseryOrderId,
              linkedNurseryOrderCode,
              lineItems: lineItems || [],
              isDealerSelfOrder: Boolean(isDealerSelfOrder),
              orderSource: orderSource || "FIELD",
              dealer: dealer || null,
            },
          }
        })

        // Apply additional filters
        let filteredOrders = transformedOrders
        if (selectedVillage) {
          filteredOrders = filteredOrders.filter((o) => o.details.customerVillage === selectedVillage)
        }
        if (selectedDistrict) {
          filteredOrders = filteredOrders.filter((o) => o.details.customerDistrict === selectedDistrict)
        }
        // Filter by dispatchedBy (Ram Agri Inputs user who dispatched)
        if (selectedDispatchedBy) {
          filteredOrders = filteredOrders.filter((o) => {
            const dispatchedById = o.details.dispatchedBy?._id || o.details.dispatchedBy
            return dispatchedById === selectedDispatchedBy
          })
        }

        if (reqSeq !== getOrdersRequestSeqRef.current) return null
        setOrders(filteredOrders)
        setOrdersPage(1)
        setHasMoreOrders(false)
        setOrdersListEnvelope({ total: null, totalPlantsSum: null })
        return filteredOrders
      } catch (error) {
        if (isAbortedRequestError(error)) return null
        if (reqSeq !== getOrdersRequestSeqRef.current) return null
        console.error("Error fetching Agri Sales orders:", error)
        Toast.error("Failed to load Agri Sales orders")
        setOrders([])
        setOrdersPage(1)
        setHasMoreOrders(false)
        setOrdersListEnvelope({ total: null, totalPlantsSum: null })
      } finally {
        if (reqSeq === getOrdersRequestSeqRef.current) setLoading(false)
      }
      return null
    }

    if (viewMode === "dispatch_process" && !showAgriSalesOrders) {
      setOrders([])
      setOrdersPage(1)
      setHasMoreOrders(false)
      setOrdersListEnvelope({ total: null, totalPlantsSum: null })
      setLoading(false)
      return null
    }

    // Use appropriate endpoint based on slotId / order id list for regular orders
    const instance = slotId
      ? NetworkManager(API.ORDER.GET_ORDERS_SLOTS)
      : NetworkManager(API.ORDER.GET_ORDERS)

    const params = buildRegularOrderListParams({
      viewMode,
      startDate,
      endDate,
      debouncedSearchTerm,
      orderDateRangeBy,
      selectedSalesPerson,
      selectedSalesPersonIsDealer,
      selectedVillage,
      selectedDistrict,
      selectedPlant,
      selectedSubtype,
      user,
      page: 1,
      limit: DASHBOARD_ORDERS_PAGE_SIZE,
      queueFarmReadyOnly: viewMode === "ready_for_dispatch" ? queueFarmReadyOnly : false,
      plantTotals: viewMode !== "dispatch_process",
      selectedStatuses,
      needsDispatchFilter: needsDispatchPreset,
      filterExpectedNursery,
    })

    let ordersData = []
    let nextPageAvailable = false

    try {
      if (orderIdsCsv) {
        const emps = await NetworkManager(API.ORDER.GET_ORDERS).request(
          {},
          {
            orderIds: orderIdsCsv,
            page: 1,
            limit: DASHBOARD_ORDERS_PAGE_SIZE,
            plantTotals: true,
            search: debouncedSearchTerm?.trim() || undefined,
          },
          { signal }
        )
        ordersData = emps?.data?.data?.data || []
        const currentPage = Number(emps?.data?.data?.currentPage || 1)
        const totalPages = Number(emps?.data?.data?.totalPages || 1)
        nextPageAvailable = currentPage < totalPages
        const env = emps?.data?.data
        const t = env && typeof env.total === "number" ? env.total : null
        const tp =
          env && typeof env.totalPlantsSum === "number" ? env.totalPlantsSum : null
        setOrdersListEnvelope({ total: t, totalPlantsSum: tp })
      } else if (slotId) {
        const slotParams = buildSlotOrderListParams({
          slotId,
          monthName,
          startDay,
          endDay,
          plantId: slotPlantId,
          subtypeId: slotSubtypeId,
          slotOrderFilter,
          page: 1,
          limit: DASHBOARD_ORDERS_PAGE_SIZE,
          debouncedSearchTerm,
          plantTotals: true,
        })
        const emps = await instance.request({}, slotParams, { signal })
        ordersData = emps?.data?.data?.data || []
        const currentPage = Number(emps?.data?.data?.currentPage || 1)
        const totalPages = Number(emps?.data?.data?.totalPages || 1)
        nextPageAvailable = currentPage < totalPages
        const env = emps?.data?.data
        const t = env && typeof env.total === "number" ? env.total : null
        const tp =
          env && typeof env.totalPlantsSum === "number" ? env.totalPlantsSum : null
        setOrdersListEnvelope({ total: t, totalPlantsSum: tp })
      } else if (viewMode === "dispatch_process") {
        const paramsInProcess = { ...params }
        const paramsDispatchedTab = {
          ...params,
          dispatched: true,
          status: "ACCEPTED,FARM_READY",
        }
        delete paramsDispatchedTab.startDate
        delete paramsDispatchedTab.endDate
        const [resInProcess, resDispatched] = await Promise.all([
          instance.request({}, paramsInProcess, { signal }),
          instance.request({}, paramsDispatchedTab, { signal }),
        ])
        ordersData = mergeOrdersByIdPrimaryFirst(
          resInProcess?.data?.data?.data || [],
          resDispatched?.data?.data?.data || []
        )
        nextPageAvailable = false
        setOrdersListEnvelope({ total: null, totalPlantsSum: null })
      } else {
        const emps = await instance.request({}, params, { signal })

        ordersData = emps?.data?.data?.data || []
        const currentPage = Number(emps?.data?.data?.currentPage || 1)
        const totalPages = Number(emps?.data?.data?.totalPages || 1)
        nextPageAvailable = currentPage < totalPages
        const env = emps?.data?.data
        const t = env && typeof env.total === "number" ? env.total : null
        const tp =
          env && typeof env.totalPlantsSum === "number" ? env.totalPlantsSum : null
        setOrdersListEnvelope({ total: t, totalPlantsSum: tp })
      }

      if (reqSeq !== getOrdersRequestSeqRef.current) return null
      const mappedOrders = mapRegularOrdersForUi(ordersData)
      setOrders(mappedOrders)
      setOrdersPage(1)
      setHasMoreOrders(nextPageAvailable)
      return mappedOrders
    } catch (err) {
      if (isAbortedRequestError(err)) return null
      if (reqSeq !== getOrdersRequestSeqRef.current) return null
      console.error("Error fetching orders:", err)
      Toast.error(err?.message || "Failed to load orders")
      setOrders([])
      setOrdersPage(1)
      setHasMoreOrders(false)
      setOrdersListEnvelope({ total: null, totalPlantsSum: null })
    } finally {
      if (reqSeq === getOrdersRequestSeqRef.current) setLoading(false)
    }

    return null
    // setEmployees(emps?.data?.data)
  }

  const loadMoreOrders = async () => {
    if (loading || loadingMoreOrders || !hasMoreOrders || showAgriSalesOrders) return
    if (viewMode === "dispatch_process" && !slotId && !orderIdsCsv) return

    loadMoreOrdersAbortRef.current?.abort()
    const moreAbort = new AbortController()
    loadMoreOrdersAbortRef.current = moreAbort
    const signal = moreAbort.signal

    setLoadingMoreOrders(true)
    try {
      const params = orderIdsCsv
        ? {
            orderIds: orderIdsCsv,
            page: ordersPage + 1,
            limit: DASHBOARD_ORDERS_PAGE_SIZE,
            search: debouncedSearchTerm?.trim() || undefined,
          }
        : slotId
        ? buildSlotOrderListParams({
            slotId,
            monthName,
            startDay,
            endDay,
            plantId: slotPlantId,
            subtypeId: slotSubtypeId,
            slotOrderFilter,
            page: ordersPage + 1,
            limit: DASHBOARD_ORDERS_PAGE_SIZE,
            debouncedSearchTerm,
            plantTotals: false,
          })
        : buildRegularOrderListParams({
            viewMode,
            startDate,
            endDate,
            debouncedSearchTerm,
            orderDateRangeBy,
            selectedSalesPerson,
            selectedSalesPersonIsDealer,
            selectedVillage,
            selectedDistrict,
            selectedPlant,
            selectedSubtype,
            user,
            page: ordersPage + 1,
            limit: DASHBOARD_ORDERS_PAGE_SIZE,
            queueFarmReadyOnly: viewMode === "ready_for_dispatch" ? queueFarmReadyOnly : false,
            selectedStatuses,
            needsDispatchFilter: needsDispatchPreset,
            filterExpectedNursery,
          })

      const instance =
        slotId && !orderIdsCsv
          ? NetworkManager(API.ORDER.GET_ORDERS_SLOTS)
          : NetworkManager(API.ORDER.GET_ORDERS)

      const res = await instance.request({}, params, { signal })
      const nextOrders = mapRegularOrdersForUi(res?.data?.data?.data || [])
      const currentPage = Number(res?.data?.data?.currentPage || params.page)
      const totalPages = Number(res?.data?.data?.totalPages || currentPage)
      setOrders((prev) => [...prev, ...nextOrders])
      setOrdersPage(currentPage)
      setHasMoreOrders(currentPage < totalPages)
    } catch (error) {
      if (isAbortedRequestError(error)) return
      console.error("Error loading more orders:", error)
    } finally {
      setLoadingMoreOrders(false)
    }
  }

  loadMoreOrdersRef.current = loadMoreOrders

  const closeStatusPicker = React.useCallback(() => setStatusPicker(null), [])

  statusPickerRef.current = statusPicker
  scrollLoadDepsRef.current = {
    hasMoreOrders,
    loading,
    loadingMoreOrders,
    showAgriSalesOrders,
    viewMode,
  }

  const bindOrdersScroller = React.useCallback((el) => {
    ordersScrollCleanupRef.current?.()
    ordersScrollCleanupRef.current = null
    ordersTableScrollRef.current = el
    if (!el) return
    el.classList.add("farmer-orders-virtuoso-scroller")

    let scrollRaf = 0
    const onScroll = () => {
      cancelAnimationFrame(scrollRaf)
      scrollRaf = requestAnimationFrame(() => {
        const d = scrollLoadDepsRef.current
        if (d.showAgriSalesOrders || d.viewMode === "dispatch_process") return
        if (!d.hasMoreOrders || d.loading || d.loadingMoreOrders || loadMoreAtEndGuardRef.current) return
        const { scrollTop, clientHeight, scrollHeight } = el
        if (scrollHeight <= clientHeight + 8) return
        if (scrollTop + clientHeight < scrollHeight - 120) return
        loadMoreAtEndGuardRef.current = true
        Promise.resolve(loadMoreOrdersRef.current?.()).finally(() => {
          loadMoreAtEndGuardRef.current = false
        })
      })
    }
    const onScrollClosePicker = () => {
      if (statusPickerRef.current) closeStatusPicker()
    }

    el.addEventListener("scroll", onScroll, { passive: true })
    el.addEventListener("scroll", onScrollClosePicker, { passive: true })
    ordersScrollCleanupRef.current = () => {
      cancelAnimationFrame(scrollRaf)
      el.removeEventListener("scroll", onScroll)
      el.removeEventListener("scroll", onScrollClosePicker)
    }
  }, [closeStatusPicker])

  useEffect(
    () => () => {
      ordersScrollCleanupRef.current?.()
    },
    []
  )

  const openStatusPicker = React.useCallback((row, anchorEl) => {
    if (patchLoading || !anchorEl || !row?.details?.orderid) return
    const rect = anchorEl.getBoundingClientRect()
    const orderId = String(row.details.orderid)
    setStatusPicker((prev) => {
      if (prev?.orderId === orderId) return null
      return {
        orderId,
        row,
        anchorRect: {
          top: rect.top,
          left: rect.left,
          bottom: rect.bottom,
          right: rect.right,
          width: rect.width,
          height: rect.height,
        },
      }
    })
  }, [patchLoading])

  const pacthOrders = async (patchObj, row) => {
    setpatchLoading(true)

    try {
      // Check if this is an agri sales order
      const isAgriSalesOrder = row?.isAgriSalesOrder || row?.details?.isRamAgriProduct || false
      
      // Handle Date objects for farmReadyDate and deliveryDate
      const dataToSend = { ...patchObj }

      applyOrderForToPatch(dataToSend, row?.details?.orderFor)

      const deliveryDateChanged = orderEditDeliveryDateChanged(row, dataToSend)
      if (
        deliveryDateChanged &&
        dataToSend.deliveryDate &&
        isPastCalendarDate(dataToSend.deliveryDate)
      ) {
        Toast.error("Delivery date cannot be in the past.")
        setpatchLoading(false)
        return
      }

      stripUnchangedOrderEditFields(dataToSend, row, {
        delta:
          dataToSend.quantity !== undefined &&
          Number(dataToSend.quantity) !== Number(row?.quantity ?? row?.details?.numberOfPlants ?? 0)
            ? Number(dataToSend.quantity) - Number(row?.quantity ?? row?.details?.numberOfPlants ?? 0)
            : 0
      })

      // Convert deliveryDate to ISO format if it's a Date object
      if (dataToSend.deliveryDate && dataToSend.deliveryDate instanceof Date) {
        dataToSend.deliveryDate = dataToSend.deliveryDate.toISOString()
        console.log("Converted deliveryDate to ISO:", dataToSend.deliveryDate)
      }

      const excessChecked = Boolean(dataToSend.__excessChecked)
      delete dataToSend.__excessChecked
      const sowDateChosen = Boolean(dataToSend.__sowDateChosen)
      delete dataToSend.__sowDateChosen

      if (!isAgriSalesOrder && !excessChecked && !sowDateChosen && needsDeliveryExcessCheck(row, dataToSend)) {
        const subtypeChange = isSubtypeChangePatch(row, dataToSend)
        const result = await loadExcessForRow(
          row,
          dataToSend.deliveryDate || row.details.deliveryDate,
          {
            releaseOrderId: row.details.orderid,
            subtypeId: subtypeChange ? dataToSend.plantSubtype : null
          }
        )
        if (!result) {
          Toast.error("Could not check excess sowing for the new date. Order not updated — try again.")
          return
        }
        if (subtypeChange) {
          // Old cover stays until they pick excess of the new variety. Back does not save.
          openAcceptCover(row, result, "beforeDeliveryChange", {
            pendingPatch: patchObj,
            subtypeChange: true
          })
          return
        } else if (result.preview?.ownSow?.sowed && result.preview?.newSowingPossible) {
          setSowDateChoice({
            open: true,
            row,
            patch: patchObj,
            offsetDays: result.preview.ownSow.offsetDays
          })
          return
        } else if (!result.preview?.ownSow?.withinTolerance) {
          openAcceptCover(row, result, "beforeDeliveryChange", { pendingPatch: patchObj })
          return
        }
        setpatchLoading(true)
      }

      // Qty increase on sowing plant → same excess popup as accept (which batch covers the extra).
      // Runs after delivery/subtype check so both can still apply on a combined edit.
      if (
        !isAgriSalesOrder &&
        !excessChecked &&
        isSowingCoverCandidate(row) &&
        Boolean(row?.details?.deliveryDate || dataToSend.deliveryDate)
      ) {
        const qtyRaw =
          dataToSend.quantity != null && String(dataToSend.quantity).trim() !== ""
            ? dataToSend.quantity
            : dataToSend.numberOfPlants
        if (qtyRaw != null && String(qtyRaw).trim() !== "") {
          const newQuantity = Number(qtyRaw)
          const currentQuantity = Number(row?.quantity ?? row?.details?.numberOfPlants ?? 0)
          const qtyDelta = Math.floor(newQuantity - currentQuantity)
          if (Number.isFinite(newQuantity) && qtyDelta > 0) {
            const deliveryDate = dataToSend.deliveryDate || row.details.deliveryDate
            const result = await loadExcessForRow(row, deliveryDate, { need: qtyDelta })
            if (!result) {
              Toast.error(
                "Could not check excess sowing for the quantity increase. Order not updated — try again."
              )
              return
            }
            openAcceptCover(row, result, "beforeQtyIncrease", {
              pendingPatch: patchObj,
              need: qtyDelta,
              qtyDelta,
            })
            return
          }
        }
      }

      console.log("=== PATCH ORDER PAYLOAD DEBUG ===")
      console.log("Is Agri Sales Order:", isAgriSalesOrder)
      console.log("Full dataToSend:", dataToSend)
      console.log("deliveryDate in payload:", dataToSend.deliveryDate)
      console.log("bookingSlot in payload:", dataToSend.bookingSlot)

      // For agri sales orders, skip slot validation (they don't use slots)
      if (!isAgriSalesOrder) {
        const isSowingAllowedOrder =
          Boolean(row?.details?.sowingAllowed) ||
          plants.some(
            (p) =>
              String(p.value || p.id || "") === String(row?.details?.plantID || "") &&
              p.sowingAllowed
          )

        // Validate slot capacity if booking slot is being changed (only for regular orders)
        if (!isSowingAllowedOrder && dataToSend.bookingSlot && dataToSend.quantity) {
          const selectedSlot = slots.find((slot) => slot.value === dataToSend.bookingSlot)
          if (selectedSlot) {
            const requestedQuantity = Number(dataToSend.quantity)
            const availableCapacity = selectedSlot.available

            // If this is the same order, add back its current quantity to available capacity
            const currentOrderQuantity = row?.quantity || 0
            const adjustedAvailableCapacity = availableCapacity + currentOrderQuantity

            if (requestedQuantity > adjustedAvailableCapacity) {
              Toast.error(
                `Insufficient slot capacity. Available: ${adjustedAvailableCapacity}, Requested: ${requestedQuantity}`
              )
              setpatchLoading(false)
              return
            }
          }
        }

        // Validate quantity changes (only for regular orders)
        const hasQuantityPatch =
          dataToSend.quantity !== undefined &&
          dataToSend.quantity !== null &&
          String(dataToSend.quantity).trim() !== ""
        if (hasQuantityPatch) {
          if (!canEditOrderPlantQuantity(row?.orderStatus)) {
            Toast.error(
              "Plant quantity cannot be changed on completed or cancelled orders."
            )
            setpatchLoading(false)
            return
          }
          const newQuantity = Number(dataToSend.quantity)
          const currentQuantity = Number(row?.quantity || 0)
          const isDealerBulkOrder = Boolean(row?.details?.dealerOrder)

          if (!Number.isFinite(newQuantity) || newQuantity < 0) {
            Toast.error("Invalid quantity")
            setpatchLoading(false)
            return
          }

          if (newQuantity <= 0 && !isDealerBulkOrder) {
            Toast.error("Quantity must be greater than 0")
            setpatchLoading(false)
            return
          }

          // If quantity is being increased, check slot capacity
          if (!isSowingAllowedOrder && newQuantity > currentQuantity) {
            const slotId = dataToSend.bookingSlot || row?.details?.bookingSlot?.slotId
            if (slotId) {
              const selectedSlot = slots.find((slot) => slot.value === slotId)
              if (selectedSlot) {
                const quantityIncrease = newQuantity - currentQuantity
                if (quantityIncrease > selectedSlot.available) {
                  Toast.error(
                    `Cannot increase quantity. Available capacity: ${selectedSlot.available}`
                  )
                  setpatchLoading(false)
                  return
                }
              }
            }
          }
        }
      } else {
        // For agri sales orders, validate quantity
        if (dataToSend.quantity) {
          const newQuantity = Number(dataToSend.quantity)
          if (newQuantity <= 0) {
            Toast.error("Quantity must be greater than 0")
            setpatchLoading(false)
            return
          }
        }
      }

      // Use appropriate endpoint based on order type
      let instance
      let payload
      let urlParams = null
      
      if (isAgriSalesOrder) {
        // Agri Sales Order update - use PATCH /inventory/agri-sales-orders/:id
        instance = NetworkManager(API.INVENTORY.UPDATE_AGRI_SALES_ORDER)
        // Remove fields that don't apply to agri sales orders
        const { numberOfPlants, bookingSlot, plantSubtype, id, ...agriPayload } = dataToSend
        // For agri sales orders, id goes in URL params as array
        urlParams = [dataToSend.id]
        payload = agriPayload
      } else {
        // Regular Order update
        instance = NetworkManager(API.ORDER.UPDATE_ORDER)
        payload = {
          ...dataToSend,
          numberOfPlants: dataToSend?.quantity
        }
      }

      const emps = urlParams 
        ? await instance.request(payload, urlParams)
        : await instance.request(payload)

      if (emps?.error) {
        Toast.error(emps?.error)
        setpatchLoading(false)
        return
      }

      if (emps?.data?.pendingRateApproval === true) {
        Toast.success("Rate change request submitted — waiting for Super Admin approval.")
        setEditingRows(new Set())
        setUpdatedObject(null)
        setQuantityDeltaInput("")
        // Mark the order as having a pending request so the badge shows
        setOrders((prev) =>
          (prev || []).map((o) => {
            const oid = String(o?.details?.orderid || "")
            const editedId = String(dataToSend?.id || row?.details?.orderid || "")
            if (!editedId || oid !== editedId) return o
            return {
              ...o,
              details: { ...o.details, pendingRateChangeRequestId: true },
            }
          })
        )
        setpatchLoading(false)
        return
      }

      if (emps?.data?.status === "Success") {
        if (!isAgriSalesOrder && dataToSend.orderStatus) {
          Toast.success(
            `ऑर्डर स्थिती "${orderStatusEnglishLabel(dataToSend.orderStatus)}" यशस्वीरीत्या अपडेट झाली.`
          )
        } else {
          Toast.success("Order updated successfully")
        }

        setEditingRows(new Set())
        setUpdatedObject(null)
        setQuantityDeltaInput("")
        const editedOrderId = String(dataToSend?.id || row?.details?.orderid || "")
        const hasQtyInPatch =
          dataToSend?.quantity !== undefined &&
          dataToSend?.quantity !== null &&
          String(dataToSend.quantity).trim() !== ""
        const nextQty = Number(
          hasQtyInPatch ? dataToSend.quantity : row?.quantity ?? 0
        )
        const nextRate = Number(dataToSend?.rate ?? row?.rate ?? 0)
        const nextOrderStatus =
          dataToSend?.orderStatus !== undefined &&
          dataToSend?.orderStatus !== null &&
          String(dataToSend.orderStatus).trim() !== ""
            ? dataToSend.orderStatus
            : null
        const formatRupee = (amount) =>
          `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

        let patchedOrderForModal = null
        setOrders((prev) =>
          (prev || []).map((o) => {
            const oid = String(o?.details?.orderid || o?.id || o?._id || "")
            if (!editedOrderId || oid !== editedOrderId) return o

            const additional = Number(o?.additionalPlants || 0)
            const grossPlants = Math.max(0, nextQty + additional)
            const returned =
              Number(o?.["returned Plants"] ?? o?.details?.returnedPlants ?? 0) || 0
            const damaged = Number(o?.details?.damagedPlants ?? 0) || 0
            const billablePlants = Math.max(0, grossPlants - returned - damaged)
            const paidCollected = Array.isArray(o?.details?.payment)
              ? o.details.payment
                  .filter((p) => p?.paymentStatus === "COLLECTED")
                  .reduce((sum, p) => sum + Number(p?.paidAmount || 0), 0)
              : 0
            const totalAmount = Number(nextRate || 0) * billablePlants
            const remainingAmount = totalAmount - paidCollected
            const nextDeliveryDate = dataToSend?.deliveryDate
              ? formatOrderDateDisplay(dataToSend.deliveryDate)
              : o?.deliveryDate

            const spId = dataToSend?.salesPerson
            const spOpt =
              spId && salesPeople?.length
                ? salesPeople.find((s) => String(s.value) === String(spId))
                : null
            const nextSalesPerson =
              spId && spOpt
                ? {
                    _id: spId,
                    name: spOpt.label
                      .replace(/\s*\((Dealer|Dispatch manager)\)\s*$/i, "")
                      .trim(),
                    jobTitle: spOpt.isDealer
                      ? "DEALER"
                      : spOpt.isDispatchManager
                        ? "DISPATCH_MANAGER"
                        : "SALES",
                  }
                : o.details?.salesPerson

            const nextSubtypeId =
              dataToSend?.plantSubtype != null
                ? String(dataToSend.plantSubtype)
                : o.details?.plantSubtypeID
            const plantNamePart =
              (o.plantType || "").split(" -> ")[0]?.trim() || "Unknown"
            const subtypeLabel =
              (orderEditSubtypes || []).find(
                (s) => String(s.value) === String(nextSubtypeId)
              )?.label ||
              (o.plantType || "").split(" -> ")[1]?.trim() ||
              "Unknown"
            const slotPick =
              dataToSend?.bookingSlot &&
              (slots || []).find(
                (s) => String(s.value) === String(dataToSend.bookingSlot)
              )
            const nextBookingSlotMeta = slotPick
              ? {
                  slotId: slotPick.value,
                  startDay: slotPick.startDay,
                  endDay: slotPick.endDay,
                }
              : o.details?.bookingSlot

            const patched = {
              ...o,
              ...(nextOrderStatus ? { orderStatus: nextOrderStatus } : {}),
              rate: nextRate,
              quantity: nextQty,
              basePlants: nextQty,
              totalPlants: grossPlants,
              billablePlants,
              total: formatRupee(totalAmount),
              ["Paid Amt"]: formatRupee(paidCollected),
              ["remaining Amt"]: formatRupee(remainingAmount),
              deliveryDate: nextDeliveryDate,
              plantType: `${plantNamePart} -> ${subtypeLabel}`,
              details: {
                ...o.details,
                ...(nextOrderStatus ? { orderStatus: nextOrderStatus } : {}),
                deliveryDate: dataToSend?.deliveryDate || o?.details?.deliveryDate,
                dispatchDayKey: dataToSend?.dispatchDayKey || o?.details?.dispatchDayKey || null,
                dispatchTargetDate: dataToSend?.dispatchDayKey
                  ? moment()
                      .startOf("day")
                      .add(
                        dataToSend.dispatchDayKey === "TODAY"
                          ? 0
                          : dataToSend.dispatchDayKey === "TOMORROW"
                          ? 1
                          : 2,
                        "days"
                      )
                      .toISOString()
                  : o?.details?.dispatchTargetDate || null,
                numberOfPlants: nextQty,
                totalPlants: grossPlants,
                billablePlants,
                plantSubtypeID: nextSubtypeId,
                bookingSlot: nextBookingSlotMeta || o.details?.bookingSlot,
                ...(dataToSend?.salesPerson
                  ? { salesPerson: nextSalesPerson }
                  : {}),
                ...(dataToSend?.orderFor !== undefined
                  ? {
                      orderFor: (() => {
                        const raw =
                          normalizeOrderFor(dataToSend.orderFor) || dataToSend.orderFor || null
                        return raw
                          ? normalizeOrderForLocationFields(raw)
                          : null
                      })()
                    }
                  : {}),
                ...(dataToSend?.expectedNursery !== undefined
                  ? {
                      expectedNursery:
                        String(dataToSend.expectedNursery || "").trim().toUpperCase() || null
                    }
                  : {}),
                ...(dataToSend?.cavity !== undefined
                  ? (() => {
                      const trayId = dataToSend.cavity
                        ? String(dataToSend.cavity)
                        : ""
                      const tray = trayId
                        ? (orderEditTrays || []).find(
                            (t) => getTrayOptionId(t) === trayId
                          )
                        : null
                      return {
                        cavity: tray || trayId || null,
                        cavityName: tray
                          ? getTrayOptionLabel(tray)
                          : trayId
                          ? resolveTrayLabelById(trayId, orderEditTrays)
                          : null,
                        cavityId: trayId || null
                      }
                    })()
                  : {}),
              },
            }
            patchedOrderForModal = patched
            return patched
          })
        )

        if (
          selectedOrder &&
          String(selectedOrder?.details?.orderid || "") === editedOrderId &&
          patchedOrderForModal
        ) {
          setSelectedOrder(patchedOrderForModal)
        }

        if (
          selectedOrder &&
          String(selectedOrder?.details?.orderid || "") === editedOrderId
        ) {
          void refreshOrderModalContext({ resetEditForm: false })
        }

        // Refresh slots to get updated capacity (only for regular orders, not agri sales orders)
        if (
          !isAgriSalesOrder &&
          (dataToSend.bookingSlot || dataToSend.quantity || dataToSend.plantSubtype)
        ) {
          const plantId = row?.details?.plantID || selectedOrder?.details?.plantID
          const subtypeId =
            dataToSend.plantSubtype ||
            row?.details?.plantSubtypeID ||
            selectedOrder?.details?.plantSubtypeID
          if (plantId && subtypeId) {
            setTimeout(() => {
              getSlots(plantId, subtypeId)
            }, 1000) // Small delay to ensure backend has processed the update
          }
        }

        // WATI: farmer orders — accept popup on ACCEPTED; dispatch on DISPATCHED (auto-send on COLLECTED is Banana-only on server)
        const isFarmerOrder = !isAgriSalesOrder && !row?.details?.dealerOrder
        const rowForWatiDialog =
          dataToSend?.orderStatus != null
            ? { ...row, orderStatus: dataToSend.orderStatus }
            : row
        if (
          whatsappMessagingEnabled &&
          dataToSend?.orderStatus === "ACCEPTED" &&
          isFarmerOrder &&
          !row?.details?.whatsappAcceptedSentAt
        ) {
          setWatiDialogMode("accept")
          setWatiDialogOrder(rowForWatiDialog)
          setWatiDialogOpen(true)
        }
        if (
          whatsappMessagingEnabled &&
          dataToSend?.orderStatus === "DISPATCHED" &&
          isFarmerOrder &&
          !row?.details?.whatsappDispatchSentAt
        ) {
          setWatiDialogMode("dispatch")
          setWatiDialogOrder(rowForWatiDialog)
          setWatiDialogOpen(true)
        }
        if (
          whatsappMessagingEnabled &&
          dataToSend?.orderStatus === "FARM_READY" &&
          isFarmerOrder &&
          rowEligibleForFarmReadyWhatsapp({
            ...rowForWatiDialog,
            orderStatus: "FARM_READY",
            details: { ...rowForWatiDialog?.details, ...row?.details },
          })
        ) {
          openFarmReadyWhatsappForRows([rowForWatiDialog])
        }

        const excessCoverResult = emps?.data?.excessCover
        const qtyCoverNeed = Math.max(0, Math.floor(Number(dataToSend?.excessCoverNeed) || 0))
        if (excessCoverResult?.success) {
          Toast.success(
            qtyCoverNeed > 0
              ? `+${fmtNum(qtyCoverNeed)} plants covered from ${excessCoverResult.sources} sowing entr${
                  excessCoverResult.sources === 1 ? "y" : "ies"
                } (${fmtNum(excessCoverResult.plants)} plants)`
              : `Delivery changed and covered from ${excessCoverResult.sources} sowing entr${
                  excessCoverResult.sources === 1 ? "y" : "ies"
                } (${fmtNum(excessCoverResult.plants)} plants)`
          )
        } else if (excessCoverResult) {
          Toast.error(
            qtyCoverNeed > 0
              ? `Quantity saved, but cover from excess failed: ${excessCoverResult.message}. New sowing needed for the increase.`
              : `Delivery changed, but cover from excess failed: ${excessCoverResult.message}. New sowing needs to be created.`
          )
        }

        if (!isAgriSalesOrder) {
          offerExcessCoverAfterSave(row, dataToSend)
        }

        window.setTimeout(() => refreshComponent(), 500)
      }
    } catch (error) {
      console.error("Error updating order:", error)
      const apiMsg =
        error?.response?.data?.message ||
        error?.message ||
        "Failed to update order"
      Toast.error(apiMsg)
    } finally {
      setpatchLoading(false)
    }
  }
  const saveEditedRow = (index, row) => {
    const patch = {
      id: row?.details?.orderid,
      ...updatedObject
    }
    applyOrderForToPatch(patch, row?.details?.orderFor)
    if (patch.expectedNursery != null && String(patch.expectedNursery).trim() !== "") {
      patch.expectedNursery = String(patch.expectedNursery).trim().toUpperCase()
    } else {
      delete patch.expectedNursery
    }
    pacthOrders(patch, row)
  }

  const getStatusColor = (status) => {
    switch (status) {
      case "ACCEPTED":
        return "bg-green-100 text-green-700"
      case "PENDING":
        return "bg-yellow-100 text-yellow-700"
      case "ASSIGNED":
        return "bg-purple-100 text-purple-700"
      case "REJECTED":
      case "CANCELLED":
        return "bg-red-100 text-red-700"
      case "TEMPORARY_CANCELLED":
        return "bg-orange-100 text-orange-700"
      case "DISPATCHED":
      case "PROCESSING":
        return "bg-brand-100 text-brand-700"
      case "COMPLETED":
        return "bg-gray-100 text-gray-700"
      case "PARTIALLY_COMPLETED":
        return "bg-indigo-100 text-indigo-700"
      case "FARM_READY":
        return "bg-green-100 text-green-700 border border-green-300"
      case "READY_FOR_DISPATCH":
        return "bg-teal-100 text-teal-800 border border-teal-200"
      case "DISPATCH_PROCESS":
        return "bg-cyan-100 text-cyan-700"
      default:
        return "bg-gray-50 text-gray-600"
    }
  }

  const formatOrderStatusLabel = (s) => {
    if (!s) return "N/A"
    if (ORDER_STATUS_LABELS[s]) return ORDER_STATUS_LABELS[s]
    return String(s).replace(/_/g, " ")
  }

  const toggleEditing = (index, row) => {
    // console.log(row)
    setSelectedRow(row)
    const rofGrid = normalizeOrderFor(row?.details?.orderFor)
    setUpdatedObject({
      rate: row?.rate,
      quantity: row?.quantity,
      bookingSlot: row?.details?.bookingSlot?.slotId,
      deliveryDate: row?.details?.deliveryDate ? new Date(row?.details?.deliveryDate) : null,
      orderFor: rofGrid ? { ...emptyOrderForEditShape(), ...rofGrid } : { ...emptyOrderForEditShape() },
      expectedNursery: row?.details?.expectedNursery
        ? String(row.details.expectedNursery).trim().toUpperCase()
        : "RB"
    })
    setQuantityDeltaInput("")
    // setSelectedRow(row)
    const newEditingRows = new Set(editingRows)
    if (newEditingRows.has(index)) {
      newEditingRows.delete(index)
    } else {
      newEditingRows.add(index)
    }
    setEditingRows(newEditingRows)
  }
  const handleInputChange = (index, key, value) => {
    setUpdatedObject((prev) => ({ ...prev, [key]: value }))
  }

  const refreshComponent = () => {
    setRefresh(!refresh)
  }
  const cancelEditing = (index) => {
    const newEditingRows = new Set(editingRows)
    newEditingRows.delete(index)
    setEditingRows(newEditingRows)
    setUpdatedObject(null)
    setQuantityDeltaInput("")
    setSelectedRow(null)
  }

  const isSowingCoverCandidate = (row) => {
    const d = row?.details
    if (!d || row.isAgriSalesOrder || d.isRamAgriProduct || d.dealerOrder || d.productMappingId) {
      return false
    }
    if (!d.plantID || !d.plantSubtypeID) return false
    return (
      Boolean(d.sowingAllowed) ||
      plants.some(
        (p) => String(p.value || p.id || "") === String(d.plantID) && p.sowingAllowed
      )
    )
  }

  const isAcceptExcessCandidate = (row, newStatus) =>
    newStatus === "ACCEPTED" &&
    row?.orderStatus === "PENDING" &&
    !row?.details?.sowingDone &&
    Boolean(row?.details?.deliveryDate) &&
    isSowingCoverCandidate(row)

  const orderPlantsNeed = (d) => (Number(d?.numberOfPlants) || 0) + (Number(d?.additionalPlants) || 0)

  const loadExcessForRow = async (
    row,
    deliveryDate,
    { releaseOrderId = null, subtypeId = null, need = null } = {}
  ) => {
    const d = row.details
    setpatchLoading(true)
    try {
      const plantName =
        String(row?.plantType || "").split(" -> ")[0] ||
        d?.plantName?.name ||
        d?.plantType?.name ||
        ""
      return await fetchCollectionExcessWithFallback({
        plantId: d.plantID,
        subtypeId: subtypeId || d.plantSubtypeID,
        deliveryDate,
        need: need == null ? orderPlantsNeed(d) : need,
        releaseOrderId,
        plantName
      })
    } catch (err) {
      console.error("Excess sowing check failed:", err)
      return null
    } finally {
      setpatchLoading(false)
    }
  }

  const openAcceptCover = (row, result, mode, extra = {}) =>
    setAcceptCover({
      open: true,
      mode,
      row,
      preview: result.preview,
      need: orderPlantsNeed(row.details),
      windowDays: result.windowDays,
      pastWindowDays: result.pastWindowDays,
      widened: result.widened,
      nearFree: result.nearFree,
      saving: false,
      ...extra
    })

  const CANCEL_LIKE_STATUSES = ["CANCELLED", "REJECTED", "TEMPORARY_CANCELLED"]
  const NO_COVER_AFTER_SAVE_STATUSES = [
    ...CANCEL_LIKE_STATUSES,
    "DISPATCH_PROCESS",
    "DISPATCHED",
    "COMPLETED"
  ]

  /** Delivery slot change on a sowing order: pick excess entries before the save goes out. */
  const isSubtypeChangePatch = (row, patch) =>
    patch?.plantSubtype != null &&
    String(patch.plantSubtype) !== String(row?.details?.plantSubtypeID || "")

  const needsDeliveryExcessCheck = (row, patch) => {
    const d = row?.details
    const deliveryDate =
      patch?.deliveryDate || (isSubtypeChangePatch(row, patch) ? d?.deliveryDate : null)
    if (!deliveryDate || !patch?.bookingSlot || !isSowingCoverCandidate(row)) return false
    const currentSlotId = String(d?.bookingSlot?.slotId || d?.bookingSlot?._id || "")
    if (String(patch.bookingSlot) === currentSlotId) return false
    const prevStatus = String(row?.orderStatus || "").toUpperCase()
    const nextStatus = String(patch?.orderStatus || prevStatus).toUpperCase()
    return (
      !NO_COVER_AFTER_SAVE_STATUSES.includes(prevStatus) &&
      !NO_COVER_AFTER_SAVE_STATUSES.includes(nextStatus)
    )
  }

  /** After a revive to ACCEPTED, offer cover from excess. */
  const offerExcessCoverAfterSave = async (row, patch) => {
    const d = row?.details
    if (!isSowingCoverCandidate(row)) return
    const prevStatus = String(row?.orderStatus || "").toUpperCase()
    const nextStatus = String(patch?.orderStatus || prevStatus).toUpperCase()
    const revived = nextStatus === "ACCEPTED" && CANCEL_LIKE_STATUSES.includes(prevStatus)
    if (!revived) return

    const coveredFromExcess = Boolean(d?.sowingCoverSources?.length) && !d?.sowingCoverReversedAt
    if (d?.sowingDone && !coveredFromExcess) return

    const deliveryDate = patch?.deliveryDate || d?.deliveryDate
    if (!deliveryDate) return
    const result = await loadExcessForRow(row, deliveryDate)
    if (result) openAcceptCover(row, result, "afterSave")
  }

  const closeAcceptCover = () =>
    setAcceptCover({ open: false, row: null, preview: null, need: 0, saving: false })

  const acceptAfterCoverChoice = (row, extra = {}) =>
    pacthOrders({ id: row?.details?.orderid, orderStatus: "ACCEPTED", ...extra }, row)

  const handleAcceptCover = async (picks, _rowPicks, windowDays, pastWindowDays, allSowings) => {
    const { row, mode, pendingPatch, qtyDelta, need } = acceptCover
    if (!row || !picks?.length) return
    if (mode === "beforeDeliveryChange" || mode === "beforeQtyIncrease") {
      closeAcceptCover()
      await pacthOrders(
        {
          ...pendingPatch,
          __excessChecked: true,
          excessCoverPicks: picks.map((p) => ({
            entryId: p.entryId,
            plants: p.plants
          })),
          excessCoverWindowDays: windowDays || acceptCover.windowDays || 15,
          excessCoverPastWindowDays: pastWindowDays || acceptCover.pastWindowDays || 3,
          ...(allSowings ? { excessCoverAllSowings: true } : {}),
          ...(mode === "beforeQtyIncrease"
            ? { excessCoverNeed: Math.max(0, Number(qtyDelta || need) || 0) }
            : {}),
        },
        row
      )
      return
    }
    setAcceptCover((s) => ({ ...s, saving: true }))
    try {
      const instance = NetworkManager(API.sowing.COVER_ORDER_FROM_ENTRIES)
      const res = await instance.request(
        {
          picks: picks.map((p) => ({ entryId: p.entryId, plants: p.plants })),
          windowDays: windowDays || acceptCover.windowDays || 15,
          pastWindowDays: pastWindowDays || acceptCover.pastWindowDays || 3,
          ...(allSowings ? { allSowings: true } : {}),
          ...(mode === "beforeQtyIncrease"
            ? { additionalNeed: Math.max(0, Number(qtyDelta || need) || 0) }
            : {})
        },
        [row.details.orderid]
      )
      if (!res?.data?.success) throw new Error(res?.data?.message || "Cover failed")
      Toast.success(res.data.message || "Order covered from excess sowing")
      closeAcceptCover()
      if (mode === "unsownSow") {
        const coveredId = String(row?.details?.orderid || "")
        setOrders((prev) => prev.filter((r) => String(r?.details?.orderid || "") !== coveredId))
        refreshComponent()
      } else if (mode === "afterSave") {
        refreshComponent()
      } else {
        await acceptAfterCoverChoice(row)
      }
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Cover failed")
      setAcceptCover((s) => ({ ...s, saving: false }))
    }
  }

  /** Suggested day from the delivery-change popup: re-run the check for that day. */
  const handlePickDeliveryDay = async (ymd) => {
    const { row, pendingPatch } = acceptCover
    const slotId = getSlotIdForDate(ymd)
    if (!row || !slotId) {
      Toast.error("No delivery slot for that day")
      return
    }
    closeAcceptCover()
    await pacthOrders({ ...pendingPatch, deliveryDate: ymd, bookingSlot: slotId }, row)
  }

  const openUnsownSow = async (row) => {
    if (!isNotSownOrder(row) || !isSowingCoverCandidate(row)) return
    const deliveryDate = row?.details?.deliveryDate
    if (!deliveryDate) {
      Toast.error("Delivery date is missing — cannot check excess")
      return
    }
    const need = sowRemainingPlants(row.details)
    if (need <= 0) return
    const result = await loadExcessForRow(row, deliveryDate, { need })
    if (!result) {
      Toast.error("Could not check excess sowing. Try again.")
      return
    }
    openAcceptCover(row, result, "unsownSow", { need })
  }

  const handleAcceptSow = async (totalFree) => {
    const { row, mode, windowDays, pendingPatch, qtyDelta, subtypeChange } = acceptCover
    if (!row) return
    closeAcceptCover()
    if (mode === "beforeDeliveryChange" && subtypeChange) return
    if (mode === "beforeDeliveryChange" || mode === "beforeQtyIncrease") {
      if (mode === "beforeQtyIncrease") {
        Toast.info(
          `Order #${row.order ?? row?.details?.orderId ?? ""}: +${Number(
            qtyDelta || 0
          ).toLocaleString("en-IN")} plants — new sowing needed for the increase`
        )
      }
      await pacthOrders({ ...pendingPatch, __excessChecked: true }, row)
      return
    }
    if (mode === "afterSave" || mode === "unsownSow") {
      Toast.info(`Order #${row.order ?? row?.details?.orderId ?? ""}: new sowing needs to be created`)
      return
    }
    await acceptAfterCoverChoice(row, {
      orderRemarks:
        totalFree > 0
          ? `Excess ${fmtNum(totalFree)} within −${acceptCover?.pastWindowDays || 12}/+${windowDays || 3}d shown at accept; chose "${SOW_LABEL}"`
          : `No excess within −${acceptCover?.pastWindowDays || 12}/+${windowDays || 15}d at accept; new sowing needed`
    })
  }

  // Status change handler with confirmation
  const handleStatusChange = async (row, newStatus) => {
    const requiresRemark =
      newStatus === "REJECTED" ||
      newStatus === "CANCELLED" ||
      newStatus === "TEMPORARY_CANCELLED"
    // Handle Agri Sales orders differently
    if (row.isAgriSalesOrder) {
      // Don't allow status change for COMPLETED orders
      if (row.orderStatus === "COMPLETED") {
        Toast.error("Cannot change status of completed orders")
        return
      }

      if (newStatus !== "ACCEPTED" && newStatus !== "REJECTED") {
        Toast.error(
          "Select order(s) with the checkbox, then use Dispatch, Assign, or Cancel in the bar (or Complete for dispatched rows)."
        )
        return
      }

      setConfirmDialog({
        open: true,
        title: newStatus === "ACCEPTED" ? "Accept order" : "Reject order",
        description:
          newStatus === "ACCEPTED"
            ? `Accept Order #${row.order}?`
            : `Reject Order #${row.order}?`,
        onConfirm: async () => {
          setConfirmDialog((d) => ({ ...d, open: false }))
          setpatchLoading(true)
          try {
            const orderId = row?.details?.orderid || row?.details?._id
            if (newStatus === "ACCEPTED") {
              const instance = NetworkManager(API.INVENTORY.ACCEPT_AGRI_SALES_ORDER)
              const response = await instance.request({}, [orderId])
              if (response?.data) {
                Toast.success("Order accepted successfully")
                setAgriDispatchStatusFilter("ACCEPTED")
                await getOrders()
                fetchAgriStatusCounts() // Refresh counts after accept
                refreshComponent()
              }
            } else if (newStatus === "REJECTED") {
              setStatusRemarkDialog({
                open: true,
                title: "Reject order",
                description: `Enter rejection remark for Order #${row.order}. This same remark is used as reject reason.`,
                remark: "",
                confirmLabel: "Reject order",
                onSubmit: async (remarkText) => {
                  setpatchLoading(true)
                  try {
                    const instance = NetworkManager(API.INVENTORY.REJECT_AGRI_SALES_ORDER)
                    const response = await instance.request({ reason: remarkText }, [orderId])
                    if (response?.data) {
                      Toast.success("Order rejected successfully")
                      setAgriDispatchStatusFilter("ALL")
                      await getOrders()
                      fetchAgriStatusCounts() // Refresh counts after reject
                      refreshComponent()
                    }
                  } catch (error) {
                    console.error("Error changing Agri Sales order status:", error)
                    const errorMessage =
                      error.response?.data?.message || error.message || "Failed to change order status"
                    Toast.error(errorMessage)
                  } finally {
                    setpatchLoading(false)
                  }
                }
              })
            }
          } catch (error) {
            console.error("Error changing Agri Sales order status:", error)
            const errorMessage = error.response?.data?.message || error.message || "Failed to change order status"
            Toast.error(errorMessage)
          } finally {
            setpatchLoading(false)
          }
        }
      })
      return
    }

    if (newStatus === "READY_FOR_DISPATCH") {
      setReadyDispatchDialog({
        open: true,
        row,
        newStatus,
        dispatchDayKey: row?.details?.dispatchDayKey || ""
      })
      return
    }

    if (requiresRemark) {
      setStatusRemarkDialog({
        open: true,
        title:
          newStatus === "REJECTED"
            ? "ऑर्डर नाकारा"
            : newStatus === "TEMPORARY_CANCELLED"
              ? "ऑर्डर तात्पुरते रद्द"
              : "ऑर्डर रद्द करा",
        description:
          newStatus === "REJECTED"
            ? `ऑर्डर क्र. ${row.order} नाकारण्यापूर्वी कारण (टिप्पणी) लिहा.`
            : newStatus === "TEMPORARY_CANCELLED"
              ? `ऑर्डर क्र. ${row.order} तात्पुरते रद्द करण्यापूर्वी कारण (टिप्पणी) लिहा.`
              : `ऑर्डर क्र. ${row.order} रद्द करण्यापूर्वी कारण (टिप्पणी) लिहा.`,
        remark: "",
        confirmLabel:
          newStatus === "REJECTED"
            ? "नाकारणे निश्चित"
            : newStatus === "TEMPORARY_CANCELLED"
              ? "तात्पुरते रद्द करा"
              : "रद्द करून लागू करा",
        onSubmit: async (remarkText) => {
          pacthOrders(
            {
              id: row?.details?.orderid,
              orderStatus: newStatus,
              orderRemarks: remarkText
            },
            row
          )
        }
      })
      return
    }

    if (isAcceptExcessCandidate(row, newStatus)) {
      const result = await loadExcessForRow(row, row.details.deliveryDate)
      if (result) {
        openAcceptCover(row, result, "accept")
        return
      }
    }

    // Handle regular orders (existing flow)
    setConfirmDialog({
      open: true,
      title: "स्थिती बदल निश्चित करा",
      description: `ऑर्डर क्र. ${row.order}: स्थिती "${orderStatusEnglishLabel(row.orderStatus)}" वरून "${orderStatusEnglishLabel(newStatus)}" करायची?`,
      onConfirm: () => {
        setConfirmDialog((d) => ({ ...d, open: false }))
        pacthOrders(
          {
            id: row?.details?.orderid,
            orderStatus: newStatus
          },
          row
        )
      }
    })
  }

  const handleConfirmReadyDispatchStatus = () => {
    const row = readyDispatchDialog.row
    const newStatus = readyDispatchDialog.newStatus
    if (!row || !newStatus) return
    if (!readyDispatchDialog.dispatchDayKey) {
      Toast.error("Please select Aaj / Udya / Parva")
      return
    }

    setReadyDispatchDialog({
      open: false,
      row: null,
      newStatus: "READY_FOR_DISPATCH",
      dispatchDayKey: ""
    })

    pacthOrders(
      {
        id: row?.details?.orderid,
        orderStatus: newStatus,
        dispatchDayKey: readyDispatchDialog.dispatchDayKey
      },
      row
    )
  }

  // Payment add handler with confirmation
  const handleAddPaymentWithConfirm = (orderId) => {
    setConfirmDialog({
      open: true,
      title: "Confirm Add Payment",
      description: `Add payment of ₹${newPayment.paidAmount} (${
        newPayment.modeOfPayment
      }) to Order #${selectedOrder?.order || orderId}?`,
      onConfirm: async () => {
        setConfirmDialog((d) => ({ ...d, open: false }))
        await handleAddPayment(orderId)
      }
    })
  }

  return (
    <div
      className={
        modalOnly
          ? "farmer-orders-modal-only"
          : `w-full min-w-0 ${isCompactEmbed ? "p-2 bg-white" : "p-4 bg-gray-50 overflow-x-hidden"}`
      }
      style={modalOnly ? { position: "fixed", inset: 0, zIndex: 1400, pointerEvents: "none" } : undefined}
    >
      {modalOnly && (
        <style>{`.farmer-orders-modal-only > *:not([data-order-details-modal]) { display: none !important; }`}</style>
      )}
      {showPageLoader && <PageLoader />}
      {patchLoading && orders.length > 0 && (
        <div className="fixed top-0 left-0 right-0 z-[120] pointer-events-none">
          <LinearProgress color="primary" sx={{ height: 3 }} />
        </div>
      )}

      {/* Header Controls */}
      <div className={isCompactEmbed ? "mb-2 space-y-2" : "mb-6 space-y-4"}>
        {isCompactEmbed ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white p-2">
            <div className="relative min-w-[min(100%,10rem)] flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400"
                aria-hidden
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search name, order #, booking or book-for mobile…"
                autoComplete="off"
                className="w-full rounded-lg border border-gray-200 bg-gray-50 py-1.5 pl-8 pr-8 text-xs text-gray-900 placeholder:text-gray-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500/30"
              />
              {searchTerm ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={clearSearch}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-600">
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
            {ordersListEnvelope.total != null ? (
              <span className="text-xs text-gray-500 whitespace-nowrap">
                {/* Plants total covers EVERY matching order, not only the rows loaded so far. */}
                {orders.length < ordersListEnvelope.total
                  ? `Showing ${orders.length.toLocaleString()} of ${ordersListEnvelope.total.toLocaleString()} orders`
                  : `${ordersListEnvelope.total.toLocaleString()} orders`}
                {ordersListEnvelope.totalPlantsSum != null ? (
                  <>
                    {" · "}
                    <span className="font-semibold text-teal-700">
                      {orders.length < ordersListEnvelope.total
                        ? `all ${ordersListEnvelope.total.toLocaleString()} orders = `
                        : ""}
                      {ordersListEnvelope.totalPlantsSum.toLocaleString()} plants
                    </span>
                    {expectedPlantsTotal != null &&
                    ordersListEnvelope.totalPlantsSum !== expectedPlantsTotal ? (
                      <span
                        className="font-semibold text-amber-700"
                        title="The slot card figure and the order list are calculated separately. A difference means some orders are counted on one side only.">
                        {" · "}card shows {expectedPlantsTotal.toLocaleString()} (
                        {(
                          expectedPlantsTotal - ordersListEnvelope.totalPlantsSum
                        ).toLocaleString()}{" "}
                        {expectedPlantsTotal > ordersListEnvelope.totalPlantsSum
                          ? "not in this list"
                          : "extra in this list"}
                        )
                      </span>
                    ) : expectedPlantsTotal != null ? (
                      <span className="text-gray-400">{" · "}matches card</span>
                    ) : null}
                  </>
                ) : null}
              </span>
            ) : expectedPlantsTotal != null ? (
              <span className="text-xs font-semibold text-teal-700 whitespace-nowrap">
                {expectedPlantsTotal.toLocaleString()} plants on card
              </span>
            ) : null}
            {canExportOrders && !showAgriSalesOrders ? (
              <DrawerExportButton
                fileName={slotId ? `slot-orders-${monthName || ""}-${startDay || ""}-${endDay || ""}` : "orders"}
                getSheets={async () => {
                  const { headers, rows } = ordersListToTable(await fetchOrdersForExport())
                  return [{ title: "Orders", headers, rows }]
                }}
                sx={{ py: 0.25 }}
              />
            ) : null}
            {hasMoreOrders ? (
              <button
                type="button"
                onClick={() => loadMoreOrdersRef.current?.()}
                disabled={loading || loadingMoreOrders}
                className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100 disabled:opacity-50">
                {loadingMoreOrders ? "Loading…" : "Load more"}
              </button>
            ) : null}
          </div>
        ) : null}
        {!slotId && (
          <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 p-3">
                <div className="relative w-[12rem] shrink-0 sm:w-[13rem] lg:w-[14rem]">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                    aria-hidden
                  />
                  <input
                    id="farmer-orders-search"
                    type="search"
                    value={searchTerm}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder={
                      viewMode === "dispatch_process"
                        ? "Farmer, mobile, order ID, transport #…"
                        : "Search orders, farmers…"
                    }
                    autoComplete="off"
                    className="w-full rounded-full border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-10 text-sm text-gray-900 placeholder:text-gray-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                  />
                  {searchTerm ? (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={clearSearch}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-600">
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-start gap-1.5">
                  <div className="w-[8rem] sm:w-[8.75rem]">
                    <DatePicker
                      selected={startDate}
                      onChange={(date) => setSelectedDateRange([date, endDate])}
                      selectsStart
                      startDate={startDate}
                      endDate={endDate}
                      maxDate={endDate || undefined}
                      isClearable
                      dateFormat="dd-MMMM-yyyy"
                      showMonthDropdown
                      showYearDropdown
                      dropdownMode="select"
                      calendarClassName="custom-datepicker"
                      popperPlacement="bottom-start"
                      placeholderText="Start"
                      customInput={
                        <OrderSingleDateField
                          dateValue={startDate}
                          label="Start"
                          placeholder="Start"
                        />
                      }
                    />
                  </div>
                  <span className="shrink-0 text-xs font-medium text-gray-400" aria-hidden>
                    –
                  </span>
                  <div className="w-[8rem] sm:w-[8.75rem]">
                    <DatePicker
                      selected={endDate}
                      onChange={(date) => setSelectedDateRange([startDate, date])}
                      selectsEnd
                      startDate={startDate}
                      endDate={endDate}
                      minDate={startDate || undefined}
                      isClearable
                      dateFormat="dd-MMMM-yyyy"
                      showMonthDropdown
                      showYearDropdown
                      dropdownMode="select"
                      calendarClassName="custom-datepicker"
                      popperPlacement="bottom-start"
                      placeholderText="End"
                      customInput={
                        <OrderSingleDateField
                          dateValue={endDate}
                          label="End"
                          placeholder="End"
                        />
                      }
                    />
                  </div>
                </div>
                <div className="flex shrink-0 flex-nowrap items-center justify-start gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyOrderDatePreset("all")}
                    className={datePresetChipClass("all")}>
                    All dates
                  </button>
                  <button
                    type="button"
                    onClick={() => applyOrderDatePreset("today")}
                    className={datePresetChipClass("today")}>
                    Today
                  </button>
                </div>
                {!showAgriSalesOrders && startDate && endDate && (
                  <button
                    type="button"
                    onClick={() =>
                      setOrderDateRangeBy((prev) => (prev === "booking" ? "delivery" : "booking"))
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 hover:border-teal-300 hover:bg-teal-50/50">
                    <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-gray-500" aria-hidden />
                    {orderDateRangeBy === "booking" ? "Booking date" : "Delivery date"}
                  </button>
                )}
                {!showAgriSalesOrders && (
                  <button
                    type="button"
                    onClick={() => {
                      setNeedsDispatchPreset((on) => {
                        const next = !on
                        if (next) setSelectedStatuses([])
                        return next
                      })
                    }}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                      needsDispatchPreset
                        ? "border-violet-500 bg-violet-600 text-white"
                        : "border-gray-200 bg-white text-gray-700 hover:border-violet-300"
                    }`}>
                    Yet to dispatch
                  </button>
                )}
                {!showAgriSalesOrders && (
                  <Button
                    type="button"
                    variant="outlined"
                    size="small"
                    onClick={() => setRecentQtyEditsOpen(true)}
                    sx={{
                      textTransform: "none",
                      fontWeight: 600,
                      borderRadius: "999px",
                      flexShrink: 0,
                      fontSize: "0.75rem",
                    }}>
                    Qty edits
                    {recentPlantQuantityEdits.length > 0
                      ? ` (${recentPlantQuantityEdits.length})`
                      : ""}
                  </Button>
                )}
                <button
                  type="button"
                  onClick={openFiltersSheet}
                  aria-label="Open advanced filters"
                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    exportActiveFilterCount > 0
                      ? "border-brand-500 bg-brand-600 text-white"
                      : "border-gray-200 bg-white text-gray-600 hover:border-teal-400 hover:bg-teal-50"
                  }`}>
                  <Filter className="h-4 w-4" aria-hidden />
                  {exportActiveFilterCount > 0 ? (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                      {exportActiveFilterCount > 9 ? "9+" : exportActiveFilterCount}
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={refreshComponent}
                  disabled={loading || loadingMoreOrders}
                  aria-label="Refresh orders"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 hover:border-teal-400 hover:bg-teal-50 disabled:opacity-50">
                  <RefreshCw
                    className={`h-4 w-4 ${loading || loadingMoreOrders ? "animate-spin" : ""}`}
                    aria-hidden
                  />
                </button>
                <button
                  type="button"
                  onClick={clearAllOrderFilters}
                  disabled={exportActiveFilterCount === 0}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 transition-colors hover:border-red-300 hover:bg-red-100 disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400">
                  <X className="h-3.5 w-3.5" aria-hidden />
                  Clear all filters
                </button>
            </div>

            <Drawer
              anchor="right"
              open={filtersSheetOpen}
              onClose={() => setFiltersSheetOpen(false)}
              PaperProps={{ sx: { width: { xs: "100%", sm: 360 }, maxWidth: "100vw" } }}>
              <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
                <Box
                  sx={{
                    px: 2,
                    py: 1.25,
                    borderBottom: "1px solid",
                    borderColor: "divider",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                  }}>
                  <div>
                    <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                      Filters
                    </Typography>
                    {filtersDraftDirty ? (
                      <Typography variant="caption" sx={{ color: "warning.main", fontWeight: 600 }}>
                        Unsaved changes
                      </Typography>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        Apply to refresh the list
                      </Typography>
                    )}
                  </div>
                  <Button
                    size="small"
                    onClick={() => setFiltersSheetOpen(false)}
                    sx={{ textTransform: "none", minWidth: 0, fontSize: "0.8125rem" }}>
                    Cancel
                  </Button>
                </Box>
                <Box sx={{ flex: 1, overflow: "auto", px: 2, py: 1.5 }} className="space-y-2.5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                    Farmer
                  </p>
                  <TextField
                    size="small"
                    fullWidth
                    placeholder="Name, mobile, or order #"
                    value={filterDraft.searchTerm}
                    onChange={(e) => patchFilterDraft({ searchTerm: e.target.value })}
                    sx={{ "& .MuiInputBase-root": { fontSize: "0.8125rem" } }}
                  />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                    Date range
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <div className="w-[calc(50%-0.25rem)] min-w-[7.5rem]">
                      <DatePicker
                        selected={draftStartDate}
                        onChange={(date) =>
                          patchFilterDraft({ dateRange: [date, draftEndDate] })
                        }
                        selectsStart
                        startDate={draftStartDate}
                        endDate={draftEndDate}
                        maxDate={draftEndDate || undefined}
                        isClearable
                        dateFormat="dd-MMM-yyyy"
                        showMonthDropdown
                        showYearDropdown
                        dropdownMode="select"
                        calendarClassName="custom-datepicker"
                        popperPlacement="bottom-start"
                        customInput={
                          <OrderSingleDateField
                            dateValue={draftStartDate}
                            label="Start"
                            placeholder="Start"
                          />
                        }
                      />
                    </div>
                    <div className="w-[calc(50%-0.25rem)] min-w-[7.5rem]">
                      <DatePicker
                        selected={draftEndDate}
                        onChange={(date) =>
                          patchFilterDraft({ dateRange: [draftStartDate, date] })
                        }
                        selectsEnd
                        startDate={draftStartDate}
                        endDate={draftEndDate}
                        minDate={draftStartDate || undefined}
                        isClearable
                        dateFormat="dd-MMM-yyyy"
                        showMonthDropdown
                        showYearDropdown
                        dropdownMode="select"
                        calendarClassName="custom-datepicker"
                        popperPlacement="bottom-start"
                        customInput={
                          <OrderSingleDateField
                            dateValue={draftEndDate}
                            label="End"
                            placeholder="End"
                          />
                        }
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mb-1">
                    <button type="button" onClick={() => applyDraftOrderDatePreset("all")} className={draftDatePresetChipClass("all")}>
                      All
                    </button>
                    <button type="button" onClick={() => applyDraftOrderDatePreset("today")} className={draftDatePresetChipClass("today")}>
                      Today
                    </button>
                    <button type="button" onClick={() => applyDraftOrderDatePreset("7")} className={draftDatePresetChipClass("7")}>
                      7d
                    </button>
                    <button type="button" onClick={() => applyDraftOrderDatePreset("30")} className={draftDatePresetChipClass("30")}>
                      30d
                    </button>
                    {!showAgriSalesOrders && draftStartDate && draftEndDate
                      ? [
                          { value: "booking", label: "Booking" },
                          { value: "delivery", label: "Delivery" },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => patchFilterDraft({ orderDateRangeBy: opt.value })}
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                              filterDraft.orderDateRangeBy === opt.value
                                ? "border-teal-500 bg-teal-600 text-white"
                                : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                            }`}>
                            {opt.label}
                          </button>
                        ))
                      : null}
                  </div>
                </div>

                {!showAgriSalesOrders && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !filterDraft.needsDispatchPreset
                      patchFilterDraft({
                        needsDispatchPreset: next,
                        selectedStatuses: next ? [] : filterDraft.selectedStatuses,
                      })
                    }}
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold ${
                      filterDraft.needsDispatchPreset
                        ? "border-violet-500 bg-violet-50 text-violet-900"
                        : "border-gray-200 bg-white text-gray-800 hover:border-violet-200"
                    }`}>
                    Yet to dispatch
                    <span className="block text-[10px] font-normal text-gray-500">
                      Pending → Ready for dispatch
                    </span>
                  </button>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {!showAgriSalesOrders && (
                    <>
                      <div className="sm:col-span-2">
                        <SearchableDropdown
                          label="Plant"
                          compact
                          value={filterDraft.selectedPlant}
                          onChange={(val) => {
                            patchFilterDraft({
                              selectedPlant: val,
                              selectedSubtype:
                                val && val === filterDraft.selectedPlant
                                  ? filterDraft.selectedSubtype
                                  : "",
                            })
                          }}
                          options={[{ label: "All Plants", value: "" }, ...(plants || [])]}
                          placeholder="All plants"
                          maxHeight="280px"
                          usePortal={true}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <SearchableDropdown
                          label="Subtype"
                          compact
                          value={filterDraft.selectedSubtype}
                          onChange={(val) => patchFilterDraft({ selectedSubtype: val })}
                          options={
                            !filterDraft.selectedPlant
                              ? []
                              : [{ label: "All Subtypes", value: "" }, ...(subtypes || [])]
                          }
                          placeholder={
                            !filterDraft.selectedPlant
                              ? "Pick plant first"
                              : subtypesLoading
                                ? "Loading…"
                                : "All subtypes"
                          }
                          maxHeight="280px"
                          disabled={!filterDraft.selectedPlant || subtypesLoading}
                          usePortal={true}
                        />
                      </div>
                    </>
                  )}
                  <div className="sm:col-span-2">
                    <SearchableDropdown
                      label="Sales / Dealer"
                      compact
                      value={filterDraft.selectedSalesPerson}
                      onChange={(val) => patchFilterDraft({ selectedSalesPerson: val })}
                      options={[
                        { label: "All sales & dealers", value: "" },
                        ...(salesPeople || []),
                      ]}
                      placeholder="All sales & dealers"
                      maxHeight="280px"
                      usePortal={true}
                    />
                  </div>
                  <SearchableDropdown
                    label="Village"
                    compact
                    value={filterDraft.selectedVillage}
                    onChange={(val) => patchFilterDraft({ selectedVillage: val })}
                    options={[
                      { label: "All villages", value: "" },
                      ...(villages || []).map((village) => ({ label: village, value: village })),
                    ]}
                    placeholder="All villages"
                    maxHeight="240px"
                    usePortal={true}
                  />
                  <SearchableDropdown
                    label="District"
                    compact
                    value={filterDraft.selectedDistrict}
                    onChange={(val) => patchFilterDraft({ selectedDistrict: val })}
                    options={[
                      { label: "All districts", value: "" },
                      ...(districts || []).map((district) => ({
                        label: district,
                        value: district,
                      })),
                    ]}
                    placeholder="All districts"
                    maxHeight="240px"
                    usePortal={true}
                  />
                  {!showAgriSalesOrders && (
                    <FormControl fullWidth size="small" className="sm:col-span-2">
                      <InputLabel id="dashboard-nursery-filter-label" sx={{ fontSize: "0.8125rem" }}>
                        Nursery
                      </InputLabel>
                      <Select
                        labelId="dashboard-nursery-filter-label"
                        value={filterDraft.filterExpectedNursery}
                        onChange={(e) =>
                          patchFilterDraft({
                            filterExpectedNursery: String(e.target.value || ""),
                          })
                        }
                        label="Nursery"
                        sx={{ fontSize: "0.8125rem" }}>
                        <MenuItem value="">
                          <em>All nurseries</em>
                        </MenuItem>
                        {nurserySiteEditOptions.map((s) => {
                          const code = String(s?.code || s?.siteCode || "").toUpperCase()
                          const label = s?.name ? `${s.name} (${code})` : code
                          return (
                            <MenuItem key={code || label} value={code} sx={{ fontSize: "0.8125rem" }}>
                              {label || code}
                            </MenuItem>
                          )
                        })}
                      </Select>
                    </FormControl>
                  )}
                  {!showAgriSalesOrders && (
                    <FormControl
                      fullWidth
                      size="small"
                      className="sm:col-span-2"
                      disabled={filterDraft.needsDispatchPreset}>
                      <InputLabel id="dashboard-status-filter-label" sx={{ fontSize: "0.8125rem" }}>
                        Status
                      </InputLabel>
                      <Select
                        labelId="dashboard-status-filter-label"
                        multiple
                        value={filterDraft.selectedStatuses}
                        onChange={(e) => {
                          patchFilterDraft({
                            needsDispatchPreset: false,
                            selectedStatuses:
                              typeof e.target.value === "string"
                                ? e.target.value.split(",")
                                : e.target.value,
                          })
                        }}
                        label="Status"
                        sx={{ fontSize: "0.8125rem" }}
                        renderValue={(selected) =>
                          (selected || []).length
                            ? (selected || [])
                                .map(
                                  (v) =>
                                    DASHBOARD_STATUS_FILTER_OPTIONS.find((o) => o.value === v)
                                      ?.label || v
                                )
                                .join(", ")
                            : "Tab default"
                        }>
                        {DASHBOARD_STATUS_FILTER_OPTIONS.map((option) => (
                          <MenuItem key={option.value} value={option.value} sx={{ fontSize: "0.8125rem" }}>
                            {option.label}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  {canExportOrders && (
                    <ExcelExport
                      title="Export"
                      filterBadgeCount={exportActiveFilterCount}
                      ordersListFetcher={fetchOrdersForExport}
                      onExportComplete={() => {
                        Toast.success("Orders exported successfully!")
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={clearFilterDraftOnly}
                    className="px-2.5 py-1 text-[11px] font-medium text-gray-700 hover:bg-gray-50 rounded-md border border-gray-200">
                    Reset form
                  </button>
                  <button
                    type="button"
                    onClick={clearAllOrderFilters}
                    className="px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 rounded-md border border-red-200">
                    Clear & apply
                  </button>
                </div>
                </Box>
                <Box
                  sx={{
                    px: 2,
                    py: 1.5,
                    borderTop: "1px solid",
                    borderColor: "divider",
                    display: "flex",
                    gap: 1,
                  }}>
                  <Button
                    onClick={() => setFiltersSheetOpen(false)}
                    variant="outlined"
                    sx={{ textTransform: "none", fontWeight: 600, flex: 1 }}>
                    Cancel
                  </Button>
                  <Button
                    onClick={applyFiltersFromDraft}
                    variant="contained"
                    disabled={!filtersDraftDirty}
                    sx={{ textTransform: "none", fontWeight: 700, flex: 2 }}>
                    Apply filters
                  </Button>
                </Box>
              </Box>
            </Drawer>
          </div>
        )}

        {/* Ram Agri Inputs Action Bar - Only show when orders are selected */}
        {showAgriSalesOrders && selectedAgriSalesOrders.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border mb-4 overflow-hidden">
            {/* Action Bar Header */}
            <div className="bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <p className="text-white/90 text-xs mb-1 lg:mb-0 lg:order-first lg:w-full lg:pb-1">
                  निवडलेले ऑर्डर पाठवा · Dispatch selected orders
                </p>
                <div className="flex items-center gap-2 md:gap-4 overflow-x-auto pb-2 lg:pb-0">
                  {/* Dispatch Button - Only show when orders are selected */}
                  {selectedAgriSalesOrders.length > 0 && (
                    <div className="flex items-center gap-1">
                      <button
                        id="agri-dispatch-btn"
                        onClick={openAgriDispatchModal}
                        className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium rounded-lg transition-all flex items-center gap-1 md:gap-2 whitespace-nowrap bg-orange-100 text-orange-700 hover:bg-orange-200 shadow-sm border border-orange-300">
                        🚚 Dispatch
                        <span className="bg-orange-600 text-white text-xs px-2 py-0.5 rounded-full">
                          {selectedAgriSalesOrders.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setJoyrideKey(k => k + 1); setJoyrideRun(true); }}
                        title="Dispatch कसे करावे — Guide पहा"
                        className="p-1.5 rounded-full text-white hover:bg-white hover:bg-opacity-20 transition-colors flex-shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path fillRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm0 4a1 1 0 110 2 1 1 0 010-2zm1 4a1 1 0 00-2 0v5a1 1 0 002 0v-5z" clipRule="evenodd" />
                        </svg>
                      </button>
                    </div>
                  )}

                  {/* Assign to Sales Person Button */}
                  {selectedAgriSalesOrders.length > 0 && (
                    <div className="flex items-center gap-1">
                      <button
                        id="agri-assign-btn"
                        onClick={openAssignModal}
                        className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium rounded-lg transition-all flex items-center gap-1 md:gap-2 whitespace-nowrap bg-purple-100 text-purple-700 hover:bg-purple-200 shadow-sm border border-purple-300">
                        👤 Assign
                        <span className="bg-purple-600 text-white text-xs px-2 py-0.5 rounded-full">
                          {selectedAgriSalesOrders.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setJoyrideKey(k => k + 1); setJoyrideRun(true); }}
                        title="Assign कसे करावे — Guide पहा"
                        className="p-1.5 rounded-full text-white hover:bg-white hover:bg-opacity-20 transition-colors flex-shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path fillRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm0 4a1 1 0 110 2 1 1 0 010-2zm1 4a1 1 0 00-2 0v5a1 1 0 002 0v-5z" clipRule="evenodd" />
                        </svg>
                      </button>
                    </div>
                  )}

                  {selectedAgriSalesOrders.length > 0 && selectedAgriOrdersAreAllAccepted() && (
                    <button
                      type="button"
                      onClick={handleAgriBulkCancel}
                      className="px-3 md:px-4 py-2 text-xs md:text-sm font-medium rounded-lg transition-all flex items-center gap-1 md:gap-2 whitespace-nowrap bg-red-100 text-red-800 hover:bg-red-200 shadow-sm border border-red-300">
                      Cancel
                      <span className="bg-red-600 text-white text-xs px-2 py-0.5 rounded-full">
                        {selectedAgriSalesOrders.length}
                      </span>
                    </button>
                  )}

                  {/* Selection Info */}
                  <div className="text-xs md:text-sm text-white/95 whitespace-nowrap px-1">
                    <span className="font-bold">{selectedAgriSalesOrders.length}</span> selected
                  </div>

                  {/* Dispatched By Filter */}
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <span className="text-white text-xs md:text-sm font-medium hidden sm:inline">👤 Dispatched By:</span>
                    <select
                      value={selectedDispatchedBy}
                      onChange={(e) => setSelectedDispatchedBy(e.target.value)}
                      className="px-2 md:px-3 py-2 text-xs md:text-sm border-0 rounded-lg bg-white/90 text-gray-700 focus:ring-2 focus:ring-white min-w-[120px] md:min-w-[180px]">
                      <option value="">All Employees</option>
                      {ramAgriSalesUsers.map((user) => (
                        <option key={user.value} value={user.value}>
                          {user.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Selection Controls */}
                <div className="flex items-center gap-2 md:gap-3 flex-wrap">
                  {/* Dispatch Selection */}
                  {selectedAgriSalesOrders.length > 0 && (
                    <>
                      <span className="text-white text-xs md:text-sm">
                        <span className="font-bold">{selectedAgriSalesOrders.length}</span> for dispatch
                      </span>
                      <button
                        onClick={clearAgriOrderSelections}
                        className="px-2 md:px-3 py-1.5 text-xs md:text-sm font-medium rounded-lg bg-white/20 text-white hover:bg-white/30 transition-colors">
                        Clear
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

          </div>
        )}
        {viewMode === "farmready" && !showAgriSalesOrders && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 mb-4">
            <p className="text-sm text-green-800">
              <span className="font-semibold">🌱 Farm Ready View:</span> Shows orders marked as farm ready with date filtering applied.
            </p>
          </div>
        )}
        {isReadyForDispatchTab && !showAgriSalesOrders && (
          <div className="bg-brand-50 border border-brand-200 rounded-lg p-3 mb-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-sm text-brand-800">
                <span className="font-semibold">✅ Ready for Dispatch View:</span> Shows all orders with &ldquo;Ready for Dispatch&rdquo; status, irrespective of date.
                {isDispatchManager && (
                  <span className="ml-1 font-medium">
                    You can edit the order. A sowing change puts the plants back on the old sowing and takes them from the new one.
                  </span>
                )}
              </p>
              <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setClubDialogOpen(true)}
                className="px-3 py-2 text-xs font-semibold rounded-md bg-brand-600 text-white hover:bg-brand-700 transition-colors"
              >
                Club Orders
              </button>
              <button
                onClick={() => setRouteMapOpen(true)}
                className="px-3 py-2 text-xs font-semibold rounded-md bg-green-600 text-white hover:bg-green-700 transition-colors"
              >
                🗺 Plan Route
              </button>
              </div>
            </div>
          </div>
        )}
        {isCompletedOrdersTab && !showAgriSalesOrders && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 mb-4">
            <p className="text-sm text-emerald-900">
              <span className="font-semibold">✅ पूर्ण ऑर्डर:</span> स्थिती{" "}
              <span className="font-semibold">पूर्ण / अंशतः पूर्ण</span> असलेल्या सर्व ऑर्डर — तारीख फिल्टर
              डिलिव्हरी तारखेवर लागू होते (इतर डिस्पॅच टॅब्स प्रमाणे).
            </p>
          </div>
        )}
      </div>

      {/* Plant / subtype summary — Ready tab (aligned with nursery-mgmt-mobile) */}
      {isReadyForDispatchTab && !showAgriSalesOrders && orders && orders.length > 0 && (() => {
        const plantSummary = new Map()
        orders.forEach((order) => {
          const plantType = order.plantType || "Unknown"
          if (!plantSummary.has(plantType)) {
            plantSummary.set(plantType, {
              plantType,
              totalQuantity: 0,
              orderCount: 0,
            })
          }
          const summary = plantSummary.get(plantType)
          summary.totalQuantity += order.totalPlants ?? order.quantity ?? 0
          summary.orderCount += 1
        })
        const summaryArray = Array.from(plantSummary.values()).sort(
          (a, b) => b.totalQuantity - a.totalQuantity
        )
        return (
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">📦 Delivery Summary by Plant Type</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {summaryArray.map((summary, index) => (
                <div
                  key={index}
                  className="bg-gradient-to-br from-brand-50 to-brand-100 rounded-lg shadow-sm border border-brand-200 p-3 hover:shadow-md transition-shadow"
                >
                  <div className="text-xs text-gray-600 mb-1 truncate" title={summary.plantType}>
                    {summary.plantType}
                  </div>
                  <div className="text-lg font-bold text-brand-700">
                    {summary.totalQuantity.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-gray-500 mt-1">
                    {summary.orderCount} {summary.orderCount === 1 ? "order" : "orders"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })()}

      {isReadyForDispatchTab && !showAgriSalesOrders && readyDispatchGroups.length > 0 && (
        <div className="mb-4 bg-white rounded-lg border border-brand-100 p-3">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">🚚 Clubbed Groups</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {readyDispatchGroups.map((group) => {
              const groupOrders = Array.isArray(group?.orderIds) ? group.orderIds : []
              const dispatchTransportId =
                group?.convertedDispatchId &&
                typeof group.convertedDispatchId === "object" &&
                group.convertedDispatchId.transportId != null
                  ? String(group.convertedDispatchId.transportId)
                  : null
              const statusUpper = (group.status || "").toUpperCase()
              const isLocked = statusUpper === "LOCKED"
              const isDispatchedGroup = statusUpper === "DISPATCHED"
              return (
                <div key={group?._id || group?.id} className="border border-gray-200 rounded-lg p-2 bg-gray-50">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-700">{group.groupCode || "Group"}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-100 text-brand-700">{group.status || "DRAFT"}</span>
                  </div>
                  {dispatchTransportId && (
                    <div className="mt-1 text-[11px] font-semibold text-green-700">
                      Dispatch #{dispatchTransportId}
                    </div>
                  )}
                  <div className="mt-1 text-[11px] text-gray-600">
                    Orders: {groupOrders.length} • Plants: {Number(group?.totalPlants || 0).toLocaleString()}
                  </div>
                  <div className="mt-1 text-[11px] text-gray-500">
                    Capacity: {group?.capacityMeta?.max || 0} {group?.capacityMeta?.unit || "plants"}
                  </div>
                  {(group.vehicleNumber || group.vehicleName || group.driverName) && (
                    <div className="mt-1.5 text-[11px] text-slate-700 space-y-0.5">
                      {group.vehicleNumber || group.vehicleName ? (
                        <div>
                          🚛 {[group.vehicleNumber, group.vehicleName].filter(Boolean).join(" · ")}
                        </div>
                      ) : null}
                      {group.driverName ? (
                        <div>
                          👤 {group.driverName}
                          {group.driverMobile ? ` (${group.driverMobile})` : ""}
                        </div>
                      ) : null}
                    </div>
                  )}
                  {(group.driverRemark || group.vehicleRemark || group.routeNotes) && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {group.routeNotes ? (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 max-w-full truncate"
                          title={group.routeNotes}>
                          Route: {group.routeNotes}
                        </span>
                      ) : null}
                      {group.driverRemark ? (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 max-w-full truncate"
                          title={group.driverRemark}>
                          Driver: {group.driverRemark}
                        </span>
                      ) : null}
                      {group.vehicleRemark ? (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded bg-violet-50 text-violet-900 max-w-full truncate"
                          title={group.vehicleRemark}>
                          Vehicle: {group.vehicleRemark}
                        </span>
                      ) : null}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {isDispatchedGroup ? (
                      <p className="text-[10px] text-green-700 font-medium w-full">Dispatch created for this group.</p>
                    ) : !isLocked ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleConvertGroupToDispatch(group)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold rounded bg-green-600 text-white hover:bg-green-700">
                          Continue dispatch
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditGroupTransport(group)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50">
                          Edit transport
                        </button>
                      </>
                    ) : (
                      <p className="text-[10px] text-amber-700 font-medium">
                        Locked — finish or cancel from the dispatch form. Use the Delivery tab for in-process loads.
                      </p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* View Toggle and Tab Navigation */}
      <div className="bg-white rounded-lg shadow-sm border min-w-0 max-w-full">
        {/* Order view tabs — above toolbar so they stay visible on narrow / mobile layouts */}
        {!showAgriSalesOrders && !slotId && (
          <div className="border-b border-gray-200 bg-gray-50 w-full min-w-0 shrink-0">
            <div className="flex overflow-x-auto overflow-y-hidden scrollbar-hide [-webkit-overflow-scrolling:touch] touch-pan-x">
              <button
                onClick={() => setViewMode("booking")}
                className={`px-4 md:px-6 py-3 text-xs md:text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  viewMode === "booking"
                    ? "border-brand-500 text-brand-600 bg-white"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}>
                <span className="hidden sm:inline">📋 </span>Booking{" "}
                <span className="ml-1 text-xs bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded-full">
                  ({orderViewTabTotals.booking})
                </span>
              </button>
              <button
                onClick={() => setViewMode("pending")}
                className={`px-4 md:px-6 py-3 text-xs md:text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  viewMode === "pending"
                    ? "border-brand-500 text-brand-600 bg-white"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}>
                <span className="hidden sm:inline">⏳ </span>Pending{" "}
                <span className="ml-1 text-xs bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded-full">
                  ({orderViewTabTotals.pending})
                </span>
              </button>
              <button
                onClick={() => setViewMode("accepted")}
                className={`px-4 md:px-6 py-3 text-xs md:text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  viewMode === "accepted"
                    ? "border-brand-500 text-brand-600 bg-white"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}>
                <span className="hidden sm:inline">✔️ </span>Accepted{" "}
                <span className="ml-1 text-xs bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded-full">
                  ({orderViewTabTotals.accepted})
                </span>
              </button>
              <button
                onClick={() => setViewMode("unsown")}
                className={`px-4 md:px-6 py-3 text-xs md:text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  viewMode === "unsown"
                    ? "border-brand-500 text-brand-600 bg-white"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}>
                <span className="hidden sm:inline">🌾 </span>Not sown{" "}
                <span className="ml-1 text-xs bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full">
                  ({orderViewTabTotals.unsown})
                </span>
              </button>
              <button
                onClick={() => setViewMode("cancelled")}
                className={`px-4 md:px-6 py-3 text-xs md:text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  viewMode === "cancelled"
                    ? "border-brand-500 text-brand-600 bg-white"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}>
                <span className="hidden sm:inline">🚫 </span>Canceled{" "}
                <span className="ml-1 text-xs bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded-full">
                  ({orderViewTabTotals.cancelled})
                </span>
              </button>
              <button
                onClick={() => setViewMode("farmready")}
                className={`px-4 md:px-6 py-3 text-xs md:text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  viewMode === "farmready"
                    ? "border-brand-500 text-brand-600 bg-white"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}>
                <span className="hidden sm:inline">🌱 </span>Farm ready{" "}
                <span className="ml-1 text-xs bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded-full">
                  ({orderViewTabTotals.farmready})
                </span>
              </button>
              <button
                onClick={() => setViewMode("ready_for_dispatch")}
                className={`px-4 md:px-6 py-3 text-xs md:text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  viewMode === "ready_for_dispatch"
                    ? "border-brand-500 text-brand-600 bg-white"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}>
                <span className="hidden sm:inline">✅ </span>Ready{" "}
                <span className="ml-1 text-xs bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded-full">
                  ({orderViewTabTotals.ready_for_dispatch})
                </span>
              </button>
              <button
                onClick={() => setViewMode("whatsapp_order")}
                className={`px-4 md:px-6 py-3 text-xs md:text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  viewMode === "whatsapp_order"
                    ? "border-brand-500 text-brand-600 bg-white"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}>
                <span className="hidden sm:inline">📱 </span>WhatsApp Order
              </button>
              <button
                onClick={() => setViewMode("whatsapp_log")}
                className={`px-4 md:px-6 py-3 text-xs md:text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  viewMode === "whatsapp_log"
                    ? "border-brand-500 text-brand-600 bg-white"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}>
                <span className="hidden sm:inline">💬 </span>WhatsApp Log
              </button>
            </div>
            {viewMode === "ready_for_dispatch" && !slotId && (
              <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-gray-200 bg-white">
                <span className="text-xs font-semibold text-gray-600 shrink-0">Queue:</span>
                <button
                  type="button"
                  onClick={() => setQueueFarmReadyOnly(false)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors ${
                    !queueFarmReadyOnly
                      ? "bg-brand-600 text-white border-brand-600"
                      : "bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100"
                  }`}
                >
                  All ready
                </button>
                <button
                  type="button"
                  onClick={() => setQueueFarmReadyOnly(true)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors ${
                    queueFarmReadyOnly
                      ? "bg-brand-600 text-white border-brand-600"
                      : "bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100"
                  }`}
                >
                  Farm-ready on file
                </button>
                <span className="text-[10px] text-gray-500 leading-tight max-w-[14rem] sm:max-w-none">
                  When on: farm-ready filter + FIFO sort (<code className="text-[10px]">farmReadyEnteredAt</code>).
                </span>
              </div>
            )}
          </div>
        )}

        {/* Header with View Toggle / Ram Agri toolbar */}
        {!slotId && showAgriSalesOrders && (
          <AgriOrdersToolbar
            viewType={viewType}
            setViewType={setViewType}
            forceAgriOrdersOnly={forceAgriOrdersOnly}
            showAgriSalesOrders={showAgriSalesOrders}
            setShowAgriSalesOrders={setShowAgriSalesOrders}
            agriSalesPendingCount={agriSalesPendingCount}
            agriDispatchStatusFilter={agriDispatchStatusFilter}
            setAgriDispatchStatusFilter={setAgriDispatchStatusFilter}
            agriStatusCounts={agriStatusCounts}
            onAddOrder={openAgriSalesOrderModal}
            onCreateSellReturn={() => setShowAgriMerchantSaleReturn(true)}
            hidePaymentDetails={hidePaymentDetails}
            setHidePaymentDetails={setHidePaymentDetails}
            onGuide={() => {
              setJoyrideKey((k) => k + 1)
              setJoyrideRun(true)
            }}
            showOldAgriOrders={showOldAgriOrders}
            setShowOldAgriOrders={setShowOldAgriOrders}
          />
        )}
        {!slotId && !showAgriSalesOrders && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-4 py-3 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
            <span className="text-sm font-medium text-gray-700">View:</span>
            <button
              onClick={() => setViewType("table")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewType === "table"
                  ? "bg-brand-600 text-white shadow-sm"
                  : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-300"
              }`}>
              📊 Table
            </button>
            <button
              onClick={() => setViewType("grid")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewType === "grid"
                  ? "bg-brand-600 text-white shadow-sm"
                  : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-300"
              }`}>
              🎴 Grid
            </button>
            
            <div className="ml-4 pl-4 border-l border-gray-300 flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-gray-700">Order Type:</span>
              {forceAgriOrdersOnly ? (
                <span className="px-3 py-1.5 text-xs font-medium rounded-md bg-orange-600 text-white shadow-sm flex items-center gap-1 relative">
                  📦 Ram Agri Inputs
                  {agriSalesPendingCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center border-2 border-white">
                      {agriSalesPendingCount > 99 ? "99+" : agriSalesPendingCount}
                    </span>
                  )}
                </span>
              ) : (
                <>
                  <button
                    onClick={() => setShowAgriSalesOrders(false)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1 ${
                      !showAgriSalesOrders
                        ? "bg-brand-600 text-white shadow-sm"
                        : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-300"
                    }`}>
                    📋 Regular Orders
                  </button>
                  <button
                    id="ram-agri-inputs-btn"
                    onClick={() => setShowAgriSalesOrders(true)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1 relative ${
                      showAgriSalesOrders
                        ? "bg-orange-600 text-white shadow-sm"
                        : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-300"
                    }`}>
                    📦 Ram Agri Inputs
                    {showAgriSalesOrders && agriSalesPendingCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center border-2 border-white">
                        {agriSalesPendingCount > 99 ? "99+" : agriSalesPendingCount}
                      </span>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
        )}

        {!slotId && showAgriSalesOrders && isAgriLoadAdmin && (
              <div className="px-4 py-2 border-b border-amber-100 bg-amber-50/60">
                <div className="text-xs font-bold text-amber-900 mb-1.5 flex items-center gap-1">
                  <span aria-hidden>🚚</span>
                  Today Pending Load ({todayPendingAgriLoads.length})
                </div>
                <div className="flex flex-wrap gap-2 max-w-[560px]">
                  {todayPendingAgriLoads.length === 0 ? (
                    <span className="text-xs text-gray-500">No pending linked agri loads — all caught up</span>
                  ) : (
                    todayPendingAgriLoads.slice(0, 6).map((item) => (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => markLinkedAgriLoaded(item._id)}
                        disabled={agriLoadActionBusyId === item._id}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                          agriLoadActionBusyId === item._id
                            ? "bg-gray-100 text-gray-500 border-gray-300"
                            : "bg-amber-100 text-amber-900 border-amber-400 animate-pulse hover:bg-amber-200"
                        }`}
                        title={`Mark loaded: ${item.orderNumber} / ${item.customerName}`}
                      >
                        <span aria-hidden>🚚</span>
                        {agriLoadActionBusyId === item._id
                          ? "Updating…"
                          : `${item.orderNumber} · Mark loaded`}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

        {!slotId && (
          <div className="flex flex-wrap items-center gap-3 px-4 py-2 border-b border-slate-200 bg-white shrink-0 sm:justify-end">
            <button
              type="button"
              onClick={() => {
                refreshComponent()
                if (showAgriSalesOrders) {
                  fetchAgriStatusCounts()
                  fetchAgriPendingPaymentsCount()
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 shadow-sm"
              title="Refresh orders"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden />
              Refresh
            </button>
            {canAddPayment && (
              <button
                type="button"
                onClick={() => setShowBulkPaymentDialog(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-white border border-brand-600 text-brand-700 hover:bg-brand-50 shadow-sm"
              >
                Bulk payment
              </button>
            )}
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={whatsappUnlimitedResend}
                  onChange={(e) => {
                    const on = e.target.checked
                    setWhatsappUnlimitedResend(on)
                    setWhatsappUnlimitedTestEnabled(on)
                  }}
                  color="warning"
                />
              }
              label={
                <span className="text-xs font-semibold text-amber-800 whitespace-nowrap">
                  Unlimited resend (test)
                </span>
              }
              sx={{ marginRight: 0, marginLeft: 0 }}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={whatsappMessagingEnabled}
                  onChange={(e) => {
                    const on = e.target.checked
                    setWhatsappMessagingEnabled(on)
                    setWhatsappMessagingDisabled(!on)
                  }}
                  color="primary"
                />
              }
              label={
                <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">
                  WhatsApp msgs
                </span>
              }
              sx={{ marginRight: 0, marginLeft: 0 }}
            />
            <div className="text-sm text-gray-600">
              {orders.length} {orders.length === 1 ? "order" : "orders"}
            </div>
          </div>
        )}

        {!showAgriSalesOrders && !slotId && (
          <DispatchList
            setisDispatchtab={setisDispatchtab}
            viewMode={viewMode}
            refresh={refresh}
            dispatchSearch={viewMode === "dispatch_process" ? debouncedSearchTerm : ""}
          />
        )}

        {/* Filter orders based on order status for Agri Sales (API already filters; client filter aligns edge cases) */}
        {(() => {
          const filteredOrders = showAgriSalesOrders
            ? orders.filter((o) => {
                const orderStatus = o.orderStatus || ""
                const dispatchStatus = o.details?.dispatchStatus || "NOT_DISPATCHED"
                if (agriDispatchStatusFilter === "ALL") {
                  return orderStatus !== "COMPLETED" && orderStatus !== "CANCELLED"
                }
                if (agriDispatchStatusFilter === "ACCEPTED") return orderStatus === "ACCEPTED"
                if (agriDispatchStatusFilter === "ASSIGNED") return orderStatus === "ASSIGNED"
                if (agriDispatchStatusFilter === "DISPATCHED") {
                  return orderStatus === "DISPATCHED" || dispatchStatus === "DISPATCHED"
                }
                if (agriDispatchStatusFilter === "CANCELLED") {
                  return orderStatus === "CANCELLED"
                }
                if (agriDispatchStatusFilter === "PENDING_RETURNS") return true
                return true
              })
            : viewMode === "unsown"
              ? orders.filter((o) => isNotSownOrder(o) && isSowingCoverCandidate(o))
              : orders

          if (viewMode === "dispatch_process" && !showAgriSalesOrders) {
            return null
          }

          return (
            <>
        {/* Pending Rate Approvals banner — visible to SUPER_ADMIN only */}
        {isSuperAdmin && !showAgriSalesOrders && pendingRateApprovalCount > 0 && (
          <div className="mx-2 mb-2 flex items-center justify-between gap-3 rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-2.5 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="text-lg">⏳</span>
              <div>
                <span className="text-sm font-bold text-amber-900">
                  {pendingRateApprovalCount} order{pendingRateApprovalCount > 1 ? "s" : ""} with pending rate change
                  {pendingRateApprovalCount > 1 ? "s" : ""}
                </span>
                <p className="text-xs text-amber-700 mt-0.5">
                  Click any order with ⏳ Rate Pending badge to review and approve.
                </p>
              </div>
            </div>
            <span className="flex-shrink-0 rounded-full bg-amber-400 text-amber-950 text-sm font-black w-7 h-7 flex items-center justify-center">
              {pendingRateApprovalCount}
            </span>
          </div>
        )}

        {viewMode === "whatsapp_order" && !showAgriSalesOrders && (
          <WhatsAppOrderPendingPanel onOpenPending={onOpenWhatsAppPendingOrder} />
        )}

        {viewMode === "whatsapp_log" && !showAgriSalesOrders && (
          <div className="mx-2 mb-4 bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Farm-ready WhatsApp campaigns</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Bulk sends grouped by campaign — live delivered / read / replied stats every 15s
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  fetchWhatsappCampaigns(whatsappCampaignPage, {
                    expandBatchId: expandedWhatsappBatchId,
                  })
                }
                disabled={whatsappLogLoading}
                className="text-xs font-semibold px-3 py-1.5 rounded-md border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-50">
                {whatsappLogLoading ? "Loading…" : "Refresh"}
              </button>
            </div>

            <div className="divide-y divide-gray-100">
              {whatsappLogLoading && whatsappCampaigns.length === 0 ? (
                <div className="px-4 py-8 text-center text-gray-500 text-sm">Loading campaigns…</div>
              ) : whatsappCampaigns.length === 0 &&
                !(whatsappUncategorizedStats && whatsappUncategorizedStats.total > 0) ? (
                <div className="px-4 py-8 text-center text-gray-500 text-sm">
                  No campaigns yet. Select orders, name a campaign, and send farm-ready WhatsApp.
                </div>
              ) : (
                whatsappCampaigns.map((campaign) => {
                  const batchId = campaign.batchId
                  const isOpen = expandedWhatsappBatchId === batchId
                  const detailRows = whatsappBatchRows[batchId] || []
                  const senderName = campaign.sentBy?.name || "—"
                  return (
                    <div key={batchId} className="bg-white">
                      <button
                        type="button"
                        className="w-full text-left px-4 py-3 hover:bg-gray-50 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                        onClick={() => {
                          const next = isOpen ? null : batchId
                          setExpandedWhatsappBatchId(next)
                          if (next) fetchWhatsappOutboundForBatch(next)
                        }}>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-gray-400 text-xs">{isOpen ? "▼" : "▶"}</span>
                            <span className="text-sm font-semibold text-gray-900 truncate">
                              {campaign.campaignName || "Unnamed campaign"}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 mt-0.5 ml-5">
                            {moment(campaign.createdAt).format("DD/MM/YYYY HH:mm")} · by {senderName}
                          </p>
                        </div>
                        <WhatsappCampaignStatsBar
                          stats={campaign.stats}
                          plannedCount={campaign.plannedCount}
                        />
                      </button>
                      {isOpen ? (
                        <div className="border-t border-gray-100 bg-gray-50/50 overflow-x-auto">
                          {whatsappBatchLoading === batchId && detailRows.length === 0 ? (
                            <div className="px-4 py-6 text-center text-gray-500 text-xs">Loading orders…</div>
                          ) : detailRows.length === 0 ? (
                            <div className="px-4 py-6 text-center text-gray-500 text-xs">
                              No outbound rows for this campaign yet
                            </div>
                          ) : (
                            <table className="min-w-full divide-y divide-gray-200 text-xs">
                              <thead className="bg-gray-50">
                                <tr>
                                  {[
                                    "Order",
                                    "Farmer",
                                    "Mobile",
                                    "Sent",
                                    "Delivered",
                                    "Read",
                                    "Status",
                                    "Farmer reply",
                                    "Action",
                                  ].map((h) => (
                                    <th
                                      key={h}
                                      className="px-3 py-2 text-left font-semibold text-gray-600 uppercase tracking-wide">
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100 bg-white">
                                {detailRows.map((row) => {
                                  const orderCode =
                                    row.publicOrderCode ||
                                    row.orderId?.publicOrderCode ||
                                    row.orderId?.orderId ||
                                    "—"
                                  const statusColors = {
                                    pending: "bg-gray-100 text-gray-700",
                                    sent: "bg-blue-100 text-blue-800",
                                    delivered: "bg-green-100 text-green-800",
                                    read: "bg-emerald-100 text-emerald-900",
                                    failed: "bg-red-100 text-red-800",
                                  }
                                  return (
                                    <tr
                                      key={row._id}
                                      className="hover:bg-gray-50 cursor-pointer"
                                      onClick={() => {
                                        const oid = row.orderId?._id || row.orderId
                                        if (!oid) return
                                        const match = (orders || []).find(
                                          (o) =>
                                            String(o.details?.orderid) === String(oid) ||
                                            String(o.details?._id) === String(oid)
                                        )
                                        if (match) {
                                          openOrderDetailsModal(match, { tab: "activity" })
                                        } else {
                                          Toast.info(
                                            `Order ${orderCode} — open from orders tab for full details`
                                          )
                                        }
                                      }}>
                                      <td className="px-3 py-2 font-medium text-gray-900">{orderCode}</td>
                                      <td className="px-3 py-2 text-gray-700">{row.farmerName || "—"}</td>
                                      <td className="px-3 py-2 text-gray-700">{row.farmerMobile10 || "—"}</td>
                                      <td className="px-3 py-2 text-gray-600">
                                        {row.sentAt ? moment(row.sentAt).format("DD/MM/YY HH:mm") : "—"}
                                      </td>
                                      <td className="px-3 py-2 text-gray-600">
                                        {row.deliveredAt
                                          ? moment(row.deliveredAt).format("DD/MM/YY HH:mm")
                                          : "—"}
                                      </td>
                                      <td className="px-3 py-2 text-gray-600">
                                        {row.readAt ? moment(row.readAt).format("DD/MM/YY HH:mm") : "—"}
                                      </td>
                                      <td className="px-3 py-2">
                                        <span
                                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                            statusColors[row.status] || statusColors.pending
                                          }`}>
                                          {row.status || "pending"}
                                        </span>
                                      </td>
                                      <td
                                        className="px-3 py-2 text-gray-700 max-w-[12rem] truncate"
                                        title={row.farmerReplyText || ""}>
                                        {row.farmerReplyText || "—"}
                                      </td>
                                      <td className="px-3 py-2 text-gray-500">
                                        {formatWhatsappFarmerReplyAction(row.farmerReplyAction)}
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          )}
                        </div>
                      ) : null}
                    </div>
                  )
                })
              )}

              {whatsappUncategorizedStats && whatsappUncategorizedStats.total > 0 ? (
                <div className="bg-white">
                  <button
                    type="button"
                    className="w-full text-left px-4 py-3 hover:bg-gray-50 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                    onClick={() => {
                      const next = expandedWhatsappBatchId === "none" ? null : "none"
                      setExpandedWhatsappBatchId(next)
                      if (next) fetchWhatsappOutboundForBatch("none")
                    }}>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-gray-400 text-xs">
                          {expandedWhatsappBatchId === "none" ? "▼" : "▶"}
                        </span>
                        <span className="text-sm font-semibold text-gray-700">Single sends (no campaign)</span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5 ml-5">
                        Individual farm-ready messages sent before campaigns
                      </p>
                    </div>
                    <WhatsappCampaignStatsBar stats={whatsappUncategorizedStats} />
                  </button>
                  {expandedWhatsappBatchId === "none" ? (
                    <div className="border-t border-gray-100 bg-gray-50/50 overflow-x-auto">
                      {(whatsappBatchRows.none || []).length === 0 ? (
                        <div className="px-4 py-6 text-center text-gray-500 text-xs">Loading…</div>
                      ) : (
                        <table className="min-w-full divide-y divide-gray-200 text-xs">
                          <thead className="bg-gray-50">
                            <tr>
                              {[
                                "Order",
                                "Farmer",
                                "Mobile",
                                "Sent",
                                "Delivered",
                                "Read",
                                "Status",
                                "Farmer reply",
                              ].map((h) => (
                                <th
                                  key={h}
                                  className="px-3 py-2 text-left font-semibold text-gray-600 uppercase tracking-wide">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 bg-white">
                            {(whatsappBatchRows.none || []).map((row) => {
                              const orderCode =
                                row.publicOrderCode ||
                                row.orderId?.publicOrderCode ||
                                row.orderId?.orderId ||
                                "—"
                              const statusColors = {
                                pending: "bg-gray-100 text-gray-700",
                                sent: "bg-blue-100 text-blue-800",
                                delivered: "bg-green-100 text-green-800",
                                read: "bg-emerald-100 text-emerald-900",
                                failed: "bg-red-100 text-red-800",
                              }
                              return (
                                <tr key={row._id} className="hover:bg-gray-50">
                                  <td className="px-3 py-2 font-medium text-gray-900">{orderCode}</td>
                                  <td className="px-3 py-2 text-gray-700">{row.farmerName || "—"}</td>
                                  <td className="px-3 py-2 text-gray-700">{row.farmerMobile10 || "—"}</td>
                                  <td className="px-3 py-2 text-gray-600">
                                    {row.sentAt ? moment(row.sentAt).format("DD/MM/YY HH:mm") : "—"}
                                  </td>
                                  <td className="px-3 py-2 text-gray-600">
                                    {row.deliveredAt
                                      ? moment(row.deliveredAt).format("DD/MM/YY HH:mm")
                                      : "—"}
                                  </td>
                                  <td className="px-3 py-2 text-gray-600">
                                    {row.readAt ? moment(row.readAt).format("DD/MM/YY HH:mm") : "—"}
                                  </td>
                                  <td className="px-3 py-2">
                                    <span
                                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                        statusColors[row.status] || statusColors.pending
                                      }`}>
                                      {row.status || "pending"}
                                    </span>
                                  </td>
                                  <td
                                    className="px-3 py-2 text-gray-700 max-w-[12rem] truncate"
                                    title={row.farmerReplyText || ""}>
                                    {row.farmerReplyText || "—"}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {whatsappCampaignPagination.totalPages > 1 ? (
              <div className="flex items-center justify-between px-4 py-3 border-t bg-gray-50 text-xs">
                <span className="text-gray-600">
                  Page {whatsappCampaignPage} of {whatsappCampaignPagination.totalPages} (
                  {whatsappCampaignPagination.total} campaigns)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={whatsappCampaignPage <= 1 || whatsappLogLoading}
                    onClick={() => fetchWhatsappCampaigns(whatsappCampaignPage - 1)}
                    className="px-2 py-1 rounded border border-gray-300 disabled:opacity-40">
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={
                      whatsappCampaignPage >= whatsappCampaignPagination.totalPages || whatsappLogLoading
                    }
                    onClick={() => fetchWhatsappCampaigns(whatsappCampaignPage + 1)}
                    className="px-2 py-1 rounded border border-gray-300 disabled:opacity-40">
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {viewType === "table" && viewMode !== "whatsapp_log" && viewMode !== "whatsapp_order" && showAgriSalesOrders && agriDispatchStatusFilter === "PENDING_RETURNS" && (
          <div className="px-4 py-3">
            <RamAgriPendingReturnsPanel onChanged={() => getOrders()} />
          </div>
        )}

        {/* Table View */}
        {viewType === "table" && viewMode !== "whatsapp_log" && viewMode !== "whatsapp_order" && !(showAgriSalesOrders && agriDispatchStatusFilter === "PENDING_RETURNS") && (
          <div
            ref={ordersTableViewportRef}
            className="overflow-x-auto overflow-y-hidden max-w-full">
            {filteredOrders && filteredOrders.length > 0 ? (
              (() => {
                const farmerOrdersTableColCount = getFarmerOrdersTableColumnCount({
                  showAgriSalesOrders,
                  hidePaymentDetails,
                  viewMode,
                })
                const farmerTableBodyItems = filteredOrders.map((row, dataIndex) => ({
                  kind: "order",
                  row,
                  sr: dataIndex + 1,
                  dataIndex,
                }))
                return (
                  <TableVirtuoso
                    className="w-full"
                    data={farmerTableBodyItems}
                    style={{ height: ordersListHeight, width: "100%" }}
                    defaultItemHeight={56}
                    increaseViewportBy={{ top: 80, bottom: 120 }}
                    scrollerRef={bindOrdersScroller}
                    components={{
                      Table: (p) => <table {...p} className={`w-full text-sm ${p.className || ""}`} />,
                      TableHead: (p) => (
                        <thead
                          {...p}
                          className={
                            showAgriSalesOrders
                              ? "bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border-b-2 border-orange-200 sticky top-0 z-10"
                              : "bg-gradient-to-r from-gray-50 to-gray-100 border-b-2 border-gray-300 sticky top-0 z-10"
                          }
                        />
                      ),
                      TableRow: ({ item, children, ...trProps }) => {
                        if (!item) return <tr {...trProps}>{children}</tr>
                        if (item.kind === "groupHeader") {
                          return (
                            <tr {...trProps} className="bg-slate-100 border-t-2 border-slate-200">
                              {children}
                            </tr>
                          )
                        }
                        const { row } = item
                        const hasPendingPayment = row?.details?.payment?.some((p) => p.paymentStatus === "PENDING")
                        const isRaising = !showAgriSalesOrders && isRaisingSeedOrder(row)
                        let agri = ""
                        if (showAgriSalesOrders) {
                          const ds = row.details?.dispatchStatus
                          if (ds === "DISPATCHED") agri = "bg-sky-50/80 border-l-sky-500"
                          else if (ds === "DELIVERED") agri = "bg-green-50/80 border-l-green-500"
                          else if (selectedAgriSalesOrders.includes(row.details?.orderid))
                            agri = "bg-amber-50/90 border-l-amber-500"
                          else agri = "border-l-orange-200 hover:bg-orange-50/50"
                        }
                        return (
                          <tr
                            {...trProps}
                            className={`hover:bg-brand-50 transition-all duration-150 cursor-pointer border-l-4 ${
                              row?.details?.pendingRateChangeRequestId && !showAgriSalesOrders
                                ? "border-l-amber-500 bg-amber-50/40"
                                : hasPendingPayment && !showAgriSalesOrders
                                ? "payment-blink border-l-amber-400"
                                : isRaising
                                ? "border-l-emerald-500 bg-emerald-50/60"
                                : "border-l-transparent"
                            } ${row?.details?.dealerOrder && !isRaising ? "bg-sky-50" : ""} ${
                              selectedRows.has(row.details.orderid) && !showAgriSalesOrders ? "bg-brand-100 border-l-brand-500" : ""
                            } ${agri}`}
                            onClick={(e) => {
                              if (e.target.closest?.(".farmer-order-status-picker")) return
                              openOrderDetailsModal(row)
                            }}
                            title={isRaising ? "Raising · farmer seed (बियाणे शेतकरी)" : undefined}
                          >
                            {children}
                          </tr>
                        )
                      },
                    }}
                    fixedFooterContent={
                      !showAgriSalesOrders
                        ? () => (
                            <tr>
                              <td colSpan={farmerOrdersTableColCount} className="p-0 border-none bg-white">
                                <div
                                  className="flex justify-center py-3 min-h-[44px]"
                                  aria-hidden
                                >
                                  {loadingMoreOrders && <CircularProgress size={18} />}
                                </div>
                              </td>
                            </tr>
                          )
                        : undefined
                    }
                    fixedHeaderContent={() =>
                      showAgriSalesOrders ? (
                        <RamAgriTableHeader
                          hidePaymentDetails={hidePaymentDetails}
                          selectedAgriSalesOrders={selectedAgriSalesOrders}
                          orders={orders}
                          onToggleSelectAll={() => {
                            if (selectedAgriSalesOrders.length > 0) {
                              clearAgriOrderSelections()
                            } else {
                              selectAllAgriOrders()
                            }
                          }}
                        />
                      ) : (
                  <tr>
                    {viewMode !== "booking" && viewMode !== "cancelled" && (
                      <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider w-10 bg-gray-50">
                        <input
                          type="checkbox"
                          onChange={toggleSelectAll}
                          checked={selectedRows.size === orders.length && orders.length > 0}
                          className="w-3.5 h-3.5 rounded border-gray-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[70px] bg-gray-50">
                      SR No
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[120px] bg-gray-50">
                      Order #
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[160px] bg-gray-50">
                      Farmer / Customer
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[140px] bg-gray-50">
                      Plant Type
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[130px] bg-gray-50">
                      Delivery
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[90px] bg-gray-50">
                      Qty
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[70px] bg-gray-50">
                      Rate
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[110px] bg-gray-50">
                      Amount
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[110px] bg-gray-50">
                      Payment
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[110px] bg-gray-50">
                      Status
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[160px] bg-gray-50">
                      Remark
                    </th>
                    <th className="px-2 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[96px] bg-gray-50">
                      Actions
                    </th>
                  </tr>
                    )}
                    itemContent={(index, item) => {
                  if (item.kind === "groupHeader") {
                    const { meta, orderCount, totalPlants } = item
                    return (
                        <td
                          colSpan={farmerOrdersTableColCount}
                          className="px-3 py-2 text-xs text-slate-800"
                        >
                          <span className="font-bold text-slate-900">{meta.displayTitle}</span>
                          {meta.transportId != null && meta.transportId !== "" && (
                            <span className="ml-2 font-semibold text-green-700">Dispatch #{meta.transportId}</span>
                          )}
                          <span className="ml-2 text-slate-600">
                            <span className="font-semibold">Vehicle</span> {meta.vehicleName}
                            <span className="mx-1.5 text-slate-400">·</span>
                            <span className="font-semibold">Driver</span> {meta.driverName}
                            <span className="mx-1.5 text-slate-400">·</span>
                            {orderCount} order{orderCount !== 1 ? "s" : ""}
                            <span className="mx-1.5 text-slate-400">·</span>
                            {totalPlants.toLocaleString()} plants
                          </span>
                        </td>
                    )
                  }
                  const { row, sr, dataIndex } = item

                  if (showAgriSalesOrders) {
                    return (
                      <RamAgriTableRowCells
                        row={row}
                        sr={sr}
                        hidePaymentDetails={hidePaymentDetails}
                        selectedAgriSalesOrders={selectedAgriSalesOrders}
                        selectedAgriOrdersForComplete={selectedAgriOrdersForComplete}
                        linkedPlantDispatchByNurseryId={linkedPlantDispatchByNurseryId}
                        onMarkLinkedAgriLoaded={markLinkedAgriLoaded}
                        agriLoadActionBusyId={agriLoadActionBusyId}
                        canAddPayment={canAddPayment}
                        canChangeOrderStatus={canChangeOrderStatus}
                        canEditOrderCore={canEditOrderCore}
                        isRamAgriSalesUser={isRamAgriSalesUser}
                        isRamAgriMasterUser={isRamAgriMasterUser}
                        orderDateDisplayFormat={ORDER_DATE_DISPLAY}
                        onToggleDispatchSelection={toggleAgriOrderSelection}
                        onToggleCompleteSelection={toggleAgriCompleteOrderSelection}
                        onCopyLinkedOrderCode={handleCopyLinkedOrderCode}
                        onOpenDetails={openOrderDetailsModal}
                        onOpenAddPayment={openOrderForAddPayment}
                        onOpenEdit={openAgriOrderEdit}
                        onAccept={(orderRow) => handleStatusChange(orderRow, "ACCEPTED")}
                        onReject={(orderRow) => handleStatusChange(orderRow, "REJECTED")}
                      />
                    )
                  }

                  const farmerDetails = row?.details?.farmer
                  // For Ram Agri sales orders, use customerTaluka and customerVillage
                  const farmerLocation = row.isAgriSalesOrder || row.details?.isRamAgriProduct
                    ? (row.details?.customerTaluka && row.details?.customerVillage
                        ? `${row.details.customerTaluka} → ${row.details.customerVillage}`
                        : row.details?.customerTaluka || row.details?.customerVillage || null)
                    : (farmerDetails
                        ? [farmerDetails.district, farmerDetails.village].filter(Boolean).join(" → ")
                        : null)
                  const hasPendingPayment = row?.details?.payment?.some((payment) => payment.paymentStatus === "PENDING")

                  return (
                    <>
                      {/* Dispatch Selection Checkbox for Agri Sales */}
                      {showAgriSalesOrders && (
                        <td className="px-2 py-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {/* ACCEPTED orders - can be dispatched or assigned */}
                          {row.isAgriSalesOrder &&
                          (row.orderStatus === "ACCEPTED" || row.orderStatus === "ASSIGNED") ? (
                            <div className="flex items-center justify-center">
                              <input
                                type="checkbox"
                                onChange={(e) => {
                                  e.stopPropagation()
                                  toggleAgriOrderSelection(row.details.orderid)
                                }}
                                checked={selectedAgriSalesOrders.includes(row.details.orderid)}
                                className="w-4 h-4 rounded border-2 border-orange-400 text-orange-600 focus:ring-orange-500 cursor-pointer"
                                title="Select for dispatch or assign"
                              />
                            </div>
                          ) : row.orderStatus === "DISPATCHED" || row.details?.dispatchStatus === "DISPATCHED" ? (
                            /* DISPATCHED — selection for complete removed */
                            <div className="flex items-center justify-center">
                              <span className="text-sm" title="Dispatched">
                                {row.details.dispatchMode === "COURIER" ? "📦" : "🚚"}
                              </span>
                            </div>
                          ) : row.orderStatus === "COMPLETED" || row.details?.dispatchStatus === "DELIVERED" ? (
                            /* COMPLETED orders */
                            <div className="flex items-center justify-center">
                              <span className="text-lg">✅</span>
                            </div>
                          ) : row.orderStatus === "PENDING" ? (
                            /* PENDING orders - show yellow icon */
                            <div className="flex items-center justify-center">
                              <span className="text-yellow-500 text-lg" title="Pending acceptance">⏳</span>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center">
                              <span className="text-gray-300 text-lg">○</span>
                            </div>
                          )}
                        </td>
                      )}
                      {viewMode !== "booking" && viewMode !== "cancelled" && !showAgriSalesOrders && (
                        <td className="px-2 py-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            onChange={(e) => {
                              e.stopPropagation()
                              toggleRowSelection(row.details.orderid, row)
                            }}
                            checked={selectedRows.has(row.details.orderid)}
                            className="w-3.5 h-3.5 rounded border-gray-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="px-2 py-2 whitespace-nowrap">
                        <div className="text-xs font-medium text-gray-900">{sr}</div>
                      </td>
                      <td
                        className={`px-2 py-2 ${
                          showAgriSalesOrders && getLinkedNurseryOrderIdString(row)
                            ? "whitespace-normal align-top"
                            : "whitespace-nowrap"
                        }`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1">
                            <span className="text-sm font-extrabold text-gray-900 tracking-tight">
                              #{(row.isAgriSalesOrder || row.details?.isRamAgriProduct) ? formatAgriDisplayOrderKey(row) : row.order}
                            </span>
                            {isSuperAdmin && row.details?.farmer?.isPremium && (
                              <Star size={12} color="#F5B301" fill="#F5B301" />
                            )}
                            <VehicleLoadedIcon details={row.details} />
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            {!(row.isAgriSalesOrder || row.details?.isRamAgriProduct) && (
                              <DownloadPDFButton order={row} />
                            )}
                            <FarmerOrderWhatsappRowActions
                              row={row}
                              whatsappMessagingEnabled={whatsappMessagingEnabled}
                              whatsappUnlimitedResend={whatsappUnlimitedResend}
                              onOpenFarmReadyWhatsapp={(orderRow) =>
                                openFarmReadyWhatsappForRows([orderRow])
                              }
                              onOpenWatiDialog={(mode, orderRow) => {
                                setWatiFromRowSelection(false)
                                setWatiDialogMode(mode)
                                setWatiDialogOrder(orderRow)
                                setWatiDialogOpen(true)
                              }}
                            />
                          </span>
                        </div>
                        {(() => {
                          const isAgri = row.isAgriSalesOrder || row.details?.isRamAgriProduct
                          const dc = isAgri
                            ? ""
                            : String(
                                row?.details?.officialDeliveryChallanNumber ||
                                  row?.officialDeliveryChallanNumber ||
                                  row?.deliveryChallanInvoiceNumber ||
                                  row?.details?.deliveryChallanInvoiceNumber ||
                                  ""
                              ).trim()
                          const splitCount = Array.isArray(row.details?.splitOrderIds)
                            ? row.details.splitOrderIds.length
                            : 0
                          const parentOrder = row.details?.splitHistory?.[0]?.relatedOrderNumber
                          const badges = [
                            !showAgriSalesOrders && isRaisingSeedOrder(row) && (
                              <span key="raising" className={`${ORDER_CELL_PILL} bg-emerald-500 text-white`} title="Raising · farmer seed">
                                Raising
                              </span>
                            ),
                            !showAgriSalesOrders && (() => {
                              const sow = resolveOrderSowStatus(row.details)
                              return (
                              <span
                                key="sow"
                                className={`${ORDER_CELL_PILL} ${sow.className}`}
                                title={sow.title}>
                                {sow.label}
                              </span>
                              )
                            })(),
                            isAgri && row.details?.linkedNurseryOrderCode && (
                              <button
                                key="linked"
                                type="button"
                                onClick={(e) => handleCopyLinkedOrderCode(row.details.linkedNurseryOrderCode, e)}
                                className={`${ORDER_CELL_PILL} bg-indigo-50 text-indigo-700 border border-indigo-200`}
                                title="Copy linked regular order ID">
                                <FaCopy className="mr-1" />
                                Linked #{row.details.linkedNurseryOrderCode}
                              </button>
                            ),
                            !isAgri && row.details?.isSplit && (
                              <span
                                key="split"
                                className={`${ORDER_CELL_PILL} bg-orange-50 text-orange-700 border border-orange-200`}
                                title={splitOrderLineageTooltip(row) || `Split order — parent #${parentOrder ?? "—"}`}>
                                Split{parentOrder ? ` ← #${parentOrder}` : ""}
                              </span>
                            ),
                            !isAgri && !row.details?.isSplit && splitCount > 0 && (
                              <span
                                key="splitInto"
                                className={`${ORDER_CELL_PILL} bg-blue-50 text-blue-700 border border-blue-200`}
                                title={`Split into ${splitCount} order(s)`}>
                                ✂ {splitCount} split
                              </span>
                            ),
                            dc && (
                              <span
                                key="dc"
                                className={`${ORDER_CELL_PILL} bg-slate-800 text-white font-mono tracking-tight`}
                                title="Delivery challan number">
                                DC {dc}
                              </span>
                            )
                          ].filter(Boolean)
                          return badges.length > 0 ? (
                            <div className="mt-1 flex items-center gap-1 flex-wrap">{badges}</div>
                          ) : null
                        })()}
                        {(row.isAgriSalesOrder || row.details?.isRamAgriProduct) &&
                          getLinkedNurseryOrderIdString(row) && (
                          <RamAgriLinkedPlantDeliveryNote
                            row={row}
                            linkedPlantDispatchByNurseryId={linkedPlantDispatchByNurseryId}
                          />
                        )}
                        <div className="mt-1 flex items-center gap-1 flex-wrap text-[10px] text-gray-500">
                          <span>
                            Booked <span className="font-semibold text-gray-700">{row.orderDate}</span>
                          </span>
                          {row.details?.orderFor?.name ? (
                            <span
                              className={`${ORDER_CELL_PILL} bg-violet-50 text-violet-800 border border-violet-200`}
                              title={`Book-for order · Booking farmer: ${row.details.farmer?.name || "—"}`}>
                              Book for
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <div className="text-xs text-gray-900 leading-tight">
                          {row.details?.orderFor ? (
                            <div className="space-y-0.5">
                              <div className="text-[12px] font-semibold text-gray-900">
                                {row.details.orderFor.name}
                              </div>
                              <div className="text-[11px] font-medium inline-flex flex-wrap items-baseline gap-x-0.5 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 max-w-full">
                                <span className="text-sky-600 font-semibold shrink-0">Booking:</span>
                                <span className="text-sky-900">{row.details.farmer?.name || "Unknown"}</span>
                                {isSuperAdmin && row.details.farmer?.isPremium && (
                                  <Star size={11} color="#F5B301" fill="#F5B301" className="self-center" />
                                )}
                              </div>
                              {formatBookForLocation(row.details.orderFor) ? (
                                <div className="text-[10px] text-gray-600 leading-tight">
                                  {formatBookForLocation(row.details.orderFor)}
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-[12px] font-semibold text-gray-900 inline-flex items-center gap-1">
                              {row.farmerName}
                              {isSuperAdmin && row.details?.farmer?.isPremium && (
                                <Star size={12} color="#F5B301" fill="#F5B301" />
                              )}
                            </span>
                          )}
                        </div>
                        {row.details?.salesPerson && (
                          <div className="text-[10px] text-brand-600 mt-0.5">
                            By: {row.details.salesPerson.name}
                            {row.details.salesPerson.jobTitle === "DEALER" && " (D)"}
                          </div>
                        )}
                        {farmerLocation && (
                          <div className="text-[11px] font-semibold text-gray-800 mt-0.5 truncate max-w-[170px]">
                            {farmerLocation}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="inline-flex items-center rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[12px] font-bold text-teal-900 leading-tight">
                          {row.plantType}
                        </div>
                        {(() => {
                          const plantLines = getPlantLineItemsFromOrder(row)
                          if (plantLines.length > 1) {
                            return (
                              <div className="text-[10px] text-gray-700 mt-1 space-y-0.5 max-w-[240px]">
                                {plantLines.slice(0, 4).map((ln) => (
                                  <div key={ln.key} className="truncate leading-tight">
                                    · {ln.label} × {ln.qty.toLocaleString()}
                                    {ln.rate > 0 ? ` @ ₹${ln.rate}` : ""}
                                  </div>
                                ))}
                                {plantLines.length > 4 && (
                                  <div className="text-gray-400">+{plantLines.length - 4} more</div>
                                )}
                              </div>
                            )
                          }
                          if (Array.isArray(row.details?.lineItems) && row.details.lineItems.length > 1) {
                            return (
                              <div className="text-[10px] text-gray-600 mt-1 space-y-0.5 max-w-[220px]">
                                {row.details.lineItems.slice(0, 4).map((ln, i) => (
                                  <div key={ln._id || i} className="truncate leading-tight">
                                    · {ln.productName || "—"} × {ln.quantity}
                                  </div>
                                ))}
                                {row.details.lineItems.length > 4 && (
                                  <div className="text-gray-400">+{row.details.lineItems.length - 4} more</div>
                                )}
                              </div>
                            )
                          }
                          return null
                        })()}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        <div className="flex items-start gap-0.5">
                          <DeliveryDateBadge order={row} format={ORDER_DATE_DISPLAY} />
                          <DeliveryDateChangesInfo order={row} dateFormat={ORDER_DATE_DISPLAY} datetimeFormat={ORDER_DATETIME_DISPLAY} />
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        {/* Show final quantity for completed Agri Sales orders */}
                        {row.isAgriSalesOrder && row.orderStatus === "COMPLETED" && row.details?.deliveredQuantity > 0 ? (
                          <>
                            <div className="text-xs font-bold text-green-700">
                              Final: {row.details.deliveredQuantity?.toLocaleString()}
                            </div>
                            {row.details.returnQuantity > 0 && (
                              <div className="text-[10px] text-red-600 mt-0.5">
                                Returned: {row.details.returnQuantity?.toLocaleString()}
                              </div>
                            )}
                            <div className="text-[10px] text-gray-500 mt-0.5">
                              Original: {row.quantity?.toLocaleString()}
                            </div>
                          </>
                        ) : (
                          <>
                            {row["remaining Plants"] < (row.totalPlants ?? row.quantity) ? (
                              <>
                                <div className="text-xs font-bold text-orange-600">
                                  Rem: {row["remaining Plants"]?.toLocaleString()}
                                </div>
                                <div className="text-[10px] text-gray-500 mt-0.5">
                                  Total: {(row.totalPlants ?? row.quantity)?.toLocaleString()}
                                </div>
                              </>
                            ) : (
                              <div className="text-xs font-bold text-gray-900">
                                {(row.totalPlants ?? row.quantity)?.toLocaleString()}
                              </div>
                            )}
                            {row.additionalPlants > 0 && (
                              <div className="text-[10px] text-brand-600 mt-0.5">
                                B:{row.basePlants?.toLocaleString()} +{row.additionalPlants?.toLocaleString()}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        <div className="text-xs font-bold text-gray-900">₹{Number(row.rate).toFixed(2)}</div>
                        {row.details?.pendingRateChangeRequestId && (
                          <div className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-amber-100 border border-amber-400 px-1.5 py-0.5">
                            <span className="text-[9px]">⏳</span>
                            <span className="text-[9px] font-bold text-amber-800">Rate Pending</span>
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="text-xs font-bold text-gray-900">{row.total}</div>
                        <div className="text-[10px] text-green-600 mt-0.5 font-medium">{row["Paid Amt"]}</div>
                        <div className="text-[10px] text-amber-600 mt-0.5 font-medium">{row["remaining Amt"]}</div>
                      </td>
                      {!(showAgriSalesOrders && hidePaymentDetails) && (
                        <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-col gap-0.5">
                            <div className="text-xs font-semibold text-green-600">{row["Paid Amt"]}</div>
                            <div className="text-[10px] text-amber-600 font-medium">{row["remaining Amt"]}</div>
                            {hasPendingPayment && (
                              <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full inline-block w-fit font-medium">
                                Pending
                              </span>
                            )}
                            {canAddPayment && (
                              <button
                                type="button"
                                title="Add payment (opens Payments tab)"
                                onClick={(e) => openOrderForAddPayment(row, e)}
                                className="mt-0.5 inline-flex items-center gap-0.5 rounded-md border border-green-200 bg-green-50 px-1.5 py-0.5 text-[10px] font-semibold text-green-800 hover:bg-green-100">
                                <FaCreditCard className="h-2.5 w-2.5 shrink-0" aria-hidden />
                                + Pay
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                      {/* Dispatch Info Cell for Agri Sales */}
                      {showAgriSalesOrders && (
                        <td className="px-2 py-1">
                          {row.details?.dispatchStatus && row.details?.dispatchStatus !== "NOT_DISPATCHED" ? (
                            <div className="flex flex-col gap-0.5">
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium inline-block w-fit ${
                                row.details.dispatchStatus === "DISPATCHED" 
                                  ? row.details.dispatchMode === "COURIER" ? "bg-purple-100 text-purple-700" : "bg-brand-100 text-brand-700"
                                  : row.details.dispatchStatus === "DELIVERED" ? "bg-green-100 text-green-700" 
                                  : "bg-gray-100 text-gray-700"
                              }`}>
                                {row.details.dispatchMode === "COURIER" ? "📦 " : "🚚 "}
                                {row.details.dispatchStatus}
                              </span>
                              {(row.details?.vehicleNumber || row.details?.courierName) && (
                                <div className="text-[9px] text-gray-600 truncate">
                                  {row.details.dispatchMode === "COURIER" 
                                    ? row.details.courierName || row.details.courierTrackingId || ""
                                    : row.details.vehicleNumber || ""
                                  }
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 font-medium">
                              ⏳ Pending
                            </span>
                          )}
                        </td>
                      )}
                      <td
                        className="px-2 py-2"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}>
                        {/* Ram Agri: status badge; Assign/Dispatch/Cancel via selection bar; PENDING: Accept/Reject */}
                        {showAgriSalesOrders ? (
                            <div className="flex flex-col gap-1">
                              <span
                                className={`status-badge-enhanced status-${toStatusBadgeCssClass(row.orderStatus)} inline-flex items-center gap-1 text-[10px] px-2 py-0.5`}>
                                {row.orderStatus === "FARM_READY" && "🌱"}
                                {row.orderStatus === "READY_FOR_DISPATCH" && "📋"}
                                {formatOrderStatusLabel(row.orderStatus)}
                              </span>
                              {row.orderStatus === "READY_FOR_DISPATCH" && (() => {
                                const badge = getReadyDispatchMarathiBadge(row)
                                if (!badge) return null
                                return (
                                  <span
                                    title={badge.label}
                                    className={`text-[9px] px-1.5 py-0.5 rounded font-semibold max-w-[11rem] leading-tight ${badge.className}`}>
                                    {badge.label}
                                  </span>
                                )
                              })()}
                              {canChangeOrderStatus && row.orderStatus === "PENDING" && (
                                <div className="flex flex-wrap gap-1 mt-0.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleStatusChange(row, "ACCEPTED")
                                    }}
                                    className="text-[10px] px-2 py-0.5 rounded bg-green-100 text-green-800 font-medium hover:bg-green-200">
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleStatusChange(row, "REJECTED")
                                    }}
                                    className="text-[10px] px-2 py-0.5 rounded bg-gray-100 text-gray-800 font-medium hover:bg-gray-200">
                                    Reject
                                  </button>
                                </div>
                              )}
                              {(row.orderStatus === "DISPATCHED" ||
                                row.orderStatus === "COMPLETED" ||
                                row.details?.dispatchStatus === "DISPATCHED" ||
                                row.details?.dispatchStatus === "DELIVERED") && (
                                <button
                                  type="button"
                                  title={
                                    getAgriDeliveryChallanUrl(row)
                                      ? "Open delivery challan PDF"
                                      : "Generate / open delivery challan"
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    openOrGenerateAgriDeliveryChallan(row.details?.orderid || row._id, {
                                      existingUrl: getAgriDeliveryChallanUrl(row),
                                      force: true,
                                    })
                                  }}
                                  className="text-[10px] px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-medium hover:bg-indigo-200 w-fit">
                                  {getAgriDeliveryChallanUrl(row) ? "Open DC" : "Get DC"}
                                </button>
                              )}
                            </div>
                        ) : (row.orderStatus !== "COMPLETED" && canChangeOrderStatus) ? (
                          (() => {
                            const meta = getOrderStatusTriggerMeta(row, farmerOrderStatusEditOptions)
                            return (
                              <OrderStatusTrigger
                                row={row}
                                value={meta.value}
                                displayLabel={meta.displayLabel}
                                badgeClass={meta.badgeClass}
                                disabled={patchLoading}
                                isOpen={statusPicker?.orderId === String(row.details?.orderid)}
                                onOpen={openStatusPicker}
                              />
                            )
                          })()
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            <span
                              className={`status-badge-enhanced status-${toStatusBadgeCssClass(row.orderStatus)} inline-flex items-center gap-1 text-[10px] px-2 py-0.5`}>
                              {row.orderStatus === "FARM_READY" && "🌱"}
                              {row.orderStatus === "READY_FOR_DISPATCH" && "📋"}
                              {formatOrderStatusLabel(row.orderStatus)}
                            </span>
                            {row.orderStatus === "READY_FOR_DISPATCH" && (() => {
                              const badge = getReadyDispatchMarathiBadge(row)
                              if (!badge) return null
                              return (
                                <span
                                  title={badge.label}
                                  className={`text-[9px] px-1.5 py-0.5 rounded font-semibold max-w-[11rem] leading-tight ${badge.className}`}>
                                  {badge.label}
                                </span>
                              )
                            })()}
                            {(row.isFieldReassignment || row.details?.isFieldReassignment) && (
                              <span
                                title="Created on field from a refused delivery (no slot impact)"
                                className="text-[9px] px-1.5 py-0.5 rounded font-semibold bg-amber-100 text-amber-800 border border-amber-300 max-w-[11rem] leading-tight">
                                Field order
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2 align-top" onClick={(e) => e.stopPropagation()}>
                        {(() => {
                          const remarks = (row.details?.orderRemarks || []).filter(
                            (r) => typeof r === "string" && r.trim()
                          )
                          const latest = remarks[remarks.length - 1]
                          return (
                            <div className="flex flex-col items-start gap-0.5 max-w-[200px]">
                              {latest ? (
                                <button
                                  type="button"
                                  title={remarks.map((r, i) => `${i + 1}. ${r}`).join("\n")}
                                  onClick={() => setQuickRemarkRow(row)}
                                  className="text-left text-[11px] leading-snug text-gray-800 line-clamp-2 hover:text-brand-700">
                                  {latest}
                                </button>
                              ) : (
                                !(row.details?.voiceNotes || []).length && (
                                  <span className="text-[11px] text-gray-400">—</span>
                                )
                              )}
                              <VoiceNoteChip notes={row.details?.voiceNotes} />
                              <span className="inline-flex items-center gap-1">
                                {remarks.length > 1 && (
                                  <span className="text-[10px] font-semibold text-gray-500">
                                    {remarks.length} remarks
                                  </span>
                                )}
                                {!isAccountantAssistant && (
                                <button
                                  type="button"
                                  onClick={() => setQuickRemarkRow(row)}
                                  className="text-[10px] font-semibold text-brand-600 hover:text-brand-800 hover:underline">
                                  + Add
                                </button>
                                )}
                              </span>
                            </div>
                          )
                        })()}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-col gap-0.5 items-start">
                        {viewMode === "unsown" && isNotSownOrder(row) && isSowingCoverCandidate(row) && !isAccountantAssistant && (
                          <UnsownSowButton
                            disabled={patchLoading}
                            onClick={() => openUnsownSow(row)}
                          />
                        )}
                        {canAddPayment && !(showAgriSalesOrders && hidePaymentDetails) && (
                          <button
                            type="button"
                            title="Add payment"
                            onClick={(e) => openOrderForAddPayment(row, e)}
                            className="inline-flex items-center gap-0.5 rounded-md border border-green-200 bg-green-50 px-1.5 py-0.5 text-[10px] font-semibold text-green-800 hover:bg-green-100">
                            <FaCreditCard className="h-2.5 w-2.5 shrink-0" aria-hidden />
                            Pay
                          </button>
                        )}
                        {viewMode !== "dispatch_process" && canShowSplitOrderAction(row) && !isAccountantAssistant && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setSplitOrderDialog({
                                open: true,
                                order: buildSplitOrderDialogPayload(row),
                              })
                            }}
                            className="text-teal-600 hover:text-teal-800 p-1 rounded hover:bg-teal-50 text-[11px] font-semibold"
                            title="Split order">
                            ✂ Split
                          </button>
                        )}
                        </div>
                        {(row.orderStatus === "DISPATCHED" || row.orderStatus === "DISPATCH_PROCESS") && 
                         row.details?.dispatchHistory && 
                         row.details.dispatchHistory.length > 0 && (() => {
                          const latestDispatch = row.details.dispatchHistory[row.details.dispatchHistory.length - 1];
                          const driverName = latestDispatch?.dispatch?.driverName || latestDispatch?.driverName || 'N/A';
                          const vehicleName = latestDispatch?.dispatch?.vehicleName || latestDispatch?.vehicleName || 'N/A';
                          
                          if (driverName === 'N/A' && vehicleName === 'N/A') return null;
                          
                          return (
                            <div className="text-xs text-brand-600">
                              <div>🚚 {driverName}</div>
                              <div>🚗 {vehicleName}</div>
                            </div>
                          );
                        })()}
                      </td>
                    </>
                  )
                }}
                  />
                )
              })()
            ) : (
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <div className="text-gray-400 text-6xl mb-4">📋</div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">No Orders Found</h3>
                <p className="text-gray-500">
                  {loading ? "Loading orders..." : "No orders match your current filters."}
                </p>
              </div>
            </div>
          )}
        </div>
        )}

        {/* Table footer: loaded page size + full matching counts (API), plants sum when plantTotals returned */}
        {viewType === "table" && filteredOrders && filteredOrders.length > 0 && (
          <div className="bg-gray-50 border-t border-gray-200 px-4 py-2">
            <div className="flex items-center justify-between text-xs flex-wrap gap-2">
              <div className="text-gray-600">
                Showing <span className="font-semibold">{filteredOrders.length}</span> order
                {filteredOrders.length !== 1 ? "s" : ""} on this page
                {!showAgriSalesOrders && (
                  <>
                    {" · "}
                    <span className="font-semibold">
                      {viewMode === "dispatch_process" || ordersListEnvelope.total == null
                        ? orderViewTabTotals[viewMode] ?? "—"
                        : ordersListEnvelope.total}
                    </span>{" "}
                    matching filters
                  </>
                )}
              </div>
              {!showAgriSalesOrders && typeof ordersListEnvelope.totalPlantsSum === "number" && (
                <div className="text-gray-600">
                  Plants (all matching):{" "}
                  <span className="font-semibold text-brand-700">
                    {ordersListEnvelope.totalPlantsSum.toLocaleString()}
                  </span>
                </div>
              )}
            </div>
            {!showAgriSalesOrders && (
              <div className="text-[11px] text-gray-600 mt-1.5 pt-1.5 border-t border-gray-200/80">
                On this page — Returned plants:{" "}
                <span className="font-semibold text-amber-800 tabular-nums">
                  {filteredOrders
                    .reduce((sum, o) => sum + (Number(o["returned Plants"]) || 0), 0)
                    .toLocaleString()}
                </span>
                <span className="mx-2 text-gray-400">·</span>
                Damaged plants:{" "}
                <span className="font-semibold text-red-800 tabular-nums">
                  {filteredOrders
                    .reduce((sum, o) => sum + (Number(o?.details?.damagedPlants) || 0), 0)
                    .toLocaleString()}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Grid View */}
        {viewType === "grid" && (() => {
          const gridOrdersList =
            filteredOrders && filteredOrders.length > 0 ? filteredOrders : []
          const gridRowChunks = []
          const cols = farmerOrdersGridColumnCount
          for (let i = 0; i < gridOrdersList.length; i += cols) {
            gridRowChunks.push(gridOrdersList.slice(i, i + cols))
          }
          const gridRowClass =
            cols === 1
              ? "grid-cols-1"
              : cols === 2
                ? "grid-cols-2"
                : cols === 3
                  ? "grid-cols-3"
                  : "grid-cols-4"

          return (
          <div
            ref={ordersTableViewportRef}
            className="p-4 max-w-full">
            {gridOrdersList.length > 0 ? (
              <Virtuoso
                className="w-full"
                data={gridRowChunks}
                style={{ height: ordersListHeight, width: "100%" }}
                defaultItemHeight={400}
                increaseViewportBy={{ top: 60, bottom: 100 }}
                scrollerRef={bindOrdersScroller}
                components={
                  !showAgriSalesOrders
                    ? {
                        Footer: () => (
                          <div className="flex justify-center py-3 min-h-[44px]" aria-hidden>
                            {loadingMoreOrders && <CircularProgress size={18} />}
                          </div>
                        ),
                      }
                    : {}
                }
                itemContent={(rowIndex, chunk) => (
                  <div className={"grid gap-3 pb-3 " + gridRowClass}>
                    {chunk.map((row, slot) => {
                      const globalIndex = rowIndex * farmerOrdersGridColumnCount + slot

                      const farmerDetails = row?.details?.farmer
                      // For Ram Agri sales orders, use customerTaluka and customerVillage
                      const farmerLocation = row.isAgriSalesOrder || row.details?.isRamAgriProduct
                        ? (row.details?.customerTaluka && row.details?.customerVillage
                            ? `${row.details.customerTaluka} → ${row.details.customerVillage}`
                            : row.details?.customerTaluka || row.details?.customerVillage || null)
                        : (farmerDetails
                            ? [farmerDetails.district, farmerDetails.village].filter(Boolean).join(" → ")
                            : null)

                      return (
                        <div
                          key={showAgriSalesOrders && row.details?.orderid ? row.details.orderid : globalIndex}
                          className={`bg-white rounded-lg shadow-sm border hover:shadow-md transition-all duration-200 cursor-pointer ${
                            row?.details?.payment?.some((payment) => payment.paymentStatus === "PENDING")
                              ? "payment-blink"
                              : ""
                          } ${row?.details?.dealerOrder ? "border-sky-200 bg-sky-50" : ""}`}
                          onClick={(e) => {
                            if (e.target.closest?.(".farmer-order-status-picker")) return
                            openOrderDetailsModal(row)
                          }}
                          >
                          {/* Card Header */}
                          <div className="p-3 border-b border-gray-100">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="font-semibold text-gray-900 text-sm">Order #{(row.isAgriSalesOrder || row.details?.isRamAgriProduct) ? formatAgriDisplayOrderKey(row) : row.order}</h3>
                                  {isSuperAdmin && row.details?.farmer?.isPremium && (
                                    <Star size={12} color="#F5B301" fill="#F5B301" />
                                  )}
                                  <VehicleLoadedIcon details={row.details} />
                                  {(row.isAgriSalesOrder || row.details?.isRamAgriProduct) && row.details?.linkedNurseryOrderCode && (
                                    <button
                                      type="button"
                                      onClick={(e) => handleCopyLinkedOrderCode(row.details.linkedNurseryOrderCode, e)}
                                      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700 border border-indigo-300"
                                      title="Copy linked regular order ID"
                                    >
                                      <FaCopy className="mr-1" />
                                      Linked #{row.details.linkedNurseryOrderCode}
                                    </button>
                                  )}
                                  {(row.isAgriSalesOrder || row.details?.isRamAgriProduct) &&
                                    getLinkedNurseryOrderIdString(row) && (
                                    <div className="w-full basis-full min-w-0">
                                      <RamAgriLinkedPlantDeliveryNote
                                        row={row}
                                        linkedPlantDispatchByNurseryId={linkedPlantDispatchByNurseryId}
                                      />
                                    </div>
                                  )}
                                  {!showAgriSalesOrders && (() => {
                                    const sow = resolveOrderSowStatus(row.details)
                                    return (
                                    <span
                                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wide ${sow.className}`}
                                      title={sow.title}
                                    >
                                      {sow.label}
                                    </span>
                                    )
                                  })()}
                                  {viewMode === "unsown" && isNotSownOrder(row) && isSowingCoverCandidate(row) && !isAccountantAssistant && (
                                    <UnsownSowButton
                                      disabled={patchLoading}
                                      onClick={() => openUnsownSow(row)}
                                    />
                                  )}
                                  {!(row.isAgriSalesOrder || row.details?.isRamAgriProduct) && row.details?.isSplit && (
                                    <span
                                      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-700 border border-orange-300"
                                      title={splitOrderLineageTooltip(row) || `Split order — parent #${row.details?.splitHistory?.[0]?.relatedOrderNumber ?? "—"}`}
                                    >
                                      S{row.order}
                                    </span>
                                  )}
                                  {!(row.isAgriSalesOrder || row.details?.isRamAgriProduct) && row.details?.isSplit && row.details?.splitHistory?.[0]?.relatedOrderNumber && (
                                    <span className="text-[10px] text-gray-500">← #{row.details.splitHistory[0].relatedOrderNumber}</span>
                                  )}
                                  {!(row.isAgriSalesOrder || row.details?.isRamAgriProduct) && !row.details?.isSplit && Array.isArray(row.details?.splitOrderIds) && row.details.splitOrderIds.length > 0 && (
                                    <span
                                      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-300"
                                      title={`Split into ${row.details.splitOrderIds.length} order(s)`}
                                    >
                                      ✂ {row.details.splitOrderIds.length} split
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 mt-1 flex-wrap">
                                  {row.details?.orderFor ? (
                                    <>
                                      <span className={`text-xs font-semibold order-for-highlight`}>
                                        {row.details.orderFor.name}
                                      </span>
                                      <span className="inline-flex items-center gap-0.5 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-900">
                                        <span className="text-sky-600 font-semibold">Booking:</span>
                                        <span>{row.details.farmer?.name || "Unknown"}</span>
                                        {isSuperAdmin && row.details.farmer?.isPremium && (
                                          <Star size={11} color="#F5B301" fill="#F5B301" />
                                        )}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span className={`text-xs font-medium farmer-name-highlight`}>
                                        {row.farmerName}
                                      </span>
                                      {isSuperAdmin && row.details?.farmer?.isPremium && (
                                        <Star size={12} color="#F5B301" fill="#F5B301" />
                                      )}
                                    </>
                                  )}
                                </div>
                                {row.details?.salesPerson && (
                                  <p className="text-xs text-brand-600 mt-1 font-medium">
                                    Booked by: {row.details.salesPerson.name}
                                    {row.details.salesPerson.jobTitle === "DEALER" && " (Dealer)"}
                                  </p>
                                )}
                                {farmerLocation && (
                                  <p className="text-xs text-gray-500 mt-1 font-medium truncate">{farmerLocation}</p>
                                )}
                              </div>
                              <div className="flex items-center space-x-2">
                                {viewMode !== "booking" && viewMode !== "cancelled" && (
                                  <input
                                    type="checkbox"
                                    onChange={(e) => {
                                      e.stopPropagation()
                                      toggleRowSelection(row.details.orderid, row)
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                    checked={selectedRows.has(row.details.orderid)}
                                    className="w-4 h-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                                  />
                                )}
                                {!(row.isAgriSalesOrder || row.details?.isRamAgriProduct) && (
                                  <DownloadPDFButton order={row} />
                                )}
                                <FarmerOrderWhatsappRowActions
                                  row={row}
                                  whatsappMessagingEnabled={whatsappMessagingEnabled}
                                  whatsappUnlimitedResend={whatsappUnlimitedResend}
                                  onOpenFarmReadyWhatsapp={(orderRow) =>
                                    openFarmReadyWhatsappForRows([orderRow])
                                  }
                                  onOpenWatiDialog={(mode, orderRow) => {
                                    setWatiFromRowSelection(false)
                                    setWatiDialogMode(mode)
                                    setWatiDialogOrder(orderRow)
                                    setWatiDialogOpen(true)
                                  }}
                                />
                              </div>
                            </div>
                      
                            {/* Status Badge */}
                            <div className="flex items-center justify-between mt-2">
                              {showAgriSalesOrders ? (
                                <div className="flex flex-col gap-1 w-full">
                                  <span
                                    className={`status-badge-enhanced status-${toStatusBadgeCssClass(row.orderStatus)} flex items-center gap-1`}>
                                    {row.orderStatus === "FARM_READY" && "🌱"}
                                    {row.orderStatus === "READY_FOR_DISPATCH" && "📋"}
                                    {formatOrderStatusLabel(row.orderStatus)}
                                  </span>
                                  {row.orderStatus === "READY_FOR_DISPATCH" && (() => {
                                    const badge = getReadyDispatchMarathiBadge(row)
                                    if (!badge) return null
                                    return (
                                      <span
                                        title={badge.label}
                                        className={`text-[9px] px-1.5 py-0.5 rounded font-semibold max-w-[11rem] leading-tight ${badge.className}`}>
                                        {badge.label}
                                      </span>
                                    )
                                  })()}
                                  {canChangeOrderStatus && row.orderStatus === "PENDING" && (
                                    <div className="flex flex-wrap gap-1 mt-1 w-full" onClick={(e) => e.stopPropagation()}>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          handleStatusChange(row, "ACCEPTED")
                                        }}
                                        className="text-[10px] px-2 py-1 rounded bg-green-100 text-green-800 font-medium hover:bg-green-200">
                                        Accept
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          handleStatusChange(row, "REJECTED")
                                        }}
                                        className="text-[10px] px-2 py-1 rounded bg-gray-100 text-gray-800 font-medium hover:bg-gray-200">
                                        Reject
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : (row.orderStatus !== "COMPLETED" && canChangeOrderStatus) ? (
                                (() => {
                                  const meta = getOrderStatusTriggerMeta(row, farmerOrderStatusEditOptions)
                                  return (
                                    <OrderStatusTrigger
                                      row={row}
                                      value={meta.value}
                                      displayLabel={meta.displayLabel}
                                      badgeClass={meta.badgeClass}
                                      disabled={patchLoading}
                                      isOpen={statusPicker?.orderId === String(row.details?.orderid)}
                                      onOpen={openStatusPicker}
                                    />
                                  )
                                })()
                              ) : (
                                <div className="flex flex-col gap-1">
                                  <span
                                    className={`status-badge-enhanced status-${toStatusBadgeCssClass(row.orderStatus)} flex items-center gap-1`}>
                                    {row.orderStatus === "FARM_READY" && "🌱"}
                                    {row.orderStatus === "READY_FOR_DISPATCH" && "📋"}
                                    {formatOrderStatusLabel(row.orderStatus)}
                                  </span>
                                  {row.orderStatus === "READY_FOR_DISPATCH" && (() => {
                                    const badge = getReadyDispatchMarathiBadge(row)
                                    if (!badge) return null
                                    return (
                                      <span
                                        title={badge.label}
                                        className={`text-[9px] px-1.5 py-0.5 rounded font-semibold max-w-[11rem] leading-tight ${badge.className}`}>
                                        {badge.label}
                                      </span>
                                    )
                                  })()}
                                </div>
                              )}
                            </div>
                          </div>
                      
                          {/* Card Body */}
                          <div className="p-3 space-y-2">
                            {/* Plant Info */}
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs text-gray-500 shrink-0">Plant Type</span>
                              <div className="text-right min-w-0">
                                <span className="text-xs font-medium text-gray-900 block truncate">
                                  {row.plantType}
                                </span>
                                {getPlantLineItemsFromOrder(row).length > 1 && (
                                  <div className="text-[10px] text-gray-600 mt-0.5 space-y-0.5">
                                    {getPlantLineItemsFromOrder(row).map((ln) => (
                                      <div key={ln.key} className="truncate">
                                        {ln.label} × {ln.qty.toLocaleString()}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                      
                            {/* Quantity & Rate */}
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <span className="text-xs text-gray-500">Total Plants</span>
                                {/* Show final quantity for completed Agri Sales orders */}
                                {row.isAgriSalesOrder && row.orderStatus === "COMPLETED" && row.details?.deliveredQuantity > 0 ? (
                                  <>
                                    <div className="text-sm font-medium text-green-700">
                                      Final: {row.details.deliveredQuantity?.toLocaleString()}
                                    </div>
                                    {row.details.returnQuantity > 0 && (
                                      <div className="text-xs text-red-600 mt-0.5">
                                        Returned: {row.details.returnQuantity?.toLocaleString()}
                                      </div>
                                    )}
                                    <div className="text-xs text-gray-500 mt-0.5">
                                      Original: {row.quantity?.toLocaleString()}
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    {row["remaining Plants"] < (row.totalPlants ?? row.quantity) ? (
                                      <>
                                        <div className="text-sm font-medium text-orange-600">
                                          Remaining: {row["remaining Plants"]?.toLocaleString()}
                                        </div>
                                        <div className="text-xs text-gray-500 mt-0.5">
                                          Total: {(row.totalPlants ?? row.quantity)?.toLocaleString()}
                                        </div>
                                      </>
                                    ) : (
                                      <div className="text-sm font-medium text-gray-900">
                                        {(row.totalPlants ?? row.quantity)?.toLocaleString()}
                                      </div>
                                    )}
                                    {row.additionalPlants > 0 && (
                                      <div className="text-xs text-brand-600 mt-0.5">
                                        Base: {row.basePlants?.toLocaleString()} &middot; Extra: +
                                        {row.additionalPlants?.toLocaleString()}
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                              <div>
                                <span className="text-xs text-gray-500">Rate</span>
                                <div className="text-sm font-medium text-gray-900">₹{row.rate}</div>
                              </div>
                            </div>
                      
                            {/* Financial Info */}
                            <div className="bg-gray-50 rounded-md p-2 space-y-1">
                              <div className="flex justify-between">
                                <span className="text-xs text-gray-500">Total</span>
                                <span className="text-xs font-semibold text-gray-900">{row.total}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-xs text-gray-500">Paid</span>
                                <span className="text-xs text-green-600">{row["Paid Amt"]}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-xs text-gray-500">Remaining</span>
                                <span className="text-xs text-amber-600">{row["remaining Amt"]}</span>
                              </div>
                              {canAddPayment && !(showAgriSalesOrders && hidePaymentDetails) && (
                                <button
                                  type="button"
                                  title="Add payment"
                                  onClick={(e) => openOrderForAddPayment(row, e)}
                                  className="mt-1 w-full inline-flex items-center justify-center gap-1 rounded-md border border-green-200 bg-green-50 px-2 py-1 text-[11px] font-semibold text-green-800 hover:bg-green-100">
                                  <FaCreditCard className="h-3 w-3 shrink-0" aria-hidden />
                                  Add payment
                                </button>
                              )}
                            </div>
                      
                            {/* Delivery Info */}
                            <div className="space-y-1">
                              {showAgriSalesOrders && (
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-gray-500">Order date</span>
                                  <span className="text-xs font-semibold text-sky-800 tabular-nums">
                                    {row.orderDate || "—"}
                                  </span>
                                </div>
                              )}
                              <div className="flex items-center justify-between">
                                <span className="text-xs text-gray-500">Delivery Period</span>
                                <span className="text-xs font-medium text-brand-600">{row.Delivery}</span>
                              </div>
                              {row.deliveryDate && row.deliveryDate !== "-" && (
                                <div className="bg-brand-50 rounded-md p-1.5 border border-brand-200">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs text-brand-700 font-medium flex items-center">
                                      📅 Delivery Date
                                    </span>
                                    <div className="flex items-start gap-0.5">
                                      <DeliveryDateBadge order={row} format={ORDER_DATE_DISPLAY} />
                                      <DeliveryDateChangesInfo order={row} dateFormat={ORDER_DATE_DISPLAY} datetimeFormat={ORDER_DATETIME_DISPLAY} />
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                      
                            {/* Farm Ready Date Display */}
                            {row["Farm Ready"] !== "-" && (
                              <div className="flex items-center justify-between bg-green-50 rounded-md p-1.5 border border-green-200">
                                <span className="text-xs text-green-700 font-medium flex items-center">
                                  🌱 Farm Ready Date
                                </span>
                                <span className="text-xs font-semibold text-green-800">
                                  {row["Farm Ready"]}
                                </span>
                              </div>
                            )}

                            {(() => {
                              const official = String(
                                row?.details?.officialDeliveryChallanNumber ||
                                  row?.officialDeliveryChallanNumber ||
                                  ""
                              ).trim()
                              const manual = String(
                                row?.deliveryChallanInvoiceNumber ??
                                  row?.details?.deliveryChallanInvoiceNumber ??
                                  ""
                              ).trim()
                              const dc = official || manual
                              if (!dc) return null
                              return (
                                <div className="flex items-center justify-between gap-2 rounded-md bg-slate-800 px-2 py-1.5">
                                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">DC</span>
                                  <span className="text-xs font-mono font-bold text-white truncate">{dc}</span>
                                </div>
                              )
                            })()}
                      
                            {/* Dispatch Details */}
                            {(row.orderStatus === "DISPATCHED" || row.orderStatus === "DISPATCH_PROCESS") && row.details?.dispatchHistory && row.details.dispatchHistory.length > 0 && (() => {
                              const latestDispatch = row.details.dispatchHistory[row.details.dispatchHistory.length - 1];
                              const driverName = latestDispatch?.dispatch?.driverName || latestDispatch?.driverName || 'N/A';
                              const vehicleName = latestDispatch?.dispatch?.vehicleName || latestDispatch?.vehicleName || 'N/A';
                              const transportId = latestDispatch?.dispatch?.transportId || latestDispatch?.transportId;
                              const driverPhone = latestDispatch?.dispatch?.driverPhone || latestDispatch?.driverPhone;
                              
                              if (driverName === 'N/A' && vehicleName === 'N/A') return null;
                              
                              return (
                                <div className="bg-gradient-to-r from-brand-50 to-brand-100 rounded-lg p-2 border-l-4 border-brand-500 shadow-sm">
                                  <div className="flex items-center gap-2 text-xs">
                                    <span className="text-sm">🚚</span>
                                    <div className="flex items-center gap-1 flex-wrap">
                                      <span className="font-bold text-brand-900">{driverName}</span>
                                      {driverPhone && <span className="text-gray-600">({driverPhone})</span>}
                                      <span className="text-brand-600 font-bold">→</span>
                                      <span className="font-semibold text-gray-800">🚗 {vehicleName}</span>
                                      {transportId && (
                                        <>
                                          <span className="text-brand-600 font-bold">→</span>
                                          <span className="text-[10px] font-mono font-bold text-white bg-brand-600 px-1.5 py-0.5 rounded">
                                            #{transportId}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                      
                            {/* Action Buttons */}
                            {viewMode !== "dispatch_process" && canShowSplitOrderAction(row) && !isAccountantAssistant && (
                                <div className="flex items-center justify-end pt-2 border-t border-gray-100">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setSplitOrderDialog({
                                        open: true,
                                        order: buildSplitOrderDialogPayload(row),
                                      })
                                    }}
                                    className="text-teal-600 hover:text-teal-800 text-[11px] font-semibold">
                                    ✂ Split
                                  </button>
                                </div>
                              )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              />
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <div className="text-gray-400 text-6xl mb-4">📋</div>
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Orders Found</h3>
                  <p className="text-gray-500">
                    {loading ? "Loading orders..." : "No orders match your current filters."}
                  </p>
                </div>
              </div>
            )}
          </div>
          )
        })()}
            </>
          )
        })()}
      </div>

      {/* Fixed bottom bar for batch actions */}
      {viewMode !== "booking" &&
        viewMode !== "cancelled" &&
        viewMode !== "whatsapp_log" &&
        viewMode !== "whatsapp_order" &&
        selectedRows.size > 0 &&
        !isAccountantAssistant && (
        <div className="fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-sm py-4 border-t shadow-lg z-50">
          <div className="flex justify-between items-center max-w-7xl mx-auto px-4">
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-600">
                {selectedRows.size} {selectedRows.size === 1 ? "order" : "orders"} selected
              </span>
            </div>
            <div className="flex items-center gap-2">
              {whatsappMessagingEnabled && (() => {
                const sel = getSelectedOrderRowsList()
                const farmReadyDisableReason = getFarmReadyWhatsappDisableReason(
                  sel,
                  whatsappUnlimitedResend,
                  selectedRows
                )
                const multiHint = farmReadyWhatsappBulkHint(sel, whatsappUnlimitedResend)
                return (
                  <div className="flex flex-col items-end gap-0.5">
                    <button
                      type="button"
                      onClick={openFarmReadyWhatsappForSelection}
                      disabled={!!farmReadyDisableReason}
                      title={
                        farmReadyDisableReason ||
                        multiHint ||
                        "Send farm-ready WhatsApp (delivery_final_second)"
                      }
                      className="bg-amber-600 text-white px-4 py-2 rounded-md shadow hover:bg-amber-700 transition-colors flex items-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed">
                      <FaWhatsapp />
                      <span>Send farm-ready WhatsApp</span>
                    </button>
                    {farmReadyDisableReason ? (
                      <span
                        className="text-[10px] text-amber-900/80 max-w-xs text-right leading-tight"
                        title={farmReadyDisableReason}>
                        {farmReadyDisableReason}
                      </span>
                    ) : multiHint ? (
                      <span
                        className="text-[10px] text-amber-900/80 max-w-xs text-right leading-tight"
                        title={multiHint}>
                        {multiHint}
                      </span>
                    ) : null}
                  </div>
                )
              })()}
              <button
                onClick={() => {
                  setDispatchSourceGroupId(null)
                  setIsDispatchFormOpen(true)
                }}
                className="bg-brand-600 text-white px-4 py-2 rounded-md shadow hover:bg-brand-700 transition-colors flex items-center space-x-2">
                <span>Proceed to Dispatch</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dispatch form modal */}
      {isDispatchFormOpen && (
        <DispatchForm
          open={isDispatchFormOpen}
          onClose={() => {
            setIsDispatchFormOpen(false)
            setSelectedRows(new Map())
            setDispatchSourceGroupId(null)
          }}
          selectedOrders={selectedRows}
          orders={orders}
          readyDispatchGroupId={dispatchSourceGroupId}
        />
      )}

      {/* Order Details Modal */}
      {isOrderModalOpen && selectedOrder && (
        <div
          data-order-details-modal=""
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2"
          style={{ pointerEvents: "auto" }}
        >
          <div className="bg-white rounded-xl w-full max-w-5xl max-h-[90vh] overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-brand-600 to-brand-500 text-white p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold inline-flex items-center gap-1.5">
                    Order #{selectedOrder.order}
                    {isSuperAdmin && selectedOrder.details?.farmer?.isPremium && (
                      <Star size={18} color="#F5B301" fill="#F5B301" />
                    )}
                    {selectedOrder.details?.vehicleLoaded && (
                      <span
                        className="inline-flex items-center rounded bg-white/90 p-0.5"
                        title="Vehicle loaded">
                        <Truck size={16} color="#15803d" />
                      </span>
                    )}
                  </h2>
                  {(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) && selectedOrder.details?.linkedNurseryOrderCode && (
                    <button
                      type="button"
                      onClick={(e) => handleCopyLinkedOrderCode(selectedOrder.details.linkedNurseryOrderCode, e)}
                      className="inline-flex items-center text-brand-100/90 text-xs font-semibold mt-0.5 hover:text-white"
                      title="Copy linked regular order ID"
                    >
                      <FaCopy className="mr-1" />
                      Linked Regular Order #{selectedOrder.details.linkedNurseryOrderCode}
                    </button>
                  )}
                  {(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) &&
                    getLinkedNurseryOrderIdString(selectedOrder) && (
                    <RamAgriLinkedPlantDeliveryNote
                      row={selectedOrder}
                      linkedPlantDispatchByNurseryId={linkedPlantDispatchByNurseryId}
                      variant="modal"
                    />
                  )}
                  <p className="text-brand-100 text-sm mt-1">
                    {selectedOrder.farmerName} • {selectedOrder.plantType}
                  </p>
                  {(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) &&
                    selectedOrder.details?.salesPerson && (
                    <p className="text-brand-100/90 text-xs mt-1">
                      Booked by: {selectedOrder.details.salesPerson.name}
                    </p>
                  )}
                </div>
                <div className="flex items-center space-x-2">
                  {(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) &&
                    canEditAgriSalesOrderRow(selectedOrder, {
                      canEditOrderCore,
                      isRamAgriSalesUser,
                      isRamAgriMasterUser,
                    }) && (
                    <button
                      type="button"
                      title="Edit Ram Agri Input order"
                      onClick={(e) => openAgriOrderEdit(selectedOrder, e)}
                      className="text-white hover:text-brand-100 transition-colors px-2 py-1 rounded hover:bg-white hover:bg-opacity-10 text-xs font-semibold inline-flex items-center gap-1">
                      <FaEdit size={14} />
                      Edit order
                    </button>
                  )}
                  {!(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) && !isAccountantAssistant && (
                    <>
                      <button
                        type="button"
                        title="Copy order — same plant, slot, qty, location; new farmer name and payment"
                        onClick={(e) => {
                          handleCopyOrder(selectedOrder, e)
                          setIsOrderModalOpen(false)
                          setSelectedOrder(null)
                        }}
                        className="text-white hover:text-brand-100 transition-colors px-2 py-1 rounded hover:bg-white hover:bg-opacity-10 text-xs font-semibold inline-flex items-center gap-1">
                        <FaCopy size={14} />
                        Copy order
                      </button>
                      {canTransferOrderToFarmer(selectedOrder) && (
                        <button
                          type="button"
                          title="Transfer to another farmer — cancel this order and open a new one with new name, mobile, and address"
                          onClick={(e) => openTransferOrderDialog(selectedOrder, e)}
                          className="text-white hover:text-brand-100 transition-colors px-2 py-1 rounded hover:bg-white hover:bg-opacity-10 text-xs font-semibold inline-flex items-center gap-1">
                          <FaExchangeAlt size={14} />
                          Transfer order
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    title="Refresh order data"
                    disabled={modalContextRefreshing}
                    onClick={() => void refreshOrderModalContext({ resetEditForm: true })}
                    className="text-white hover:text-brand-100 transition-colors p-1 rounded hover:bg-white hover:bg-opacity-10 disabled:opacity-50">
                    <RefreshCw
                      size={18}
                      className={modalContextRefreshing ? "animate-spin" : ""}
                    />
                  </button>
                  <button
                    onClick={() => {
                      setIsOrderModalOpen(false)
                      setSelectedOrder(null)
                      setShowPaymentForm(false)
                      setExpandedAddPaymentAccordion(false)
                      setUpdatedObject(null)
                      setSlots([])
                      resetPaymentForm(false)
                    }}
                    className="text-white hover:text-brand-100 transition-colors">
                    <XIcon size={24} />
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Content */}
            <div className="overflow-y-auto max-h-[calc(90vh-80px)]">
              <div className="p-4">
                {/* Order Summary Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                  <div className="bg-brand-50 rounded-lg p-3 border border-brand-200">
                    <div className="text-brand-600 text-xs font-medium">Total Value</div>
                    <div className="text-lg font-bold text-brand-900">
                      ₹{(paymentSummary.total).toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                    <div className="text-green-600 text-xs font-medium">Paid Amount</div>
                    <div className="text-lg font-bold text-green-900">
                      ₹{getTotalPaidAmount(selectedOrder?.details?.payment).toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-amber-50 rounded-lg p-3 border border-amber-200">
                    <div className="text-amber-600 text-xs font-medium">Remaining</div>
                    <div className="text-lg font-bold text-amber-900">
                      ₹{(paymentSummary.balance).toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                    <div className="text-purple-600 text-xs font-medium">Status</div>
                    <div className="text-sm font-bold text-purple-900">
                      {selectedOrder.orderStatus}
                    </div>
                  </div>
                </div>

                {!(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) && (
                  <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      Booked plants:{" "}
                      <strong className="tabular-nums text-gray-900">
                        {(selectedOrderCounts?.total ?? 0).toLocaleString()}
                      </strong>
                    </span>
                    <span className="text-amber-800">
                      Returned:{" "}
                      <strong className="tabular-nums">
                        {(Number(selectedOrder["returned Plants"] ?? selectedOrder?.details?.returnedPlants) || 0).toLocaleString()}
                      </strong>
                    </span>
                    <span className="text-red-800">
                      Damaged:{" "}
                      <strong className="tabular-nums">
                        {(Number(selectedOrder?.details?.damagedPlants) || 0).toLocaleString()}
                      </strong>
                    </span>
                    <span className="text-brand-800">
                      Billed (net) plants:{" "}
                      <strong className="tabular-nums">
                        {(
                          selectedOrder.billablePlants != null && Number.isFinite(Number(selectedOrder.billablePlants))
                            ? Number(selectedOrder.billablePlants)
                            : Math.max(
                                0,
                                (selectedOrderCounts?.total ?? 0) -
                                  (Number(selectedOrder["returned Plants"]) || 0) -
                                  (Number(selectedOrder?.details?.damagedPlants) || 0)
                              )
                        ).toLocaleString()}
                      </strong>
                    </span>
                  </div>
                )}

                {/* Main Content Tabs */}
                <div className="bg-white rounded-lg border">
                  {/* Tab Navigation */}
                  <div className="border-b border-gray-200">
                    <nav className="flex space-x-6 px-4" aria-label="Tabs">
                      <button
                        onClick={() => setActiveTab("overview")}
                        className={`inline-flex items-center py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === "overview"
                            ? "border-brand-500 text-brand-600"
                            : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}>
                        <FaUser size={14} className="mr-1" />
                        Overview
                      </button>
                      <button
                        onClick={() => setActiveTab("activity")}
                        className={`inline-flex items-center py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === "activity"
                            ? "border-brand-500 text-brand-600"
                            : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}>
                        <span className="mr-1">📋</span>
                        Activity
                      </button>
                      <button
                        onClick={() => setActiveTab("payments")}
                        className={`inline-flex items-center py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === "payments"
                            ? "border-brand-500 text-brand-600"
                            : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}>
                        <FaCreditCard size={14} className="mr-1" />
                        Payments
                      </button>
                      {canEditOrderCore &&
                        !isRamAgriOrderRow(selectedOrder) && (
                      <button
                        onClick={() => {
                          setActiveTab("edit")
                          if (selectedOrder) {
                            setUpdatedObject(
                              buildOrderEditState(selectedOrder, {
                                resolvePlantCounts,
                                canEditPlantSubtype
                              })
                            )
                            setQuantityDeltaInput("")
                            const rofTab = normalizeOrderFor(selectedOrder.details?.orderFor)
                            setEditBookForExpanded(Boolean(String(rofTab?.name || "").trim()))
                          }
                        }}
                        className={`inline-flex items-center py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === "edit"
                            ? "border-brand-500 text-brand-600"
                            : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}>
                        <FaEdit size={14} className="mr-1" />
                        Edit Order
                      </button>
                      )}
                      {isRamAgriOrderRow(selectedOrder) &&
                        canEditAgriSalesOrderRow(selectedOrder, {
                          canEditOrderCore,
                          isRamAgriSalesUser,
                          isRamAgriMasterUser,
                        }) && (
                        <button
                          type="button"
                          onClick={(e) => openAgriOrderEdit(selectedOrder, e)}
                          className="inline-flex items-center py-3 px-1 border-b-2 font-medium text-sm transition-colors border-transparent text-orange-700 hover:text-orange-900 hover:border-orange-300">
                          <FaEdit size={14} className="mr-1" />
                          Edit Input Order
                        </button>
                      )}
                      <button
                        onClick={() => setActiveTab("remarks")}
                        className={`inline-flex items-center py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === "remarks"
                            ? "border-brand-500 text-brand-600"
                            : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}>
                        <FaFileAlt size={14} className="mr-1" />
                        Remarks
                      </button>
                      {showOrderSowingDetailsTab && (
                      <button
                        onClick={() => setActiveTab("sowingDetails")}
                        className={`inline-flex items-center py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === "sowingDetails"
                            ? "border-brand-500 text-brand-600"
                            : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}>
                        <span className="mr-1">🌱</span>
                        Sowing Details
                        {(() => {
                          const sow = resolveOrderSowStatus(selectedOrder?.details)
                          const color =
                            sow.key === "sown" || sow.key === "excess"
                              ? "text-green-700"
                              : sow.key === "partial"
                                ? "text-amber-700"
                                : "text-slate-600"
                          return (
                            <span className={`ml-1 text-[10px] font-bold ${color}`}>
                              {sow.label.toUpperCase()}
                            </span>
                          )
                        })()}
                      </button>
                      )}
                      <button
                        onClick={() => setActiveTab("dispatchTrail")}
                        className={`inline-flex items-center py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === "dispatchTrail"
                            ? "border-brand-500 text-brand-600"
                            : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}>
                        <span className="mr-1">🚚</span>
                        Dispatch Trail
                      </button>
                      <button
                        onClick={() => setActiveTab("editHistory")}
                        className={`inline-flex items-center py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === "editHistory"
                            ? "border-brand-500 text-brand-600"
                            : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                        }`}>
                        <span className="mr-1">📝</span>
                        Edit History
                      </button>
                    </nav>
                  </div>

                  {/* Tab Content */}
                  <div className="p-4">

                    {/* Pending Rate Change Approval Card — Super Admin only */}
                    {pendingRateRequest && pendingRateRequest.status === "PENDING" &&
                      isSuperAdmin && (
                      <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-sm">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-lg">⏳</span>
                              <h4 className="font-semibold text-amber-900 text-sm">Pending Rate Change Approval</h4>
                            </div>
                            <div className="flex items-center gap-3 mt-2">
                              <span className="text-red-600 font-medium line-through text-base">₹{pendingRateRequest.previousRate}</span>
                              <span className="text-amber-700">→</span>
                              <span className="text-green-700 font-bold text-base">₹{pendingRateRequest.requestedRate}</span>
                            </div>
                            {pendingRateRequest.requestedBy?.name && (
                              <p className="text-xs text-amber-700 mt-1">
                                Requested by: <strong>{pendingRateRequest.requestedBy.name}</strong>
                                {pendingRateRequest.tokenExpiresAt && (
                                  <span className="ml-2 text-gray-500">
                                    · Expires {moment(pendingRateRequest.tokenExpiresAt).fromNow()}
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                          <div className="flex gap-2 flex-shrink-0">
                            <button
                              disabled={rateApprovalActionLoading}
                              onClick={async () => {
                                setRateApprovalActionLoading(true)
                                try {
                                  const instance = NetworkManager(API.RATE_CHANGE_REQUEST.APPROVE_VIA_UI)
                                  const res = await instance.request({}, [pendingRateRequest._id])
                                  if (res?.data?.status === "success" || res?.data?.status === "Success") {
                                    Toast.success("Rate change approved!")
                                    setPendingRateRequest(null)
                                    setOrders((prev) =>
                                      (prev || []).map((o) => {
                                        const oid = String(o?.details?.orderid || "")
                                        const selId = String(selectedOrder?.details?.orderid || "")
                                        if (!oid || oid !== selId) return o
                                        return {
                                          ...o,
                                          rate: pendingRateRequest.requestedRate,
                                          details: {
                                            ...o.details,
                                            rate: pendingRateRequest.requestedRate,
                                            pendingRateChangeRequestId: null,
                                          },
                                        }
                                      })
                                    )
                                  } else {
                                    Toast.error(res?.data?.message || "Approval failed")
                                  }
                                } catch (e) {
                                  Toast.error(e?.response?.data?.message || "Approval failed")
                                } finally {
                                  setRateApprovalActionLoading(false)
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700 disabled:opacity-50 flex items-center gap-1"
                            >
                              {rateApprovalActionLoading ? "…" : "✅ Approve"}
                            </button>
                            <button
                              disabled={rateApprovalActionLoading}
                              onClick={async () => {
                                const reason = window.prompt("Rejection reason (optional):", "")
                                if (reason === null) return // cancelled
                                setRateApprovalActionLoading(true)
                                try {
                                  const instance = NetworkManager(API.RATE_CHANGE_REQUEST.REJECT_VIA_UI)
                                  const res = await instance.request(
                                    { rejectionReason: reason },
                                    [pendingRateRequest._id]
                                  )
                                  if (res?.data?.status === "success" || res?.data?.status === "Success") {
                                    Toast.success("Rate change rejected.")
                                    setPendingRateRequest(null)
                                    setOrders((prev) =>
                                      (prev || []).map((o) => {
                                        const oid = String(o?.details?.orderid || "")
                                        const selId = String(selectedOrder?.details?.orderid || "")
                                        if (!oid || oid !== selId) return o
                                        return {
                                          ...o,
                                          details: { ...o.details, pendingRateChangeRequestId: null },
                                        }
                                      })
                                    )
                                  } else {
                                    Toast.error(res?.data?.message || "Rejection failed")
                                  }
                                } catch (e) {
                                  Toast.error(e?.response?.data?.message || "Rejection failed")
                                } finally {
                                  setRateApprovalActionLoading(false)
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50 flex items-center gap-1"
                            >
                              ❌ Reject
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeTab === "activity" &&
                      (selectedOrder?.details?._id || selectedOrder?.details?.orderid) && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-medium text-gray-900 flex items-center">
                          <span className="mr-2">📋</span>
                          Order activity timeline
                        </h3>
                        <p className="text-sm text-gray-500">
                          Unified audit trail: status, rate, payments, dispatch, and more.
                        </p>
                        {Array.isArray(selectedOrder?.details?.whatsappCancelActivityLog) &&
                          selectedOrder.details.whatsappCancelActivityLog.length > 0 && (
                          <div className="rounded-lg border border-violet-200 bg-violet-50/40 p-4">
                            <h4 className="text-sm font-semibold text-violet-900 mb-3 flex items-center gap-2">
                              <span>💬</span>
                              WhatsApp cancel / revive chat
                            </h4>
                            <div className="space-y-2 max-h-72 overflow-y-auto">
                              {[...selectedOrder.details.whatsappCancelActivityLog]
                                .reverse()
                                .map((entry, idx) => {
                                  const isFarmer = entry.direction === "inbound";
                                  const ts = entry.createdAt || entry.updatedAt;
                                  return (
                                    <div
                                      key={entry._id || `cancel-${entry.direction}-${idx}`}
                                      className={`rounded-lg px-3 py-2 text-sm ${
                                        isFarmer
                                          ? "bg-white border border-violet-100 ml-0 mr-8"
                                          : "bg-violet-100 border border-violet-200 ml-8 mr-0"
                                      }`}>
                                      <div className="flex items-center justify-between gap-2 mb-1">
                                        <span
                                          className={`text-xs font-semibold ${
                                            isFarmer ? "text-gray-700" : "text-violet-800"
                                          }`}>
                                          {isFarmer ? "Farmer" : "Bot"}
                                          {entry.action ? ` · ${entry.action}` : ""}
                                        </span>
                                        {ts ? (
                                          <span className="text-[10px] text-gray-500 shrink-0">
                                            {moment(ts).format("DD/MM/YYYY HH:mm")}
                                          </span>
                                        ) : null}
                                      </div>
                                      <pre className="whitespace-pre-wrap font-sans text-gray-800 text-xs leading-relaxed">
                                        {entry.text || "—"}
                                      </pre>
                                    </div>
                                  );
                                })}
                            </div>
                          </div>
                        )}
                        {Array.isArray(selectedOrder?.details?.whatsappFarmReadyActivityLog) &&
                          selectedOrder.details.whatsappFarmReadyActivityLog.length > 0 && (
                          <div className="rounded-lg border border-green-200 bg-green-50/40 p-4">
                            <h4 className="text-sm font-semibold text-green-900 mb-3 flex items-center gap-2">
                              <span>💬</span>
                              WhatsApp farm-ready chat
                            </h4>
                            <div className="space-y-2 max-h-72 overflow-y-auto">
                              {[...selectedOrder.details.whatsappFarmReadyActivityLog]
                                .reverse()
                                .map((entry, idx) => {
                                  const isFarmer = entry.direction === "inbound";
                                  const ts = entry.createdAt || entry.updatedAt;
                                  return (
                                    <div
                                      key={entry._id || `${entry.direction}-${idx}`}
                                      className={`rounded-lg px-3 py-2 text-sm ${
                                        isFarmer
                                          ? "bg-white border border-green-100 ml-0 mr-8"
                                          : "bg-green-100 border border-green-200 ml-8 mr-0"
                                      }`}>
                                      <div className="flex items-center justify-between gap-2 mb-1">
                                        <span
                                          className={`text-xs font-semibold ${
                                            isFarmer ? "text-gray-700" : "text-green-800"
                                          }`}>
                                          {isFarmer ? "Farmer" : "Bot"}
                                          {entry.action ? ` · ${entry.action}` : ""}
                                        </span>
                                        {ts ? (
                                          <span className="text-[10px] text-gray-500 shrink-0">
                                            {moment(ts).format("DD/MM/YYYY HH:mm")}
                                          </span>
                                        ) : null}
                                      </div>
                                      <pre className="whitespace-pre-wrap font-sans text-gray-800 text-xs leading-relaxed">
                                        {entry.text || "—"}
                                      </pre>
                                    </div>
                                  );
                                })}
                            </div>
                          </div>
                        )}
                        <OrderTimeline
                          orderId={
                            selectedOrder.details._id || selectedOrder.details.orderid
                          }
                          orderDomain={
                            selectedOrder?.isAgriSalesOrder ||
                            selectedOrder?.details?.isRamAgriProduct
                              ? "AGRI"
                              : "PLANT"
                          }
                        />
                      </div>
                    )}

                    {activeTab === "overview" && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="bg-gray-50 rounded-lg p-3">
                            <h3 className="font-medium text-gray-900 mb-3 text-sm">
                              {selectedOrder?.isAgriSalesOrder || selectedOrder?.details?.isRamAgriProduct
                                ? "Customer Information"
                                : selectedOrder?.details?.orderFor
                                ? "Book for (main) & booking farmer"
                                : "Farmer Information"}
                            </h3>
                            <div className="space-y-3">
                              {selectedOrder?.isAgriSalesOrder || selectedOrder?.details?.isRamAgriProduct ? (
                                <>
                                  <div className="flex flex-col space-y-1">
                                    <span className="text-xs text-gray-500 font-medium">Customer Name</span>
                                    <span className="font-medium text-sm text-gray-900">
                                      {selectedOrder?.details?.customerName || selectedOrder?.farmerName}
                                    </span>
                                  </div>
                                  <div className="flex flex-col space-y-1">
                                    <span className="text-xs text-gray-500 font-medium">Mobile Number</span>
                                    <span className="font-medium text-sm text-gray-900">
                                      {selectedOrder?.details?.customerMobile || "-"}
                                    </span>
                                  </div>
                                  {(selectedOrder?.details?.customerTaluka || selectedOrder?.details?.customerVillage) && (
                                    <div className="flex flex-col space-y-1">
                                      <span className="text-xs text-gray-500 font-medium">Location</span>
                                      <span className="font-medium text-sm text-gray-900">
                                        {selectedOrder?.details?.customerTaluka && selectedOrder?.details?.customerVillage
                                          ? `${selectedOrder.details.customerTaluka} → ${selectedOrder.details.customerVillage}`
                                          : selectedOrder?.details?.customerTaluka || selectedOrder?.details?.customerVillage || "-"}
                                      </span>
                                    </div>
                                  )}
                                  {selectedOrder?.details?.customerDistrict && (
                                    <div className="flex flex-col space-y-1">
                                      <span className="text-xs text-gray-500 font-medium">District</span>
                                      <span className="font-medium text-sm text-gray-900">
                                        {selectedOrder?.details?.customerDistrict}
                                      </span>
                                    </div>
                                  )}
                                </>
                              ) : selectedOrder?.details?.orderFor ? (
                                <>
                                  <div className="rounded-md border border-amber-200 bg-amber-50/80 px-2 py-2 space-y-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wide text-amber-900">
                                      Book for (main)
                                    </span>
                                    <div className="flex flex-col space-y-1">
                                      <span className="text-xs text-gray-500 font-medium">Name</span>
                                      <span className="font-medium text-sm text-orange-800 bg-orange-100 px-2 py-1 rounded">
                                        {selectedOrder?.details?.orderFor?.name}
                                      </span>
                                    </div>
                                    {formatBookForLocation(selectedOrder?.details?.orderFor) ? (
                                      <div className="flex flex-col space-y-1">
                                        <span className="text-xs text-gray-500 font-medium">Location</span>
                                        <span className="font-medium text-sm text-gray-900">
                                          {formatBookForLocation(selectedOrder.details.orderFor)}
                                        </span>
                                      </div>
                                    ) : null}
                                    <div className="flex flex-col space-y-1">
                                      <span className="text-xs text-gray-500 font-medium">Mobile</span>
                                      <span className="font-medium text-sm text-gray-900">
                                        {selectedOrder?.details?.orderFor?.mobileNumber != null &&
                                        selectedOrder?.details?.orderFor?.mobileNumber !== "" &&
                                        selectedOrder?.details?.orderFor?.mobileNumber !== 0
                                          ? String(selectedOrder.details.orderFor.mobileNumber)
                                          : "—"}
                                      </span>
                                    </div>
                                    {selectedOrder?.details?.orderFor?.address ? (
                                      <div className="flex flex-col space-y-1">
                                        <span className="text-xs text-gray-500 font-medium">Address</span>
                                        <span className="font-medium text-sm text-gray-900">
                                          {selectedOrder.details.orderFor.address}
                                        </span>
                                      </div>
                                    ) : null}
                                  </div>
                                  <div className="rounded-md border border-slate-200 bg-white px-2 py-2 space-y-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                                      Booking farmer
                                    </span>
                                    <div className="flex flex-col space-y-1">
                                      <span className="text-xs text-gray-500 font-medium">Name</span>
                                      <span className="font-medium text-sm text-gray-900">
                                        {selectedOrder?.details?.farmer?.name || "—"}
                                      </span>
                                    </div>
                                    <div className="flex flex-col space-y-1">
                                      <span className="text-xs text-gray-500 font-medium">Mobile</span>
                                      <span className="font-medium text-sm text-gray-900">
                                        {selectedOrder?.details?.farmer?.mobileNumber != null &&
                                        selectedOrder?.details?.farmer?.mobileNumber !== ""
                                          ? String(selectedOrder.details.farmer.mobileNumber)
                                          : "—"}
                                      </span>
                                    </div>
                                    <div className="flex flex-col space-y-1">
                                      <span className="text-xs text-gray-500 font-medium">Location</span>
                                      <span className="font-medium text-sm text-gray-900">
                                        {[
                                          selectedOrder?.details?.farmer?.village,
                                          selectedOrder?.details?.farmer?.talukaName ||
                                            selectedOrder?.details?.farmer?.taluka,
                                          selectedOrder?.details?.farmer?.districtName ||
                                            selectedOrder?.details?.farmer?.district,
                                        ]
                                          .filter(Boolean)
                                          .join(", ") || "—"}
                                      </span>
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="flex flex-col space-y-1">
                                    <span className="text-xs text-gray-500 font-medium">Name</span>
                                    <span className="font-medium text-sm text-gray-900">
                                      {selectedOrder?.details?.farmer?.name}
                                    </span>
                                  </div>
                                  <div className="flex flex-col space-y-1">
                                    <span className="text-xs text-gray-500 font-medium">Village</span>
                                    <span className="font-medium text-sm text-gray-900">
                                      {selectedOrder?.details?.farmer?.village}
                                    </span>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="bg-gray-50 rounded-lg p-3">
                            <h3 className="font-medium text-gray-900 mb-3 text-sm">Sales Person</h3>
                            <div className="space-y-3">
                              <div className="flex flex-col space-y-1">
                                <span className="text-xs text-gray-500 font-medium">Name</span>
                                <span className="font-medium text-sm text-gray-900">
                                  {selectedOrder?.details?.salesPerson?.name}
                                </span>
                              </div>
                              <div className="flex flex-col space-y-1">
                                <span className="text-xs text-gray-500 font-medium">Contact</span>
                                <span className="font-medium text-sm text-gray-900">
                                  {selectedOrder?.details?.salesPerson?.phoneNumber}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                        
                        {/* Show farmer information if orderFor is present but farmer also exists */}
                        {selectedOrder?.details?.orderFor && selectedOrder?.details?.farmer && (
                          <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                            <div className="bg-gradient-to-r from-green-50 to-emerald-50 px-4 py-3 border-b border-gray-200">
                              <h3 className="font-semibold text-gray-900 text-sm flex items-center">
                                <span className="mr-2 text-green-600">🌾</span>
                                Farmer Details
                              </h3>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full">
                                <tbody className="divide-y divide-gray-200">
                                  <tr className="hover:bg-gray-50 transition-colors">
                                    <td className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-1/3 bg-gray-50">
                                      Farmer Name
                                    </td>
                                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                      {selectedOrder?.details?.farmer?.name || "-"}
                                    </td>
                                  </tr>
                                  <tr className="hover:bg-gray-50 transition-colors">
                                    <td className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                                      Booking Date | Mobile Number | Placed For
                                    </td>
                                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                      <div className="flex flex-wrap items-center gap-3">
                                        <span className="inline-flex items-center gap-1.5">
                                          <span className="text-gray-500 text-xs">📅</span>
                                          <span>{selectedOrder?.orderDate || (selectedOrder?.details?.orderBookingDate ? formatOrderDateDisplay(selectedOrder.details.orderBookingDate) : (selectedOrder?.details?.createdAt ? formatOrderDateDisplay(selectedOrder.details.createdAt) : "-"))}</span>
                                        </span>
                                        <span className="text-gray-300">|</span>
                                        <span className="inline-flex items-center gap-1.5">
                                          <span className="text-gray-500 text-xs">📱</span>
                                          <span>{selectedOrder?.details?.farmer?.mobileNumber || "-"}</span>
                                        </span>
                                        {selectedOrder?.details?.orderFor && (
                                          <>
                                            <span className="text-gray-300">|</span>
                                            <span className="inline-flex items-center gap-1.5">
                                              <span className="text-gray-500 text-xs">👤</span>
                                              <span className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded text-xs font-medium">
                                                {selectedOrder?.details?.orderFor?.name}
                                              </span>
                                            </span>
                                          </>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                  {selectedOrder?.details?.farmer?.taluka && (
                                    <tr className="hover:bg-gray-50 transition-colors">
                                      <td className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                                        Taluka
                                      </td>
                                      <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                        {selectedOrder?.details?.farmer?.taluka}
                                      </td>
                                    </tr>
                                  )}
                                  <tr className="hover:bg-gray-50 transition-colors">
                                    <td className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                                      Village
                                    </td>
                                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                      {selectedOrder?.details?.farmer?.village || "-"}
                                    </td>
                                  </tr>
                                  <tr className="hover:bg-gray-50 transition-colors">
                                    <td className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                                      District
                                    </td>
                                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                      {selectedOrder?.details?.farmer?.district || "-"}
                                    </td>
                                  </tr>
                                  {locationFieldLabel(
                                    selectedOrder?.details?.farmer?.stateName ||
                                      selectedOrder?.details?.farmer?.state
                                  ) ? (
                                    <tr className="hover:bg-gray-50 transition-colors">
                                      <td className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50">
                                        State
                                      </td>
                                      <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                        {locationFieldLabel(
                                          selectedOrder?.details?.farmer?.stateName ||
                                            selectedOrder?.details?.farmer?.state
                                        )}
                                      </td>
                                    </tr>
                                  ) : null}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                        
                        <div className="bg-gray-50 rounded-lg p-3">
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="font-medium text-gray-900 text-sm">Order Details</h3>
                            {!selectedOrder?.isAgriSalesOrder && !selectedOrder?.details?.isRamAgriProduct && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLinkedAgriSourceOrder(selectedOrder)
                                  setShowAddAgriSalesOrderForm(true)
                                }}
                                className="px-2 py-1 text-xs font-semibold rounded-md bg-orange-100 text-orange-800 hover:bg-orange-200"
                              >
                                Add Agri Input Products
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <div className="flex flex-col space-y-1 md:col-span-2 lg:col-span-3">
                              <span className="text-xs text-gray-500 font-medium">Plant Type</span>
                              <span className="font-medium text-sm text-gray-900">
                                {selectedOrder.plantType}
                              </span>
                              {getPlantLineItemsFromOrder(selectedOrder).length > 0 && (
                                <div className="mt-2 overflow-hidden rounded-md border border-teal-200">
                                  <table className="w-full text-xs">
                                    <thead className="bg-teal-50 text-teal-900">
                                      <tr>
                                        <th className="px-2 py-1.5 text-left font-semibold">#</th>
                                        <th className="px-2 py-1.5 text-left font-semibold">Plant · Subtype</th>
                                        <th className="px-2 py-1.5 text-right font-semibold">Qty</th>
                                        <th className="px-2 py-1.5 text-right font-semibold">Rate</th>
                                        <th className="px-2 py-1.5 text-right font-semibold">Amount</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {getPlantLineItemsFromOrder(selectedOrder).map((ln, idx) => (
                                        <tr key={ln.key} className="border-t border-teal-100 bg-white">
                                          <td className="px-2 py-1.5 text-gray-500">{idx + 1}</td>
                                          <td className="px-2 py-1.5 font-medium text-gray-900">{ln.label}</td>
                                          <td className="px-2 py-1.5 text-right">{ln.qty.toLocaleString()}</td>
                                          <td className="px-2 py-1.5 text-right">₹{ln.rate}</td>
                                          <td className="px-2 py-1.5 text-right font-semibold">
                                            ₹{ln.amount.toLocaleString("en-IN")}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                            {!selectedOrder?.isAgriSalesOrder &&
                              !selectedOrder?.details?.isRamAgriProduct && (
                              <div className="flex flex-col space-y-1">
                                <span className="text-xs text-gray-500 font-medium">Tray / cavity</span>
                                <span className="font-medium text-sm text-gray-900">
                                  {getCavityDisplayLabel(selectedOrder.details?.cavity) || "Not set"}
                                </span>
                              </div>
                            )}
                            <div className="flex flex-col space-y-1">
                              <span className="text-xs text-gray-500 font-medium">Total Quantity</span>
                              <span className="font-medium text-sm text-gray-900">
                                {selectedOrderCounts.total?.toLocaleString()}
                              </span>
                            </div>
                            {selectedOrder["remaining Plants"] < selectedOrderCounts.total && (
                              <div className="flex flex-col space-y-1 bg-orange-50 p-2 rounded border border-orange-200">
                                <span className="text-xs text-orange-700 font-medium">📦 Remaining to Dispatch</span>
                                <span className="font-bold text-sm text-orange-900">
                                  {selectedOrder["remaining Plants"]?.toLocaleString()} plants
                                </span>
                              </div>
                            )}
                            <div className="flex flex-col space-y-1">
                              <span className="text-xs text-gray-500 font-medium">
                                Rate per Plant
                              </span>
                              <span className="font-medium text-sm text-gray-900">
                                ₹{selectedOrder.rate}
                              </span>
                            </div>
                            <div className="flex flex-col space-y-1">
                              <span className="text-xs text-gray-500 font-medium">
                                Delivery Period
                              </span>
                              <span className="font-medium text-sm text-gray-900">
                                {selectedOrder.Delivery}
                              </span>
                            </div>
                            <div className="flex flex-col space-y-1">
                              <span className="text-xs text-gray-500 font-medium">Order Booking Date</span>
                              <span className="font-medium text-sm text-gray-900">
                                {selectedOrder.orderDate}
                              </span>
                            </div>
                            {selectedOrder.deliveryDate && selectedOrder.deliveryDate !== "-" && (
                              <div className="flex flex-col space-y-1 bg-brand-50 p-2 rounded border border-brand-200">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-brand-700 font-medium">📅 Delivery Date</span>
                                  {canEditOrderCore &&
                                    !(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) && (
                                  <button
                                    onClick={() => {
                                      setActiveTab("edit")
                                      setUpdatedObject(
                                        buildOrderEditState(selectedOrder, {
                                          resolvePlantCounts,
                                          canEditPlantSubtype
                                        })
                                      )
                                      setQuantityDeltaInput("")
                                    }}
                                    className="text-xs text-brand-600 hover:text-brand-800 underline">
                                    Change
                                  </button>
                                  )}
                                  {(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) &&
                                    canEditAgriSalesOrderRow(selectedOrder, {
                                      canEditOrderCore,
                                      isRamAgriSalesUser,
                                      isRamAgriMasterUser,
                                    }) && (
                                    <button
                                      type="button"
                                      onClick={(e) => openAgriOrderEdit(selectedOrder, e)}
                                      className="text-xs text-orange-700 hover:text-orange-900 underline font-semibold">
                                      Change
                                    </button>
                                  )}
                                </div>
                                <div className="flex items-start gap-1">
                                  <DeliveryDateBadge
                                    order={selectedOrder}
                                    format={ORDER_DATE_DISPLAY}
                                  />
                                  <DeliveryDateChangesInfo
                                    order={selectedOrder}
                                    dateFormat={ORDER_DATE_DISPLAY}
                                    datetimeFormat={ORDER_DATETIME_DISPLAY}
                                  />
                                </div>
                              </div>
                            )}
                            <div className="flex flex-col space-y-1">
                              <span className="text-xs text-gray-500 font-medium">Farm Ready</span>
                              <span className="font-medium text-sm text-gray-900">
                                {selectedOrder["Farm Ready"]}
                              </span>
                            </div>
                          </div>
                        </div>

                        {!(selectedOrder.isAgriSalesOrder || selectedOrder.details?.isRamAgriProduct) && (
                          <OrderRaisingIntakePanel
                            orderMongoId={selectedOrder.details?.orderid}
                            sowingPlan={selectedOrder.details?.sowingPlan}
                            plantId={selectedOrder.details?.plantID}
                            subtypeId={selectedOrder.details?.plantSubtypeID}
                            plantName={selectedOrder.plantType?.split?.("->")?.[0]?.trim?.()}
                            subtypeName={selectedOrder.plantType?.split?.("->")?.[1]?.trim?.()}
                            farmerName={
                              selectedOrder.details?.farmer?.name || selectedOrder.farmerName
                            }
                            farmerMobile={
                              selectedOrder.details?.farmer?.mobileNumber ||
                              selectedOrder.details?.contact
                            }
                            village={selectedOrder.details?.farmer?.village}
                            orderNumber={selectedOrder.order}
                            numberOfPlants={selectedOrderCounts?.total}
                            bookingSlot={selectedOrder.details?.bookingSlot}
                            onUpdated={() =>
                              void refreshOrderModalContext({ resetEditForm: false })
                            }
                          />
                        )}

                        {linkedAgriLoading && !selectedOrder?.isAgriSalesOrder && !selectedOrder?.details?.isRamAgriProduct && (
                          <div className="bg-white rounded-lg border border-gray-200 p-3">
                            <div className="text-sm text-gray-500">Loading linked gift &amp; Agri products...</div>
                          </div>
                        )}

                        {!linkedAgriLoading &&
                          !selectedOrder?.isAgriSalesOrder &&
                          !selectedOrder?.details?.isRamAgriProduct &&
                          linkedGiftItems.length > 0 && (
                            <div className="rounded-lg border border-violet-200 bg-violet-50/60 p-3">
                              <h3 className="font-medium text-violet-900 text-sm mb-2">
                                Gift products (linked load)
                              </h3>
                              <div className="space-y-2">
                                {linkedGiftItems.map((item) => {
                                  const loadStatus = String(item?.agriLoadStatus || "PENDING_LOAD").toUpperCase()
                                  return (
                                    <div
                                      key={item?._id}
                                      className="flex items-center justify-between text-sm border border-violet-100 rounded-md px-3 py-2 bg-white/90"
                                    >
                                      <div className="min-w-0">
                                        <div className="font-medium text-gray-900 truncate">
                                          {item?.productName || "Gift product"}
                                        </div>
                                        <div className="text-xs text-gray-600">
                                          Qty: {item?.quantity || 0}
                                          {item?.orderNumber ? ` · #${item.orderNumber}` : ""}
                                        </div>
                                      </div>
                                      <span
                                        className={`text-[11px] px-2 py-1 rounded font-semibold shrink-0 ml-2 ${
                                          loadStatus === "LOADED"
                                            ? "bg-green-100 text-green-700"
                                            : "bg-amber-100 text-amber-700"
                                        }`}
                                      >
                                        {loadStatus === "LOADED" ? "Loaded" : "Pending load"}
                                      </span>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )}

                        {!linkedAgriLoading &&
                          !selectedOrder?.isAgriSalesOrder &&
                          !selectedOrder?.details?.isRamAgriProduct &&
                          linkedRamAgriInputItems.length > 0 &&
                          (() => {
                            const hasPendingLoad = linkedAgriItems.some(
                              (item) => String(item?.agriLoadStatus || "PENDING_LOAD").toUpperCase() !== "LOADED"
                            )
                            const orderStatusUpper = String(selectedOrder?.orderStatus || "").toUpperCase()
                            const dispatchStatusUpper = String(
                              selectedOrder?.details?.dispatchStatus || selectedOrder?.dispatchStatus || ""
                            ).toUpperCase()
                            const isDispatchedOrder =
                              orderStatusUpper === "DISPATCH_PROCESS" ||
                              orderStatusUpper === "DISPATCHED" ||
                              dispatchStatusUpper === "DISPATCHED"
                            const dispatchHistory = selectedOrder?.details?.dispatchHistory || []
                            const latestDispatch = dispatchHistory.length
                              ? dispatchHistory[dispatchHistory.length - 1]
                              : null
                            const hasVehicleOrDriver =
                              Boolean(latestDispatch?.dispatch?.vehicleName || latestDispatch?.vehicleName) ||
                              Boolean(latestDispatch?.dispatch?.driverName || latestDispatch?.driverName)
                            const showBlinkAlert = hasPendingLoad && isDispatchedOrder && hasVehicleOrDriver
                            return (
                              <div
                                className={`rounded-lg border p-3 ${
                                  showBlinkAlert
                                    ? "bg-amber-50 border-amber-300"
                                    : hasPendingLoad
                                    ? "bg-amber-50/60 border-amber-200"
                                    : "bg-white border-gray-200"
                                }`}
                              >
                                <div className="flex items-center justify-between mb-2">
                                  <h3 className="font-medium text-gray-900 text-sm">Agri Inputs Products</h3>
                                  {showBlinkAlert && (
                                    <span className="text-[11px] px-2 py-1 rounded bg-red-100 text-red-700 font-semibold animate-pulse">
                                      Dispatch Done - Agri Load Pending
                                    </span>
                                  )}
                                </div>
                                <div className="space-y-2">
                                  {linkedRamAgriInputItems.map((item) => {
                                    const loadStatus = String(item?.agriLoadStatus || "PENDING_LOAD").toUpperCase()
                                    return (
                                      <div
                                        key={item?._id}
                                        className="flex items-center justify-between text-sm border rounded-md px-3 py-2 bg-gray-50"
                                      >
                                        <div className="min-w-0">
                                          <div className="font-medium text-gray-900 truncate">
                                            {item?.productName || `${item?.ramAgriCropName || ""} ${item?.ramAgriVarietyName || ""}`.trim()}
                                          </div>
                                          <div className="text-xs text-gray-600">
                                            Qty: {item?.quantity || 0} | Rate: ₹{item?.rate || 0} | Amount: ₹{Number(item?.totalAmount || (Number(item?.quantity || 0) * Number(item?.rate || 0))).toLocaleString()}
                                          </div>
                                        </div>
                                        <span
                                          className={`text-[11px] px-2 py-1 rounded font-semibold ${
                                            loadStatus === "LOADED"
                                              ? "bg-green-100 text-green-700"
                                              : "bg-amber-100 text-amber-700"
                                          }`}
                                        >
                                          {loadStatus === "LOADED" ? "Loaded" : "Pending Load"}
                                        </span>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            )
                          })()}

                        {/* Farm Ready Date History */}
                        {selectedOrder?.details?.farmReadyDateChanges &&
                          selectedOrder?.details?.farmReadyDateChanges.length > 0 && (
                            <div className="bg-amber-50 rounded-lg p-3 border border-amber-200">
                              <h3 className="font-medium text-amber-900 mb-2 flex items-center text-sm">
                                <span className="mr-1">🌾</span>
                                Farm Ready Date History
                              </h3>
                              <div className="space-y-1">
                                {(selectedOrder.details.farmReadyDateChanges || []).map(
                                  (change, index) => (
                                    <div
                                      key={index}
                                      className={`flex items-center justify-between p-2 rounded text-sm ${
                                        index === 0 ? "bg-amber-100" : "bg-white"
                                      }`}>
                                      <div className="flex-1">
                                        <div className="flex items-center justify-between">
                                          <span className="font-medium text-amber-900">
                                            {change.newDate
                                              ? formatOrderDateDisplay(change.newDate)
                                              : "Not set"}
                                          </span>
                                          {index === 0 && (
                                            <span className="text-xs bg-amber-200 text-amber-800 px-2 py-1 rounded-full ml-2">
                                              Latest
                                            </span>
                                          )}
                                        </div>
                                        {change.previousDate && (
                                          <div className="text-xs text-amber-700 mt-1">
                                            Changed from:{" "}
                                            {formatOrderDateDisplay(change.previousDate)}
                                          </div>
                                        )}
                                        {change.reason && (
                                          <div className="text-xs text-amber-600 mt-1">
                                            Reason: {change.reason}
                                          </div>
                                        )}
                                        {change.notes && (
                                          <div className="text-xs text-amber-600 mt-1">
                                            Notes: {change.notes}
                                          </div>
                                        )}
                                        {change.changedBy && (
                                          <div className="text-xs text-amber-600 mt-1">
                                            Changed by: {change.changedBy?.name || "Unknown User"}
                                          </div>
                                        )}
                                        <div className="text-xs text-amber-500 mt-1">
                                          {change.createdAt
                                            ? moment(change.createdAt).format(ORDER_DATETIME_DISPLAY)
                                            : ""}
                                        </div>
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        {/* Status History */}
                        {selectedOrder?.details?.statusChanges &&
                          selectedOrder?.details?.statusChanges.length > 0 && (
                            <div className="bg-brand-50 rounded-lg p-3 border border-brand-200">
                              <h3 className="font-medium text-brand-900 mb-2 flex items-center text-sm">
                                <span className="mr-1">📊</span>
                                Status Change History
                              </h3>
                              <div className="space-y-1">
                                {(selectedOrder.details.statusChanges || []).map(
                                  (change, index) => (
                                    <div
                                      key={index}
                                      className="bg-white p-2 rounded border text-sm">
                                      <div className="flex items-center justify-between mb-1">
                                        <span className="font-medium text-gray-900">
                                          {change.previousStatus} → {change.newStatus}
                                        </span>
                                        <span className="text-xs text-gray-500">
                                          {moment(change.changedAt).format(ORDER_DATETIME_DISPLAY)}
                                        </span>
                                      </div>
                                      {change.changedBy && (
                                        <div className="text-xs text-gray-600">
                                          Changed by: {change.changedBy.name}
                                        </div>
                                      )}
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        {/* Delivery Changes */}
                        {selectedOrder?.details?.deliveryChanges &&
                          selectedOrder?.details?.deliveryChanges.length > 0 && (
                            <div className="bg-green-50 rounded-lg p-4 border border-green-200">
                              <h3 className="font-medium text-green-900 mb-3 flex items-center">
                                <span className="mr-2">🚚</span>
                                Delivery Change History
                              </h3>
                              <div className="space-y-3">
                                {(selectedOrder.details.deliveryChanges || []).map(
                                  (change, index) => {
                                    const prevStartDay = change.previousDeliveryDate?.startDay
                                    const prevEndDay = change.previousDeliveryDate?.endDay
                                    const prevMonth = change.previousDeliveryDate?.month
                                    const prevYear = change.previousDeliveryDate?.year

                                    const newStartDay = change.newDeliveryDate?.startDay
                                    const newEndDay = change.newDeliveryDate?.endDay
                                    const newMonth = change.newDeliveryDate?.month
                                    const newYear = change.newDeliveryDate?.year

                                    return (
                                      <div key={index} className="bg-white p-3 rounded border">
                                        <div className="flex items-center justify-between mb-2">
                                          <span className="text-sm font-medium text-gray-900">
                                            Delivery Changed
                                          </span>
                                          <span className="text-xs text-gray-500">
                                            {formatOrderDateDisplay(change.changedAt)}
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 items-center">
                                          <div className="bg-red-50 px-3 py-2 rounded-md">
                                            <span className="text-red-500 line-through text-sm">
                                              {prevStartDay} - {prevEndDay} {prevMonth} {prevYear}
                                            </span>
                                          </div>
                                          <div className="flex justify-center">
                                            <span className="text-gray-400">→</span>
                                          </div>
                                          <div className="bg-green-50 px-3 py-2 rounded-md">
                                            <span className="text-green-600 font-medium text-sm">
                                              {newStartDay} - {newEndDay} {newMonth} {newYear}
                                            </span>
                                          </div>
                                        </div>
                                        {change.reasonForChange && (
                                          <div className="mt-2 text-sm text-gray-600 bg-gray-50 p-2 rounded-md">
                                            <span className="font-medium">Reason:</span>{" "}
                                            {change.reasonForChange}
                                          </div>
                                        )}
                                      </div>
                                    )
                                  }
                                )}
                              </div>
                            </div>
                          )}

                        {/* Dispatch History */}
                        {selectedOrder?.details?.dispatchHistory &&
                          selectedOrder?.details?.dispatchHistory.length > 0 && (
                            <div className="bg-brand-50 rounded-lg p-4 border border-brand-200">
                              <h3 className="font-medium text-brand-900 mb-3 flex items-center">
                                <span className="mr-2">🚚</span>
                                Dispatch History
                              </h3>
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                                <div className="text-center">
                                  <div className="text-sm text-gray-500">Total Plants</div>
                                  <div className="text-xl font-bold text-gray-900">
                                    {selectedOrderCounts.total?.toLocaleString()}
                                  </div>
                                </div>
                                <div className="text-center">
                                  <div className="text-sm text-gray-500">Dispatched Plants</div>
                                  <div className="text-xl font-bold text-brand-600">
                                    {selectedOrderDispatchStats.dispatchedPlants?.toLocaleString()}
                                  </div>
                                </div>
                                <div className="text-center">
                                  <div className="text-sm text-gray-500">Remaining to Dispatch</div>
                                  <div className="text-xl font-bold text-orange-600">
                                    {selectedOrderDispatchStats.remainingToDispatch?.toLocaleString()}
                                  </div>
                                </div>
                              </div>
                              <div className="space-y-2">
                                {(selectedOrder.details.dispatchHistory || []).map(
                                  (dispatchItem, dispatchIndex) => (
                                    <div key={dispatchIndex} className="bg-white p-3 rounded border">
                                      <div className="flex items-center justify-between mb-1">
                                        <span className="text-sm font-medium text-brand-600">
                                          {dispatchItem.quantity} plants dispatched
                                        </span>
                                        <span className="text-xs text-gray-500">
                                          {dispatchItem.date
                                            ? moment(dispatchItem.date).format(ORDER_DATETIME_DISPLAY)
                                            : "N/A"}
                                        </span>
                                      </div>
                                      <div className="text-sm text-gray-600">
                                        <span className="font-medium">Remaining after dispatch:</span>{" "}
                                        {dispatchItem.remainingAfterDispatch} plants
                                      </div>
                                      <div className="flex flex-wrap gap-2 mt-2">
                                        {dispatchItem.dispatchId && (
                                          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                                            Dispatch ID: {dispatchItem.dispatchId}
                                          </span>
                                        )}
                                        {dispatchItem.processedBy && (
                                          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                                            Processed by: {dispatchItem.processedBy.name}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        {/* Return History */}
                        {selectedOrder?.details?.returnHistory &&
                          selectedOrder?.details?.returnHistory.length > 0 && (
                            <div className="bg-red-50 rounded-lg p-4 border border-red-200">
                              <h3 className="font-medium text-red-900 mb-3 flex items-center">
                                <span className="mr-2">🔄</span>
                                Plant Return History
                              </h3>
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                                <div className="text-center">
                                  <div className="text-sm text-gray-500">Total Plants</div>
                                  <div className="text-xl font-bold text-gray-900">
                                    {selectedOrderCounts.total?.toLocaleString()}
                                  </div>
                                </div>
                                <div className="text-center">
                                  <div className="text-sm text-gray-500">Returned Plants</div>
                                  <div className="text-xl font-bold text-red-600">
                                    {selectedOrder["returned Plants"]?.toLocaleString()}
                                  </div>
                                </div>
                                <div className="text-center">
                                  <div className="text-sm text-gray-500">Net with farmer</div>
                                  <div className="text-xl font-bold text-green-600">
                                    {selectedOrderDispatchStats.netWithFarmer?.toLocaleString()}
                                  </div>
                                </div>
                              </div>
                              <div className="space-y-2">
                                {(selectedOrder.details.returnHistory || []).map(
                                  (returnItem, returnIndex) => (
                                    <div key={returnIndex} className="bg-white p-3 rounded border">
                                      <div className="flex items-center justify-between mb-1">
                                        <span className="text-sm font-medium text-red-600">
                                          {returnItem.quantity} plants returned
                                        </span>
                                        <span className="text-xs text-gray-500">
                                          {returnItem.date
                                            ? formatOrderDateDisplay(returnItem.date)
                                            : "N/A"}
                                        </span>
                                      </div>
                                      {returnItem.reason && (
                                        <div className="text-sm text-gray-600">
                                          <span className="font-medium">Reason:</span>{" "}
                                          {returnItem.reason}
                                        </div>
                                      )}
                                      <div className="flex flex-wrap gap-2 mt-2">
                                        {returnItem.dispatchId && (
                                          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                                            Dispatch ID: {returnItem.dispatchId}
                                          </span>
                                        )}
                                        {returnItem.processedBy && (
                                          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                                            Processed by: {returnItem.processedBy.name}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        {(selectedOrder?.details?._id || selectedOrder?.details?.orderid) && (
                          <div className="pt-2 border-t border-gray-100">
                            <h3 className="text-sm font-medium text-gray-900 mb-2 flex items-center">
                              <span className="mr-1">📋</span>
                              Recent activity
                              <button
                                type="button"
                                onClick={() => setActiveTab("activity")}
                                className="ml-2 text-xs text-brand-600 hover:text-brand-800 font-normal"
                              >
                                View full timeline →
                              </button>
                            </h3>
                            <OrderTimeline
                              orderId={
                                selectedOrder.details._id || selectedOrder.details.orderid
                              }
                              orderDomain={
                                selectedOrder?.isAgriSalesOrder ||
                                selectedOrder?.details?.isRamAgriProduct
                                  ? "AGRI"
                                  : "PLANT"
                              }
                              limit={8}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {activeTab === "payments" && (
                      <div className="space-y-2">
                        <Accordion defaultExpanded sx={{ boxShadow: "none", border: "1px solid #e5e7eb", borderRadius: 1, "&:before": { display: "none" } }}>
                          <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: "#f9fafb", minHeight: 48 }}>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
                              <Typography variant="subtitle2" fontWeight={600} color="text.primary">Payment Status</Typography>
                              <Typography variant="body2" color="text.secondary">Total: ₹{paymentSummary?.total?.toLocaleString()} · Paid: ₹{paymentSummary?.paid?.toLocaleString()} · Balance: ₹{paymentSummary?.balance?.toLocaleString()}</Typography>
                            </Box>
                          </AccordionSummary>
                          <AccordionDetails sx={{ py: 1 }}>
                            <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
                              <Box><Typography variant="caption" color="text.secondary">Total</Typography><Typography fontWeight={600}>₹{paymentSummary?.total?.toLocaleString()}</Typography></Box>
                              <Box><Typography variant="caption" color="text.secondary">Paid</Typography><Typography fontWeight={600} color="success.main">₹{paymentSummary?.paid?.toLocaleString()}</Typography></Box>
                              <Box><Typography variant="caption" color="text.secondary">Balance</Typography><Typography fontWeight={600} color={paymentSummary?.balance > 0 ? "warning.main" : "text.primary"}>₹{paymentSummary?.balance?.toLocaleString()}</Typography></Box>
                            </Box>
                          </AccordionDetails>
                        </Accordion>

                        <Accordion
                          expanded={expandedAddPaymentAccordion}
                          onChange={(_, expanded) => {
                            setExpandedAddPaymentAccordion(expanded)
                            if (expanded) {
                              if (!showPaymentForm) initializePaymentForm()
                              setShowPaymentForm(true)
                            } else {
                              setShowPaymentForm(false)
                            }
                          }}
                          sx={{ boxShadow: "none", border: "1px solid #e5e7eb", borderRadius: 1, "&:before": { display: "none" } }}
                        >
                          <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: "#f0fdf4", minHeight: 48 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", pr: 1, flexWrap: "wrap", gap: 1 }}>
                              <Typography variant="subtitle2" fontWeight={600} color="success.dark">Add Payment</Typography>
                              {canAddPayment && (
                                <>
                                  {hasActiveQR && (
                                    <button
                                      type="button"
                                      onClick={(e) => { e.stopPropagation(); openStoredPaymentQR(); }}
                                      className="bg-teal-600 text-white px-3 py-1 rounded-lg hover:bg-teal-700 text-sm"
                                    >
                                      Show Payment QR
                                    </button>
                                  )}
                                  {paymentSummary?.balance > 0 && !hasActiveQR && (
                                    <button
                                      type="button"
                                      disabled={generateQRLoading}
                                      onClick={(e) => { e.stopPropagation(); handleGeneratePaymentQR(); }}
                                      className="bg-teal-600 text-white px-3 py-1 rounded-lg hover:bg-teal-700 text-sm disabled:opacity-50"
                                    >
                                      {generateQRLoading ? "Generating…" : "Generate Payment QR"}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); openAddPaymentForm() }}
                                    className="bg-green-500 text-white px-3 py-1 rounded-lg hover:bg-green-600 text-sm"
                                  >
                                    + Add Payment
                                    {isOfficeAdmin && <span className="ml-1 text-xs">(PENDING only)</span>}
                                  </button>
                                </>
                              )}
                            </Box>
                          </AccordionSummary>
                          <AccordionDetails sx={{ bgcolor: "#f9fafb", borderTop: "1px solid #e5e7eb" }}>
                        <div className="relative overflow-hidden rounded-lg">
                          {(paymentReceiptBusy || upiOcrLoading) && (
                            <div
                              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white/85 p-4 text-center backdrop-blur-sm"
                              aria-busy="true"
                            >
                              <CircularProgress size={36} />
                              <Typography variant="body2" fontWeight={700}>
                                {upiOcrLoading ? "Reading receipt…" : "Uploading receipt…"}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                Form locked until upload and scan finish
                              </Typography>
                            </div>
                          )}
                        <CompactPaymentForm
                          order={selectedOrder?.details || selectedOrder}
                          user={user}
                          balanceDue={paymentSummary?.balance || 0}
                          walletData={walletData}
                          dealerWalletData={dealerWalletData}
                          isDealer={isDealer}
                          loading={loading || paymentReceiptBusy || upiOcrLoading}
                          onUploadReceiptFile={uploadPaymentReceiptFiles}
                          onApplyOcr={applyOcrToPaymentDraft}
                          onSubmit={(payments) =>
                            handleAddPaymentsBatch(selectedOrder.details.orderid, payments)
                          }
                        />
                        <div className="flex items-center justify-end space-x-2 mt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowPaymentForm(false)
                              setExpandedAddPaymentAccordion(false)
                            }}
                            className="px-3 py-1.5 text-xs text-gray-600 border rounded-lg hover:bg-gray-50">
                            Cancel
                          </button>
                        </div>
                        </div>
                          </AccordionDetails>
                        </Accordion>

                        <Accordion defaultExpanded sx={{ boxShadow: "none", border: "1px solid #e5e7eb", borderRadius: 1, "&:before": { display: "none" } }}>
                          <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: "#fafafa", minHeight: 48 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", pr: 1 }}>
                              <Typography variant="subtitle2" fontWeight={600} color="text.primary">
                                Payment History {(selectedOrder?.details?.payment || []).length > 0 && `(${(selectedOrder.details.payment || []).length})`}
                              </Typography>
                              {canAddPayment && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); openAddPaymentForm() }}
                                  className="text-green-600 hover:text-green-700 text-sm font-medium"
                                >
                                  + Add Payment
                                </button>
                              )}
                            </Box>
                          </AccordionSummary>
                          <AccordionDetails sx={{ p: 0 }}>
                            {selectedOrder?.details?.payment && selectedOrder.details.payment.length > 0 ? (
                              <div className="divide-y">
                                {(selectedOrder.details.payment || []).map((payment, pIndex) => {
                                  const bankPres = getStatementMatchPresentation(payment)
                                  const iciciRef = payment?.merchantTranId || payment?.qrReferenceId
                                  const refLine =
                                    payment.utrNumber ||
                                    payment.transactionId ||
                                    payment.chequeNumber ||
                                    iciciRef ||
                                    ""
                                  const showVerifyIcici =
                                    iciciRef &&
                                    String(iciciRef).trim() !== "" &&
                                    (String(payment.modeOfPayment || "").toUpperCase().includes("UPI") ||
                                      String(payment.modeOfPayment || "").toUpperCase().includes("QR"))
                                  const payId = payment?._id != null ? String(payment._id) : String(pIndex)
                                  // Only a saved payment carrying a reference can be looked up
                                  // in the statement; a discount or wallet entry never reaches
                                  // the bank at all.
                                  const canCheckBank =
                                    hasPaymentAccess &&
                                    Boolean(payment?._id) &&
                                    Number(payment?.paidAmount) > 0 &&
                                    !payment?.isWalletPayment &&
                                    !payment?.isDiscount &&
                                    String(payment?.modeOfPayment || "") !== "Discount" &&
                                    Boolean(
                                      String(payment?.utrNumber || "").trim() ||
                                        String(payment?.transactionId || "").trim() ||
                                        String(payment?.chequeNumber || "").trim()
                                    ) &&
                                    payment?.bankVerificationStatus !== "BANK_VERIFIED"
                                  const bankCheckOutcome = bankCheckOutcomes[payId]
                                  const bankCheckShape = checkOutcomeAsPaymentShape(bankCheckOutcome)
                                  const bankCheckPres = bankCheckShape
                                    ? getStatementMatchPresentation(bankCheckShape)
                                    : null
                                  const receiptUrls = orderPaymentReceiptUrls(payment)
                                    .map(resolvePaymentMediaUrl)
                                    .filter(Boolean)
                                  return (
                                    <div key={pIndex} className="p-3 hover:bg-gray-50 flex flex-col gap-1.5">
                                      <div className="flex items-center justify-between flex-wrap gap-2">
                                        <div className="flex items-center flex-wrap gap-2">
                                          <span className="text-base font-semibold text-gray-900">₹{payment.paidAmount}</span>
                                          <span className="text-xs text-gray-500">{payment.modeOfPayment}</span>
                                          <span className={`px-2 py-0.5 text-xs rounded-full ${payment.paymentStatus === "COLLECTED" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
                                            {payment.paymentStatus}
                                          </span>
                                          {payment.isWalletPayment && <span className="px-2 py-0.5 text-xs rounded-full bg-brand-100 text-brand-700">Wallet</span>}
                                          <span className="text-xs text-gray-500">{formatOrderDateDisplay(payment.paymentDate)}</span>
                                        </div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                          {showVerifyIcici && (
                                            <button
                                              type="button"
                                              disabled={verifyIciciLoadingPaymentId === payId}
                                              onClick={() => handleVerifyIciciForPayment(payment)}
                                              className="text-xs font-medium px-2 py-1 rounded border border-teal-600 text-teal-700 hover:bg-teal-50 disabled:opacity-50"
                                            >
                                              {verifyIciciLoadingPaymentId === payId ? "Checking…" : "Verify with ICICI"}
                                            </button>
                                          )}
                                          {canCheckBank && (
                                            <button
                                              type="button"
                                              disabled={bankCheckLoadingPaymentId === payId}
                                              onClick={() => handleCheckBankForPayment(payment)}
                                              title="Match this reference and amount against the bank statement"
                                              className="text-xs font-medium px-2 py-1 rounded border border-indigo-600 text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                                            >
                                              {bankCheckLoadingPaymentId === payId ? "Checking…" : "Check bank"}
                                            </button>
                                          )}
                                          {canAddPayment && (
                                            <button
                                              type="button"
                                              onClick={() => openAddPaymentForm()}
                                              className="text-xs text-green-600 hover:text-green-700 font-medium"
                                            >
                                              + Add payment
                                            </button>
                                          )}
                                          {hasPaymentAccess &&
                                            !isDealer &&
                                            !selectedOrder?.isAgriSalesOrder &&
                                            !selectedOrder?.details?.isRamAgriProduct &&
                                            !selectedOrder?.details?.dealerOrder &&
                                            payment?._id &&
                                            transferableFarmerPlantPayments([payment]).length === 1 && (
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setPaymentTransferSourceId(String(selectedOrder.details.orderid))
                                                  setPaymentTransferPaymentId(String(payment._id))
                                                  setPaymentTransferOpen(true)
                                                }}
                                                className="rounded-md border border-amber-600 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-950 shadow-sm hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                                              >
                                                Order transfer
                                              </button>
                                            )}
                                        </div>
                                      </div>
                                      <div className="text-xs">
                                        <span className={bankPres.className}>{bankPres.label}</span>
                                        {bankCheckPres && (
                                          <span className="ml-2 text-[11px] text-gray-500">
                                            just checked:{" "}
                                            <span className={bankCheckPres.className}>
                                              {bankCheckPres.label}
                                            </span>
                                          </span>
                                        )}
                                      </div>
                                      {bankCheckOutcome?.message ? (
                                        <div className="text-[11px] text-gray-600">
                                          {bankCheckOutcome.message}
                                        </div>
                                      ) : null}
                                      {refLine ? (
                                        <div className="text-[11px] text-gray-600 break-all">
                                          Ref: {refLine}
                                        </div>
                                      ) : null}
                                      {receiptUrls.length > 0 ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPaymentAttachModal({
                                              title: `Payment ₹${payment.paidAmount} · ${payment.modeOfPayment || "—"}`,
                                              urls: receiptUrls,
                                            })
                                          }
                                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 hover:underline w-fit"
                                        >
                                          <FileImage className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                          View screenshot{receiptUrls.length > 1 ? ` (${receiptUrls.length})` : ""}
                                        </button>
                                      ) : null}
                                      {payment.remark && <div className="w-full text-xs text-gray-600">Remark: {payment.remark}</div>}
                                    </div>
                                  )
                                })}
                              </div>
                            ) : (
                              <Box sx={{ p: 2, textAlign: "center" }}>
                                <Typography variant="body2" color="text.secondary">No payments yet.</Typography>
                                {canAddPayment && (
                                  <button
                                    type="button"
                                    onClick={() => openAddPaymentForm()}
                                    className="mt-2 text-green-600 hover:text-green-700 text-sm font-medium"
                                  >
                                    + Add Payment
                                  </button>
                                )}
                              </Box>
                            )}
                          </AccordionDetails>
                        </Accordion>
                      </div>
                    )}

                    {activeTab === "edit" &&
                      canEditOrderCore &&
                      selectedOrder &&
                      !isRamAgriOrderRow(selectedOrder) && (
                      <OrderEditPanel
                        selectedOrder={selectedOrder}
                        selectedOrderCounts={selectedOrderCounts}
                        updatedObject={updatedObject}
                        setUpdatedObject={setUpdatedObject}
                        quantityDeltaInput={quantityDeltaInput}
                        setQuantityDeltaInput={setQuantityDeltaInput}
                        editBaseQuantity={editBaseQuantity}
                        editFinalQuantity={editFinalQuantity}
                        quantityDeltaParsed={quantityDeltaParsed}
                        orderEditHasChanges={orderEditHasChanges}
                        isPlantOrderEdit={isPlantOrderEdit}
                        canEditPlantSubtype={canEditPlantSubtype}
                        canReassignSalesPerson={canReassignSalesPerson}
                        canEditOrderPlantQuantity={canEditOrderPlantQuantity}
                        isSuperAdmin={isSuperAdmin}
                        pendingRateRequest={pendingRateRequest}
                        orderEditSubtypes={orderEditSubtypes}
                        orderEditSubtypesLoading={orderEditSubtypesLoading}
                        orderEditTrays={orderEditTrays}
                        orderEditTraysLoading={orderEditTraysLoading}
                        nurserySiteEditOptions={nurserySiteEditOptions}
                        salesPeople={salesPeople}
                        slots={slots}
                        slotsLoading={slotsLoading}
                        getSlotDetailsForDate={getSlotDetailsForDate}
                        handleOrderEditPlantSubtypeChange={handleOrderEditPlantSubtypeChange}
                        handleInputChange={handleInputChange}
                        modalContextRefreshing={modalContextRefreshing}
                        patchLoading={patchLoading}
                        onRefresh={() => void refreshOrderModalContext({ resetEditForm: true })}
                        onDiscard={() => {
                          if (selectedOrder) {
                            setUpdatedObject(
                              buildOrderEditState(selectedOrder, {
                                resolvePlantCounts,
                                canEditPlantSubtype
                              })
                            )
                          }
                          setQuantityDeltaInput("")
                        }}
                        onSaveValidated={(payloadForSave, changeLines) => {
                          setConfirmDialog({
                            open: true,
                            title: "Confirm Order Changes",
                            description: `Are you sure you want to update this order?\n\nChanges:\n${changeLines.join("\n")}`,
                            onConfirm: () => {
                              setConfirmDialog((d) => ({ ...d, open: false }))
                              pacthOrders(payloadForSave, selectedOrder)
                            }
                          })
                        }}
                        editBookForExpanded={editBookForExpanded}
                        setEditBookForExpanded={setEditBookForExpanded}
                      />
                    )}

                    {activeTab === "sowingDetails" && showOrderSowingDetailsTab && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-medium text-gray-900">Sowing Details</h3>
                        <OrderSowingDetailsPanel
                          orderMongoId={selectedOrder?.details?.orderid}
                          plantsBooked={
                            selectedOrderCounts?.total ??
                            selectedOrder?.details?.totalPlants ??
                            0
                          }
                          sowingDone={Boolean(selectedOrder?.details?.sowingDone)}
                          sowingDoneAt={selectedOrder?.details?.sowingDoneAt}
                          sowingDoneRequestId={selectedOrder?.details?.sowingDoneRequestId}
                          sowingCoverSources={selectedOrder?.details?.sowingCoverSources}
                          sowingCoverReversedAt={selectedOrder?.details?.sowingCoverReversedAt}
                          sowingPartialCover={selectedOrder?.details?.sowingPartialCover}
                          leftoverFromIncomplete={Boolean(selectedOrder?.details?.leftoverFromIncomplete)}
                          sowBatchLinks={selectedOrder?.details?.sowBatchLinks}
                          sowingDispatchFrom={selectedOrder?.details?.sowingDispatchFrom}
                          sowingPlan={selectedOrder?.details?.sowingPlan}
                          plantId={selectedOrder?.details?.plantID}
                          subtypeId={selectedOrder?.details?.plantSubtypeID}
                          deliveryDate={selectedOrder?.details?.deliveryDate}
                          bookingSlotId={
                            selectedOrder?.details?.bookingSlot?.slotId ||
                            selectedOrder?.details?.bookingSlot?._id ||
                            selectedOrder?.details?.bookingSlot?.id ||
                            null
                          }
                          canEdit={canOrderSowEntry}
                          onUpdated={() =>
                            void refreshOrderModalContext({ resetEditForm: false })
                          }
                        />
                      </div>
                    )}

                    {activeTab === "remarks" && (
                      <div className="space-y-6">
                        <h3 className="text-lg font-medium text-gray-900">Order Remarks</h3>

                        {(selectedOrder?.details?.voiceNotes || []).length > 0 && (
                          <div className="bg-gray-50 rounded-lg p-4">
                            <h4 className="font-medium text-gray-900 mb-3">Voice Notes</h4>
                            <VoiceNoteList notes={selectedOrder.details.voiceNotes} />
                          </div>
                        )}

                        {selectedOrder?.details?.orderRemarks &&
                          selectedOrder?.details?.orderRemarks.length > 0 && (
                            <div className="bg-gray-50 rounded-lg p-4">
                              <h4 className="font-medium text-gray-900 mb-3">Existing Remarks</h4>
                              <div className="space-y-2">
                                {(selectedOrder.details.orderRemarks || []).map(
                                  (remark, remarkIndex) => (
                                    <div key={remarkIndex} className="bg-white p-3 rounded border">
                                      <div className="text-sm text-gray-700">{remark}</div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          )}

                        {!isAccountantAssistant && (
                        <div className="bg-white rounded-lg border p-4">
                          <h4 className="font-medium text-gray-900 mb-3">Add New Remark</h4>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              placeholder="Enter a new remark..."
                              value={newRemark}
                              onChange={(e) => setNewRemark(e.target.value)}
                              className="flex-grow px-3 py-2 border rounded-lg focus:ring-2 focus:ring-brand-500"
                            />
                            <button
                              onClick={() => handleAddRemark(selectedOrder.details.orderid)}
                              disabled={!newRemark.trim()}
                              className="px-4 py-2 bg-brand-500 text-white rounded-lg hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed">
                              Add Remark
                            </button>
                          </div>
                        </div>
                        )}
                      </div>
                    )}

                    {activeTab === "dispatchTrail" && (
                      <div className="space-y-6">
                        <h3 className="text-lg font-medium text-gray-900 flex items-center">
                          <span className="mr-2">🚚</span>
                          Dispatch Trail
                        </h3>
                        <OrderCollectionEntries orderMongoId={selectedOrder?.details?.orderid} />

                        {selectedOrder?.details?.dispatchHistory &&
                        selectedOrder?.details?.dispatchHistory.length > 0 ? (
                          <>
                            {/* Summary Cards */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                                <div className="text-sm text-gray-500 mb-1">Total Order Plants</div>
                                <div className="text-2xl font-bold text-gray-900">
                                  {selectedOrderCounts.total?.toLocaleString()}
                                </div>
                              </div>
                              <div className="bg-brand-50 rounded-lg p-4 border border-brand-200">
                                <div className="text-sm text-brand-600 mb-1">Total Dispatched</div>
                                <div className="text-2xl font-bold text-brand-900">
                                  {selectedOrderDispatchStats.dispatchedPlants?.toLocaleString()}
                                </div>
                                <div className="text-xs text-brand-600 mt-1">
                                  in {selectedOrder.details.dispatchHistory.length} dispatch{selectedOrder.details.dispatchHistory.length > 1 ? 'es' : ''}
                                </div>
                              </div>
                              <div className="bg-orange-50 rounded-lg p-4 border border-orange-200">
                                <div className="text-sm text-orange-600 mb-1">Remaining to Dispatch</div>
                                <div className="text-2xl font-bold text-orange-900">
                                  {selectedOrderDispatchStats.remainingToDispatch?.toLocaleString()}
                                </div>
                                <div className="text-xs text-orange-600 mt-1">
                                  {selectedOrderDispatchStats.remainingToDispatch > 0 ? "Pending dispatch" : "Fully dispatched"}
                                </div>
                              </div>
                            </div>

                            {/* Dispatch Timeline */}
                            <div className="bg-white rounded-lg border">
                              <div className="p-3 border-b bg-brand-50">
                                <h4 className="font-medium text-brand-900 text-sm">Dispatch Timeline</h4>
                              </div>
                              <div className="p-4 space-y-4">
                                {(selectedOrder.details.dispatchHistory || []).map(
                                  (dispatchItem, dispatchIndex) => (
                                    <div 
                                      key={dispatchIndex} 
                                      className="relative pl-8 pb-6 border-l-2 border-brand-300 last:border-l-0 last:pb-0">
                                      {/* Timeline dot */}
                                      <div className="absolute left-0 top-0 -ml-2 w-4 h-4 bg-brand-600 rounded-full border-2 border-white"></div>
                                      
                                      <div className="bg-brand-50 p-4 rounded-lg border border-brand-200">
                                        <div className="flex items-center justify-between mb-3">
                                          <div className="flex items-center gap-2">
                                            <span className="text-sm font-semibold text-brand-900">
                                              Dispatch #{dispatchIndex + 1}
                                            </span>
                                            <span className="px-2 py-1 bg-brand-200 text-brand-800 rounded text-xs font-medium">
                                              {dispatchItem.quantity?.toLocaleString()} plants
                                            </span>
                                          </div>
                                          <span className="text-xs text-gray-600">
                                            {dispatchItem.date
                                              ? moment(dispatchItem.date).format(ORDER_DATETIME_DISPLAY)
                                              : "N/A"}
                                          </span>
                                        </div>

                                        {dispatchItem.invoiceNumber && (
                                          <div className="mb-2 text-xs font-mono font-semibold text-stone-800">
                                            Invoice: {dispatchItem.invoiceNumber}
                                          </div>
                                        )}

                                        {/* Dispatch Details */}
                                        {dispatchItem.dispatch && (
                                          <div className="bg-white p-3 rounded border border-brand-100 mb-3">
                                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                                              <div>
                                                <span className="text-gray-500">Transport ID:</span>
                                                <div className="font-medium text-gray-900">
                                                  #{dispatchItem.dispatch.transportId}
                                                </div>
                                              </div>
                                              <div>
                                                <span className="text-gray-500">Driver:</span>
                                                <div className="font-medium text-gray-900">
                                                  {dispatchItem.dispatch.driverName}
                                                </div>
                                              </div>
                                              <div>
                                                <span className="text-gray-500">Vehicle:</span>
                                                <div className="font-medium text-gray-900">
                                                  {dispatchItem.dispatch.vehicleName}
                                                </div>
                                              </div>
                                            </div>
                                          </div>
                                        )}

                                        {/* Quantity Details */}
                                        <div className="grid grid-cols-2 gap-3 text-sm">
                                          <div className="bg-white p-2 rounded border border-gray-200">
                                            <span className="text-gray-500">Dispatched Quantity:</span>
                                            <div className="font-bold text-brand-600">
                                              {dispatchItem.quantity?.toLocaleString()} plants
                                            </div>
                                          </div>
                                          <div className="bg-white p-2 rounded border border-gray-200">
                                            <span className="text-gray-500">Remaining After:</span>
                                            <div className="font-bold text-orange-600">
                                              {dispatchItem.remainingAfterDispatch?.toLocaleString()} plants
                                            </div>
                                          </div>
                                        </div>

                                        {/* Processed By */}
                                        {dispatchItem.processedBy && (
                                          <div className="mt-3 pt-3 border-t border-brand-100">
                                            <div className="text-xs text-gray-600">
                                              <span className="font-medium">Processed by:</span>{" "}
                                              {dispatchItem.processedBy.name}
                                              {dispatchItem.processedBy.phoneNumber && 
                                                ` • ${dispatchItem.processedBy.phoneNumber}`}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="bg-gray-50 rounded-lg p-8 text-center border border-gray-200">
                            <div className="text-gray-400 text-4xl mb-3">📦</div>
                            <h4 className="text-lg font-medium text-gray-700 mb-2">No Dispatch History</h4>
                            <p className="text-gray-500 text-sm">
                              This order has not been dispatched yet.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {activeTab === "editHistory" && (
                      <div className="space-y-6">
                        <h3 className="text-lg font-medium text-gray-900 flex items-center">
                          <span className="mr-2">📝</span>
                          Order Edit History
                        </h3>

                        <p className="text-sm text-gray-500">
                          Field-level edits below. For the full unified timeline (payments, dispatch, status), open the{" "}
                          <button
                            type="button"
                            onClick={() => setActiveTab("activity")}
                            className="text-brand-600 hover:text-brand-800 font-medium"
                          >
                            Activity
                          </button>{" "}
                          tab.
                        </p>

                        {selectedOrder?.details?.orderEditHistory &&
                        selectedOrder?.details?.orderEditHistory.length > 0 ? (
                          <>
                            {/* Summary Card */}
                            <div className="bg-purple-50 rounded-lg p-4 border border-purple-200">
                              <div className="text-sm text-purple-600 mb-1">Total Edits Made</div>
                              <div className="text-2xl font-bold text-purple-900">
                                {selectedOrder.details.orderEditHistory.length}
                              </div>
                              <div className="text-xs text-purple-600 mt-1">
                                Changes to status, rate, quantity, delivery date, and sales person
                              </div>
                            </div>

                            {/* Rate Change Log — highlighted section */}
                            {(() => {
                              const rateEdits = (selectedOrder.details.orderEditHistory || []).filter(
                                (e) => e.field === "rate"
                              )
                              if (rateEdits.length === 0) return null
                              return (
                                <div className="bg-yellow-50 rounded-lg border border-yellow-200">
                                  <div className="p-3 border-b border-yellow-200 flex items-center gap-2">
                                    <span className="text-base">💰</span>
                                    <h4 className="font-semibold text-yellow-900 text-sm">
                                      Rate Change Log ({rateEdits.length})
                                    </h4>
                                  </div>
                                  <div className="divide-y divide-yellow-100">
                                    {rateEdits.map((edit, idx) => (
                                      <div key={idx} className="p-3 flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-3">
                                          <span className="text-red-500 line-through font-medium text-sm">
                                            ₹{edit.previousValue}
                                          </span>
                                          <span className="text-yellow-600">→</span>
                                          <span className="text-green-700 font-bold text-sm">
                                            ₹{edit.newValue}
                                          </span>
                                          {edit.notes?.includes("approved by Super Admin") && (
                                            <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700 text-xs font-medium">
                                              Approved
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-right">
                                          <div className="text-xs text-gray-500">
                                            {edit.createdAt
                                              ? moment(edit.createdAt).format(ORDER_DATETIME_DISPLAY)
                                              : "—"}
                                          </div>
                                          {edit.changedBy?.name && (
                                            <div className="text-xs text-gray-400">
                                              by {edit.changedBy.name}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )
                            })()}

                            {/* Edit Timeline */}
                            <div className="bg-white rounded-lg border">
                              <div className="p-3 border-b bg-purple-50">
                                <h4 className="font-medium text-purple-900 text-sm">Edit Timeline</h4>
                              </div>
                              <div className="p-4 space-y-4">
                                {(selectedOrder.details.orderEditHistory || []).map(
                                  (edit, editIndex) => {
                                    // Format the field name for display
                                    const fieldDisplayName = {
                                      orderStatus: "Order status",
                                      rate: "Rate per Plant",
                                      numberOfPlants: "Quantity",
                                      deliveryDate: "Delivery Date",
                                      bookingSlot: "Booking slot",
                                      "bookingSlot+deliveryDate": "Delivery slot",
                                      plantSubtype: "Plant subtype",
                                      salesPerson: "Sales person",
                                      orderPaymentStatus: "Payment status",
                                      notes: "Notes",
                                      farmReadyDate: "Farm ready date",
                                      dispatchDayKey: "Dispatch day",
                                      dispatchTargetDate: "Dispatch target",
                                      cavity: "Tray / cavity",
                                      expectedNursery: "Expected nursery",
                                      batchNumber: "Batch number",
                                      freightCharges: "Freight charges",
                                      deliveryChallanInvoiceNumber: "DC invoice label",
                                      remainingPlants: "Remaining plants",
                                      returnedPlants: "Returned plants",
                                      damagedPlants: "Damaged plants",
                                      additionalPlants: "Additional plants",
                                    }[edit.field] || edit.field;

                                    // Format values based on field type
                                    let previousValueDisplay = edit.previousValue;
                                    let newValueDisplay = edit.newValue;

                                    if (edit.field === "rate") {
                                      previousValueDisplay = `₹${edit.previousValue}`;
                                      newValueDisplay = `₹${edit.newValue}`;
                                    } else if (edit.field === "numberOfPlants") {
                                      previousValueDisplay = `${edit.previousValue} plants`;
                                      newValueDisplay = `${edit.newValue} plants`;
                                    } else if (edit.field === "deliveryDate") {
                                      previousValueDisplay = edit.previousValue 
                                        ? formatOrderDateDisplay(edit.previousValue)
                                        : "Not set";
                                      newValueDisplay = formatOrderDateDisplay(edit.newValue);
                                    } else if (edit.field === "orderStatus") {
                                      previousValueDisplay = orderStatusEnglishLabel(edit.previousValue);
                                      newValueDisplay = orderStatusEnglishLabel(edit.newValue);
                                    } else if (edit.field === "cavity") {
                                      const fmtCavity = (v) => {
                                        if (v == null || v === "") return "Not set"
                                        const label = getCavityDisplayLabel(v)
                                        if (label) return label
                                        const id = getCavityIdString(v)
                                        return id || String(v)
                                      }
                                      previousValueDisplay = fmtCavity(edit.previousValue)
                                      newValueDisplay = fmtCavity(edit.newValue)
                                    } else if (edit.field === "orderFor") {
                                      const fmtOf = (v) => {
                                        const of = normalizeOrderFor(v)
                                        if (!of) return "Not set"
                                        const loc = formatBookForLocation(of)
                                        const name = String(of.name || "").trim()
                                        if (name && loc) return `${name} (${loc})`
                                        return name || loc || "Not set"
                                      }
                                      previousValueDisplay = fmtOf(edit.previousValue)
                                      newValueDisplay = fmtOf(edit.newValue)
                                    } else if (
                                      edit.field === "bookingSlot+deliveryDate" ||
                                      (typeof edit.previousValue === "object" &&
                                        edit.previousValue !== null) ||
                                      (typeof edit.newValue === "object" && edit.newValue !== null)
                                    ) {
                                      previousValueDisplay = formatOrderEditHistoryValue(edit.previousValue)
                                      newValueDisplay = formatOrderEditHistoryValue(edit.newValue)
                                    }

                                    // Slot rollover stores { bookingSlot, deliveryDate }. Never pass that object to React.
                                    previousValueDisplay = formatOrderEditHistoryValue(previousValueDisplay)
                                    newValueDisplay = formatOrderEditHistoryValue(newValueDisplay)

                                    const isRateEntry = edit.field === "rate"

                                    return (
                                      <div 
                                        key={editIndex} 
                                        className={`relative pl-8 pb-6 last:pb-0 ${
                                          isRateEntry
                                            ? "border-l-2 border-yellow-400"
                                            : "border-l-2 border-purple-300 last:border-l-0"
                                        }`}>
                                        {/* Timeline dot */}
                                        <div className={`absolute left-0 top-0 -ml-2 w-4 h-4 rounded-full border-2 border-white ${isRateEntry ? "bg-yellow-500" : "bg-purple-600"}`}></div>
                                        
                                        <div className={`p-4 rounded-lg border ${isRateEntry ? "bg-yellow-50 border-yellow-300" : "bg-purple-50 border-purple-200"}`}>
                                          <div className="flex items-center justify-between mb-3">
                                            <div className="flex items-center gap-2">
                                              <span className={`text-sm font-semibold ${isRateEntry ? "text-yellow-900" : "text-purple-900"}`}>
                                                {isRateEntry ? "💰 " : ""}{fieldDisplayName} Changed
                                              </span>
                                              <span className={`px-2 py-1 rounded text-xs font-medium ${isRateEntry ? "bg-yellow-200 text-yellow-800" : "bg-purple-200 text-purple-800"}`}>
                                                Edit #{editIndex + 1}
                                              </span>
                                            </div>
                                            <span className="text-xs text-gray-600">
                                              {edit.createdAt
                                                ? moment(edit.createdAt).format(ORDER_DATETIME_DISPLAY)
                                                : "N/A"}
                                            </span>
                                          </div>

                                          {/* Change Details */}
                                          <div className={`bg-white p-3 rounded mb-3 border ${isRateEntry ? "border-yellow-200" : "border-purple-100"}`}>
                                            {edit.field === "salesPerson" ? (
                                              <div className="text-sm text-gray-800">
                                                {edit.notes ||
                                                  "Sales person updated (see order details for current assignee)."}
                                              </div>
                                            ) : edit.field === "orderStatus" ? (
                                              <div className="text-sm text-gray-800">
                                                <span className="text-red-700 line-through">
                                                  {previousValueDisplay}
                                                </span>
                                                <span className="mx-2 text-gray-500">→</span>
                                                <span className="text-green-700 font-medium">
                                                  {newValueDisplay}
                                                </span>
                                                {edit.notes ? (
                                                  <div className="text-xs text-gray-600 mt-2">{edit.notes}</div>
                                                ) : null}
                                              </div>
                                            ) : (
                                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                                                <div className="bg-red-50 px-3 py-2 rounded-md">
                                                  <div className="text-xs text-red-600 mb-1">Previous Value</div>
                                                  <span className="text-red-700 line-through text-sm font-medium">
                                                    {previousValueDisplay}
                                                  </span>
                                                </div>
                                                <div className="flex justify-center">
                                                  <span className="text-gray-400 text-xl">→</span>
                                                </div>
                                                <div className="bg-green-50 px-3 py-2 rounded-md">
                                                  <div className="text-xs text-green-600 mb-1">New Value</div>
                                                  <span className="text-green-700 font-bold text-sm">
                                                    {newValueDisplay}
                                                  </span>
                                                </div>
                                              </div>
                                            )}
                                          </div>

                                          {/* Notes */}
                                          {edit.notes && edit.field !== "salesPerson" && (
                                            <div className="bg-gray-50 p-2 rounded text-sm text-gray-700 mb-3">
                                              <span className="font-medium">Notes:</span> {edit.notes}
                                            </div>
                                          )}

                                          {/* Changed By */}
                                          {edit.changedBy && (
                                            <div className={`pt-3 border-t ${isRateEntry ? "border-yellow-200" : "border-purple-100"}`}>
                                              <div className="text-xs text-gray-600">
                                                <span className="font-medium">Changed by:</span>{" "}
                                                {edit.changedBy.name || "Unknown User"}
                                                {edit.changedBy.phoneNumber && 
                                                  ` • ${edit.changedBy.phoneNumber}`}
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  }
                                )}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="bg-gray-50 rounded-lg p-8 text-center border border-gray-200">
                            <div className="text-gray-400 text-4xl mb-3">📝</div>
                            <h4 className="text-lg font-medium text-gray-700 mb-2">No Edit History</h4>
                            <p className="text-gray-500 text-sm">
                              This order has not been edited yet.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <Dialog
        open={recentQtyEditsOpen}
        onClose={() => setRecentQtyEditsOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Recent quantity edits</DialogTitle>
        <DialogContent dividers>
          {recentPlantQuantityEdits.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No plant quantity edits found on the orders currently loaded. Load more orders or open a single order to see full edit history.
            </Typography>
          ) : (
            <Box sx={{ maxHeight: 420, overflow: "auto" }}>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] uppercase text-gray-500">
                    <th className="py-2 pr-2 font-semibold">When</th>
                    <th className="py-2 pr-2 font-semibold">Order</th>
                    <th className="py-2 pr-2 font-semibold">Farmer</th>
                    <th className="py-2 pr-2 font-semibold">Change</th>
                    <th className="py-2 font-semibold">By</th>
                  </tr>
                </thead>
                <tbody>
                  {recentPlantQuantityEdits.map((r) => (
                    <tr key={r.key} className="border-b border-gray-100 align-top">
                      <td className="py-1.5 pr-2 whitespace-nowrap text-gray-700">
                        {r.when ? moment(r.when).format(ORDER_DATETIME_DISPLAY) : "—"}
                      </td>
                      <td className="py-1.5 pr-2 font-semibold text-gray-900">#{r.orderRef}</td>
                      <td className="py-1.5 pr-2 text-gray-800 max-w-[140px] break-words">
                        {r.farmer}
                      </td>
                      <td className="py-1.5 pr-2 text-gray-800">
                        {Number(r.prev ?? 0).toLocaleString("en-IN")} →{" "}
                        {Number(r.next ?? 0).toLocaleString("en-IN")}
                      </td>
                      <td className="py-1.5 text-gray-600">{r.byName || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 2, pb: 2 }}>
          <Button
            onClick={() => setRecentQtyEditsOpen(false)}
            variant="contained"
            sx={{ textTransform: "none" }}
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={Boolean(quickRemarkRow)}
        onClose={() => {
          if (!quickRemarkSaving) closeQuickRemark()
        }}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>
          Remark · Order #{quickRemarkRow?.order}
        </DialogTitle>
        <DialogContent>
          <VoiceNoteList notes={quickRemarkRow?.details?.voiceNotes} className="mb-3" />
          {(quickRemarkRow?.details?.orderRemarks || []).length > 0 && (
            <div className="mb-3 max-h-40 overflow-y-auto space-y-1">
              {quickRemarkRow.details.orderRemarks.map((r, i) => (
                <div
                  key={i}
                  className="rounded border border-gray-200 bg-gray-50 px-2 py-1 text-xs text-gray-700">
                  {r}
                </div>
              ))}
            </div>
          )}
          {!isAccountantAssistant && (
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={2}
            size="small"
            label="New remark"
            value={quickRemarkText}
            onChange={(e) => setQuickRemarkText(e.target.value)}
            disabled={quickRemarkSaving}
            inputProps={{ maxLength: 500 }}
          />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 2, pb: 2 }}>
          <Button
            onClick={closeQuickRemark}
            disabled={quickRemarkSaving}
            sx={{ textTransform: "none" }}
          >
            {isAccountantAssistant ? "Close" : "Cancel"}
          </Button>
          {!isAccountantAssistant && (
          <Button
            onClick={() => void submitQuickRemark()}
            variant="contained"
            disabled={quickRemarkSaving || !quickRemarkText.trim()}
            sx={{ textTransform: "none" }}
          >
            {quickRemarkSaving ? "Saving…" : "Add remark"}
          </Button>
          )}
        </DialogActions>
      </Dialog>
      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        description={confirmDialog.description}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog((d) => ({ ...d, open: false }))}
      />
      <CollectionExcessPopup
        open={acceptCover.open}
        onClose={() => !acceptCover.saving && closeAcceptCover()}
        saving={acceptCover.saving}
        need={acceptCover.need}
        onCover={handleAcceptCover}
        onSow={handleAcceptSow}
        query={{
          plantId: acceptCover.row?.details?.plantID,
          subtypeId: acceptCover.subtypeChange
            ? acceptCover.pendingPatch?.plantSubtype
            : acceptCover.row?.details?.plantSubtypeID,
          deliveryDate:
            acceptCover.pendingPatch?.deliveryDate || acceptCover.row?.details?.deliveryDate,
          releaseOrderId:
            acceptCover.mode === "beforeDeliveryChange" || acceptCover.mode === "beforeQtyIncrease"
              ? acceptCover.row?.details?.orderid
              : "",
          plantName: String(acceptCover.row?.plantType || "").split(" -> ")[0] || "",
        }}
        {...(acceptCover.mode === "beforeDeliveryChange" && acceptCover.subtypeChange
          ? { coverLabel: "Cover and change subtype", allowNewSow: false }
          : acceptCover.mode === "beforeDeliveryChange"
          ? {
              coverLabel: "Cover and change date",
              requireFullCover: Boolean(acceptCover.preview?.ownSow?.sowed),
              blockWhenNoSowing: true,
            }
          : acceptCover.mode === "beforeQtyIncrease"
          ? {
              title: `Quantity increase +${fmtNum(acceptCover.qtyDelta || acceptCover.need || 0)} — pick sowing`,
              titleMr: `प्रमाण वाढ +${fmtNum(acceptCover.qtyDelta || acceptCover.need || 0)} — पेरणी निवडा`,
              coverLabel: "Cover increase from excess",
              sowLabel: "Save increase",
            }
          : acceptCover.mode === "accept"
          ? {
              title: "Accept order — cover from excess sowing?",
              titleMr: "ऑर्डर स्वीकार — जास्तीच्या पेरणीतून cover?",
            }
          : {})}
      />
      <OwnSowingDateChoice
        open={sowDateChoice.open}
        offsetDays={sowDateChoice.offsetDays}
        onClose={() => setSowDateChoice({ open: false, row: null, patch: null, offsetDays: 0 })}
        onKeep={() => {
          const { row, patch } = sowDateChoice
          setSowDateChoice({ open: false, row: null, patch: null, offsetDays: 0 })
          if (row && patch) pacthOrders({ ...patch, keepOwnSowing: true, __sowDateChosen: true }, row)
        }}
        onRelease={() => {
          const { row, patch } = sowDateChoice
          setSowDateChoice({ open: false, row: null, patch: null, offsetDays: 0 })
          if (row && patch) pacthOrders({ ...patch, releaseOwnSowing: true, __sowDateChosen: true }, row)
        }}
      />
      <Dialog
        open={statusRemarkDialog.open}
        onClose={() =>
          setStatusRemarkDialog((prev) => ({
            ...prev,
            open: false
          }))
        }
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>{statusRemarkDialog.title || "Enter remark"}</DialogTitle>
        <DialogContent>
          <Typography sx={{ mt: 0.5, mb: 1.5, color: "text.secondary", fontSize: "0.9rem" }}>
            {statusRemarkDialog.description || "Please enter a remark to continue."}
          </Typography>
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={3}
            label="Remark"
            value={statusRemarkDialog.remark}
            onChange={(e) =>
              setStatusRemarkDialog((prev) => ({
                ...prev,
                remark: e.target.value
              }))
            }
            placeholder="Type remark here..."
          />
        </DialogContent>
        <DialogActions sx={{ px: 2, pb: 2 }}>
          <Button
            variant="outlined"
            onClick={() =>
              setStatusRemarkDialog((prev) => ({
                ...prev,
                open: false
              }))
            }
            sx={{ textTransform: "none" }}
          >
            Close
          </Button>
          <Button
            variant="contained"
            onClick={async () => {
              const remarkText = (statusRemarkDialog.remark || "").trim()
              if (!remarkText) {
                Toast.error("Please enter a remark")
                return
              }
              const submitAction = statusRemarkDialog.onSubmit
              setStatusRemarkDialog((prev) => ({
                ...prev,
                open: false
              }))
              if (typeof submitAction === "function") {
                await submitAction(remarkText)
              }
            }}
            sx={{ textTransform: "none", fontWeight: 700 }}
          >
            {statusRemarkDialog.confirmLabel || "Apply"}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={clubDialogOpen}
        onClose={() => {
          setClubDialogOpen(false)
          setClubSuggestedGroups([])
        }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Club Ready Orders</DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.2, mt: 0.5 }}>
            <TextField
              label="Vehicle Capacity Max"
              type="number"
              size="small"
              value={clubCapacityMax}
              onChange={(e) => setClubCapacityMax(e.target.value)}
            />
            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
              <TextField
                label="Capacity Type"
                size="small"
                value={clubCapacityType}
                onChange={(e) => setClubCapacityType(e.target.value)}
              />
              <TextField
                label="Unit"
                size="small"
                value={clubCapacityUnit}
                onChange={(e) => setClubCapacityUnit(e.target.value)}
              />
            </Box>
            <Box sx={{ display: "flex", gap: 1 }}>
              <Button
                variant="outlined"
                onClick={handleSuggestClubGroups}
                disabled={clubLoading}
                sx={{ textTransform: "none" }}
              >
                {clubLoading ? "Suggesting..." : "Suggest Groups"}
              </Button>
              <Button
                variant="contained"
                onClick={handleSaveClubGroups}
                disabled={clubLoading || !clubSuggestedGroups.length}
                sx={{ textTransform: "none" }}
              >
                Save Groups
              </Button>
            </Box>
            {clubSuggestedGroups.length > 0 && (
              <Box sx={{ border: "1px solid #e5e7eb", borderRadius: 1.5, p: 1 }}>
                <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, mb: 0.6 }}>
                  Suggested Groups ({clubSuggestedGroups.length})
                </Typography>
                {clubSuggestedGroups.map((g) => (
                  <Typography key={g.tempId} sx={{ fontSize: "0.72rem", color: "text.secondary" }}>
                    {g.tempId}: {g.orderIds?.length || 0} orders • {Number(g.totalPlants || 0).toLocaleString()} plants
                  </Typography>
                ))}
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 2, pb: 2 }}>
          <Button
            onClick={() => {
              setClubDialogOpen(false)
              setClubSuggestedGroups([])
            }}
            variant="outlined"
            sx={{ textTransform: "none" }}
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={readyDispatchDialog.open}
        onClose={() =>
          setReadyDispatchDialog({
            open: false,
            row: null,
            newStatus: "READY_FOR_DISPATCH",
            dispatchDayKey: ""
          })
        }
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Select Dispatch Day</DialogTitle>
        <DialogContent>
          <FormControl sx={{ mt: 1 }}>
            <FormLabel>Choose one (mandatory)</FormLabel>
            <RadioGroup
              value={readyDispatchDialog.dispatchDayKey}
              onChange={(e) =>
                setReadyDispatchDialog((prev) => ({
                  ...prev,
                  dispatchDayKey: e.target.value
                }))
              }
            >
              <FormControlLabel value="TODAY" control={<Radio />} label="Aaj" />
              <FormControlLabel value="TOMORROW" control={<Radio />} label="Udya" />
              <FormControlLabel value="DAY_AFTER" control={<Radio />} label="Parva" />
            </RadioGroup>
          </FormControl>
        </DialogContent>
        <DialogActions sx={{ px: 2, pb: 2 }}>
          <Button
            onClick={() =>
              setReadyDispatchDialog({
                open: false,
                row: null,
                newStatus: "READY_FOR_DISPATCH",
                dispatchDayKey: ""
              })
            }
            variant="outlined"
            sx={{ textTransform: "none" }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirmReadyDispatchStatus}
            variant="contained"
            color="success"
            sx={{ textTransform: "none", fontWeight: 700 }}
          >
            Apply
          </Button>
        </DialogActions>
      </Dialog>

      {/* Campaign name — required before every farm-ready WhatsApp send (portaled above drawers/modals) */}
      {campaignNameDialogOpen &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center p-4"
            style={{ zIndex: 100000 }}
            onClick={() => {
              if (!farmReadyCampaignSending) resetFarmReadyCampaignDialog()
            }}>
            <div
              className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-labelledby="farm-ready-campaign-title">
              <div className="bg-gradient-to-r from-amber-600 to-orange-600 text-white px-5 py-4">
                <h2 id="farm-ready-campaign-title" className="text-lg font-bold">
                  Name this WhatsApp campaign
                </h2>
                <p className="text-white/90 text-sm mt-1">
                  {pendingFarmReadyBulkCount} farm-ready message
                  {pendingFarmReadyBulkCount === 1 ? "" : "s"} — tracked in WhatsApp Log
                </p>
              </div>
              <div className="p-5">
                <label className="block text-sm font-medium text-gray-700 mb-1.5" htmlFor="farm-ready-campaign-name">
                  Campaign name <span className="text-red-500">*</span>
                </label>
                <input
                  id="farm-ready-campaign-name"
                  autoFocus
                  type="text"
                  maxLength={120}
                  disabled={farmReadyCampaignSending}
                  value={watiCampaignName}
                  onChange={(e) => setWatiCampaignName(e.target.value)}
                  placeholder={defaultFarmReadyCampaignName()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      void sendFarmReadyWhatsappCampaign()
                    }
                  }}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:bg-gray-100"
                />
                <p className="text-xs text-gray-500 mt-2">
                  Sent, delivered, read, and farmer replies are grouped under this name.
                </p>
              </div>
              <div className="px-5 pb-5 flex gap-3 justify-end">
                <button
                  type="button"
                  disabled={farmReadyCampaignSending}
                  onClick={resetFarmReadyCampaignDialog}
                  className="px-4 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-medium disabled:opacity-50">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={farmReadyCampaignSending}
                  onClick={() => void sendFarmReadyWhatsappCampaign()}
                  className="px-4 py-2 rounded-lg bg-amber-600 text-white hover:bg-amber-700 font-semibold disabled:opacity-50">
                  {farmReadyCampaignSending ? "Sending…" : "Send"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* WATI WhatsApp — accept | dispatch (farm-ready uses campaign popup above) */}
      {watiDialogOpen && watiDialogOrder && watiDialogMode !== "farmReady" && ReactDOM.createPortal(
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4" style={{ zIndex: 99999 }}>
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-hidden shadow-2xl">
            <div
              className={
                watiDialogMode === "dispatch"
                  ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white p-4"
                  : watiDialogMode === "farmReady"
                    ? "bg-gradient-to-r from-amber-600 to-orange-600 text-white p-4"
                    : "bg-gradient-to-r from-green-600 to-green-500 text-white p-4"
              }>
              <div className="flex items-center gap-2">
                <FaWhatsapp className="text-2xl" />
                <h2 className="text-xl font-bold">WhatsApp संदेश पाठवायचा का?</h2>
              </div>
              <p className="text-white/90 text-sm mt-1">
                {watiDialogMode === "dispatch"
                  ? `Order #${watiDialogOrder.order} — डिस्पॅच / रवानगी (delivery_final_revamp)`
                  : watiDialogMode === "farmReady"
                    ? (() => {
                        const bulkHint = watiFromRowSelection
                          ? farmReadyWhatsappBulkHint(
                              getSelectedOrderRowsList(),
                              whatsappUnlimitedResend
                            )
                          : null
                        return bulkHint
                          ? `${bulkHint} — preview for order #${watiDialogOrder.order}`
                          : `Order #${watiDialogOrder.order} — शेत तयार (delivery_final_second)`
                      })()
                    : `Order #${watiDialogOrder.order} — स्वीकृत (order_accpeted_revamped)`}
              </p>
            </div>
            <div className="p-4 overflow-y-auto max-h-[50vh]">
              {watiDialogMode === "farmReady" && watiFromRowSelection && pendingFarmReadyBulkCount > 1 ? (
                <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                  <p className="text-xs font-semibold text-amber-900">Campaign</p>
                  <p className="text-sm text-amber-950 mt-0.5">{watiCampaignName || defaultFarmReadyCampaignName()}</p>
                  <p className="text-[11px] text-amber-800 mt-1">
                    {pendingFarmReadyBulkCount} orders · tracked in WhatsApp Log tab
                  </p>
                </div>
              ) : null}
              <p className="text-xs text-gray-500 mb-2">Message Preview:</p>
              <pre className="bg-gray-50 p-4 rounded-lg text-sm whitespace-pre-wrap font-sans border border-gray-200">
                {buildDashboardFarmerOrdersWatiPreviewText(watiDialogOrder, watiDialogMode)}
              </pre>
            </div>
            <div className="p-4 flex gap-3 justify-end flex-wrap border-t bg-gray-50">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      buildDashboardFarmerOrdersWatiPreviewText(watiDialogOrder, watiDialogMode)
                    )
                    Toast.success("संदेश कॉपी झाला")
                  } catch {
                    Toast.error("कॉपी करता आले नाही")
                  }
                }}
                className="px-4 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-medium inline-flex items-center gap-2">
                <FaCopy /> कॉपी
              </button>
              <button
                type="button"
                onClick={() => {
                  const body = buildDashboardFarmerOrdersWatiPreviewText(watiDialogOrder, watiDialogMode)
                  const text = encodeURIComponent(body)
                  const rawFarmer = watiDialogOrder.details?.farmer
                  const f = Array.isArray(rawFarmer) ? rawFarmer[0] : rawFarmer
                  const toDealer = Boolean(watiDialogOrder.details?.dealerOrder)
                  const raw = String(
                    toDealer
                      ? watiDialogOrder.details?.salesPerson?.phoneNumber || ""
                      : f?.mobileNumber || watiDialogOrder.details?.contact || ""
                  ).replace(/\D/g, "")
                  const ten = raw.slice(-10)
                  const url =
                    ten.length === 10 ? `https://wa.me/91${ten}?text=${text}` : `https://wa.me/?text=${text}`
                  window.open(url, "_blank")
                }}
                className="px-4 py-2 rounded-lg border border-green-500 bg-white text-green-800 hover:bg-green-50 font-medium inline-flex items-center gap-2">
                <FaWhatsapp /> WhatsApp वर शेअर
              </button>
              <button
                type="button"
                onClick={() => {
                  setWatiDialogOpen(false)
                  setWatiDialogOrder(null)
                  setWatiFromRowSelection(false)
                  setWatiCampaignName("")
                  setWatiDialogMode("accept")
                }}
                className="px-4 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-medium">
                नाही
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!whatsappMessagingEnabled) {
                    Toast.error("WhatsApp messaging is turned off (use the WhatsApp msgs switch above)")
                    return
                  }
                  setWatiSending(true)
                  const sendingMode = watiDialogMode
                  let openCampaignBatchId = null
                  try {
                    const oid = watiDialogOrder?.details?.orderid || watiDialogOrder?.details?._id
                    const useBulkSend = watiDialogMode === "farmReady" && watiFromRowSelection
                    let res
                    if (useBulkSend) {
                      const eligible = getEligibleFarmReadyWhatsappRows(
                        getSelectedOrderRowsList(),
                        whatsappUnlimitedResend
                      )
                      const orderIds = eligible
                        .map((row) => String(row?.details?.orderid || row?.details?._id))
                        .filter(Boolean)
                      const campaignName =
                        String(watiCampaignName || "").trim() || defaultFarmReadyCampaignName()
                      if (orderIds.length > 1 && !String(watiCampaignName || "").trim()) {
                        Toast.error("Enter a campaign name for bulk WhatsApp send")
                        setPendingFarmReadyBulkCount(orderIds.length)
                        setCampaignNameDialogOpen(true)
                        setWatiSending(false)
                        return
                      }
                      const instance = NetworkManager(API.ORDER.WHATSAPP_SEND_SELECTED)
                      res = await instance.request(
                        {
                          orderIds,
                          templateType: "farm_ready",
                          campaignName,
                        },
                        whatsappUnlimitedResend ? { forceResend: "1" } : {}
                      )
                    } else {
                      const api =
                        watiDialogMode === "dispatch"
                          ? API.ORDER.SEND_DISPATCH_WHATSAPP
                          : watiDialogMode === "farmReady"
                            ? API.ORDER.SEND_FARM_READY_WHATSAPP
                            : API.ORDER.SEND_ACCEPTED_WHATSAPP
                      const instance = NetworkManager(api)
                      res = await instance.request(
                        {},
                        whatsappUnlimitedResend
                          ? { pathParams: [oid], forceResend: "1" }
                          : [oid]
                      )
                    }
                    const body = res?.data
                    if (body?.status === "Success") {
                      const d = body?.data
                      const bulkResults = Array.isArray(d?.results) ? d.results : null
                      if (useBulkSend && d?.batchId) {
                        const summary = d?.summary || {}
                        Toast.success(
                          body?.message ||
                            `Campaign "${d.campaignName || watiCampaignName}": ${summary.sent ?? bulkResults?.filter((r) => r.success).length ?? 0} sent`
                        )
                        openCampaignBatchId = String(d.batchId)
                        setViewMode("whatsapp_log")
                        setExpandedWhatsappBatchId(openCampaignBatchId)
                        setOrders((prev) =>
                          (prev || []).map((o) => {
                            const oidStr = String(o?.details?.orderid || o?.details?._id)
                            const hit = (bulkResults || []).find(
                              (r) => String(r.orderId) === oidStr && r.success
                            )
                            if (!hit) return o
                            const ts =
                              hit.whatsappFarmReadySentAt ||
                              hit.stored?.whatsappFarmReadySentAt ||
                              new Date().toISOString()
                            const msgKey =
                              hit.whatsappFarmReadyMessageKey ||
                              hit.stored?.whatsappFarmReadyMessageKey ||
                              null
                            return {
                              ...o,
                              details: {
                                ...o.details,
                                whatsappFarmReadySentAt: ts,
                                ...(msgKey ? { whatsappFarmReadyMessageKey: String(msgKey) } : {}),
                              },
                            }
                          })
                        )
                      } else if (d?.alreadySent && !whatsappUnlimitedResend) {
                        Toast.success("संदेश आधीच पाठवला आहे")
                        setOrders((prev) =>
                          (prev || []).map((o) =>
                            String(o?.details?.orderid) === String(oid)
                              ? {
                                  ...o,
                                  details: {
                                    ...o.details,
                                    ...(d.whatsappAcceptedSentAt != null && {
                                      whatsappAcceptedSentAt: d.whatsappAcceptedSentAt,
                                      whatsappAcceptedMessageKey:
                                        d.whatsappAcceptedMessageKey ?? o.details.whatsappAcceptedMessageKey,
                                    }),
                                    ...(d.whatsappDispatchSentAt != null && {
                                      whatsappDispatchSentAt: d.whatsappDispatchSentAt,
                                      whatsappDispatchMessageKey:
                                        d.whatsappDispatchMessageKey ?? o.details.whatsappDispatchMessageKey,
                                    }),
                                    ...(d.whatsappFarmReadySentAt != null && {
                                      whatsappFarmReadySentAt: d.whatsappFarmReadySentAt,
                                      whatsappFarmReadyMessageKey:
                                        d.whatsappFarmReadyMessageKey ?? o.details.whatsappFarmReadyMessageKey,
                                    }),
                                  },
                                }
                              : o
                          )
                        )
                      } else {
                        const successMsg =
                          watiDialogMode === "dispatch"
                            ? "डिस्पॅच WhatsApp संदेश पाठवला"
                            : watiDialogMode === "farmReady"
                              ? "शेत तयार (delivery_final_second) WhatsApp संदेश पाठवला"
                              : "स्वीकृत WhatsApp संदेश पाठवला"
                        Toast.success(successMsg)
                        const stored = d?.stored
                        const ts =
                          watiDialogMode === "dispatch"
                            ? stored?.whatsappDispatchSentAt || new Date().toISOString()
                            : watiDialogMode === "farmReady"
                              ? stored?.whatsappFarmReadySentAt ||
                                d?.whatsappFarmReadySentAt ||
                                new Date().toISOString()
                              : stored?.whatsappAcceptedSentAt || new Date().toISOString()
                        const msgKey =
                          watiDialogMode === "dispatch"
                            ? stored?.whatsappDispatchMessageKey ?? d?.local_message_id ?? null
                            : watiDialogMode === "farmReady"
                              ? stored?.whatsappFarmReadyMessageKey ??
                                d?.whatsappFarmReadyMessageKey ??
                                d?.local_message_id ??
                                null
                              : stored?.whatsappAcceptedMessageKey ?? d?.local_message_id ?? null
                        setOrders((prev) =>
                          (prev || []).map((o) =>
                            String(o?.details?.orderid) === String(oid)
                              ? {
                                  ...o,
                                  details: {
                                    ...o.details,
                                    ...(watiDialogMode === "dispatch"
                                      ? {
                                          whatsappDispatchSentAt: ts,
                                          ...(msgKey ? { whatsappDispatchMessageKey: String(msgKey) } : {}),
                                        }
                                      : watiDialogMode === "farmReady"
                                        ? {
                                            whatsappFarmReadySentAt: ts,
                                            ...(msgKey ? { whatsappFarmReadyMessageKey: String(msgKey) } : {}),
                                          }
                                        : {
                                            whatsappAcceptedSentAt: ts,
                                            ...(msgKey ? { whatsappAcceptedMessageKey: String(msgKey) } : {}),
                                          }),
                                  },
                                }
                              : o
                          )
                        )
                      }
                    } else {
                      Toast.error(body?.message || "Failed to send message")
                    }
                  } catch (err) {
                    Toast.error(err?.response?.data?.message || "Failed to send WhatsApp message")
                  } finally {
                    setWatiSending(false)
                    setWatiDialogOpen(false)
                    setWatiDialogOrder(null)
                    setWatiFromRowSelection(false)
                    setWatiCampaignName("")
                    setWatiDialogMode("accept")
                    if (openCampaignBatchId) {
                      void fetchWhatsappCampaigns(1, { expandBatchId: openCampaignBatchId })
                    } else if (sendingMode === "farmReady" && viewMode === "whatsapp_log") {
                      void fetchWhatsappCampaigns(whatsappCampaignPage)
                    }
                  }
                }}
                disabled={watiSending}
                className={
                  watiDialogMode === "farmReady"
                    ? "px-4 py-2 rounded-lg bg-amber-600 text-white hover:bg-amber-700 font-medium disabled:opacity-50"
                    : watiDialogMode === "dispatch"
                      ? "px-4 py-2 rounded-lg bg-sky-600 text-white hover:bg-sky-700 font-medium disabled:opacity-50"
                      : "px-4 py-2 rounded-lg bg-green-600 text-white hover:bg-green-700 font-medium disabled:opacity-50"
                }>
                {watiSending ? "पाठवत आहे..." : "होय पाठवा"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delivery Date Picker Modal */}
      {showDeliveryDateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[85vh] overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-brand-600 to-brand-500 text-white p-4 flex items-center justify-between">
              <div className="flex items-center">
                <span className="text-2xl mr-3">📅</span>
                <h2 className="text-xl font-bold">Select Delivery Date</h2>
              </div>
              <button
                onClick={() => setShowDeliveryDateModal(false)}
                className="text-white hover:text-brand-100 transition-colors p-2 rounded-full hover:bg-white hover:bg-opacity-20">
                <XIcon size={24} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="overflow-y-auto max-h-[calc(85vh-80px)] p-6">
              {slots.length === 0 ? (
                <div className="text-center py-12">
                  <div className="text-6xl mb-4">📭</div>
                  <h3 className="text-lg font-medium text-gray-700 mb-2">No Available Slots</h3>
                  <p className="text-gray-500">Please select a different plant/subtype combination</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {slots.filter(isSlotEndOnOrAfterToday).map((slot) => {
                    if (!slot.startDay || !slot.endDay) return null

                    const slotStart = slotDayStartMoment(slot.startDay)
                    const slotEnd = slotDayEndMoment(slot.endDay)
                    if (!slotStart || !slotEnd) return null
                    const dates = []
                    let currentDate = slotStart.clone()
                    const today = startOfTodayMoment()

                    while (currentDate.isSameOrBefore(slotEnd, "day")) {
                      if (currentDate.isSameOrAfter(today, "day")) {
                        dates.push(currentDate.clone())
                      }
                      currentDate.add(1, "day")
                    }

                    if (dates.length === 0) return null

                    return (
                      <div key={slot.value} className="border-b border-gray-200 pb-6 last:border-b-0">
                        {/* Slot Header */}
                        <div className="flex items-center mb-4 pb-3 border-b-2 border-brand-100">
                          <div className="w-2 h-2 rounded-full bg-brand-600 mr-3"></div>
                          <div className="flex-1">
                            <h3 className="text-base font-bold text-brand-600">
                              {slot.label}
                            </h3>
                            <p className="text-sm text-gray-600 mt-1">
                              Available: {slot.available} plants
                            </p>
                          </div>
                        </div>

                        {/* Dates Grid */}
                        <div className="grid grid-cols-5 md:grid-cols-7 lg:grid-cols-9 gap-3">
                          {dates.map((date) => {
                            const isSelected =
                              updatedObject?.deliveryDate &&
                              sameIstCalendarDay(updatedObject.deliveryDate, date)
                            const isToday = date.isSame(today, "day")

                            return (
                              <button
                                key={date.format('YYYY-MM-DD')}
                                type="button"
                                onClick={() => {
                                  setUpdatedObject({
                                    ...updatedObject,
                                    deliveryDate: date.toDate(),
                                    bookingSlot: slot.value
                                  })
                                  setShowDeliveryDateModal(false)
                                  Toast.success(`Delivery date set to ${date.format(ORDER_DATE_DISPLAY)}`)
                                }}
                                className={`
                                  relative p-3 rounded-2xl border-2 transition-all duration-200
                                  ${isSelected 
                                    ? 'bg-brand-600 border-brand-600 text-white shadow-lg scale-105' 
                                    : isToday
                                      ? 'border-amber-400 bg-amber-50 text-gray-900 hover:bg-amber-100'
                                      : 'border-gray-200 bg-white text-gray-900 hover:border-brand-400 hover:bg-brand-50'
                                  }
                                `}>
                                <div className="flex flex-col items-center">
                                  <span className={`text-xs font-semibold uppercase ${isSelected ? 'text-brand-100' : 'text-gray-500'}`}>
                                    {date.format('ddd')}
                                  </span>
                                  <span className={`text-xl font-bold my-1 ${isSelected ? 'text-white' : 'text-gray-900'}`}>
                                    {date.format('DD')}
                                  </span>
                                  <span className={`text-xs font-semibold uppercase ${isSelected ? 'text-brand-100' : 'text-gray-600'}`}>
                                    {date.format('MMM')}
                                  </span>
                                </div>
                                {isToday && !isSelected && (
                                  <div className="absolute top-1 right-1 bg-amber-400 text-white text-[8px] font-bold px-1.5 py-0.5 rounded-full">
                                    TODAY
                                  </div>
                                )}
                                {isSelected && (
                                  <div className="absolute top-1 right-1 bg-white text-brand-600 rounded-full w-5 h-5 flex items-center justify-center">
                                    <CheckIcon size={12} />
                                  </div>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}

                  {/* Helper Text */}
                  <div className="bg-brand-50 border-l-4 border-brand-600 p-4 rounded-r-lg">
                    <p className="text-sm text-brand-800">
                      💡 <span className="font-semibold">Tip:</span> Click on any date to select it as the delivery date. Only dates within available slots are shown.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <BulkPaymentEntryDialog
        open={showBulkPaymentDialog}
        onClose={() => setShowBulkPaymentDialog(false)}
        mode={showAgriSalesOrders ? "agri" : "plant"}
        onSuccess={() => {
          getOrders()
          if (showAgriSalesOrders) fetchAgriStatusCounts()
        }}
      />

      <TransferOrderToFarmerDialog
        open={transferDialogOpen}
        onClose={closeTransferOrderDialog}
        sourceOrderDisplayId={transferSourceRow?.order}
        existingFarmerName={getTransferSourceFarmerName(transferSourceRow)}
        submitting={transferSubmitting}
        onSubmit={handleTransferOrderSubmit}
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
          const oid = selectedOrder?.details?.orderid
          if (oid) setPendingOrderUpdate(oid)
          void getOrders()
        }}
      />

      {/* Add Agri Sales Order Dialog */}
      <AddAgriSalesOrderForm
        open={showAddAgriSalesOrderForm}
        linkedNurseryOrder={linkedAgriSourceOrder}
        editOrder={agriOrderToEdit}
        onClose={() => {
          setShowAddAgriSalesOrderForm(false)
          setLinkedAgriSourceOrder(null)
          setAgriOrderToEdit(null)
        }}
        onSuccess={() => {
          setShowAddAgriSalesOrderForm(false)
          setLinkedAgriSourceOrder(null)
          setAgriOrderToEdit(null)
          getOrders() // Refresh orders after creating
        }}
      />

      <AgriMerchantSaleReturnDialog
        open={showAgriMerchantSaleReturn}
        onClose={() => setShowAgriMerchantSaleReturn(false)}
        onSuccess={() => {
          getOrders()
          fetchAgriStatusCounts()
        }}
      />

      <AgriOrderDetailModal
        open={agriDetailModalOpen}
        orderId={selectedAgriOrderIdForDetail}
        initialTab={agriDetailInitialTab}
        onClose={() => {
          setAgriDetailModalOpen(false)
          setSelectedAgriOrderIdForDetail(null)
        }}
        onAddPayment={(order) => {
          if (!order) return
          const row = orders.find(
            (o) => String(o.details?.orderid) === String(order._id || order.id)
          )
          if (row) openOrderForAddPayment(row)
        }}
        onSaleReturnSuccess={() => {
          getOrders()
          fetchAgriStatusCounts()
        }}
      />

      {/* Agri Sales Dispatch Modal */}
      {showAgriDispatchModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-brand-600 to-brand-500 text-white p-4 flex items-center justify-between">
              <div className="flex items-center">
                <span className="text-2xl mr-3">
                  {agriDispatchForm.dispatchMode === "COURIER"
                    ? "📦"
                    : agriDispatchForm.dispatchMode === "WITH_ORDER"
                    ? "🔗"
                    : "🚚"}
                </span>
                <div>
                  <h2 className="text-lg font-bold">Dispatch Orders</h2>
                  <p className="text-sm text-brand-100">{selectedAgriSalesOrders.length} order(s) selected</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowAgriDispatchModal(false)
                  setAgriDispatchPrefillMeta(null)
                  setAgriDispatchForm({
                    dispatchMode: "VEHICLE",
                    vehicleId: "",
                    vehicleNumber: "",
                    driverName: "",
                    driverMobile: "",
                    courierName: "",
                    courierTrackingId: "",
                    courierContact: "",
                    dispatchNotes: "",
                  })
                }}
                className="text-white hover:text-brand-100 transition-colors p-2 rounded-full hover:bg-white hover:bg-opacity-20">
                <XIcon size={24} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="overflow-y-auto max-h-[calc(85vh-160px)] p-6">
              {/* Selected Orders Summary */}
              <div className="mb-4 p-3 bg-brand-50 rounded-lg border border-brand-200">
                <h4 className="text-sm font-semibold text-brand-800 mb-2">Selected Orders</h4>
                <div className="max-h-24 overflow-y-auto space-y-1">
                  {orders
                    .filter((o) => selectedAgriSalesOrders.includes(o.details?.orderid))
                    .map((order) => (
                      <div key={order.details?.orderid} className="text-xs text-brand-700 flex justify-between">
                        <span className="font-medium">{order.order}</span>
                        <span>
                          {order.farmerName || order.details?.customerName}
                          {(order.details?.customerTaluka || order.details?.customerVillage) && (
                            <> • {order.details?.customerTaluka && order.details?.customerVillage
                              ? `${order.details.customerTaluka} → ${order.details.customerVillage}`
                              : order.details?.customerTaluka || order.details?.customerVillage}
                            </>
                          )}
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              {agriDispatchPrefillLoading && (
                <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <p className="text-xs text-blue-700 font-medium">
                    Fetching linked regular dispatch details for prefill...
                  </p>
                </div>
              )}

              {!agriDispatchPrefillLoading && agriDispatchPrefillMeta && (
                <div className="mb-4 p-3 bg-green-50 rounded-lg border border-green-200">
                  <p className="text-xs text-green-800 font-semibold">
                    Auto-prefilled from linked regular dispatch
                    {agriDispatchPrefillMeta?.linkedOrderCode
                      ? ` #${agriDispatchPrefillMeta.linkedOrderCode}`
                      : ""}.
                  </p>
                  <p className="text-xs text-green-700 mt-1">
                    Vehicle: {agriDispatchPrefillMeta.vehicleNumber || "-"} | Driver:{" "}
                    {agriDispatchPrefillMeta.driverName || "-"} | Mobile:{" "}
                    {agriDispatchPrefillMeta.driverMobile || "Fill manually"}
                    {agriDispatchPrefillMeta.transportId ? ` | Dispatch #${agriDispatchPrefillMeta.transportId}` : ""}
                  </p>
                  {agriDispatchPrefillMeta.hasVehicleConflict && (
                    <p className="text-xs text-amber-700 mt-1">
                      Multiple linked vehicles found. Latest dispatch details are prefilled.
                    </p>
                  )}
                </div>
              )}

              {/* Dispatch Mode Selection */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Dispatch Mode *</label>
                <div className="flex flex-wrap gap-3">
                  <button
                    id="agri-dispatch-modal-vehicle"
                    type="button"
                    onClick={() => handleAgriDispatchModeChange("VEHICLE")}
                    className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all flex items-center justify-center gap-2 ${
                      agriDispatchForm.dispatchMode === "VEHICLE"
                        ? "border-brand-500 bg-brand-50 text-brand-700"
                        : "border-gray-300 bg-white text-gray-600 hover:border-gray-400"
                    }`}>
                    <span className="text-xl">🚚</span>
                    <span className="font-medium">By Vehicle</span>
                  </button>
                  <button
                    id="agri-dispatch-modal-courier"
                    type="button"
                    onClick={() => handleAgriDispatchModeChange("COURIER")}
                    className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all flex items-center justify-center gap-2 ${
                      agriDispatchForm.dispatchMode === "COURIER"
                        ? "border-purple-500 bg-purple-50 text-purple-700"
                        : "border-gray-300 bg-white text-gray-600 hover:border-gray-400"
                    }`}>
                    <span className="text-xl">📦</span>
                    <span className="font-medium">By Courier</span>
                  </button>
                  <button
                    id="agri-dispatch-modal-with-order"
                    type="button"
                    onClick={() => handleAgriDispatchModeChange("WITH_ORDER")}
                    className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all flex items-center justify-center gap-2 ${
                      agriDispatchForm.dispatchMode === "WITH_ORDER"
                        ? "border-teal-500 bg-teal-50 text-teal-700"
                        : "border-gray-300 bg-white text-gray-600 hover:border-gray-400"
                    }`}>
                    <span className="text-xl">🔗</span>
                    <span className="font-medium">With Order</span>
                  </button>
                  <button
                    id="agri-dispatch-modal-office"
                    type="button"
                    onClick={() => setAgriDispatchForm((prev) => ({ ...prev, dispatchMode: "OFFICE" }))}
                    className={`flex-1 min-w-[140px] py-3 px-4 rounded-lg border-2 transition-all flex items-center justify-center gap-2 ${
                      agriDispatchForm.dispatchMode === "OFFICE"
                        ? "border-amber-500 bg-amber-50 text-amber-800"
                        : "border-gray-300 bg-white text-gray-600 hover:border-gray-400"
                    }`}>
                    <span className="text-xl">🏢</span>
                    <span className="font-medium">From Office</span>
                  </button>
                </div>
              </div>

              {/* Vehicle Mode Fields */}
              {(agriDispatchForm.dispatchMode === "VEHICLE" ||
                agriDispatchForm.dispatchMode === "WITH_ORDER") && (
                <>
                  {/* Vehicle Selection */}
                  {agriDispatchForm.dispatchMode === "VEHICLE" && (
                    <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Select Vehicle</label>
                    <select
                      value={agriDispatchForm.vehicleId}
                      onChange={(e) => handleAgriVehicleSelect(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-brand-500 focus:border-brand-500">
                      <option value="">-- Select or enter manually --</option>
                      {Array.isArray(agriVehicles) && agriVehicles.map((vehicle) => (
                        <option key={vehicle._id || vehicle.id} value={vehicle._id || vehicle.id}>
                          {vehicle.number} - {vehicle.name}
                          {vehicle.driverName && ` (${vehicle.driverName})`}
                        </option>
                      ))}
                    </select>
                    </div>
                  )}

                  {agriDispatchForm.dispatchMode === "WITH_ORDER" && !agriDispatchPrefillMeta && (
                    <div className="mb-4 p-3 bg-amber-50 rounded-lg border border-amber-200">
                      <p className="text-xs text-amber-700 font-medium">
                        No linked regular dispatch found yet. Select orders linked to a dispatched regular order.
                      </p>
                    </div>
                  )}

                  {/* Vehicle Number */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Vehicle Number *</label>
                    <input
                      type="text"
                      value={agriDispatchForm.vehicleNumber}
                      onChange={(e) => setAgriDispatchForm((prev) => ({ ...prev, vehicleNumber: e.target.value.toUpperCase() }))}
                      placeholder="e.g., MH12AB1234"
                      readOnly={agriDispatchForm.dispatchMode === "WITH_ORDER"}
                      className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-brand-500 focus:border-brand-500 ${
                        agriDispatchForm.dispatchMode === "WITH_ORDER" ? "bg-gray-100" : ""
                      }`}
                    />
                  </div>

                  {/* Driver Name */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Driver Name *</label>
                    <input
                      type="text"
                      value={agriDispatchForm.driverName}
                      onChange={(e) => setAgriDispatchForm((prev) => ({ ...prev, driverName: e.target.value }))}
                      placeholder="Enter driver name"
                      readOnly={agriDispatchForm.dispatchMode === "WITH_ORDER"}
                      className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-brand-500 focus:border-brand-500 ${
                        agriDispatchForm.dispatchMode === "WITH_ORDER" ? "bg-gray-100" : ""
                      }`}
                    />
                  </div>

                  {/* Driver Mobile */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Driver Mobile</label>
                    <input
                      type="text"
                      value={agriDispatchForm.driverMobile}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, "").slice(0, 10)
                        setAgriDispatchForm((prev) => ({ ...prev, driverMobile: value }))
                      }}
                      placeholder="10 digit mobile number (optional)"
                      maxLength={10}
                      readOnly={agriDispatchForm.dispatchMode === "WITH_ORDER"}
                      className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-brand-500 focus:border-brand-500 ${
                        agriDispatchForm.dispatchMode === "WITH_ORDER" ? "bg-gray-100" : ""
                      }`}
                    />
                  </div>
                </>
              )}

              {/* Courier Mode Fields */}
              {agriDispatchForm.dispatchMode === "COURIER" && (
                <>
                  {/* Courier Name */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Courier Service Name *</label>
                    <input
                      type="text"
                      value={agriDispatchForm.courierName}
                      onChange={(e) => setAgriDispatchForm((prev) => ({ ...prev, courierName: e.target.value }))}
                      placeholder="e.g., DTDC, Blue Dart, Delhivery"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-purple-500 focus:border-purple-500"
                    />
                  </div>

                  {/* Tracking ID */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Tracking ID / AWB Number</label>
                    <input
                      type="text"
                      value={agriDispatchForm.courierTrackingId}
                      onChange={(e) => setAgriDispatchForm((prev) => ({ ...prev, courierTrackingId: e.target.value.toUpperCase() }))}
                      placeholder="Enter tracking ID (optional)"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-purple-500 focus:border-purple-500"
                    />
                  </div>

                  {/* Courier Contact */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Courier Contact Number</label>
                    <input
                      type="text"
                      value={agriDispatchForm.courierContact}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, "").slice(0, 10)
                        setAgriDispatchForm((prev) => ({ ...prev, courierContact: value }))
                      }}
                      placeholder="10 digit contact number (optional)"
                      maxLength={10}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-purple-500 focus:border-purple-500"
                    />
                  </div>
                </>
              )}

              {/* Dispatch Notes */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {agriDispatchForm.dispatchMode === "OFFICE"
                    ? "Office dispatch remark *"
                    : "Remarks / Notes (Optional)"}
                </label>
                <textarea
                  value={agriDispatchForm.dispatchNotes}
                  onChange={(e) => setAgriDispatchForm((prev) => ({ ...prev, dispatchNotes: e.target.value }))}
                  placeholder="Any special instructions, delivery notes..."
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-brand-500 focus:border-brand-500"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-200 p-4 bg-gray-50 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowAgriDispatchModal(false)
                  setAgriDispatchPrefillMeta(null)
                  setAgriDispatchForm({
                    dispatchMode: "VEHICLE",
                    vehicleId: "",
                    vehicleNumber: "",
                    driverName: "",
                    driverMobile: "",
                    courierName: "",
                    courierTrackingId: "",
                    courierContact: "",
                    dispatchNotes: "",
                  })
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
                Cancel
              </button>
              <button
                onClick={handleAgriDispatch}
                disabled={
                  ((agriDispatchForm.dispatchMode === "VEHICLE" ||
                    agriDispatchForm.dispatchMode === "WITH_ORDER") && (
                    !agriDispatchForm.vehicleNumber ||
                    !agriDispatchForm.driverName ||
                    (agriDispatchForm.driverMobile && agriDispatchForm.driverMobile.length !== 10)
                  )) ||
                  (agriDispatchForm.dispatchMode === "COURIER" && !agriDispatchForm.courierName) ||
                  (agriDispatchForm.dispatchMode === "OFFICE" &&
                    (!agriDispatchForm.dispatchNotes || !String(agriDispatchForm.dispatchNotes).trim())) ||
                  agriDispatchLoading
                }
                className={`px-4 py-2 text-sm font-medium text-white rounded-lg disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center gap-2 ${
                  agriDispatchForm.dispatchMode === "VEHICLE"
                    ? "bg-brand-600 hover:bg-brand-700"
                    : agriDispatchForm.dispatchMode === "WITH_ORDER"
                    ? "bg-teal-600 hover:bg-teal-700"
                    : agriDispatchForm.dispatchMode === "OFFICE"
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-purple-600 hover:bg-purple-700"
                }`}>
                {agriDispatchLoading ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    Dispatching...
                  </>
                ) : (
                  <>
                    {agriDispatchForm.dispatchMode === "COURIER"
                      ? "📦"
                      : agriDispatchForm.dispatchMode === "WITH_ORDER"
                      ? "🔗"
                      : agriDispatchForm.dispatchMode === "OFFICE"
                      ? "🏢"
                      : "🚚"}{" "}
                    Dispatch {selectedAgriSalesOrders.length} Order(s)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Agri Sales Complete Order Modal */}
      {showAgriCompleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-green-600 to-green-700 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                  <span className="text-2xl">✅</span>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Complete Orders</h3>
                  <p className="text-green-100 text-sm">{selectedAgriOrdersForComplete.length} order(s) • Mark as Delivered</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowAgriCompleteModal(false)
                  setAgriCompleteForm({
                    returnQuantities: {},
                    returnReason: "",
                    returnNotes: "",
                  })
                }}
                className="text-white/80 hover:text-white transition-colors">
                <X size={24} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1">
              {/* Selected Orders with Return Quantity Input */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-green-700 mb-2">
                  ORDERS TO COMPLETE (Enter return quantity if any)
                </label>
                <div className="max-h-[200px] overflow-y-auto space-y-2">
                  {orders
                    .filter((o) => selectedAgriOrdersForComplete.includes(o.id || o._id || o.details?.orderid))
                    .map((order) => {
                      const orderId = order.id || order._id || order.details?.orderid
                      const orderQty = order.details?.quantity || order.quantity || 0
                      const returnQty = agriCompleteForm.returnQuantities[orderId] || 0
                      // For completed orders, show final quantity
                      const displayQty = (order.orderStatus === "COMPLETED" && order.details?.deliveredQuantity > 0) 
                        ? order.details.deliveredQuantity 
                        : orderQty
                      return (
                        <div
                          key={orderId}
                          className="p-3 bg-gray-50 rounded-lg border border-gray-200">
                          <div className="flex justify-between items-center mb-2">
                            <div>
                              <span className="text-sm font-bold text-gray-900">{order.order || order.orderNumber}</span>
                              <span className="text-xs text-gray-500 ml-2">
                                {order.details?.farmer?.name || order.customerName || order.farmerName}
                                {(order.isAgriSalesOrder || order.details?.isRamAgriProduct)
                                  ? (order.details?.customerTaluka && order.details?.customerVillage
                                      ? ` • ${order.details.customerTaluka} → ${order.details.customerVillage}`
                                      : order.details?.customerTaluka || order.details?.customerVillage
                                        ? ` • ${order.details.customerTaluka || order.details.customerVillage}`
                                        : '')
                                  : (order.details?.farmer?.village ? ` • ${order.details.farmer.village}` : '')}
                              </span>
                            </div>
                            <span className={`px-2 py-0.5 text-xs font-medium rounded ${
                              order.orderStatus === "COMPLETED" && order.details?.deliveredQuantity > 0
                                ? "bg-green-100 text-green-700"
                                : "bg-brand-100 text-brand-700"
                            }`}>
                              {order.orderStatus === "COMPLETED" && order.details?.deliveredQuantity > 0 
                                ? `Final Qty: ${displayQty}${order.details?.returnQuantity > 0 ? ` (Ret: ${order.details.returnQuantity})` : ""}`
                                : `Qty: ${orderQty}`
                              }
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-600 min-w-[80px]">Return Qty:</span>
                            <input
                              type="number"
                              min="0"
                              max={orderQty}
                              value={returnQty}
                              onChange={(e) => {
                                const value = Math.max(0, Math.min(orderQty, parseInt(e.target.value) || 0))
                                setAgriCompleteForm((prev) => ({
                                  ...prev,
                                  returnQuantities: {
                                    ...prev.returnQuantities,
                                    [orderId]: value,
                                  },
                                }))
                              }}
                              className="w-20 px-2 py-1 text-center border border-gray-300 rounded focus:ring-green-500 focus:border-green-500"
                            />
                            <span className="text-xs text-gray-500">/ {orderQty}</span>
                            {returnQty > 0 && (
                              <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs font-medium rounded">
                                Delivering: {orderQty - returnQty}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>

              {/* Return Reason (shown if any returns) */}
              {Object.values(agriCompleteForm.returnQuantities).some((q) => q > 0) && (
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Return Reason</label>
                  <input
                    type="text"
                    value={agriCompleteForm.returnReason}
                    onChange={(e) => setAgriCompleteForm((prev) => ({ ...prev, returnReason: e.target.value }))}
                    placeholder="e.g., Damaged, Wrong product, Customer refused"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500"
                  />
                </div>
              )}

              {/* Notes */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (Optional)</label>
                <textarea
                  value={agriCompleteForm.returnNotes}
                  onChange={(e) => setAgriCompleteForm((prev) => ({ ...prev, returnNotes: e.target.value }))}
                  placeholder="Any additional notes..."
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-green-500 focus:border-green-500"
                />
              </div>

              {/* Summary */}
              <div className="p-3 bg-green-50 rounded-lg border border-green-200">
                <span className="text-xs font-medium text-green-700 block mb-1">SUMMARY</span>
                <div className="flex justify-between text-xs text-gray-600">
                  <span>Total Orders: {selectedAgriOrdersForComplete.length}</span>
                  <span>With Returns: {Object.values(agriCompleteForm.returnQuantities).filter((q) => q > 0).length}</span>
                </div>
                {Object.values(agriCompleteForm.returnQuantities).some((q) => q > 0) && (
                  <p className="text-xs text-orange-600 mt-1">
                    ⚠️ Returned stock will be added back to inventory
                  </p>
                )}
                <p className="text-xs text-blue-600 mt-1 font-medium">
                  💰 Payment will be adjusted based on final delivered quantity (original - returns).
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-200 p-4 bg-gray-50 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowAgriCompleteModal(false)
                  setAgriCompleteForm({
                    returnQuantities: {},
                    returnReason: "",
                    returnNotes: "",
                  })
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
                Cancel
              </button>
              <button
                onClick={handleAgriCompleteOrders}
                disabled={agriCompleteLoading}
                className="px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center gap-2">
                {agriCompleteLoading ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    Completing...
                  </>
                ) : (
                  <>
                    ✅ Complete {selectedAgriOrdersForComplete.length} Order(s)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign to Sales Person Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4 max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-purple-600 to-purple-700 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                  <span className="text-2xl">👤</span>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Assign to Sales Person</h3>
                  <p className="text-purple-100 text-sm">{selectedAgriSalesOrders.length} order(s) selected</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowAssignModal(false)
                  setAssignToUser("")
                  setAssignmentNotes("")
                }}
                className="text-white/80 hover:text-white transition-colors">
                <X size={24} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1">
              {/* Info Banner */}
              <div className="mb-4 p-3 bg-purple-50 rounded-lg border border-purple-200">
                <p className="text-xs text-purple-700">
                  <strong>Note:</strong> Assigned orders will appear in the sales person&apos;s dispatch queue. 
                  Stock will be deducted when they dispatch the order.
                </p>
              </div>

              {/* Selected Orders Summary */}
              <div className="mb-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
                <span className="text-xs font-medium text-gray-600 block mb-2">SELECTED ORDERS</span>
                <div className="max-h-[120px] overflow-y-auto space-y-1">
                  {orders
                    .filter((o) => selectedAgriSalesOrders.includes(o.id || o._id || o.details?.orderid))
                    .map((order) => (
                      <div key={order.id || order._id || order.details?.orderid} className="flex justify-between text-xs">
                        <span className="font-medium">{order.order || order.orderNumber}</span>
                        <span className="text-gray-500">
                          {order.details?.farmer?.name || order.customerName || order.farmerName} • ₹{(order.details?.totalAmount || order.totalAmount)?.toLocaleString()}
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              {/* Select Sales Person */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Select Sales Person <span className="text-red-500">*</span>
                </label>
                <select
                  value={assignToUser}
                  onChange={(e) => setAssignToUser(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-purple-500 focus:border-purple-500">
                  <option value="">-- Select Sales Person --</option>
                  {ramAgriSalesUsers.map((user) => (
                    <option key={user.value} value={user.value}>
                      {user.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Assignment Notes */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (Optional)</label>
                <textarea
                  value={assignmentNotes}
                  onChange={(e) => setAssignmentNotes(e.target.value)}
                  placeholder="Any instructions for the sales person..."
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-purple-500 focus:border-purple-500"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-200 p-4 bg-gray-50 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowAssignModal(false)
                  setAssignToUser("")
                  setAssignmentNotes("")
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
                Cancel
              </button>
              <button
                onClick={handleAssignToSalesPerson}
                disabled={!assignToUser || assignLoading}
                className="px-4 py-2 text-sm font-medium text-white bg-purple-600 rounded-lg hover:bg-purple-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center gap-2">
                {assignLoading ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    Assigning...
                  </>
                ) : (
                  <>
                    👤 Assign {selectedAgriSalesOrders.length} Order(s)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <AttachmentViewerModal
        open={Boolean(paymentAttachModal?.urls?.length)}
        onClose={() => setPaymentAttachModal(null)}
        title={paymentAttachModal?.title}
        urls={paymentAttachModal?.urls}
      />

      <PaymentCompleteDialog
        open={Boolean(paymentCompleteDialog)}
        onClose={closePaymentBankCheck}
        checking={Boolean(paymentCompleteDialog?.checking)}
        payments={paymentCompleteDialog?.payments}
        orderPaidOff={paymentCompleteDialog?.orderPaidOff}
        skipReason={paymentCompleteDialog?.skipReason}
      />

      <PaymentQRModal
        open={paymentQRModalOpen}
        onClose={() => { setPaymentQRModalOpen(false); setPaymentQRModalData(null) }}
        qrImageOrString={paymentQRModalData?.qrImageOrString}
        amount={paymentQRModalData?.amount}
        orderId={paymentQRModalData?.orderId}
        customerName={paymentQRModalData?.customerName}
        mobileNumber={paymentQRModalData?.mobileNumber}
        expiresAt={paymentQRModalData?.expiresAt}
        merchantTranId={paymentQRModalData?.merchantTranId}
        qrReferenceId={paymentQRModalData?.qrReferenceId}
        onVerified={refreshModalData}
      />

      <Dialog
        open={Boolean(editTransportGroup)}
        onClose={() => !editTransportSaving && setEditTransportGroup(null)}
        maxWidth="sm"
        fullWidth>
        <DialogTitle>
          Edit transport — {editTransportGroup?.groupCode || "Group"}
        </DialogTitle>
        <DialogContent>
          <FleetAssignmentPanel
            value={editTransportFleet}
            onChange={setEditTransportFleet}
            disabled={editTransportSaving}
            showRemarks
            remarksExpandedDefault
            autoSelectSingle={false}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditTransportGroup(null)} disabled={editTransportSaving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={saveEditGroupTransport} disabled={editTransportSaving}>
            {editTransportSaving ? "Saving…" : "Save"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Route Planner — fullscreen map for Ready tab orders */}
      <Dialog fullScreen open={routeMapOpen} onClose={() => setRouteMapOpen(false)}>
        <Suspense fallback={
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}>
            <CircularProgress />
          </Box>
        }>
          <OrderMapView
            orders={orders}
            onClose={() => setRouteMapOpen(false)}
            onAssignSuccess={async (payload) => {
              const gid = payload?.readyDispatchGroupId
              if (!gid) return
              setRouteMapOpen(false)
              try {
                const inst = NetworkManager(API.READY_DISPATCH_GROUP.GET_BY_ID)
                const res = await inst.request({}, { pathParams: [String(gid)] })
                const group = res?.data?.data
                await getReadyDispatchGroups()
                if (group) {
                  await handleConvertGroupToDispatch(group)
                } else {
                  setDispatchSourceGroupId(String(gid))
                  setIsDispatchFormOpen(true)
                }
              } catch (e) {
                console.error(e)
                Toast.error("Assigned — open the group from Ready for Dispatch tab")
                void getReadyDispatchGroups()
              }
            }}
          />
        </Suspense>
      </Dialog>

      {/* Ram Agri Dispatch Guided Tour */}
      <Joyride
        key={joyrideKey}
        steps={joyrideSteps}
        run={joyrideRun}
        continuous
        showSkipButton
        showProgress
        scrollToFirstStep
        disableScrolling={false}
        callback={({ status }) => {
          if ([STATUS.FINISHED, STATUS.SKIPPED].includes(status)) {
            setJoyrideRun(false)
            setJoyrideStepIndex(0)
          }
        }}
        styles={{
          options: {
            primaryColor: "#ea580c",
            zIndex: 10000,
          },
          tooltip: {
            borderRadius: "12px",
            maxWidth: "360px",
          },
          tooltipTitle: {
            fontSize: "14px",
            fontWeight: 600,
          },
          tooltipContent: {
            fontSize: "13px",
            padding: "8px 0 4px",
          },
          buttonNext: {
            borderRadius: "8px",
            fontSize: "13px",
          },
          buttonBack: {
            fontSize: "13px",
          },
          buttonSkip: {
            fontSize: "12px",
            color: "#9ca3af",
          },
        }}
        locale={{
          back: "मागे",
          close: "बंद",
          last: "संपवा",
          next: "पुढे →",
          skip: "वगळा",
        }}
      />

      <OrderStatusPickerPortal
        picker={statusPicker}
        statusOptions={farmerOrderStatusEditOptions}
        selectedValue={
          statusPicker?.row ? farmerOrderStatusSelectValue(statusPicker.row.orderStatus) : ""
        }
        onSelect={(next) => {
          if (statusPicker?.row && next) handleStatusChange(statusPicker.row, next)
          closeStatusPicker()
        }}
        onClose={closeStatusPicker}
      />

      <SplitOrderDialog
        open={splitOrderDialog.open}
        order={splitOrderDialog.order}
        onClose={() => setSplitOrderDialog({ open: false, order: null })}
        onSplitSuccess={() => {
          setSplitOrderDialog({ open: false, order: null })
          refreshComponent()
        }}
      />
    </div>
  )
}

export default FarmerOrdersTable
