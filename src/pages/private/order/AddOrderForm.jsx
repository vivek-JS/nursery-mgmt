import React, { useState, useEffect, useRef } from "react"
import {
  Grid,
  TextField,
  Button,
  Typography,
  Box,
  LinearProgress,
  Card,
  CardContent,
  FormControlLabel,
  Radio,
  RadioGroup,
  Alert,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
  Divider,
  Avatar,
  IconButton,
  Tooltip,
  Checkbox,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  FormControl,
  Badge,
  Popover,
  Paper,
  Stack
} from "@mui/material"
import { DatePicker } from "@mui/x-date-pickers/DatePicker"
import { LocalizationProvider } from "lib/muiLocalizationProvider"
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import {
  extractUpiFromReceiptImageUrl,
  mergeUpiOcrIntoPaymentState,
  buildRemarkWithReceiptPayee
} from "utils/upiReceiptOcr"
import { useSelector } from "react-redux"
import { makeStyles } from "tss-react/mui"
import useDebounce from "hooks/useDebounce"
import {
  Close as CloseIcon,
  Add as AddIcon,
  Person as PersonIcon,
  LocalShipping as ShippingIcon,
  Agriculture as PlantIcon,
  Assignment,
  CheckCircle as CheckIcon,
  Info as InfoIcon,
  FlashOn as FlashIcon,
  Delete as DeleteIcon,
  CloudUpload as UploadIcon,
  ExpandMore as ExpandMoreIcon,
  History as HistoryIcon,
  Inventory2 as InventoryIcon
} from "@mui/icons-material"
import moment from "moment"
import { resolveEffectiveRate, mapSubtypeOption, sanitizeRateInput } from "utils/resolveEffectiveRate"
import CollectionExcessPopup, { fetchCollectionExcessWithFallback } from "./CollectionExcessPopup"
import {
  SOW_LABEL,
  COVER_LABEL,
  isPapayaPlantName,
  PAPAYA_WINDOW_DAYS,
  COVER_PAST_DAYS,
  COVER_FUTURE_DAYS,
  windowRangeLabel,
  fmtNum as fmtCoverNum,
  offsetChipLabel,
  summarizePicks,
} from "./ExcessBatchCoverDialog"
import LocationSelector from "components/LocationSelector"
import SearchableSelect from "components/FormField/SearchableSelect"
import { bookedSubtypeId, complementaryPairs, visibleOrderSubtypes } from "./complementarySubtype"
import WhatsAppOrderPaste from "./WhatsAppOrderPaste"
import InstantPlantLineItems, {
  validateInstantPlantLines,
} from "./components/InstantPlantLineItems"
import InstantAlreadyTookPlantsPanel from "./components/InstantAlreadyTookPlantsPanel"
import { matchPlant } from "utils/parseWhatsAppOrder"

/** date-fns / MUI DatePicker — e.g. 26-March-2015 */
const DATE_PICKER_FORMAT = "dd-MMMM-yyyy"
/** moment — same display as DATE_PICKER_FORMAT */
const DISPLAY_DATE_FORMAT = "DD-MMMM-YYYY"

/** Tray cavity count applied automatically when the plant is selected. */
const DEFAULT_CAVITY_BY_PLANT = [
  { keys: ["muskmelon", "musk melon", "खरबूज", "kharbuj"], cavity: 126 },
  { keys: ["watermelon", "water melon", "टरबूज", "tarbooj"], cavity: 126 },
  { keys: ["papaya", "पपई", "papai"], cavity: 60 },
  { keys: ["banana", "keli", "केळ", "केळी"], cavity: 8 },
]

const normalizePlantKey = (name) =>
  String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "")

const defaultCavityCountForPlantName = (name) => {
  const key = normalizePlantKey(name)
  if (!key) return null
  const hit = DEFAULT_CAVITY_BY_PLANT.find((row) =>
    row.keys.some((alias) => {
      const a = normalizePlantKey(alias)
      return a && (key === a || key.includes(a) || a.includes(key))
    })
  )
  return hit ? hit.cavity : null
}

const trayIdForCavityCount = (cavityList, count) => {
  if (count == null || !Array.isArray(cavityList)) return ""
  const want = Number(count)
  const tray = cavityList.find((t) => Number(t.cavity) === want)
  return tray?.value ? String(tray.value) : ""
}

const resolvePlantLabel = (plantId, plantList = []) => {
  if (plantId == null || plantId === "") return ""
  const id = String(plantId)
  const row = plantList.find((p) => String(p.value) === id)
  return row?.label || row?.name || ""
}

const cavityIdForPlant = (plantIdOrLabel, plantList, cavityList) => {
  const label =
    resolvePlantLabel(plantIdOrLabel, plantList) || String(plantIdOrLabel || "")
  const count = defaultCavityCountForPlantName(label)
  return trayIdForCavityCount(cavityList, count)
}

const POPUP_SELECTOR = ".MuiMenu-paper, .MuiPopover-paper, .MuiPickersPopper-root, .MuiPickersLayout-root"

function isFormField(el) {
  if (!el || el.disabled) return false
  if (el.tabIndex < 0) return false
  if (el.getAttribute("type") === "hidden") return false
  if (el.getAttribute("aria-hidden") === "true") return false
  const style = window.getComputedStyle(el)
  if (style.display === "none" || style.visibility === "hidden") return false
  return true
}

function getFormFields(root) {
  if (!root) return []
  return Array.from(
    root.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")
  ).filter(isFormField)
}

function findFieldAnchor(dialog, target) {
  if (!dialog) return target || null
  if (target && dialog.contains(target)) return target
  const popup = target?.closest?.(POPUP_SELECTOR)
  if (!popup) return target || null
  const ids = [
    popup.id,
    popup.querySelector("[role='listbox']")?.id,
    popup.querySelector("[role='dialog']")?.id
  ].filter(Boolean)
  for (const id of ids) {
    const match = dialog.querySelector(`[aria-controls="${CSS.escape(id)}"]`)
    if (match) return match
  }
  return (
    dialog.querySelector('[aria-expanded="true"]') ||
    dialog.querySelector(".Mui-focused input, .Mui-focused .MuiSelect-select") ||
    null
  )
}

function moveFieldFocus(dialog, origin, delta) {
  const fields = getFormFields(dialog)
  if (!fields.length || !origin) return
  const index = fields.findIndex((el) => el === origin || el.contains(origin) || origin.contains(el))
  if (index < 0) return
  const next = fields[index + delta]
  if (next) next.focus()
}

function closeOpenPopup(target) {
  const popup = target?.closest?.(POPUP_SELECTOR)
  if (!popup) return
  popup.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true })
  )
}

const RECENT_ORDER_LIMIT = 3

function orderSortTime(o) {
  const raw = o?.orderBookingDate || o?.createdAt || o?.orderDate || o?.updatedAt
  const t = raw ? new Date(raw).getTime() : 0
  return Number.isFinite(t) ? t : 0
}

function formatRecentPlantSubtypeLine(o) {
  const lines = o?.plantLineItems
  if (Array.isArray(lines) && lines.length > 0) {
    const first = lines[0]
    const name =
      first?.plantNameSnapshot ||
      (typeof first?.plantName === "object" ? first.plantName?.name : "") ||
      ""
    const sub =
      first?.plantSubtypeSnapshot ||
      (typeof first?.plantSubtype === "object"
        ? first.plantSubtype?.name || first.plantSubtype?.subtypeName
        : "") ||
      ""
    const head = [name, sub].filter(Boolean).join(" · ") || "—"
    return lines.length > 1 ? `${head} +${lines.length - 1} more` : head
  }
  const pn = o?.plantName
  const name = typeof pn === "object" && pn?.name ? pn.name : pn || ""
  const st = o?.plantSubtype
  const sub =
    typeof st === "object" && (st?.subtypeName || st?.name)
      ? st.subtypeName || st.name
      : st || o?.subtypeName || ""
  return [name, sub].filter(Boolean).join(" · ") || "—"
}

function formatRecentBookingWindow(o) {
  const bs = o?.bookingSlot
  if (bs && typeof bs === "object") {
    const s = bs.startDay ?? bs.start
    const e = bs.endDay ?? bs.end
    if (s && e) return `${s} → ${e}`
    if (s) return String(s)
  }
  const d = o?.deliveryDate
  if (!d) return "—"
  if (typeof d === "object" && d?.year != null && d?.month != null) {
    const y = d.year
    const m = String(d.month).padStart(2, "0")
    const sd = d.startDay ?? d.day ?? "01"
    return moment(`${y}-${m}-${String(sd).padStart(2, "0")}`, "YYYY-MM-DD").format("D MMM YYYY")
  }
  try {
    return moment(d).format("D MMM YYYY")
  } catch {
    return "—"
  }
}

function totalDispatchedPlantsRecent(o) {
  const h = o?.dispatchHistory
  if (Array.isArray(h) && h.length) {
    const sum = h.reduce((s, x) => s + (Number(x?.quantity) || 0), 0)
    if (sum > 0) return sum
  }
  const total = Number(o?.totalPlants ?? o?.numberOfPlants ?? 0) || 0
  const remRaw = o?.remainingPlants
  const rem =
    remRaw != null && remRaw !== "" && Number.isFinite(Number(remRaw)) ? Number(remRaw) : null
  if (total > 0 && rem != null) {
    const diff = total - rem
    if (diff > 0) return diff
  }
  const st = String(o?.orderStatus || "").toUpperCase()
  if ((st === "DISPATCHED" || st === "COMPLETED") && total > 0 && rem === 0) return total
  return null
}

function resolveRecentOrderSalesPerson(order) {
  if (!order) return "—"
  if (order.salesPersonName) return order.salesPersonName
  const sp = order.salesPerson
  if (sp && typeof sp === "object" && sp.name) return sp.name
  return "—"
}

function resolveRecentOrderSalesPhone(order) {
  const sp = order?.salesPerson
  if (sp && typeof sp === "object" && sp.phoneNumber) return String(sp.phoneNumber)
  return ""
}

const useStyles = makeStyles()((theme) => ({
  dialog: {
    "& .MuiDialog-paper": {
      borderRadius: 12,
      boxShadow: "0 12px 40px rgba(0,0,0,0.15)",
      maxHeight: "90vh",
      maxWidth: "95vw",
      width: "100%"
    },
    "&.fullScreenDialog .MuiDialog-paper": {
      maxWidth: "100%",
      width: "100%",
      height: "100%",
      maxHeight: "100%",
      borderRadius: 0
    }
  },
  dialogTitle: {
    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    color: "white",
    padding: "10px 16px",
    position: "relative",
    "& .MuiTypography-root": {
      fontSize: "1.1rem",
      fontWeight: 600
    }
  },
  closeButton: {
    position: "absolute",
    right: 8,
    top: 8,
    color: "white",
    "&:hover": {
      backgroundColor: "rgba(255,255,255,0.1)"
    }
  },
  formContainer: {
    padding: "12px 16px",
    maxWidth: 520,
    margin: "0 auto",
    background: "#fafafa",
    minWidth: 0,
    overflowX: "hidden",
    "& .MuiFormHelperText-root": {
      marginLeft: 0,
      paddingLeft: "14px",
      marginTop: 2
    },
    "& .MuiOutlinedInput-root": {
      minWidth: 0,
      minHeight: 48,
    },
    "& .MuiOutlinedInput-root .MuiOutlinedInput-input": {
      padding: "12.5px 14px",
      fontSize: "0.9rem",
    },
    "& .MuiSelect-select": {
      padding: "12.5px 14px !important",
      fontSize: "0.9rem",
    },
  },
  formCard: {
    marginBottom: 8,
    borderRadius: 6,
    boxShadow: "0 1px 8px rgba(0,0,0,0.06)",
    border: "1px solid #e8e8e8",
    transition: "all 0.2s ease",
    minWidth: 0,
    "&:hover": {
      boxShadow: "0 2px 12px rgba(0,0,0,0.1)"
    }
  },
  cardHeader: {
    background: "linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)",
    padding: "6px 10px",
    borderBottom: "1px solid #e0e0e0",
    borderRadius: "6px 6px 0 0"
  },
  sectionTitle: {
    color: "#2c3e50",
    fontWeight: 600,
    fontSize: "0.9rem",
    display: "flex",
    alignItems: "center",
    gap: 4
  },
  orderTypeContainer: {
    marginBottom: 10
  },
  quotaTypeContainer: {
    marginTop: 8,
    padding: 10,
    backgroundColor: "#f8f9fa",
    borderRadius: 6,
    border: "1px solid #e9ecef"
  },
  quotaInfo: {
    marginTop: 6,
    padding: 8,
    backgroundColor: "#e3f2fd",
    borderRadius: 6,
    border: "1px solid #2196f3",
    display: "flex",
    alignItems: "center",
    gap: 6
  },
  submitButton: {
    marginTop: 8,
    padding: "8px 24px",
    fontSize: "0.9rem",
    borderRadius: 6,
    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    "&:hover": {
      background: "linear-gradient(135deg, #5a6fd8 0%, #6a4190 100%)"
    }
  },
  stepper: {
    padding: "4px 0",
    background: "transparent",
    width: "100%"
  },
  stepIcon: {
    backgroundColor: "#e0e0e0",
    "&.Mui-completed": {
      backgroundColor: "#4caf50"
    },
    "&.Mui-active": {
      backgroundColor: "#667eea"
    }
  },
  formSection: {
    padding: "8px 12px",
    minWidth: 0,
    overflow: "hidden",
    "& .MuiGrid-item": {
      marginBottom: 2,
      minWidth: 0
    }
  },
  infoChip: {
    margin: "2px 0",
    backgroundColor: "#e3f2fd",
    color: "#1976d2",
    fontWeight: 500
  },
  successChip: {
    backgroundColor: "#e8f5e8",
    color: "#2e7d32",
    fontWeight: 500
  },
  warningChip: {
    backgroundColor: "#fff3e0",
    color: "#f57c00",
    fontWeight: 500
  },
  farmerInfo: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: 6,
    backgroundColor: "#f0f8ff",
    borderRadius: 6,
    border: "1px solid #2196f3",
    marginBottom: 6
  },
  avatar: {
    backgroundColor: "#2196f3",
    width: 28,
    height: 28
  },
  slotInfo: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 6,
    backgroundColor: "#f5f5f5",
    borderRadius: 4,
    marginTop: 6
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255,255,255,0.8)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
    borderRadius: 12
  },
  compactForm: {
    "& .MuiCardContent-root": { padding: "10px 14px", "&:last-child": { paddingBottom: 10 } },
    "& .MuiCard-root": { marginBottom: 10 },
    "& .MuiFormControlLabel-root": { marginLeft: 0, marginRight: 0 },
    "& .MuiAlert-root": { padding: "8px 12px", "& .MuiAlert-message": { fontSize: "0.82rem" } },
    "& .MuiTypography-body2": { fontSize: "0.85rem" },
    "& .MuiRadioGroup-root": { gap: 4 },
    "& .MuiTypography-subtitle1": { fontSize: "0.85rem" },
    "& .MuiTypography-subtitle2": { fontSize: "0.8rem" },
    "& .MuiInputBase-input": { fontSize: "0.875rem" },
    "& .MuiInputLabel-root": { fontSize: "0.875rem" },
    "& .MuiFormLabel-root": { fontSize: "0.875rem" },
    "& .MuiOutlinedInput-root": { minWidth: 0, minHeight: 48 },
    "& .MuiOutlinedInput-input": {
      fontSize: "0.9rem",
      padding: "12.5px 14px",
    },
    "& .MuiFormHelperText-root": { paddingLeft: "12px" }
  }
}))

function defaultOrderStatusOnPlace(isInstantOrder, user) {
  if (isInstantOrder) return "DISPATCHED"
  const markers = [user?.jobTitle, user?.role]
    .filter(Boolean)
    .map((s) => String(s).toUpperCase().trim())
  if (
    markers.some(
      (t) =>
        t === "OFFICE_ADMIN" ||
        t === "SUPERADMIN" ||
        t === "SUPER_ADMIN"
    )
  ) {
    return "ACCEPTED"
  }
  return "PENDING"
}

const AddOrderForm = ({
  open,
  onClose,
  onSuccess,
  fullScreen = false,
  initialPlantId = null,
  initialSubtypeId = null,
  initialSlotId = null,
  initialStartDay = null,
  /** From buildCopyOrderPrefillFromRow — plant/slot/location copied; farmer name & payment cleared */
  copyFromOrder = null,
  /** Booking-group WhatsApp pending row — prefill same path as paste + sales/dealer from sender phone */
  whatsappPendingOrder = null,
}) => {
  const { classes } = useStyles()
  const prefillAppliedRef = useRef(false)
  const copyPrefillAppliedRef = useRef(false)
  const whatsappPendingAppliedRef = useRef(false)
  const pastedCavityRef = useRef("")
  const formRootRef = useRef(null)
  
  // ============================================================================
  // REDUX & USER DATA
  // ============================================================================
  const userData = useSelector((state) => state?.userData?.userData)
  const appUser = useSelector((state) => state?.app?.user)
  const token = useSelector((state) => state?.app?.token)
  const user = userData || appUser || {}

  /** Instant orders credit the logged-in user as sales person (assign-order step not used). */
  const getLoggedInSalesPersonId = () => {
    const raw = user?._id ?? user?.id
    if (raw == null || raw === "") return null
    return typeof raw === "string" ? raw : String(raw)
  }

  // ============================================================================
  // FORM STATE
  // ============================================================================
  const [formData, setFormData] = useState(() => ({
    date: new Date(),
    name: "",
    village: "",
    taluka: "",
    district: "",
    state: "Maharashtra", // Default state
    stateName: "Maharashtra",
    districtName: "",
    talukaName: "",
    mobileNumber: "",
    noOfPlants: "",
    typeOfPlant: "",
    rate: "",
    plant: "",
    subtype: "",
    orderDate: null, // Changed from selectedSlot to orderDate
    transferredSlotId: null, // Slot ID if booking is transferred to nearby slot
    cavity: "",
    sales: null,
    dealer: null,
    // Order For fields (book-for beneficiary — separate from booking farmer location)
    orderForEnabled: false,
    orderForName: "",
    orderForAddress: "",
    orderForMobileNumber: "",
    orderForState: "Maharashtra",
    orderForStateName: "Maharashtra",
    orderForDistrict: "",
    orderForDistrictName: "",
    orderForTaluka: "",
    orderForTalukaName: "",
    orderForVillage: "",
    // Screenshot fields
    screenshots: [],
    // Seed plan for sowing-allowed plants (booking: one checkbox)
    farmerGivesSeed: false,
    sowingNotes: "",
    raisingSeedPackets: "",
  }))

  // ============================================================================
  // UI STATE
  // ============================================================================
  const [loading, setLoading] = useState(false)
  const [mobileLoading, setMobileLoading] = useState(false)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [mappingsLoading, setMappingsLoading] = useState(false)
  const [activeStep, setActiveStep] = useState(0)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [confirmationData, setConfirmationData] = useState({})

  /** Booking-time excess cover (sowing batches within delivery ±5d). */
  const [excessPreview, setExcessPreview] = useState(null)
  const [excessLoading, setExcessLoading] = useState(false)
  const [excessDialogOpen, setExcessDialogOpen] = useState(false)
  /** { decision: "COVER" | "SOW", picks?: [{ batchId, slotId, plants, sowingDate, plantReadyDate, offsetDays, shedName }], picksMap? (by sowing-date row), offered? } */
  const [sowingCoverChoice, setSowingCoverChoice] = useState(null)
  const excessPreviewRef = useRef(null)
  const sowingCoverChoiceRef = useRef(null)
  const submitAfterCoverChoiceRef = useRef(false)

  // ============================================================================
  // ORDER TYPE STATE
  // ============================================================================
  const [isInstantOrder, setIsInstantOrder] = useState(false)
  /** Instant: farmer already took plants — link WA unlinked entry or manual shed/sowing. */
  const [alreadyTookPlants, setAlreadyTookPlants] = useState(false)
  /** Fills InstantPlantLineItems qty when a WA unlinked entry is selected. */
  const [waQtyAutofill, setWaQtyAutofill] = useState(null)
  const [alreadyTookSelection, setAlreadyTookSelection] = useState({
    mode: "entry",
    unlinkedLoadId: "",
    inwardSelections: [],
    sowBatchSelections: [],
    shedBatchKey: "",
    shedId: "",
    sowBatchId: "",
  })
  /** Instant multi-plant lines (API shape from InstantPlantLineItems). */
  const [plantLineItems, setPlantLineItems] = useState([])
  const [bulkOrder, setBulkOrder] = useState(false)
  const [quotaType, setQuotaType] = useState(null) // "dealer" or "company"
  const [selectedSlotMonth, setSelectedSlotMonth] = useState("") // For dealer order: month-first then slot
  /** Farmer order + dealer quota: user must pick a wallet slot; delivery date only within that slot */
  const [selectedDealerQuotaSlotId, setSelectedDealerQuotaSlotId] = useState(null)

  /** Last nursery orders for looked-up farmer (mobile Quick Order parity) */
  const [recentOrders, setRecentOrders] = useState([])
  const [recentOrdersLoading, setRecentOrdersLoading] = useState(false)
  const [historyAnchor, setHistoryAnchor] = useState(null)

  /** Admin/office: must pick Dealer or Sales (no implicit logged-in user — avoids empty salesPerson on submit). */
  const [attributionMode, setAttributionMode] = useState("sales")
  const [attributionId, setAttributionId] = useState("")

  // ============================================================================
  // FARMER DATA STATE
  // ============================================================================
  const [farmerData, setFarmerData] = useState({})

  // ============================================================================
  // DROPDOWN DATA STATE
  // ============================================================================
  const [plants, setPlants] = useState([])
  const plantsRef = useRef([])
  plantsRef.current = plants
  const [subTypes, setSubTypes] = useState([])
  const [slots, setSlots] = useState([])
  const [sales, setSales] = useState([])
  const [dealers, setDealers] = useState([])
  const [cavities, setCavities] = useState([])
  /** When a pasted number is not a saved farmer, keep the name and place from the message. */
  const keepPastedFarmerRef = useRef(false)

  // ============================================================================
  // SLOT & PRODUCT STATE
  // ============================================================================
  const [allSlots, setAllSlots] = useState([])
  const [filteredSlotsByProduct, setFilteredSlotsByProduct] = useState([])
  const [plantProductMappings, setPlantProductMappings] = useState([])
  const [plantDetails, setPlantDetails] = useState(new Map())
  const [available, setAvailable] = useState(null)

  // ============================================================================
  // DEALER & RATE STATE
  // ============================================================================
  const [dealerWallet, setDealerWallet] = useState({})
  const [rate, setRate] = useState(null)
  const [rateManuallySet, setRateManuallySet] = useState(false)

  // ============================================================================
  // PAYMENT STATE
  // ============================================================================
  const [newPayment, setNewPayment] = useState({
    paidAmount: "",
    paymentDate: moment().format("YYYY-MM-DD"),
    modeOfPayment: "",
    bankName: "",
    transactionId: "",
    remark: "",
    receiptPhoto: [], // Array of image URLs (uploaded to media endpoint)
    receiptPayeeName: "",
    paymentStatus: "PENDING", // Default to PENDING, will be updated based on payment type
    isWalletPayment: false
  })
  const [upiOcrLoading, setUpiOcrLoading] = useState(false)
  const [paymentAccordionExpanded, setPaymentAccordionExpanded] = useState(false)

  // ============================================================================
  // EFFECTS - INITIALIZATION
  // ============================================================================
  
  // Initialize form with user defaults
  useEffect(() => {
    if (user && Object.keys(user).length > 0) {
      const { defaultState, defaultDistrict, defaultTaluka, defaultVillage } = user
      setFormData((prev) => ({
        ...prev,
        village: defaultVillage || "",
        state: defaultState || "Maharashtra",
        district: defaultDistrict || "",
        taluka: defaultTaluka || "",
        stateName: defaultState || "Maharashtra",
        districtName: defaultDistrict || "",
        talukaName: defaultTaluka || ""
      }))
    }
    // Note: Default state is already set in initial state, so no need to set it again
  }, [user])


  // Load initial data on mount
  useEffect(() => {
    loadInitialData()
  }, [])

  // Load dealer wallet when dealer quota selected AND subtype selected (API called after subtype for quota display)
  useEffect(() => {
    if (quotaType === "dealer" && formData?.subtype) {
      const dealerId = formData?.dealer || (user?.jobTitle === "DEALER" ? user?._id : null)
      if (dealerId) {
        loadDealerWallet(dealerId)
      }
    }
  }, [quotaType, formData?.dealer, formData?.subtype, user?.jobTitle, user?._id])

  useEffect(() => {
    if (bulkOrder || quotaType !== "dealer") {
      setSelectedDealerQuotaSlotId(null)
    }
  }, [bulkOrder, quotaType, formData?.plant, formData?.subtype, formData?.dealer])

  useEffect(() => {
    if (bulkOrder || quotaType !== "dealer" || !selectedDealerQuotaSlotId || slotsLoading) return
    const ok = slots.some((s) => String(s.value) === String(selectedDealerQuotaSlotId))
    if (!ok) {
      setSelectedDealerQuotaSlotId(null)
    }
  }, [slots, slotsLoading, bulkOrder, quotaType, selectedDealerQuotaSlotId])

  // Auto-set dealer and quota type when user is DEALER (selection only for SUPERADMIN/OFFICE_ADMIN)
  useEffect(() => {
    if (user?.jobTitle === "DEALER" && user?._id && !formData?.dealer) {
      handleInputChange("dealer", user._id)
      setQuotaType("dealer")
    }
  }, [user?.jobTitle, user?._id, formData?.dealer])

  // Debounced mobile number for farmer lookup
  const debouncedMobileNumber = useDebounce(formData?.mobileNumber || "", 500)

  // Auto-fill farmer data when mobile number is entered
  useEffect(() => {
    if (debouncedMobileNumber?.length === 10) {
      setMobileLoading(true)
      getFarmerByMobile(debouncedMobileNumber, { silent: keepPastedFarmerRef.current })
    } else if (farmerData && debouncedMobileNumber?.length < 10) {
      resetFarmerData()
    }
  }, [debouncedMobileNumber])

  // Load subtypes and product mappings when plant changes
  useEffect(() => {
    if (formData?.plant) {
      loadSubTypes(formData?.plant)
      loadAllPlantProductMappings(formData?.plant)
    }
  }, [formData?.plant])

  // Load slots when subtype changes (or when dealer order selected - dealer quota vs company)
  useEffect(() => {
    if (formData?.plant && formData?.subtype) {
      loadSlots(formData.plant, formData.subtype)
    }
  }, [formData?.plant, formData?.subtype, quotaType, dealerWallet, formData?.dealer, bulkOrder])

  // GH 15 is not a bookable variety when Pandurang is on the same plant.
  useEffect(() => {
    const nextId = bookedSubtypeId(subTypes, formData?.subtype)
    if (!nextId || String(nextId) === String(formData?.subtype || "")) return
    handleInputChange("subtype", nextId)
  }, [subTypes, formData?.subtype])

  // Refresh catalog lists when the dialog opens so dropdowns are not stale.
  // Prefill flags stay set if the dialog was only dismissed, so reopening keeps typed data.
  useEffect(() => {
    if (!open) return
    void Promise.all([loadPlants(), loadSales(), loadDealers(), loadCavities()]).catch(() => {})
  }, [open])

  // A new book / copy source should apply once. Dismissing the dialog does not clear typed fields.
  useEffect(() => {
    prefillAppliedRef.current = false
  }, [initialPlantId, initialSubtypeId, initialSlotId, initialStartDay])

  useEffect(() => {
    copyPrefillAppliedRef.current = false
  }, [copyFromOrder])

  // Prefill from "Copy order" on dashboard (excludes farmer name & payment)
  useEffect(() => {
    if (!open || !copyFromOrder || copyPrefillAppliedRef.current) return
    if (plants.length === 0) return
    copyPrefillAppliedRef.current = true

    const { formData: fd, bulkOrder: bb, quotaType: qt } = copyFromOrder
    if (fd && typeof fd === "object") {
      setFormData((prev) => ({
        ...prev,
        ...fd,
        name: "",
        mobileNumber: "",
      }))
      if (fd.dealer) {
        setAttributionMode("dealer")
        setAttributionId(fd.dealer)
      } else if (fd.sales) {
        setAttributionMode("sales")
        setAttributionId(fd.sales)
      }
    }
    if (bb != null) setBulkOrder(Boolean(bb))
    if (qt != null) setQuotaType(qt)
    setIsInstantOrder(false)
    setRateManuallySet(true)
    setNewPayment({
      paidAmount: "",
      paymentDate: moment().format("YYYY-MM-DD"),
      modeOfPayment: "",
      bankName: "",
      transactionId: "",
      remark: "",
      receiptPhoto: [],
      receiptPayeeName: "",
      paymentStatus: "PENDING",
      isWalletPayment: false,
    })
    setPaymentAccordionExpanded(false)
    Toast.success("Order copied — enter farmer name and payment")
  }, [open, copyFromOrder, plants])

  // Prefill from Available Stock "Book" action
  useEffect(() => {
    if (!open || !initialPlantId || prefillAppliedRef.current || copyFromOrder) return
    if (plants.length === 0) return
    prefillAppliedRef.current = true
    setFormData((prev) => ({
      ...prev,
      plant: initialPlantId,
      subtype: initialSubtypeId || prev.subtype,
    }))
  }, [open, initialPlantId, initialSubtypeId, plants, copyFromOrder])

  // Banana 8, watermelon/muskmelon 126, papaya 60 — unless the pasted message named a media/cavity.
  useEffect(() => {
    if (!formData?.plant || cavities.length === 0) return
    const pasted = pastedCavityRef.current
    const pastedId = pasted ? trayIdForCavityCount(cavities, pasted) : ""
    if (pasted) pastedCavityRef.current = ""
    const id = pastedId || cavityIdForPlant(formData.plant, plants, cavities)
    if (!id) return
    setFormData((prev) => (String(prev.cavity) === String(id) ? prev : { ...prev, cavity: id }))
  }, [formData?.plant, cavities, plants])

  useEffect(() => {
    if (!open || !initialSlotId || copyFromOrder) return
    if (allSlots.length === 0) return
    const slot = allSlots.find((s) => String(s.value) === String(initialSlotId))
    const start = initialStartDay || slot?.startDay
    if (!start || !moment(start, "DD-MM-YYYY", true).isValid()) return
    const orderDate = moment(start, "DD-MM-YYYY").toDate()
    setFormData((prev) => ({
      ...prev,
      orderDate,
      transferredSlotId: initialSlotId,
    }))
    const availableQty = getAvailableQuantityForDate(
      orderDate,
      formData?.productMappingId,
      formData?.productName
    )
    if (availableQty != null) setAvailable(availableQty)
  }, [open, initialSlotId, initialStartDay, allSlots])

  // Load both lists so a pasted message can match a dealer or a salesperson.
  useEffect(() => {
    if (!open || bulkOrder) return
    void loadDealers()
    void loadSales()
  }, [open, attributionMode, bulkOrder])

  // Ensure wallet payment is unchecked for dealer orders
  useEffect(() => {
    if (bulkOrder && newPayment.isWalletPayment) {
      setNewPayment((prev) => ({ ...prev, isWalletPayment: false }))
    }
  }, [bulkOrder])

  // Reset selected month when plant/subtype or slots change (dealer order)
  useEffect(() => {
    if (bulkOrder) {
      setSelectedSlotMonth("")
    }
  }, [bulkOrder, formData?.plant, formData?.subtype, slots])

  // ============================================================================
  // DATA LOADING FUNCTIONS
  // ============================================================================
  
  const loadInitialData = async () => {
    setLoading(true)
    try {
      await Promise.all([loadPlants(), loadSales(), loadDealers(), loadCavities()])
    } catch (error) {
      console.error("Error loading initial data:", error)
      Toast.error("Failed to load initial data")
    } finally {
      setLoading(false)
    }
  }

  const loadPlants = async () => {
    try {
      const instance = NetworkManager(API.slots.GET_PLANTS)
      const response = await instance.request()
      if (response?.data) {
        const plantsData = response.data.map((plant) => ({
          label: plant.name,
          value: String(plant.plantId),
          sowingAllowed: plant.sowingAllowed || false // Track if sowing is allowed
        }))
        setPlants(plantsData)
        // Store full plant data for subtype name lookup
        const plantsMap = new Map()
        response.data.forEach(plant => {
          plantsMap.set(String(plant.plantId), plant)
        })
        setPlantDetails(plantsMap)
      }
    } catch (error) {
      console.error("Error loading plants:", error)
    }
  }
  
  // ============================================================================
  // HELPER FUNCTIONS
  // ============================================================================
  
  // Calculate form completion percentage
  const getFormCompletionPercentage = () => {
    const requiredFields = [
      'name', 'mobileNumber', 'village', 'taluka', 'district', 'state',
      'noOfPlants', 'plant', 'subtype', 'orderDate', 'cavity'
    ]
    const filledFields = requiredFields.filter(field => {
      const value = formData?.[field]
      return value !== null && value !== undefined && value !== ''
    })
    return Math.round((filledFields.length / requiredFields.length) * 100)
  }

  // Get form completion status
  const getFormCompletionStatus = () => {
    const percentage = getFormCompletionPercentage()
    if (percentage === 100) return { text: 'Ready to Submit', color: 'success' }
    if (percentage >= 75) return { text: 'Almost Complete', color: 'warning' }
    if (percentage >= 50) return { text: 'In Progress', color: 'info' }
    return { text: 'Getting Started', color: 'default' }
  }

  // Get missing required fields
  const getMissingFields = () => {
    const requiredFields = {
      name: 'Farmer Name',
      mobileNumber: 'Mobile Number',
      village: 'Village',
      taluka: 'Taluka',
      district: 'District',
      state: 'State',
      noOfPlants: 'Number of Plants',
      plant: 'Plant',
      subtype: 'Subtype',
      orderDate: 'Delivery Date',
      cavity: 'Cavity'
    }
    
    const missing = []
    Object.entries(requiredFields).forEach(([key, label]) => {
      const value = formData?.[key]
      if (!value || value === '' || (key === 'mobileNumber' && value.length !== 10)) {
        missing.push(label)
      }
    })
    
    return missing
  }

  // Get subtype name from subtypeId
  const getSubtypeName = (subtypeId, plantId) => {
    if (!subtypeId || !plantId) return ""
    
    // First try from subTypes list (if subtype is selected)
    const subtype = subTypes.find(s => 
      s.value === subtypeId || 
      s.value?.toString() === subtypeId?.toString()
    )
    if (subtype) return subtype.label
    
    // Then try from plant details Map
    const plant = plantDetails.get(plantId)
    if (plant && plant.subtypes) {
      const subtypeObj = plant.subtypes.find(st => 
        st._id?.toString() === subtypeId?.toString() ||
        st.subtypeId?.toString() === subtypeId?.toString()
      )
      if (subtypeObj) return subtypeObj.name || subtypeObj.subtypeName || ""
    }
    
    return ""
  }

  const loadCavities = async () => {
    try {
      const instance = NetworkManager(API.TRAY.GET_TRAYS)
      const response = await instance.request({}, { page: 1, limit: 100, status: "true" })
      const trayData = response?.data?.data?.data || []

      const formattedCavities = trayData
        .filter((tray) => tray?.isActive !== false)
        .map((tray) => ({
          value: String(tray._id),
          label: tray.name ? `${tray.name} (${tray.cavity} cavity)` : `${tray.cavity} cavity`,
          cavity: Number(tray.cavity),
          numberPerCrate: tray.numberPerCrate,
          name: tray.name
        }))

      setCavities(formattedCavities)
      setFormData((prev) => {
        const autoId = cavityIdForPlant(prev.plant, plantsRef.current, formattedCavities)
        if (autoId) return { ...prev, cavity: autoId }
        if (prev.cavity && formattedCavities.some((t) => String(t.value) === String(prev.cavity))) {
          return prev
        }
        const preferred =
          formattedCavities.find((t) => Number(t.cavity) === 8) ||
          formattedCavities[0]
        const id = preferred?.value
        if (!id) return prev
        return { ...prev, cavity: String(id) }
      })
    } catch (error) {
      console.error("Error loading cavities:", error)
      setCavities([])
    }
  }

  const loadSubTypes = async (plantId) => {
    try {
      const instance = NetworkManager(API.slots.GET_PLANTS_SUBTYPE)
      const response = await instance.request(null, { plantId, year: new Date().getFullYear() })
      if (response?.data?.subtypes) {
        const subtypes = response.data.subtypes.map((subtype) => mapSubtypeOption(subtype))
        setSubTypes(subtypes)
      } else {
        setSubTypes([])
      }
    } catch (error) {
      console.error("Error loading subtypes:", error)
      setSubTypes([])
    }
  }

  // Load all plant product mappings for a plant (all subtypes)
  const loadAllPlantProductMappings = async (plantId) => {
    if (!plantId) {
      setPlantProductMappings([])
      setMappingsLoading(false)
      return
    }

    setMappingsLoading(true)
    try {
      // Use the endpoint: /api/v1/plant-product-mappings?plantId=xxx&isActive=true
      const instance = NetworkManager(API.INVENTORY.GET_ALL_PLANT_PRODUCT_MAPPINGS)
      const response = await instance.request({}, { plantId, isActive: true })
      
      if (response?.data) {
        const apiResponse = response.data
        const mappings = apiResponse?.data || apiResponse || []
        // Filter to only active mappings and ensure they're arrays
        const activeMappings = Array.isArray(mappings) 
          ? mappings.filter(m => m.isActive !== false)
          : []
        setPlantProductMappings(activeMappings)
      } else {
        setPlantProductMappings([])
      }
    } catch (error) {
      console.error("Error loading all plant product mappings:", error)
      setPlantProductMappings([])
    } finally {
      setMappingsLoading(false)
    }
  }

  // Load plant product mappings for ready plants products (kept for backward compatibility)
  const loadPlantProductMappings = async (plantId, subtypeId) => {
    if (!plantId || !subtypeId) {
      setPlantProductMappings([])
      setMappingsLoading(false)
      return
    }

    setMappingsLoading(true)
    try {
      // Use the endpoint: /api/v1/plant-product-mappings/plant/:plantId/subtype/:subtypeId
      const instance = NetworkManager(API.INVENTORY.GET_MAPPINGS_BY_PLANT_SUBTYPE)
      // The endpoint expects plantId and subtypeId as path parameters (array)
      const response = await instance.request({}, [plantId, subtypeId])
      
      if (response?.data) {
        const apiResponse = response.data
        const mappings = apiResponse?.data || apiResponse || []
        // Filter to only active mappings
        const activeMappings = Array.isArray(mappings) 
          ? mappings.filter(m => m.isActive !== false)
          : []
        setPlantProductMappings(activeMappings)
      } else {
        setPlantProductMappings([])
      }
    } catch (error) {
      console.error("Error loading plant product mappings:", error)
      setPlantProductMappings([])
    } finally {
      setMappingsLoading(false)
    }
  }

  // Check if a date is within a product's date range
  const isDateInProductRange = (selectedDate, dateRange) => {
    if (!selectedDate || !dateRange || !dateRange.startDate || !dateRange.endDate) {
      return false
    }
    
    const selected = moment(selectedDate)
    const start = moment(dateRange.startDate, "DD-MM-YYYY", true)
    const end = moment(dateRange.endDate, "DD-MM-YYYY", true)
    
    if (!start.isValid() || !end.isValid()) {
      return false
    }
    
    return selected.isSameOrAfter(start, "day") && selected.isSameOrBefore(end, "day")
  }

  const loadSlots = async (plantId, subtypeId) => {
    if (!plantId || !subtypeId) return
    setSlotsLoading(true)
    try {
      // For dealer orders (bulkOrder): always use slots API - ensures slots load on mobile when dealer selects plant/subtype
      // For normal orders with dealer quota: use dealer wallet when we have matching entries
      const shouldUseDealerQuota =
        !bulkOrder &&
        formData?.dealer &&
        quotaType === "dealer" &&
        dealerWallet?.entries?.length > 0

      if (shouldUseDealerQuota) {
        // Filter dealer wallet entries for the selected plant and subtype
        const relevantEntries = dealerWallet.entries.filter(
          (entry) => entry.plantTypeId === plantId && entry.subTypeId === subtypeId
        )

        // Create slots from dealer quota data
        const dealerQuotaSlots = relevantEntries
          .map((entry) => {
            if (!entry.startDay || !entry.endDay) {
              return null
            }

            // Validate date format
            const startDateValid = moment(entry.startDay, "DD-MM-YYYY", true).isValid()
            const endDateValid = moment(entry.endDay, "DD-MM-YYYY", true).isValid()

            if (!startDateValid || !endDateValid) {
              return null
            }

            const slotLabel = formatSlotPeriod(entry.startDay, entry.endDay)

            // Use dealer quota remaining quantity
            const available = entry.remainingQuantity || 0

            return {
              label: slotLabel ? `${slotLabel} (${available} available - DEALER QUOTA)` : `${entry.startDay} - ${entry.endDay} (${available} available - DEALER QUOTA)`,
              value: entry.bookingSlotId,
              availableQuantity: available,
              startDay: entry.startDay,
              endDay: entry.endDay,
              totalPlants: entry.quantity || 0,
              totalBookedPlants: entry.bookedQuantity || 0,
              isDealerQuota: true,
              dealerQuotaData: entry
            }
          })
          .filter((slot) => slot !== null && slot.availableQuantity > 0)

        // Only use dealer wallet slots if we got some; otherwise fall through to API
        if (dealerQuotaSlots.length > 0) {
          setAllSlots(dealerQuotaSlots)
          setSlots(dealerQuotaSlots)
          setFilteredSlotsByProduct([])
          return
        }
      }

      // Use fast simple slots endpoint (for dealer orders, normal orders, or when dealer quota has no matching slots)
      // Fetch slots for both 2025 and 2026
      const years = [2026, 2027]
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
      
      responses.forEach((response, index) => {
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
        const isSowingAllowedPlant = selectedPlant?.sowingAllowed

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

            const slotLabel = formatSlotPeriod(startDay, endDay)

            // Calculate available plants (can be negative for sowing-allowed plants)
            const available = availablePlants !== undefined ? availablePlants : totalPlants - (totalBookedPlants || 0)

            // Include productStock if available
            const productStock = slot.productStock || []
            
            return {
              label: slotLabel ? `${slotLabel} (${available} available)` : `${startDay} - ${endDay} (${available} available)`,
              value: _id,
              availableQuantity: available,
              startDay,
              endDay,
              month: month || moment(startDay, "DD-MM-YYYY").format("MMMM"),
              totalPlants,
              totalBookedPlants,
              productStock: productStock // Include productStock for product selection
            }
          })
          .filter((slot) => {
            // For sowing-allowed plants, show all slots (even with negative availability)
            // For regular plants, only show slots with positive availability
            return slot !== null && (isSowingAllowedPlant || slot.availableQuantity > 0)
          })

        setAllSlots(processedSlots) // Store all slots
        // Apply product date range filter if a product is selected
        if (formData?.productMappingId) {
          const selectedMapping = plantProductMappings.find(m => m._id === formData.productMappingId)
          if (selectedMapping) {
            const filtered = processedSlots.filter(slot => {
              if (!slot.startDay || !slot.endDay) return false
              const slotStart = moment(slot.startDay, "DD-MM-YYYY")
              const slotEnd = moment(slot.endDay, "DD-MM-YYYY")
              const productStart = moment(selectedMapping.dateRange.startDate, "DD-MM-YYYY")
              const productEnd = moment(selectedMapping.dateRange.endDate, "DD-MM-YYYY")
              // Check if slot overlaps with product date range
              return (slotStart.isSameOrAfter(productStart, "day") && slotStart.isSameOrBefore(productEnd, "day")) ||
                     (slotEnd.isSameOrAfter(productStart, "day") && slotEnd.isSameOrBefore(productEnd, "day")) ||
                     (slotStart.isBefore(productStart, "day") && slotEnd.isAfter(productEnd, "day"))
            })
            setSlots(filtered)
            setFilteredSlotsByProduct(filtered)
          } else {
            setSlots(processedSlots)
            setFilteredSlotsByProduct([])
          }
        } else {
          setSlots(processedSlots)
          setFilteredSlotsByProduct([])
        }
      } else {
        setSlots([])
        setAllSlots([])
        setFilteredSlotsByProduct([])
      }
    } catch (error) {
      console.error("Error loading slots:", error)
      setSlots([])
      setAllSlots([])
      setFilteredSlotsByProduct([])
    } finally {
      setSlotsLoading(false)
    }
  }

  const loadSales = async () => {
    try {
      const instance = NetworkManager(API.EMPLOYEE.GET_EMPLOYEE)
      // Sales attribution list: SALES + DISPATCH_MANAGER (e.g. Dipak Patil)
      const response = await instance.request(null, {
        jobTitle: "SALES,DISPATCH_MANAGER",
      })
      if (response?.data?.data) {
        const seen = new Set()
        const salespeople = response.data.data
          .map((salesperson) => ({
            label: salesperson.name,
            value: salesperson._id,
          }))
          .filter((row) => {
            const id = String(row.value || "")
            if (!id || seen.has(id)) return false
            seen.add(id)
            return true
          })
          .sort((a, b) => String(a.label || "").localeCompare(String(b.label || "")))
        setSales(salespeople)
      }
    } catch (error) {
      console.error("Error loading salespeople:", error)
    }
  }

  const loadDealers = async () => {
    try {
      const instance = NetworkManager(API.EMPLOYEE.GET_EMPLOYEE)
      const response = await instance.request(null, { jobTitle: "DEALER" })

      if (response?.data?.data) {
        const dealersList = response.data.data.map((dealer) => ({
          label: dealer.name,
          value: dealer._id
        }))
        setDealers(dealersList)
      } else {
        setDealers([])
      }
    } catch (error) {
      console.error("Error loading dealers:", error)
      setDealers([])
    }
  }

  const loadDealerWallet = async (dealerId) => {
    try {
      const instance = NetworkManager(API.USER.GET_DEALER_WALLET_DETAILS)
      const response = await instance.request(null, [dealerId])

      // Transform the API response to match expected structure
      // Check both possible structures
      const plantDetails = response.data?.plantDetails || response.data?.data?.plantDetails
      const financial = response.data?.financial || response.data?.data?.financial

      if (plantDetails) {
        // Transform plantDetails to wallet entries format with slot dates
        const entries = []
        plantDetails.forEach((plant) => {
          (plant.slotDetails || []).forEach((slot) => {
            entries.push({
              plantTypeId: plant.plantType,
              subTypeId: plant.subType,
              bookingSlotId: slot.slotId,
              remainingQuantity: slot.remainingQuantity,
              quantity: slot.quantity,
              bookedQuantity: slot.bookedQuantity,
              // Include slot dates from the API response
              startDay: slot.dates?.startDay,
              endDay: slot.dates?.endDay,
              month: slot.dates?.month
            })
          })
        })

        const walletData = {
          entries,
          plantDetails, // Store for Dealer Quota Summary (mobile + desktop)
          // Include financial data for wallet balance display
          availableAmount: financial?.availableAmount || 0,
          totalOrderAmount: financial?.totalOrderAmount || 0,
          totalPaidAmount: financial?.totalPaidAmount || 0,
          remainingAmount: financial?.remainingAmount || 0
        }
        setDealerWallet(walletData)

        // Create slot details from wallet data instead of calling separate API
        await createSlotDetailsFromWallet(entries)
      } else {
        setDealerWallet({})
      }
    } catch (error) {
      console.error("Error loading dealer wallet:", error)
      setDealerWallet({})
    }
  }

  // Create slot details from dealer wallet entries (using dates from wallet data)
  const createSlotDetailsFromWallet = async (entries) => {
    try {
      // Get unique slot IDs from entries
      const slotIds = [...new Set(entries.map((entry) => entry.bookingSlotId))]

      // Check which slots are already loaded
      const existingSlotIds = slots.map((slot) => slot.value)
      const missingSlotIds = slotIds.filter((id) => !existingSlotIds.includes(id))

      if (missingSlotIds.length === 0) {
        return
      }

      // Create slot details from wallet data
      for (const slotId of missingSlotIds) {
        try {
          // Find the entry with this slot ID
          const entry = entries.find((entry) => entry.bookingSlotId === slotId)

          if (entry && entry.startDay && entry.endDay && entry.month) {

            // Format the slot label as "7 Jan to 15 Jan"
            const slotLabel = formatSlotPeriod(entry.startDay, entry.endDay)

            const slotDetail = {
              value: slotId,
              label: slotLabel ? `${slotLabel} (${entry.remainingQuantity || 0} available)` : `${entry.startDay} - ${entry.endDay} (${entry.remainingQuantity || 0} available)`,
              availableQuantity: entry.remainingQuantity || 0,
              startDay: entry.startDay,
              endDay: entry.endDay,
              totalPlants: entry.quantity || 0,
              totalBookedPlants: entry.bookedQuantity || 0
            }

            // Add to slots array if not already present
            if (!slots.find((slot) => slot.value === slotId)) {
              setSlots((prev) => [...prev, slotDetail])
            }
          } else {
            // Fallback to placeholder
            const slotDetail = {
              value: slotId,
              label: `Slot ${slotId} (Date TBD)`,
              availableQuantity: entry?.remainingQuantity || 0
            }

            if (!slots.find((slot) => slot.value === slotId)) {
              setSlots((prev) => [...prev, slotDetail])
            }
          }
        } catch (error) {
          console.error("Error processing slot details for slot ID:", slotId, error)
          // Fallback to placeholder on error
          const slotDetail = {
            value: slotId,
            label: `Slot ${slotId} (Error processing)`,
            availableQuantity: 0
          }

          if (!slots.find((slot) => slot.value === slotId)) {
            setSlots((prev) => [...prev, slotDetail])
          }
        }
      }
    } catch (error) {
      console.error("Error in createSlotDetailsFromWallet:", error)
    }
  }

  const fetchRecentFarmerOrders = async (farmerId) => {
    if (!farmerId) {
      setRecentOrders([])
      return
    }
    setRecentOrdersLoading(true)
    try {
      const instance = NetworkManager(API.FARMER.GET_FARMER_ORDERS)
      const response = await instance.request({}, { pathParams: [farmerId], limit: RECENT_ORDER_LIMIT })
      const data = response?.data?.data
      const list = Array.isArray(data) ? data : []
      const sorted = [...list].sort((a, b) => orderSortTime(b) - orderSortTime(a))
      setRecentOrders(sorted.slice(0, RECENT_ORDER_LIMIT))
    } catch {
      setRecentOrders([])
    } finally {
      setRecentOrdersLoading(false)
    }
  }

  const getFarmerByMobile = async (mobileNumber, { silent = false } = {}) => {
    try {
      const instance = NetworkManager(API.FARMER.GET_FARMER_BY_MOBILE)
      const response = await instance.request(null, [mobileNumber], { silent })

      if (response?.data?.data) {
        keepPastedFarmerRef.current = false
        const farmer = response.data.data
        setFarmerData(farmer)
        if (farmer._id) {
          fetchRecentFarmerOrders(farmer._id)
        } else {
          setRecentOrders([])
        }

        // Auto-fill taluka and village regardless of selection values
        const farmerTaluka = farmer.talukaName || farmer.taluka || ""
        const farmerVillage = farmer.village || ""
        const farmerDistrict = farmer.districtName || farmer.district || ""
        const farmerState = farmer.stateName || farmer.state || "Maharashtra"

        // Prefill all location fields when farmer is found
        setFormData((prev) => {
          const newFormData = {
            ...prev,
            name: farmer.name,
            village: farmerVillage,
            state: farmerState,
            district: farmerDistrict,
            taluka: farmerTaluka,
            stateName: farmerState,
            districtName: farmerDistrict,
            talukaName: farmerTaluka
          }

          return newFormData
        })
      } else if (keepPastedFarmerRef.current) {
        setFarmerData({})
        setRecentOrders([])
      } else {
        // No farmer found - reset farmer data but keep Maharashtra as default state
        resetFarmerData()
      }
    } catch (error) {
      console.error("Error fetching farmer:", error)
      if (!keepPastedFarmerRef.current) {
        resetFarmerData()
      }
    } finally {
      setMobileLoading(false)
    }
  }

  const resetFarmerData = () => {
    setFarmerData({})
    setRecentOrders([])
    setHistoryAnchor(null)
    setMobileLoading(false)
    
    // Only reset farmer-specific fields, keep user defaults for location
    if (user && Object.keys(user).length > 0) {
      const { defaultState, defaultDistrict, defaultTaluka, defaultVillage } = user
      setFormData((prev) => ({
        ...prev,
        name: "",
        village: defaultVillage || "",
        state: defaultState || "Maharashtra",
        district: defaultDistrict || "",
        taluka: defaultTaluka || "",
        stateName: defaultState || "Maharashtra",
        districtName: defaultDistrict || "",
        talukaName: defaultTaluka || ""
      }))
    } else {
      // If no user data, just reset farmer name and keep default state
      setFormData((prev) => ({
        ...prev,
        name: "",
        // Keep existing location values or defaults
        state: prev.state || "Maharashtra",
        stateName: prev.stateName || "Maharashtra"
      }))
    }
  }

  // Format slot period as "7 Jan to 15 Jan" (consistent for dealer and normal orders)
  const formatSlotPeriod = (startDay, endDay) => {
    if (!startDay || !endDay || !moment(startDay, "DD-MM-YYYY", true).isValid() || !moment(endDay, "DD-MM-YYYY", true).isValid()) return ""
    const start = moment(startDay, "DD-MM-YYYY").format("D MMM")
    const end = moment(endDay, "DD-MM-YYYY").format("D MMM")
    return `${start} to ${end}`
  }

  // Helper function to get slot ID for a specific date
  const getSlotIdForDate = (selectedDate) => {
    if (!selectedDate || slots.length === 0) return null

    const selectedMoment = moment(selectedDate)

    // Farmer order + dealer quota: booking is tied to the slot the user selected
    if (!bulkOrder && quotaType === "dealer" && selectedDealerQuotaSlotId) {
      const sel = slots.find((s) => String(s.value) === String(selectedDealerQuotaSlotId))
      if (!sel?.startDay || !sel?.endDay) return null
      const a = moment(sel.startDay, "DD-MM-YYYY")
      const b = moment(sel.endDay, "DD-MM-YYYY")
      if (selectedMoment.isSameOrAfter(a, "day") && selectedMoment.isSameOrBefore(b, "day")) {
        return selectedDealerQuotaSlotId
      }
      return null
    }

    for (const slot of slots) {
      if (!slot.startDay || !slot.endDay) continue

      const slotStart = moment(slot.startDay, "DD-MM-YYYY")
      const slotEnd = moment(slot.endDay, "DD-MM-YYYY")

      // Check if the selected date falls within this slot's range
      if (
        selectedMoment.isSameOrAfter(slotStart, "day") &&
        selectedMoment.isSameOrBefore(slotEnd, "day")
      ) {
        return slot.value
      }
    }

    return null
  }

  // Helper function to check if a date should be disabled (not in any slot or outside product date range)
  const isDateDisabled = (date) => {
    if (!date || slots.length === 0) return true

    const dateMoment = moment(date)

    // Farmer order + dealer quota: only dates inside the selected wallet slot (pick slot first)
    if (!bulkOrder && quotaType === "dealer") {
      if (!selectedDealerQuotaSlotId) return true
      const sel = slots.find((s) => String(s.value) === String(selectedDealerQuotaSlotId))
      if (!sel?.startDay || !sel?.endDay) return true
      const slotStart = moment(sel.startDay, "DD-MM-YYYY")
      const slotEnd = moment(sel.endDay, "DD-MM-YYYY")
      if (dateMoment.isBefore(slotStart, "day") || dateMoment.isAfter(slotEnd, "day")) {
        return true
      }
      if (formData?.productMappingId) {
        const mapping = plantProductMappings.find((m) => m._id === formData.productMappingId)
        if (mapping) {
          const productStart = moment(mapping.dateRange.startDate, "DD-MM-YYYY")
          const productEnd = moment(mapping.dateRange.endDate, "DD-MM-YYYY")
          if (dateMoment.isBefore(productStart, "day") || dateMoment.isAfter(productEnd, "day")) {
            return true
          }
        }
      }
      return false
    }

    // If a product is selected, also check if date is within product's date range
    if (formData?.productMappingId) {
      const mapping = plantProductMappings.find(m => m._id === formData.productMappingId)
      if (mapping) {
        const productStart = moment(mapping.dateRange.startDate, "DD-MM-YYYY")
        const productEnd = moment(mapping.dateRange.endDate, "DD-MM-YYYY")
        // If date is outside product range, disable it
        if (dateMoment.isBefore(productStart, "day") || dateMoment.isAfter(productEnd, "day")) {
          return true
        }
      }
    }

    for (const slot of slots) {
      if (!slot.startDay || !slot.endDay) continue

      const slotStart = moment(slot.startDay, "DD-MM-YYYY")
      const slotEnd = moment(slot.endDay, "DD-MM-YYYY")

      // If date is within any slot range, it's not disabled
      if (dateMoment.isSameOrAfter(slotStart, "day") && dateMoment.isSameOrBefore(slotEnd, "day")) {
        return false
      }
    }

    return true
  }

  // Helper function to get available quantity for a specific date
  // If productMappingId is selected, use productStock availability; otherwise use general slot availability
  const getAvailableQuantityForDate = (selectedDate, productMappingId = null, productName = null) => {
    const slotId = getSlotIdForDate(selectedDate)
    if (!slotId) return null

    const slot = slots.find((s) => s.value === slotId)
    if (!slot) return null

    // If productMappingId is selected, check productStock availability
    if (productMappingId && slot.productStock && slot.productStock.length > 0) {
      const product = slot.productStock.find(p => 
        p.productMappingId && p.productMappingId.toString() === productMappingId.toString()
      )
      if (product) {
        // Priority: available (received) first, then poQuantity (pending from PO)
        const receivedAvailable = (product.available || 0) - (product.booked || 0)
        const pendingAvailable = product.poQuantity || 0
        const totalAvailable = receivedAvailable + pendingAvailable
        return totalAvailable
      }
    }

    // Fallback: If productName is provided, check by productName
    if (productName && slot.productStock && slot.productStock.length > 0) {
      const product = slot.productStock.find(p => p.productName === productName)
      if (product) {
        const receivedAvailable = (product.available || 0) - (product.booked || 0)
        const pendingAvailable = product.poQuantity || 0
        const totalAvailable = receivedAvailable + pendingAvailable
        return totalAvailable
      }
    }

    // Default: use general slot availability
    return slot?.availableQuantity || null
  }

  // Helper function to get available quantity for a product mapping
  const getAvailableQuantityForProduct = (mapping) => {
    if (!mapping) return 0
    
    // Priority 1: Use mapping's totalQuantity minus allocatedQuantity (source of truth)
    if (mapping.totalQuantity !== undefined && mapping.allocatedQuantity !== undefined) {
      const mappingAvailable = Math.max(0, (mapping.totalQuantity || 0) - (mapping.allocatedQuantity || 0))
      return mappingAvailable
    }
    
    // Priority 2: Use stockInfo from API response if available
    if (mapping.stockInfo) {
      if (mapping.stockInfo.mappingAvailableQuantity !== undefined) {
        return mapping.stockInfo.mappingAvailableQuantity
      }
      if (mapping.stockInfo.totalAvailable !== undefined) {
        return mapping.stockInfo.totalAvailable
      }
    }
    
    // Fallback: Calculate from slots if stockInfo not available
    if (!allSlots.length) return 0
    
    let totalAvailable = 0
    allSlots.forEach(slot => {
      if (!slot.startDay || !slot.endDay) return
      
      // Check if slot is within product date range
      const slotStart = moment(slot.startDay, "DD-MM-YYYY")
      const slotEnd = moment(slot.endDay, "DD-MM-YYYY")
      const productStart = moment(mapping.dateRange.startDate, "DD-MM-YYYY")
      const productEnd = moment(mapping.dateRange.endDate, "DD-MM-YYYY")
      
      const isInRange = (slotStart.isSameOrAfter(productStart, "day") && slotStart.isSameOrBefore(productEnd, "day")) ||
                        (slotEnd.isSameOrAfter(productStart, "day") && slotEnd.isSameOrBefore(productEnd, "day")) ||
                        (slotStart.isBefore(productStart, "day") && slotEnd.isAfter(productEnd, "day"))
      
      if (isInRange && slot.productStock && slot.productStock.length > 0) {
        const product = slot.productStock.find(p => 
          p.productMappingId && p.productMappingId.toString() === mapping._id.toString()
        )
        if (product) {
          const receivedAvailable = (product.available || 0) - (product.booked || 0)
          const pendingAvailable = product.poQuantity || 0
          totalAvailable += receivedAvailable + pendingAvailable
        }
      }
    })
    
    return totalAvailable
  }

  // Helper function to find nearby slots (±5 days) with availability
  const findNearbyAvailableSlots = (selectedDate, productMappingId = null, productName = null) => {
    if (!selectedDate || slots.length === 0) return []

    const selectedMoment = moment(selectedDate)
    const nearbySlots = []

    slots.forEach((slot) => {
      if (!slot.startDay || !slot.endDay) return

      const slotStart = moment(slot.startDay, "DD-MM-YYYY")
      const slotEnd = moment(slot.endDay, "DD-MM-YYYY")
      
      // Calculate days difference from selected date to slot
      const daysDiffStart = Math.abs(selectedMoment.diff(slotStart, "days"))
      const daysDiffEnd = Math.abs(selectedMoment.diff(slotEnd, "days"))
      const minDaysDiff = Math.min(daysDiffStart, daysDiffEnd)

      // Check if slot is within ±5 days
      if (minDaysDiff <= 5) {
        // Calculate availability for this slot
        let availableQty = slot.availableQuantity || 0

        // If productMappingId is selected, check productStock availability
        if (productMappingId && slot.productStock && slot.productStock.length > 0) {
          const product = slot.productStock.find(p => 
            p.productMappingId && p.productMappingId.toString() === productMappingId.toString()
          )
          if (product) {
            const receivedAvailable = (product.available || 0) - (product.booked || 0)
            const pendingAvailable = product.poQuantity || 0
            availableQty = receivedAvailable + pendingAvailable
          }
        } else if (productName && slot.productStock && slot.productStock.length > 0) {
          // Fallback: check by productName
          const product = slot.productStock.find(p => p.productName === productName)
          if (product) {
            const receivedAvailable = (product.available || 0) - (product.booked || 0)
            const pendingAvailable = product.poQuantity || 0
            availableQty = receivedAvailable + pendingAvailable
          }
        }

        // Only include slots with positive availability
        if (availableQty > 0) {
          const isBefore = slotStart.isBefore(selectedMoment, "day")
          const isAfter = slotEnd.isAfter(selectedMoment, "day")
          
          nearbySlots.push({
            ...slot,
            daysDifference: minDaysDiff,
            direction: isBefore ? "before" : isAfter ? "after" : "overlap",
            calculatedAvailability: availableQty
          })
        }
      }
    })

    // Sort by days difference (closest first)
    return nearbySlots.sort((a, b) => a.daysDifference - b.daysDifference)
  }

  const getRemainingQuantity = () => {
    if (!dealerWallet?.entries || !formData?.plant || !formData?.subtype || !formData?.orderDate) {
      return null
    }

    // Get slot ID for the selected order date
    const slotId = getSlotIdForDate(formData?.orderDate)
    if (!slotId) return null

    // Find the entry that matches plant, subtype, and slot
    const entry = dealerWallet.entries.find(
      (entry) =>
        entry.plantTypeId === formData?.plant &&
        entry.subTypeId === formData?.subtype &&
        entry.bookingSlotId === slotId
    )

    if (!entry) return null

    return entry.remainingQuantity || 0
  }

  // Get available plants for all slots when dealer quota is selected
  const getAvailablePlantsForSlots = () => {
    if (!dealerWallet?.entries || quotaType !== "dealer") {
      return []
    }

    const result = slots.map((slot) => {
      let entry = null

      // If plant and subtype are selected, find specific entry
      if (formData?.plant && formData?.subtype) {
        entry = dealerWallet.entries.find(
          (entry) =>
            entry.plantTypeId === formData?.plant &&
            entry.subTypeId === formData?.subtype &&
            entry.bookingSlotId === slot.value
        )
      } else {
        // If no plant/subtype selected, show all entries for this slot
        const slotEntries = dealerWallet.entries.filter(
          (entry) => entry.bookingSlotId === slot.value
        )
        if (slotEntries.length > 0) {
          // Sum up all available quantities for this slot
          const totalAvailable = slotEntries.reduce(
            (sum, entry) => sum + (entry.remainingQuantity || 0),
            0
          )
          entry = { remainingQuantity: totalAvailable }
        }
      }

      const slotInfo = {
        slotId: slot.value,
        slotLabel: slot.label,
        availableInWallet: entry ? entry.remainingQuantity : 0,
        totalInSlot: slot.availableQuantity,
        hasQuota: !!entry,
        showAllPlants: !formData?.plant || !formData?.subtype
      }

      return slotInfo
    })

    // Filter out slots with no available plants
    const filteredResult = result.filter((slotInfo) => {
      const hasAvailablePlants = slotInfo.availableInWallet > 0
      return hasAvailablePlants
    })

    return filteredResult
  }

  // Get total available plants in dealer quota for selected plant/subtype
  const getTotalAvailableInDealerQuota = () => {
    if (!dealerWallet?.entries || !formData?.plant || !formData?.subtype || quotaType !== "dealer") {
      return 0
    }

    return dealerWallet.entries
      .filter(
        (entry) => entry.plantTypeId === formData?.plant && entry.subTypeId === formData?.subtype
      )
      .reduce((total, entry) => total + (entry.remainingQuantity || 0), 0)
  }

  // ============================================================================
  // PAYMENT FUNCTIONS
  // ============================================================================
  
  const handlePaymentInputChange = (field, value) => {
    setNewPayment((prev) => {
      const updatedPayment = { ...prev, [field]: value }

      // Update payment status when wallet payment is toggled
      if (field === "isWalletPayment") {
        const isWalletPayment = Boolean(value)
        updatedPayment.isWalletPayment = isWalletPayment

        // For OFFICE_ADMIN, always keep payment status as PENDING
        // For other roles (SUPER_ADMIN, ACCOUNTANT), keep as PENDING by default
        if (user?.role === "OFFICE_ADMIN") {
          updatedPayment.paymentStatus = "PENDING"
          console.log("OFFICE_ADMIN wallet payment - status set to PENDING")
        } else {
          updatedPayment.paymentStatus = "PENDING" // Default to PENDING for all roles
          console.log("Wallet payment toggled - status set to PENDING")
        }
      }

      return updatedPayment
    })
  }

  const getTotalPaidAmount = () => {
    return parseFloat(newPayment.paidAmount) || 0
  }

  const getTotalOrderAmount = () => {
    if (isInstantOrder && !bulkOrder && Array.isArray(plantLineItems) && plantLineItems.length > 0) {
      return plantLineItems.reduce((sum, line) => {
        const q = Number(line.numberOfPlants) || 0
        const r = Number(line.rate) || 0
        return sum + q * r
      }, 0)
    }
    const quantity = parseInt(formData?.noOfPlants) || 0
    const rate = parseFloat(formData?.rate) || 0
    return quantity * rate
  }

  const getBalanceAmount = () => {
    return getTotalOrderAmount() - getTotalPaidAmount()
  }

  // Screenshot handling functions
  const handleScreenshotUpload = (event) => {
    const files = Array.from(event.target.files)
    const imageFiles = files.filter(file => file.type.startsWith('image/'))
    
    if (imageFiles.length === 0) {
      Toast.error('Please select valid image files')
      return
    }

    if (imageFiles.length > 5) {
      Toast.error('Maximum 5 images allowed')
      return
    }

    imageFiles.forEach(file => {
      if (file.size > 8 * 1024 * 1024) { // 8MB limit
        Toast.error(`File ${file.name} is too large. Maximum size is 8MB`)
        return
      }

      const reader = new FileReader()
      reader.onload = (e) => {
        const newScreenshot = {
          id: Date.now() + Math.random(),
          file: file,
          preview: e.target.result,
          name: file.name,
          size: file.size
        }
        
        setFormData(prev => ({
          ...prev,
          screenshots: [...prev.screenshots, newScreenshot]
        }))
      }
      reader.readAsDataURL(file)
    })
  }

  const removeScreenshot = (screenshotId) => {
    setFormData(prev => ({
      ...prev,
      screenshots: prev.screenshots.filter(s => s.id !== screenshotId)
    }))
  }

  // Payment image upload functions - matching FarmerOrdersTable pattern
  const handlePaymentImageUpload = async (event) => {
    const files = Array.from(event.target.files)
    
    if (files.length === 0) return

    // Validate all files
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        Toast.error('Please select valid image files only')
        return
      }

      if (file.size > 8 * 1024 * 1024) { // 8MB limit
        Toast.error('File is too large. Maximum size is 8MB per file')
        return
      }
    }

    try {
      setLoading(true)
      // Upload each file to the media endpoint and get URLs
      const uploadedUrls = (await Promise.all(
        files.map(async (file) => {
          const formData = new FormData()
          formData.append("media_key", file)
          formData.append("media_type", "IMAGE")
          formData.append("content_type", "multipart/form-data")
          
          const instance = NetworkManager(API.MEDIA.UPLOAD)
          const response = await instance.request(formData)
          return response?.data?.data?.media_url || response?.data?.media_url
        })
      )).filter(Boolean)
      
      // Add new URLs to existing receiptPhoto array
      setNewPayment(prev => ({
        ...prev,
        receiptPhoto: [...(prev.receiptPhoto || []), ...uploadedUrls]
      }))

      Toast.success("Images uploaded successfully")

      const firstNew = uploadedUrls[0]
      if (firstNew && /^https?:\/\//i.test(String(firstNew))) {
        setUpiOcrLoading(true)
        try {
          const ocr = await extractUpiFromReceiptImageUrl(firstNew)
          if (ocr?.success && ocr?.data) {
            const d = ocr.data
            setNewPayment((prev) => mergeUpiOcrIntoPaymentState(prev, d))
            Toast.success(
              d.needs_review
                ? "Receipt scanned — verify payee, amount, UTR"
                : "Receipt details filled from screenshot"
            )
          }
        } catch (err) {
          console.warn("UPI OCR:", err)
          Toast.error(err?.message || "Could not read receipt")
        } finally {
          setUpiOcrLoading(false)
        }
      }
    } catch (error) {
      console.error("Error uploading images:", error)
      Toast.error("Failed to upload images")
    } finally {
      setLoading(false)
    }
  }

  const removePaymentImage = (index) => {
    setNewPayment(prev => ({
      ...prev,
      receiptPhoto: prev.receiptPhoto.filter((_, i) => i !== index)
    }))
  }


  // ============================================================================
  // FORM HANDLER FUNCTIONS
  // ============================================================================
  
  const isAdminRateEditor =
    user?.jobTitle === "SUPERADMIN" ||
    user?.jobTitle === "SUPER_ADMIN" ||
    user?.jobTitle === "OFFICE_ADMIN" ||
    user?.jobTitle === "ACCOUNTANT"

  const shouldAutoSetRate = () =>
    (!formData?.rate || formData?.rate === "" || formData?.rate === "0") &&
    (!rateManuallySet || isAdminRateEditor)

  const resolveSubtypeForRate = (subtypeId) => {
    const id = String(subtypeId || "")
    const fromSlots = subTypes.find((st) => String(st.value) === id)
    const plant =
      plantDetails.get(String(formData?.plant)) ||
      [...plantDetails.values()].find(
        (p) => String(p.plantId) === String(formData?.plant)
      )
    const cms = (plant?.subtypes || []).find((s) => String(s._id) === id)
    const raisingRate =
      parseFloat(fromSlots?.raisingRate) || parseFloat(cms?.raisingRate) || 0
    const defaultRate =
      fromSlots?.rate ??
      (Array.isArray(cms?.rates) ? cms.rates[0] : cms?.rates) ??
      0
    return {
      ...(fromSlots || { value: id, rate: defaultRate, monthlyRates: [] }),
      rate: fromSlots?.rate ?? defaultRate,
      monthlyRates: fromSlots?.monthlyRates || cms?.monthlyRates || [],
      raisingRate,
    }
  }

  const applySubtypeRate = (subtype, { farmerGivesSeed, deliveryDate, force } = {}) => {
    if (!subtype) return
    const raisingRate = parseFloat(subtype.raisingRate) || 0
    const shouldApplyRaising = Boolean(farmerGivesSeed) && raisingRate > 0
    if (!force && !shouldApplyRaising && !shouldAutoSetRate()) return
    const rateValue = resolveEffectiveRate(subtype, { farmerGivesSeed, deliveryDate })
    setFormData((prev) => ({ ...prev, rate: rateValue.toString() }))
    setRate(rateValue)
    return rateValue
  }

  const handleFarmerGivesSeedChange = (checked) => {
    setFormData((prev) => ({
      ...prev,
      farmerGivesSeed: checked,
      raisingSeedPackets: checked ? prev.raisingSeedPackets : "",
    }))
    setRateManuallySet(false)
    const selectedSubtype = resolveSubtypeForRate(formData?.subtype)
    if (!formData?.subtype) {
      if (checked) Toast.error("Select plant subtype first, then tick farmer seed")
      return
    }
    const applied = applySubtypeRate(selectedSubtype, {
      farmerGivesSeed: checked,
      deliveryDate: formData?.orderDate,
      force: true,
    })
    if (checked && !(parseFloat(selectedSubtype.raisingRate) > 0)) {
      Toast.error(
        "Raising rate is not set for this subtype in Plant CMS. Set it (e.g. ₹1.10) then try again."
      )
    } else if (checked && applied) {
      Toast.success(`Raising rate ₹${applied} applied`)
    }
  }

  const buildSowingPlanPayload = () => {
    const selectedPlant = plants.find((p) => p.value === formData?.plant)
    if (!selectedPlant?.sowingAllowed || formData?.productMappingId) return null
    const farmerSeed = Boolean(formData.farmerGivesSeed)
    const packets = Number(formData.raisingSeedPackets)
    return {
      seedSource: farmerSeed ? "RAISING" : "COMPANY",
      companySeedPackets: 0,
      raisingSeedPackets: farmerSeed && Number.isFinite(packets) && packets > 0 ? packets : 0,
      sowingNotes: farmerSeed
        ? formData.sowingNotes || "biyane shetkari denar aahe"
        : formData.sowingNotes || "",
    }
  }

  const handleInputChange = (field, value) => {

    // Handle Order For mobile number validation before setting form data
    let processedValue = value
    if (field === "orderForMobileNumber") {
      // Only allow numeric input and limit to 10 digits
      processedValue = value.replace(/[^0-9]/g, '').slice(0, 10)
    }

    setFormData((prev) => ({
      ...prev,
      [field]: processedValue
    }))

    // Track if rate is manually set by user
    if (field === "rate") {
      setRateManuallySet(true)
    }

    // Handle location name fields for backend compatibility
    if (field === "state") {
      setFormData((prev) => ({
        ...prev,
        stateName: value
      }))
    } else if (field === "district") {
      setFormData((prev) => ({
        ...prev,
        districtName: value
      }))

      // Auto-fill taluka and village when district is selected (if farmer is not present)
      if (!farmerData?.name && value) {
        // We'll handle auto-filling in the LocationSelector component
        // by passing autoFill prop
      }
    } else if (field === "taluka") {
      setFormData((prev) => ({
        ...prev,
        talukaName: value
      }))

      // Auto-fill village when taluka is selected (if farmer is not present)
      if (!farmerData?.name && value) {
        // We'll handle auto-filling in the LocationSelector component
        // by passing autoFill prop
      }
    } else if (field === "orderForState") {
      setFormData((prev) => ({
        ...prev,
        orderForStateName: value
      }))
    } else if (field === "orderForDistrict") {
      setFormData((prev) => ({
        ...prev,
        orderForDistrictName: value
      }))
    } else if (field === "orderForTaluka") {
      setFormData((prev) => ({
        ...prev,
        orderForTalukaName: value
      }))
    }

    // Auto-set rate when subtype is selected (raising rate if farmer gives seed)
    if (field === "subtype") {
      const selectedSubtype = resolveSubtypeForRate(value)
      const farmerSeed = Boolean(formData?.farmerGivesSeed)

      if (selectedSubtype && (farmerSeed || shouldAutoSetRate())) {
        const rateValue = resolveEffectiveRate(selectedSubtype, {
          farmerGivesSeed: farmerSeed,
          deliveryDate: null,
        })
        setFormData((prev) => ({
          ...prev,
          rate: rateValue.toString(),
          orderDate: null,
        }))
        setRate(rateValue)
      } else if (!selectedSubtype || selectedSubtype.rate === undefined || selectedSubtype.rate === null) {
        setFormData((prev) => ({
          ...prev,
          rate: "",
          orderDate: null,
        }))
        setRate(null)
      } else {
        setFormData((prev) => ({
          ...prev,
          orderDate: null,
        }))
      }
    }

    // Reset rate when plant changes (only if rate was auto-set from subtype)
    if (field === "plant") {
      const plantCavityId = cavityIdForPlant(processedValue, plants, cavities)
      setFormData((prev) => ({
        ...prev,
        plant: processedValue,
        rate: isAdminRateEditor ? prev.rate : "",
        subtype: "",
        orderDate: null,
        farmerGivesSeed: false,
        raisingSeedPackets: "",
        cavity: plantCavityId || prev.cavity || "",
      }))
      setRate(isAdminRateEditor ? parseFloat(formData?.rate) || null : null)
      setRateManuallySet(isAdminRateEditor ? rateManuallySet : false)
      setSubTypes([])
      void loadPlants()
      return
    }

    if (field === "subtype" && formData?.plant) {
      void loadSubTypes(formData.plant)
    }

    // Set available quantity when order date is selected
    if (field === "orderDate") {
      const availableQty = getAvailableQuantityForDate(value, formData?.productMappingId, formData?.productName)
      setAvailable(availableQty)
      // Reload plant product mappings with date filter (filtering happens in UI)
      if (formData?.plant && formData?.subtype) {
        loadPlantProductMappings(formData.plant, formData.subtype)
      }

      // Autofill rate based on delivery date / farmer seed selection
      if (value && formData?.subtype && (!rateManuallySet || formData?.farmerGivesSeed)) {
        const selectedSubtype = resolveSubtypeForRate(formData.subtype)
        if (selectedSubtype) {
          const rateValue = resolveEffectiveRate(selectedSubtype, {
            farmerGivesSeed: formData?.farmerGivesSeed,
            deliveryDate: value,
          })
          setFormData((prev) => ({ ...prev, rate: rateValue.toString() }))
          setRate(rateValue)
        }
      }
    }

    // Update available quantity when productMappingId changes
    if (field === "productMappingId") {
      const mapping = plantProductMappings.find(m => m._id === value)
      if (mapping) {
        handleInputChange("productName", mapping.displayTitle || mapping.productName)
        // Filter slots by product date range
        const filtered = allSlots.filter(slot => {
          if (!slot.startDay || !slot.endDay) return false
          const slotStart = moment(slot.startDay, "DD-MM-YYYY")
          const slotEnd = moment(slot.endDay, "DD-MM-YYYY")
          const productStart = moment(mapping.dateRange.startDate, "DD-MM-YYYY")
          const productEnd = moment(mapping.dateRange.endDate, "DD-MM-YYYY")
          // Check if slot overlaps with product date range
          return (slotStart.isSameOrAfter(productStart, "day") && slotStart.isSameOrBefore(productEnd, "day")) ||
                 (slotEnd.isSameOrAfter(productStart, "day") && slotEnd.isSameOrBefore(productEnd, "day")) ||
                 (slotStart.isBefore(productStart, "day") && slotEnd.isAfter(productEnd, "day"))
        })
        setSlots(filtered)
        setFilteredSlotsByProduct(filtered)
        // Reset order date when product changes
        handleInputChange("orderDate", null)
        Toast.success(`Showing slots for ${mapping.displayTitle || mapping.productName} (${mapping.dateRange.startDate} to ${mapping.dateRange.endDate})`)
      } else {
        // Clear product selection - show all slots
        handleInputChange("productName", "")
        setSlots(allSlots)
        setFilteredSlotsByProduct([])
        handleInputChange("orderDate", null)
      }
    }

    // Update available quantity when productName changes
    if (field === "productName" && formData?.orderDate) {
      const availableQty = getAvailableQuantityForDate(formData.orderDate, formData?.productMappingId, value)
      setAvailable(availableQty)
    }

    // Reset quota type when dealer changes and load dealer wallet
    if (field === "dealer") {
      setQuotaType(null)
      if (value) {
        loadDealerWallet(value)
      } else {
        setDealerWallet({})
      }
    }
  }

  // ============================================================================
  // VALIDATION FUNCTIONS
  // ============================================================================
  
  const validateForm = () => {
    const isInstantMulti = isInstantOrder && !bulkOrder
    const requiredFields = isInstantMulti
      ? ["cavity"]
      : ["plant", "subtype", "orderDate", "cavity"]

    // For bulk orders, don't require farmer details
    if (!bulkOrder) {
      requiredFields.push("name", "mobileNumber", "village", "taluka", "district", "state")
    }

    for (const field of requiredFields) {
      if (!formData?.[field]) {
        Toast.error(`Please fill in ${field.replace(/([A-Z])/g, " $1").toLowerCase()}`)
        return false
      }
    }

    if (isInstantMulti) {
      const lineErr = validateInstantPlantLines(plantLineItems)
      if (lineErr) {
        Toast.error(lineErr)
        return false
      }
    } else {
      const rawPlants = formData?.noOfPlants
      if (rawPlants === "" || rawPlants === null || rawPlants === undefined) {
        Toast.error("Please fill in number of plants")
        return false
      }
      const plantQty = parseInt(String(rawPlants).trim(), 10)
      if (Number.isNaN(plantQty) || plantQty < 0) {
        Toast.error("Please enter a valid number of plants")
        return false
      }
      if (!bulkOrder && plantQty <= 0) {
        Toast.error("Number of plants must be greater than 0")
        return false
      }
    }

    // Only validate mobile number if it's provided and not a bulk order
    if (!bulkOrder && formData?.mobileNumber && formData?.mobileNumber.length !== 10) {
      Toast.error("Mobile number must be 10 digits")
      return false
    }

    // Quota type when a dealer is on the order (admins; dealers get default)
    const isAdminQuotaPicker =
      user?.jobTitle === "SUPERADMIN" ||
      user?.jobTitle === "OFFICE_ADMIN" ||
      user?.jobTitle === "SUPER_ADMIN"
    if (
      isAdminQuotaPicker &&
      formData?.dealer &&
      !bulkOrder &&
      !quotaType
    ) {
      Toast.error("Please select quota type")
      return false
    }

    if (!bulkOrder && quotaType === "dealer" && formData?.plant && formData?.subtype && !selectedDealerQuotaSlotId) {
      Toast.error("Please tap a quota period chip in Advance Booking Quota, then choose delivery date")
      return false
    }

    const isAdminSalesCardUser = isAdminQuotaPicker
    if (isAdminSalesCardUser && !bulkOrder && !isInstantOrder) {
      const id =
        attributionMode === "dealer"
          ? String(attributionId || formData?.dealer || "").trim()
          : String(attributionId || formData?.sales || "").trim()
      if (!id) {
        Toast.error(
          attributionMode === "dealer"
            ? "Please select a dealer"
            : "Please select a sales person"
        )
        return false
      }
    }

    if (isInstantOrder && !bulkOrder && !getLoggedInSalesPersonId()) {
      Toast.error("Instant order uses your account as sales person — please sign in again.")
      return false
    }

    // Validate Order For fields if enabled (mobile optional; structured location required)
    if (formData?.orderForEnabled) {
      if (!formData?.orderForName || formData?.orderForName.trim() === '') {
        Toast.error("Please enter name for the person the order is for")
        return false
      }
      const ofLocOk =
        (formData?.orderForState || "").toString().trim() &&
        (formData?.orderForDistrict || "").toString().trim() &&
        (formData?.orderForTaluka || "").toString().trim() &&
        (formData?.orderForVillage || "").toString().trim()
      if (!ofLocOk) {
        Toast.error("Select state, district, taluka and village for the person the order is for")
        return false
      }
      const ofMob = (formData?.orderForMobileNumber || "").toString().trim()
      if (ofMob && (ofMob.length !== 10 || !/^\d{10}$/.test(ofMob))) {
        Toast.error("If entered, beneficiary mobile must be exactly 10 digits")
        return false
      }
    }

    // Validate dealer quota availability (only for normal farmer orders with dealer selected - not for dealer orders)
    if (!bulkOrder && quotaType === "dealer" && formData?.plant && formData?.subtype && formData?.orderDate) {
      const requestedQuantity = parseInt(formData?.noOfPlants) || 0
      const availableQuantity = getRemainingQuantity()

      if (availableQuantity === null) {
        Toast.error("Unable to check dealer quota availability. Please try again.")
        return false
      }

      if (requestedQuantity > availableQuantity) {
        Toast.error(
          `Requested quantity (${requestedQuantity}) exceeds available dealer quota (${availableQuantity})`
        )
        return false
      }
    }

    // Validate ready plants product quantity first (if product is selected)
    if (formData?.productMappingId && formData?.noOfPlants) {
      const mapping = plantProductMappings.find(m => m._id === formData.productMappingId)
      if (mapping) {
        const availableQty = mapping.mappingAvailableQuantity !== undefined 
          ? mapping.mappingAvailableQuantity 
          : getAvailableQuantityForProduct(mapping)
        const requestedQty = parseInt(formData?.noOfPlants) || 0
        
        if (requestedQty > availableQty) {
          Toast.error(
            `⚠️ Product Stock Exceeded!\n\nOnly ${availableQty} plants available for ${mapping.displayTitle || mapping.productName}.\n\nPlease reduce the order quantity or select a different product.`,
            {
              duration: 8000,
              style: {
                background: "#fef2f2",
                color: "#dc2626",
                border: "2px solid #fecaca",
                borderRadius: "8px",
                fontSize: "14px",
                lineHeight: "1.5",
                whiteSpace: "pre-line"
              }
            }
          )
          return false
        }
      }
    }

    // Validate slot capacity availability
    // Skip validation if plant has sowingAllowed (can grow on demand) AND no ready plants product is selected
    const selectedPlant = plants.find((p) => p.value === formData?.plant)
    const isSowingAllowedPlant = selectedPlant?.sowingAllowed

    if (
      isSowingAllowedPlant &&
      formData?.farmerGivesSeed &&
      !formData?.productMappingId
    ) {
      const packets = Number(formData?.raisingSeedPackets)
      if (!Number.isFinite(packets) || packets <= 0) {
        Toast.error("किती packets देणार ते भरा / Enter packets the farmer will give")
        return false
      }
    }

    if (formData?.orderDate && formData?.noOfPlants && !isSowingAllowedPlant && !formData?.productMappingId) {
      const requestedQuantity = parseInt(formData?.noOfPlants) || 0

      // Get slot ID for the selected order date
      const slotId = getSlotIdForDate(formData?.orderDate)
      if (!slotId) {
        Toast.error("Selected date does not fall within any available slot. Please select a valid date.")
        return false
      }

      // Check if using dealer quota
      const selectedSlot = slots.find((s) => s.value === slotId)
      const isDealerQuotaSlot = selectedSlot?.isDealerQuota

      // Update available quantity based on selected product
      const currentAvailable = getAvailableQuantityForDate(formData?.orderDate, formData?.productMappingId, formData?.productName)
      let availableQuantity = currentAvailable !== null ? currentAvailable : available
      let slotPeriod = ""
      let productInfo = ""

      // If productMappingId is selected, use productStock availability
      if (formData?.productMappingId && selectedSlot?.productStock && selectedSlot.productStock.length > 0) {
        const product = selectedSlot.productStock.find(p => 
          p.productMappingId && p.productMappingId.toString() === formData.productMappingId.toString()
        )
        if (product) {
          const receivedAvailable = (product.available || 0) - (product.booked || 0)
          const pendingAvailable = product.poQuantity || 0
          availableQuantity = receivedAvailable + pendingAvailable
          productInfo = ` (Product: ${formData.productName || product.productName})`
          
          // Show detailed availability info
          if (requestedQuantity > availableQuantity) {
            const receivedText = receivedAvailable > 0 ? `${receivedAvailable} received` : "0 received"
            const pendingText = pendingAvailable > 0 ? `${pendingAvailable} pending from PO` : "0 pending"
            Toast.error(
              `⚠️ Product Stock Exceeded!\n\nOnly ${availableQuantity} plants available for ${formData.productName || product.productName} on ${moment(formData?.orderDate).format(DISPLAY_DATE_FORMAT)}\n(${receivedText}, ${pendingText})\n\nPlease reduce the order quantity or select a different product.`,
              {
                duration: 8000,
                style: {
                  background: "#fef2f2",
                  color: "#dc2626",
                  border: "2px solid #fecaca",
                  borderRadius: "8px",
                  fontSize: "14px",
                  lineHeight: "1.5",
                  whiteSpace: "pre-line"
                }
              }
            )
            return false
          }
        }
      } else if (formData?.productName && selectedSlot?.productStock && selectedSlot.productStock.length > 0) {
        // Fallback: check by productName
        const product = selectedSlot.productStock.find(p => p.productName === formData.productName)
        if (product) {
          const receivedAvailable = (product.available || 0) - (product.booked || 0)
          const pendingAvailable = product.poQuantity || 0
          availableQuantity = receivedAvailable + pendingAvailable
          productInfo = ` (Product: ${formData.productName})`
        }
      } else if (!bulkOrder && isDealerQuotaSlot) {
        // Use dealer quota data (only for normal farmer orders - dealer orders use API slots)
        availableQuantity = selectedSlot.availableQuantity
        slotPeriod = selectedSlot ? `${formatSlotPeriod(selectedSlot.startDay, selectedSlot.endDay)} (DEALER QUOTA)` : ""
      } else if (available !== null) {
        // Use regular slot data
        availableQuantity = available
        slotPeriod = selectedSlot ? formatSlotPeriod(selectedSlot.startDay, selectedSlot.endDay) : ""
      }

      if (availableQuantity !== null && requestedQuantity > availableQuantity) {
        Toast.error(
          `⚠️ Slot Capacity Exceeded!\n\nOnly ${availableQuantity} plants available for ${moment(formData?.orderDate).format(DISPLAY_DATE_FORMAT)} (slot: ${slotPeriod})${productInfo}\n\nPlease select a different date or reduce the order quantity.`,
          {
            duration: 8000,
            style: {
              background: "#fef2f2",
              color: "#dc2626",
              border: "2px solid #fecaca",
              borderRadius: "8px",
              fontSize: "14px",
              lineHeight: "1.5",
              whiteSpace: "pre-line"
            }
          }
        )
        return false
      }
    }

    // Payment validation (single payment object)
    if (newPayment.paidAmount && !newPayment.isWalletPayment && !newPayment.modeOfPayment) {
      Toast.error("Please select payment mode for the payment amount entered")
      return false
    }
    if (
      newPayment.modeOfPayment &&
      (!newPayment.paidAmount || parseFloat(newPayment.paidAmount) <= 0)
    ) {
      Toast.error("Please enter amount for the selected payment mode")
      return false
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
        return false
      }
    }

    // Wallet payment validation - only when dealer is selected in order
    if (
      formData?.dealer &&
      newPayment.isWalletPayment &&
      newPayment.paidAmount
    ) {
      const paymentAmount = parseFloat(newPayment.paidAmount)
      const walletBalance = dealerWallet?.availableAmount || 0

      if (paymentAmount > walletBalance) {
        Toast.error(
          `Payment amount (₹${paymentAmount.toLocaleString()}) exceeds wallet balance (₹${walletBalance.toLocaleString()})`
        )
        return false
      }
    }

    return true
  }

  // ============================================================================
  // SUBMISSION FUNCTIONS
  // ============================================================================
  
  const handleSubmit = async () => {
    if (!validateForm()) return

    if (excessCoverKey && excessLoading && !excessPreviewRef.current) {
      Toast.info("Checking which sowing can cover this order…")
      return
    }

    if (
      Number(excessPreviewRef.current?.totalFree) > 0 &&
      !sowingCoverChoiceRef.current
    ) {
      submitAfterCoverChoiceRef.current = true
      setExcessDialogOpen(true)
      return
    }

    // Show confirmation popup with farmer name and dates in bold
    const selectedPlant = plants.find((p) => p.value === formData?.plant)
    const selectedSubtype = subTypes.find((s) => s.value === formData?.subtype)
    // Get slot ID from order date
    const slotId = getSlotIdForDate(formData?.orderDate)
    const selectedSlot = slots.find((s) => s.value === slotId)
    const selectedSales = sales.find((s) => s.value === formData?.sales)
    const selectedDealer = dealers.find((d) => d.value === formData?.dealer)

    const instantLines =
      isInstantOrder && !bulkOrder && Array.isArray(plantLineItems) ? plantLineItems : null
    const instantQty = instantLines
      ? instantLines.reduce((s, l) => s + (Number(l.numberOfPlants) || 0), 0)
      : null
    const firstInstant = instantLines?.[0]

    setConfirmationData({
      farmerName: formData?.name || "",
      mobileNumber: formData?.mobileNumber || "",
      orderDate: formData?.date || new Date(),
      deliveryDate: firstInstant?.orderDate || formData?.orderDate,
      plantName: firstInstant?.plantLabel || selectedPlant?.label || "",
      plantSubtype: firstInstant?.subtypeLabel || selectedSubtype?.label || "",
      numberOfPlants: instantQty != null ? String(instantQty) : formData?.noOfPlants || "",
      rate: firstInstant != null ? String(firstInstant.rate ?? "") : formData?.rate || "",
      plantLines: instantLines
        ? instantLines.map((l) => ({
            plant: l.plantLabel || l.plantNameSnapshot || "",
            subtype: l.subtypeLabel || l.plantSubtypeSnapshot || "",
            qty: l.numberOfPlants,
            rate: l.rate,
            deliveryDate: l.orderDate || l.deliveryDate,
          }))
        : null,
      slotPeriod: selectedSlot ? formatSlotPeriod(selectedSlot.startDay, selectedSlot.endDay) : "",
      salesPerson: isInstantOrder
        ? user?.name || "You (logged in)"
        : selectedDealer?.label || selectedSales?.label || "",
      location: `${formData?.village || ""}, ${formData?.taluka || ""}, ${formData?.district || ""}`,
      orderType: isInstantOrder ? "Instant Order" : bulkOrder ? "Bulk Order" : "Normal Order",
      // Mirrors backend: only OFFICE_ADMIN gets placedByOfficeAdmin on the order document
      isOfficeAdminPlacement:
        user?.jobTitle === "OFFICE_ADMIN" || user?.role === "OFFICE_ADMIN",
    })

    setShowConfirmation(true)
  }

  const handleConfirmSubmit = async () => {
    setShowConfirmation(false)
    setLoading(true)
    const formDataForUpload = new FormData()

    try {
      const isInstantMulti =
        isInstantOrder && !bulkOrder && Array.isArray(plantLineItems) && plantLineItems.length > 0
      const objectIdRegex = /^[0-9a-fA-F]{24}$/

      let slotId = formData?.transferredSlotId || getSlotIdForDate(formData?.orderDate)

      if (isInstantMulti) {
        const lineErr = validateInstantPlantLines(plantLineItems)
        if (lineErr) throw new Error(lineErr)
        for (const line of plantLineItems) {
          if (line.sowingAllowed) continue
          if (!objectIdRegex.test(String(line.bookingSlot || ""))) {
            throw new Error("Invalid booking slot on a plant line")
          }
        }
        slotId = plantLineItems[0].bookingSlot || ""
      } else {
        if (!slotId) {
          throw new Error("Could not determine slot for the selected date")
        }

        if (formData?.transferredSlotId) {
          const transferredSlot = slots.find((s) => s.value === formData.transferredSlotId)
          console.log(
            `🔄 Booking transferred to nearby slot: ${transferredSlot?.startDay} - ${transferredSlot?.endDay}`
          )
        }

        if (formData?.productMappingId) {
          const mapping = plantProductMappings.find((m) => m._id === formData.productMappingId)
          console.log(`📦 Ready Plants Product Selected:`, {
            productMappingId: formData.productMappingId,
            productName: formData.productName,
            displayTitle: mapping?.displayTitle,
            dateRange: mapping?.dateRange,
          })
        }

        const selectedSlotDetails = slots.find((s) => s.value === slotId)

        if (!selectedSlotDetails) {
          throw new Error("Selected slot not found in available slots")
        }

        if (!selectedSlotDetails.startDay || !selectedSlotDetails.endDay) {
          throw new Error("Selected slot has invalid date format")
        }
      }

      const instantSkipsSlot =
        isInstantMulti && plantLineItems.every((line) => line.sowingAllowed)
      // Validate that the (root) slot ID is a valid ObjectId format
      if (!instantSkipsSlot && !objectIdRegex.test(slotId)) {
        throw new Error("Selected slot ID is not in valid ObjectId format")
      }

      // Prepare Order For data if enabled (omit mobile when not 10 digits)
      const orderForData = formData?.orderForEnabled
        ? (() => {
            const mobDigits = (formData?.orderForMobileNumber || "")
              .toString()
              .replace(/\D/g, "")
            const base = {
              name: formData?.orderForName?.trim() || "",
              village: (formData?.orderForVillage || "").toString().trim(),
              taluka: (formData?.orderForTaluka || "").toString().trim(),
              district: (formData?.orderForDistrict || "").toString().trim(),
              state: (formData?.orderForState || "").toString().trim(),
              stateName: (formData?.orderForStateName || "").toString().trim(),
              districtName: (formData?.orderForDistrictName || "").toString().trim(),
              talukaName: (formData?.orderForTalukaName || "").toString().trim(),
            }
            const addr = (formData?.orderForAddress || "").toString().trim()
            if (addr) base.address = addr
            if (mobDigits.length === 10) base.mobileNumber = parseInt(mobDigits.slice(-10), 10)
            return base
          })()
        : undefined

      // Product order snapshot - for future reference (not linked, just saved)
      const productOrderSnapshot = formData?.productMappingId ? (() => {
        const mapping = plantProductMappings.find(m => m._id === formData.productMappingId)
        if (!mapping) return undefined
        return {
          productName: formData?.productName || mapping?.displayTitle || mapping?.productName,
          productMappingId: formData?.productMappingId,
          displayTitle: mapping?.displayTitle,
          productId: mapping?.productId,
          dateRange: mapping?.dateRange ? {
            startDate: mapping.dateRange?.startDate,
            endDate: mapping.dateRange?.endDate
          } : undefined
        }
      })() : undefined

      let payload
      let endpoint

      if (bulkOrder) {
        // Bulk order payload - includes all fields but with dealer-specific logic
        payload = {
          name: formData?.name || "",
          village: formData?.village || "",
          taluka: formData?.taluka || "",
          state: formData?.state || "",
          district: formData?.district || "",
          stateName: formData?.stateName || "",
          districtName: formData?.districtName || "",
          talukaName: formData?.talukaName || "",
          mobileNumber: formData?.mobileNumber || "",
          typeOfPlants: formData?.typeOfPlant || "",
          numberOfPlants: parseInt(formData?.noOfPlants) || 0,
          rate: parseFloat(formData?.rate) || 0,
          paymentStatus: "not paid",
          orderStatus: defaultOrderStatusOnPlace(isInstantOrder, user),
          // Tells the backend this order is dispatched on purpose without a vehicle
          ...(isInstantOrder ? { instantDispatch: true } : {}),
          plantName: formData?.plant || "",
          plantSubtype: formData?.subtype || "",
          bookingSlot: slotId, // Auto-detected slot ID from order date
          orderDate: formData?.orderDate instanceof Date ? formData?.orderDate.toISOString() : formData?.orderDate,
          deliveryDate: formData?.orderDate instanceof Date ? formData?.orderDate.toISOString() : formData?.orderDate,
          orderPaymentStatus: "PENDING",
          cavity: formData?.cavity || "",
          orderBookingDate: (() => {
            const d = formData?.date || new Date()
            return d instanceof Date ? d.toISOString() : d
          })(),
          dealerOrder: true,
          productName: formData?.productName || undefined, // Product name reference for plant products
          productMappingId: formData?.productMappingId || undefined, // PlantProductMapping ID for ready plants products
          productOrderSnapshot, // Snapshot for future reference (not linked)
          dealer: formData?.dealer || formData?.sales || (user?.jobTitle === "DEALER" ? user?._id : null),
          // If dealer/sales selected, use that; otherwise use logged-in user ID when they are DEALER, SALES, or RAM_AGRI_SALES
          salesPerson: formData?.dealer || formData?.sales || (["DEALER", "SALES", "RAM_AGRI_SALES"].includes(user?.jobTitle) ? (user?._id || user?.id) : null),
          // Screenshots will be handled separately in FormData
          screenshots: formData?.screenshots?.map(s => s.file) || []
        }

        // Add company quota flag based on quota type selection
        if (quotaType) {
          payload.componyQuota = quotaType === "company"
        }

        // Add orderFor data if provided
        if (orderForData) {
          payload.orderFor = orderForData
        }

        const sowingPlan = buildSowingPlanPayload()
        if (sowingPlan) payload.sowingPlan = sowingPlan

        endpoint = API.ORDER.CREATE_DEALER_ORDER
      } else {
        // Regular / instant order payload
        const instantMulti =
          isInstantOrder &&
          !bulkOrder &&
          Array.isArray(plantLineItems) &&
          plantLineItems.length > 0
        const firstLine = instantMulti ? plantLineItems[0] : null
        const totalLineQty = instantMulti
          ? plantLineItems.reduce((s, l) => s + (Number(l.numberOfPlants) || 0), 0)
          : parseInt(formData?.noOfPlants) || 0
        const rootDelivery =
          firstLine?.deliveryDate ||
          (formData?.orderDate instanceof Date
            ? formData.orderDate.toISOString()
            : formData?.orderDate)

        payload = {
          name: formData?.name || "",
          village: formData?.village || "",
          taluka: formData?.taluka || "",
          state: formData?.state || "",
          district: formData?.district || "",
          stateName: formData?.stateName || "",
          districtName: formData?.districtName || "",
          talukaName: formData?.talukaName || "",
          mobileNumber: formData?.mobileNumber || "",
          typeOfPlants: formData?.typeOfPlant || "",
          numberOfPlants: totalLineQty,
          rate: instantMulti
            ? Number(firstLine?.rate) || 0
            : parseFloat(formData?.rate) || 0,
          paymentStatus: "not paid",
          salesPerson: (() => {
            if (isInstantOrder && !bulkOrder) {
              return getLoggedInSalesPersonId()
            }
            const isAssignAdmin =
              user?.jobTitle === "SUPERADMIN" ||
              user?.jobTitle === "OFFICE_ADMIN" ||
              user?.jobTitle === "SUPER_ADMIN"
            if (isAssignAdmin) {
              const id =
                attributionMode === "dealer"
                  ? String(attributionId || formData?.dealer || "").trim()
                  : String(attributionId || formData?.sales || "").trim()
              return id || null
            }
            return (
              formData?.dealer ||
              formData?.sales ||
              (["DEALER", "SALES", "RAM_AGRI_SALES"].includes(user?.jobTitle)
                ? user?._id || user?.id
                : null)
            )
          })(),
          orderStatus: defaultOrderStatusOnPlace(isInstantOrder, user),
          // Tells the backend this order is dispatched on purpose without a vehicle
          ...(isInstantOrder ? { instantDispatch: true } : {}),
          plantName: instantMulti ? firstLine.plantName : formData?.plant || "",
          plantSubtype: instantMulti ? firstLine.plantSubtype : formData?.subtype || "",
          ...(instantMulti
            ? firstLine.bookingSlot
              ? { bookingSlot: firstLine.bookingSlot }
              : {}
            : { bookingSlot: slotId }),
          orderDate: rootDelivery,
          deliveryDate: rootDelivery,
          orderPaymentStatus: "PENDING",
          cavity: formData?.cavity || firstLine?.cavity || "",
          orderBookingDate:
            formData?.date instanceof Date ? formData?.date.toISOString() : formData?.date,
          // Screenshots will be handled separately in FormData
          screenshots: formData?.screenshots?.map(s => s.file) || [],
          productName: formData?.productName || undefined, // Product name reference for plant products
          productMappingId: formData?.productMappingId || undefined, // PlantProductMapping ID for ready plants products
          productOrderSnapshot, // Snapshot for future reference (not linked)
        }

        if (instantMulti) {
          payload.plantLineItems = plantLineItems.map((l, idx) => ({
            plantName: l.plantName,
            plantSubtype: l.plantSubtype,
            plantNameSnapshot: l.plantNameSnapshot || l.plantLabel || "",
            plantSubtypeSnapshot: l.plantSubtypeSnapshot || l.subtypeLabel || "",
            ...(l.bookingSlot ? { bookingSlot: l.bookingSlot } : {}),
            numberOfPlants: Number(l.numberOfPlants) || 0,
            rate: Number(l.rate) || 0,
            deliveryDate: l.deliveryDate || null,
            cavity: l.cavity || formData?.cavity || "",
            sortOrder: idx,
          }))
        }

        // Add dealer field if dealer is selected for normal orders (or when user is DEALER)
        if (formData?.dealer || user?.jobTitle === "DEALER") {
          payload.dealer = formData?.dealer || user?._id
        }

        // Add company quota flag for dealer regular orders
        if (quotaType) {
          payload.componyQuota = quotaType === "company"
        }

        // Add orderFor data if provided
        if (orderForData) {
          payload.orderFor = orderForData
        }

        const sowingPlan = buildSowingPlanPayload()
        if (sowingPlan) payload.sowingPlan = sowingPlan

        const coverChoice =
          !instantMulti || plantLineItems.length === 1 ? sowingCoverChoiceRef.current : null
        if (coverChoice?.decision === "COVER" && coverChoice.picks?.length) {
          payload.sowingCoverDecision = "COVER"
          payload.sowingCoverPicks = coverChoice.picks.map(({ entryId, plants }) => ({
            entryId,
            plants,
          }))
          if (coverChoice.windowDays) payload.sowingCoverWindowDays = coverChoice.windowDays
          if (coverChoice.pastWindowDays != null) payload.sowingCoverPastWindowDays = coverChoice.pastWindowDays
          if (coverChoice.allSowings) payload.sowingCoverAllSowings = true
        } else if (coverChoice?.decision === "SOW") {
          payload.sowingCoverDecision = "SOW"
          if (coverChoice.offered > 0) payload.sowingCoverOffered = coverChoice.offered
        }
        
        endpoint = API.FARMER.CREATE_FARMER
      }

      if (isInstantOrder && !bulkOrder && payload && endpoint === API.FARMER.CREATE_FARMER) {
        const sid = getLoggedInSalesPersonId()
        if (sid) payload.salesPerson = sid
      }

      // Payment exists if there's an amount AND either a payment mode OR wallet payment
      const hasPaymentData = newPayment.paidAmount && (newPayment.modeOfPayment || newPayment.isWalletPayment)

      if (hasPaymentData) {
        const isWalletPayment = Boolean(newPayment.isWalletPayment)
        let modeOfPayment = newPayment.modeOfPayment
        if (isWalletPayment && !modeOfPayment) modeOfPayment = "Wallet"
        payload.payment = [
          {
            paidAmount: Number(newPayment.paidAmount) || 0,
            paymentDate: newPayment.paymentDate || new Date().toISOString().slice(0, 10),
            bankName: newPayment.bankName || "",
            transactionId: newPayment.transactionId || "",
            receiptPhoto: Array.isArray(newPayment.receiptPhoto) ? newPayment.receiptPhoto : [],
            modeOfPayment: modeOfPayment || "",
            remark: buildRemarkWithReceiptPayee(newPayment.remark, newPayment.receiptPayeeName) || "",
            isWalletPayment: isWalletPayment,
          },
        ]
      }

      // Create FormData for file uploads

      const { screenshots: screenshotFiles = [] } = payload
      const payloadWithoutScreenshots = { ...payload }
      delete payloadWithoutScreenshots.screenshots

      // Append screenshot files individually
      screenshotFiles.forEach((file) => {
        if (file) {
          formDataForUpload.append("screenshots", file)
        }
      })

      const isFileLike = (value) => {
        if (typeof File !== "undefined" && value instanceof File) return true
        if (typeof Blob !== "undefined" && value instanceof Blob) return true
        return false
      }

      // Add all payload data to FormData with proper serialization
      Object.entries(payloadWithoutScreenshots).forEach(([key, value]) => {
        if (value === null || value === undefined) {
          return
        }

        if (value instanceof Date) {
          formDataForUpload.append(key, value.toISOString())
          return
        }

        if (isFileLike(value)) {
          formDataForUpload.append(key, value)
          return
        }

        if (Array.isArray(value) || (typeof value === "object" && value !== null)) {
          formDataForUpload.append(key, JSON.stringify(value))
          return
        }

        if (typeof value === "boolean") {
          formDataForUpload.append(key, value ? "true" : "false")
          return
        }

        formDataForUpload.append(key, value)
      })

      const instance = NetworkManager(endpoint)
      const response = await instance.request(formDataForUpload)

      if (!response?.data && /excess popup/i.test(String(response?.message || ""))) {
        updateSowingCoverChoice(null)
        excessPreviewRef.current = null
        setExcessPreview(null)
        try {
          const [plantId, subtypeId, deliveryDate, need] = excessCoverKey.split("|")
          const plantLabel = plants.find((p) => String(p.value) === String(plantId))?.label || ""
          const freshResult = await fetchCollectionExcessWithFallback({
            plantId,
            subtypeId,
            deliveryDate,
            need: Number(need),
            plantName: plantLabel,
          })
          const fresh = freshResult?.preview || null
          const usable = fresh && Number(fresh.totalFree) > 0 ? fresh : null
          excessPreviewRef.current = usable
          setExcessPreview(usable)
          if (usable) setExcessDialogOpen(true)
        } catch (refreshErr) {
          console.error("Excess preview refresh failed:", refreshErr)
        }
      }

      if (response?.data) {
        const orderId = response?.data?.data?.order?._id ||
                       response?.data?.data?._id ||
                       response?.data?._id ||
                       response?.data?.orderId ||
                       response?.data?.data?.orderId ||
                       response?._id
        const orderIdStr = orderId ? (typeof orderId === "string" ? orderId : orderId.toString?.() || String(orderId)) : null

        Toast.success("👋 ऑर्डर यशस्वीरित्या प्लेस झाली! आभार! 🙏")

        const sowingCoverResult = response?.data?.data?.sowingCover
        if (sowingCoverResult?.ok === false) {
          Toast.warn(sowingCoverResult.message || "Excess cover failed — order will go through sowing")
        } else if (sowingCoverResult?.ok) {
          Toast.info(sowingCoverResult.message || "Order marked sow completed from excess")
        }

        if (isInstantOrder && alreadyTookPlants && orderIdStr) {
          const canLink =
            (alreadyTookSelection.mode === "entry" && alreadyTookSelection.unlinkedLoadId) ||
            (alreadyTookSelection.mode === "manual" &&
              (alreadyTookSelection.inwardSelections?.length ||
                alreadyTookSelection.sowBatchSelections?.length))
          if (canLink) {
            try {
              const linkInst = NetworkManager(API.PLANT_OUTWARD.WHATSAPP_UNLINKED_LINK_INSTANT)
              await linkInst.request({
                orderId: orderIdStr,
                unlinkedLoadId:
                  alreadyTookSelection.mode === "entry"
                    ? alreadyTookSelection.unlinkedLoadId
                    : "",
                inwardSelections:
                  alreadyTookSelection.mode === "manual"
                    ? alreadyTookSelection.inwardSelections || []
                    : [],
                sowBatchSelections:
                  alreadyTookSelection.mode === "manual"
                    ? alreadyTookSelection.sowBatchSelections || []
                    : [],
                plantRowIndex: 0,
              })
              Toast.success("रोपे लिंक झाली — ऑर्डर पूर्ण (completed)")
            } catch (linkErr) {
              console.error("Link unlinked load failed:", linkErr)
              Toast.warn(
                linkErr?.response?.data?.message ||
                  linkErr?.message ||
                  "Order created but could not link shed load — complete from Dispatched vehicles"
              )
            }
          } else if (alreadyTookPlants) {
            Toast.warn("Already-took was on but nothing was selected — order left as DISPATCHED")
          }
        }

        const orderDoc = response?.data?.data?.order || response?.data?.data || response?.data
        const createdOrderPayload = {
          _id: orderIdStr,
          order: orderDoc?.orderId ?? orderIdStr,
          farmerName: formData?.name || orderDoc?.farmer?.name || "",
          farmerMobile: formData?.mobileNumber || orderDoc?.farmer?.mobileNumber || "",
          farmerVillage: formData?.village || "",
          plantType: confirmationData?.plantName || plants.find((p) => p.value === formData?.plant)?.label || "",
          plantSubtype: confirmationData?.plantSubtype || "",
          totalPlants: parseInt(formData?.noOfPlants, 10) || 0,
          quantity: parseInt(formData?.noOfPlants, 10) || 0,
          rate: parseFloat(formData?.rate) || 0,
          total: getTotalOrderAmount(),
          paidAmt: hasPaymentData ? parseFloat(newPayment.paidAmount) || 0 : 0,
          remainingAmt: getBalanceAmount(),
          deliveryDate: (() => {
            if (orderDoc?.deliveryDate) return orderDoc.deliveryDate
            if (formData?.deliveryDate) return formData.deliveryDate
            if (isInstantMulti && plantLineItems[0]?.deliveryDate) {
              return plantLineItems[0].deliveryDate
            }
            const slotDetails = slots.find((s) => s.value === slotId)
            return slotDetails?.startDay
              ? formatSlotPeriod(slotDetails.startDay, slotDetails.endDay)
              : ""
          })(),
        }
        onSuccess?.(createdOrderPayload)
        handleClose()
      }
    } catch (error) {
      console.error("Error creating order:", error)
      console.error("Error response:", error.response?.data)
      console.error("Error status:", error.response?.status)

      let errorMessage = "An error occurred while creating the order"
      let isSlotError = false

      if (error.response?.data?.message) {
        errorMessage = error.response.data.message
      } else if (error.message) {
        errorMessage = error.message
      }

      // Check for specific slot availability errors
      if (
        errorMessage.includes("Not enough plants available") ||
        errorMessage.includes("No plants available") ||
        errorMessage.includes("Please book in other slots")
      ) {
        isSlotError = true

        // Extract slot period from error message
        const slotPeriodMatch = errorMessage.match(/Slot period: (.+?)(?:\s*$|\.)/)
        const slotPeriod = slotPeriodMatch ? slotPeriodMatch[1] : ""

        // Create a more user-friendly error message
        const availableMatch = errorMessage.match(/Only (\d+) plants available/)
        const availableCount = availableMatch ? availableMatch[1] : ""

        if (availableCount) {
          errorMessage = `⚠️ Slot Capacity Exceeded!\n\nOnly ${availableCount} plants available in slot: ${slotPeriod}\n\nPlease select a different slot or reduce the order quantity.`
        } else {
          errorMessage = `⚠️ Slot Unavailable!\n\nNo plants available in slot: ${slotPeriod}\n\nPlease select a different slot.`
        }
      } else if (
        errorMessage.includes("delivery") ||
        errorMessage.includes("slot") ||
        errorMessage.includes("date")
      ) {
        isSlotError = true
        errorMessage = `⚠️ Slot Error: ${errorMessage}\n\nPlease try selecting a different slot.`
      }

      // Show error with different styling based on type
      if (isSlotError) {
        // For slot errors, show a more prominent error
        Toast.error(errorMessage, {
          duration: 8000, // Show for 8 seconds
          style: {
            background: "#fef2f2",
            color: "#dc2626",
            border: "2px solid #fecaca",
            borderRadius: "8px",
            fontSize: "14px",
            lineHeight: "1.5",
            whiteSpace: "pre-line"
          }
        })
      } else {
        Toast.error(errorMessage)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    prefillAppliedRef.current = false
    copyPrefillAppliedRef.current = false
    whatsappPendingAppliedRef.current = false
    pastedCavityRef.current = ""
    setFormData({
      date: new Date(),
      name: "",
      village: "",
      taluka: "",
      district: "",
      state: "",
      stateName: "",
      districtName: "",
      talukaName: "",
      mobileNumber: "",
      noOfPlants: "",
      typeOfPlant: "",
      rate: "",
      plant: "",
      subtype: "",
      orderDate: null, // Reset order date instead of selectedSlot
      transferredSlotId: null, // Reset transferred slot
      cavity: "",
      sales: null,
      dealer: null,
      productName: "", // Reset product name
      productMappingId: "", // Reset product mapping ID for ready plants products
      // Reset Order For fields
      orderForEnabled: false,
      orderForName: "",
      orderForAddress: "",
      orderForMobileNumber: "",
      orderForState: "Maharashtra",
      orderForStateName: "Maharashtra",
      orderForDistrict: "",
      orderForDistrictName: "",
      orderForTaluka: "",
      orderForTalukaName: "",
      orderForVillage: "",
      // Reset screenshots
      screenshots: [],
      farmerGivesSeed: false,
      sowingNotes: "",
      raisingSeedPackets: "",
    })
    setFarmerData({})
    setRecentOrders([])
    setRecentOrdersLoading(false)
    setHistoryAnchor(null)
    setAttributionMode("sales")
    setAttributionId("")
    // Always default to Normal Order (not Instant Order)
    setIsInstantOrder(false)
    setPlantLineItems([])
    setBulkOrder(false)
    setQuotaType(null)
    setSelectedSlotMonth("")
    setSelectedDealerQuotaSlotId(null)
    setActiveStep(0)
    setShowConfirmation(false)
    setConfirmationData({})
    setRateManuallySet(false)
    // Reset product-related state
    setAllSlots([])
    setFilteredSlotsByProduct([])
    // Reset payment to initial state
    setNewPayment({
      paidAmount: "",
      paymentDate: moment().format("YYYY-MM-DD"),
      modeOfPayment: "",
      bankName: "",
      transactionId: "",
      remark: "",
      receiptPhoto: [],
      receiptPayeeName: "",
      paymentStatus: "PENDING", // Default to PENDING, will be updated based on payment type
      isWalletPayment: false
    })
    setPaymentAccordionExpanded(false)
    onClose()
  }

  // ============================================================================
  // RENDER FUNCTIONS
  // ============================================================================
  
  const renderOrderTypeSelector = () => {
    // For dealers: Farmer Order / Dealer Order (shown in both dashboard and mobile place-order)
    if (user?.jobTitle === "DEALER") {
      return (
        <Card className={classes.formCard}>
          <div className={classes.cardHeader}>
            <Typography variant="subtitle1" className={classes.sectionTitle}>
              <Assignment fontSize="small" /> Order Type
            </Typography>
          </div>
          <CardContent className={classes.formSection}>
            <RadioGroup
              row
              value={bulkOrder ? "bulk" : "farmer"}
              onChange={(e) => {
                const isBulkOrder = e.target.value === "bulk"
                setBulkOrder(isBulkOrder)
                if (isBulkOrder) {
                  setNewPayment((prev) => ({ ...prev, isWalletPayment: false }))
                  handleInputChange("sales", "")
                  setAttributionMode("sales")
                  setAttributionId("")
                  if (user?.jobTitle === "DEALER" && !quotaType) setQuotaType("dealer")
                }
              }}
              sx={{ flexDirection: fullScreen ? "column" : "row", gap: fullScreen ? 0.5 : 1.5, flexWrap: "nowrap" }}>
              <FormControlLabel
                value="farmer"
                control={<Radio color="primary" size={fullScreen ? "medium" : "small"} />}
                label={
                  <Box display="flex" alignItems="center" gap={1}>
                    <PersonIcon color="primary" />
                    <Typography sx={{ fontSize: fullScreen ? "0.95rem" : "0.9rem", whiteSpace: "nowrap" }}>Farmer Order</Typography>
                  </Box>
                }
              />
              <FormControlLabel
                value="bulk"
                control={<Radio color="primary" size={fullScreen ? "medium" : "small"} />}
                label={
                  <Box display="flex" alignItems="center" gap={1}>
                    <ShippingIcon color="primary" />
                    <Typography sx={{ fontSize: fullScreen ? "0.95rem" : "0.9rem", whiteSpace: "nowrap" }}>Dealer Order</Typography>
                  </Box>
                }
              />
            </RadioGroup>
          </CardContent>
        </Card>
      )
    }

    const orderTypeTitle = String(user?.jobTitle || user?.role || "").toUpperCase()
    if (
      orderTypeTitle === "OFFICE_STAFF" ||
      orderTypeTitle === "OFFICE_ADMIN" ||
      orderTypeTitle === "SUPERADMIN" ||
      orderTypeTitle === "SUPER_ADMIN" ||
      orderTypeTitle === "ACCOUNTANT_ASSISTANT"
    ) {
      return (
        <Card className={classes.formCard}>
          <div className={classes.cardHeader}>
            <Typography variant="subtitle1" className={classes.sectionTitle}>
              <Assignment fontSize="small" /> Order Type
            </Typography>
          </div>
          <CardContent className={classes.formSection}>
            <RadioGroup
              row
              value={isInstantOrder ? "instant" : bulkOrder ? "bulk" : "normal"}
              onChange={(e) => {
                const value = e.target.value
                setIsInstantOrder(value === "instant")
                setBulkOrder(value === "bulk")
                if (value === "bulk") {
                  setNewPayment((prev) => ({ ...prev, isWalletPayment: false }))
                  handleInputChange("sales", "")
                  setAttributionMode("sales")
                  setAttributionId("")
                }
              }}
              sx={{ gap: 1.5, flexWrap: "nowrap" }}>
              <FormControlLabel
                value="normal"
                control={<Radio color="primary" />}
                label={
                  <Box display="flex" alignItems="center" gap={1}>
                    <PersonIcon color="primary" />
                    <Typography sx={{ fontSize: "0.9rem", whiteSpace: "nowrap" }}>Normal Order</Typography>
                  </Box>
                }
              />
              <FormControlLabel
                value="instant"
                control={<Radio color="primary" />}
                label={
                  <Box display="flex" alignItems="center" gap={1}>
                    <FlashIcon color="primary" />
                    <Typography sx={{ fontSize: "0.9rem", whiteSpace: "nowrap" }}>Instant Order</Typography>
                  </Box>
                }
              />
              <FormControlLabel
                value="bulk"
                control={<Radio color="primary" />}
                label={
                  <Box display="flex" alignItems="center" gap={1}>
                    <ShippingIcon color="primary" />
                    <Typography sx={{ fontSize: "0.9rem", whiteSpace: "nowrap" }}>Bulk Order</Typography>
                  </Box>
                }
              />
            </RadioGroup>
          </CardContent>
        </Card>
      )
    }

    return null
  }

  // Dealer Quota - compact format only (🌱 Advance Booking Quota, plant-subtype, plants count, slot chips)
  const renderDealerQuotaSlotsAndSummary = () => {
    if (!dealerWallet?.plantDetails?.length) {
      return (
        <Box sx={{ p: 2, textAlign: "center" }}>
          <Typography variant="body2" color="text.secondary">Loading dealer quota...</Typography>
        </Box>
      )
    }
    const matchingPlants = dealerWallet.plantDetails.filter((plant) => {
      if (!formData?.plant) return true
      if (String(plant.plantType) !== String(formData.plant)) return false
      if (formData?.subtype && String(plant.subType) !== String(formData.subtype)) return false
      return true
    })
    return (
      <Box sx={{ mt: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#1976d2", mb: 0.5 }}>
          🌱 Advance Booking Quota
        </Typography>
        <Typography variant="caption" sx={{ display: "block", mb: 1.5, color: "text.secondary" }}>
          Tap a period chip to select quota for delivery dates
        </Typography>
        {matchingPlants.map((plant, idx) => (
          <Box key={idx} sx={{ p: 1.5, bgcolor: "#f8f9fa", borderRadius: 1.5, border: "1px solid #e3f2fd", mb: 1 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
              <Typography variant="body1" sx={{ fontWeight: 700, color: "#1a237e" }}>
                {plant.plantName} - {plant.subtypeName}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700, color: "#2e7d32" }}>
                {(plant.totalRemainingQuantity || 0).toLocaleString()} plants
              </Typography>
            </Box>
            {plant.slotDetails?.length > 0 && (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                {plant.slotDetails.map((slot, sIdx) => {
                  const rem = slot.remainingQuantity || 0
                  const canSelect = rem > 0 && slot.dates?.startDay
                  const isSelected =
                    selectedDealerQuotaSlotId != null &&
                    String(slot.slotId) === String(selectedDealerQuotaSlotId)
                  return (
                    <Chip
                      key={slot.slotId || sIdx}
                      label={`${formatSlotPeriod(slot.dates?.startDay, slot.dates?.endDay) || `${slot.dates?.startDay || ""} to ${slot.dates?.endDay || ""}`} • ${rem.toLocaleString()}`}
                      size="small"
                      onClick={
                        canSelect
                          ? () => {
                              setSelectedDealerQuotaSlotId(slot.slotId)
                              handleInputChange("transferredSlotId", null)
                              const start = slot.dates?.startDay
                              if (start && moment(start, "DD-MM-YYYY", true).isValid()) {
                                const d = moment(start, "DD-MM-YYYY").toDate()
                                handleInputChange("orderDate", d)
                                const availableQty = getAvailableQuantityForDate(
                                  d,
                                  formData?.productMappingId,
                                  formData?.productName
                                )
                                setAvailable(availableQty)
                              }
                            }
                          : undefined
                      }
                      sx={{
                        fontSize: "0.75rem",
                        height: 24,
                        fontWeight: 600,
                        cursor: canSelect ? "pointer" : "default",
                        borderColor: isSelected ? "#1976d2" : rem > 0 ? "#4caf50" : "#bdbdbd",
                        color: isSelected ? "#0d47a1" : rem > 0 ? "#2e7d32" : "#757575",
                        bgcolor: isSelected ? "#e3f2fd" : rem > 0 ? "#f1f8e9" : "#f5f5f5",
                        borderWidth: isSelected ? 2 : 1,
                        "&:hover": canSelect
                          ? { opacity: 0.92, boxShadow: 1 }
                          : undefined,
                      }}
                      variant="outlined"
                    />
                  )
                })}
              </Box>
            )}
          </Box>
        ))}
      </Box>
    )
  }

  // ============================================================================
  // EXCESS COVER (sowing-allowed: batches within delivery ±5d)
  // Instant orders use the single plant line. One line can pick which sowing covers it.
  // ============================================================================
  const instantLinesForCover =
    isInstantOrder && !bulkOrder && Array.isArray(plantLineItems) ? plantLineItems : []
  const instantCoverLine = instantLinesForCover.length === 1 ? instantLinesForCover[0] : null
  const coverPlantId = instantCoverLine ? instantCoverLine.plantName : formData?.plant
  const coverSubtypeSelected = instantCoverLine
    ? instantCoverLine.plantSubtype
    : formData?.subtype
  const coverDateSource = instantCoverLine
    ? instantCoverLine.orderDate || instantCoverLine.deliveryDate
    : formData?.orderDate
  const excessCoverPlant = plants.find((p) => String(p.value) === String(coverPlantId || ""))
  const excessCoverPlantName =
    excessCoverPlant?.label || instantCoverLine?.plantLabel || instantCoverLine?.plantNameSnapshot || ""
  const excessCoverNeed = instantCoverLine
    ? Number(instantCoverLine.numberOfPlants) || 0
    : parseInt(formData?.noOfPlants, 10) || 0
  const excessCoverDateYmd =
    coverDateSource && moment(coverDateSource).isValid()
      ? moment(coverDateSource).format("YYYY-MM-DD")
      : ""
  const coverPair = complementaryPairs(subTypes).find(
    (pair) => String(pair.booked.value) === String(coverSubtypeSelected || "")
  )
  const excessCoverSubtypeId = coverPair ? coverPair.ready.value : coverSubtypeSelected || ""
  const excessFromGh15 = Boolean(coverPair)
  const excessPairLabel = coverPair ? `${coverPair.ready.label} + ${coverPair.booked.label}` : ""
  const orderCanPickSowing =
    !bulkOrder &&
    !formData?.productMappingId &&
    (isInstantOrder || defaultOrderStatusOnPlace(false, user) === "ACCEPTED")
  const excessCoverKey =
    excessCoverPlant?.sowingAllowed &&
    orderCanPickSowing &&
    coverPlantId &&
    coverSubtypeSelected &&
    excessCoverSubtypeId &&
    excessCoverDateYmd &&
    excessCoverNeed > 0
      ? [coverPlantId, excessCoverSubtypeId, excessCoverDateYmd, excessCoverNeed].join("|")
      : ""

  const updateSowingCoverChoice = (choice) => {
    sowingCoverChoiceRef.current = choice
    setSowingCoverChoice(choice)
  }

  useEffect(() => {
    const plantId = instantCoverLine?.plantName
    if (!plantId) return undefined
    void loadSubTypes(plantId)
    return undefined
  }, [instantCoverLine?.plantName])

  useEffect(() => {
    updateSowingCoverChoice(null)
    excessPreviewRef.current = null
    setExcessPreview(null)
    setExcessDialogOpen(false)
    submitAfterCoverChoiceRef.current = false
    if (!excessCoverKey) {
      setExcessLoading(false)
      return undefined
    }
    const [plantId, subtypeId, deliveryDate, need] = excessCoverKey.split("|")
    const plantLabel =
      plants.find((p) => String(p.value) === String(plantId))?.label ||
      instantCoverLine?.plantLabel ||
      instantCoverLine?.plantNameSnapshot ||
      ""
    let cancelled = false
    const timer = setTimeout(async () => {
      setExcessLoading(true)
      try {
        const result = await fetchCollectionExcessWithFallback({
          plantId,
          subtypeId,
          deliveryDate,
          need: Number(need),
          plantName: plantLabel,
        })
        const data = result?.preview || null
        if (cancelled) return
        const usable = data && Number(data.totalFree) > 0 ? data : null
        excessPreviewRef.current = usable
        setExcessPreview(usable)
      } catch (e) {
        if (!cancelled) {
          excessPreviewRef.current = null
          setExcessPreview(null)
        }
      } finally {
        if (!cancelled) setExcessLoading(false)
      }
    }, 450)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [excessCoverKey])

  const finishCoverChoice = (choice) => {
    updateSowingCoverChoice(choice)
    setExcessDialogOpen(false)
    if (submitAfterCoverChoiceRef.current) {
      submitAfterCoverChoiceRef.current = false
      setTimeout(() => handleSubmit(), 0)
    }
  }

  const handleExcessCover = (picks, picksMap, windowDays, pastWindowDays, allSowings) => {
    finishCoverChoice({ decision: "COVER", picks, picksMap, windowDays, pastWindowDays, allSowings: Boolean(allSowings) })
  }

  const handleExcessSow = (offered) => {
    finishCoverChoice({ decision: "SOW", offered: Number(offered) || 0 })
  }

  const handleExcessDialogClose = () => {
    submitAfterCoverChoiceRef.current = false
    setExcessDialogOpen(false)
  }

  const renderExcessSowingNotice = () => {
    if (!excessCoverKey || (!excessLoading && !excessPreview)) return null
    const plantLabel = excessCoverPlantName
    const papaya = isPapayaPlantName(plantLabel)
    const checkingRange = windowRangeLabel(
      papaya ? PAPAYA_WINDOW_DAYS : COVER_PAST_DAYS,
      papaya ? PAPAYA_WINDOW_DAYS : COVER_FUTURE_DAYS
    )
    if (excessLoading && !excessPreview) {
      return (
        <Grid item xs={12}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, py: 0.5 }}>
            <CircularProgress size={14} />
            <Typography variant="caption" color="text.secondary">
              {excessFromGh15
                ? `Checking ${excessPairLabel} excess within ${checkingRange} days…`
                : `Checking excess sowing within ${checkingRange} days…`}
            </Typography>
          </Box>
        </Grid>
      )
    }
    const totalFree = Number(excessPreview?.totalFree) || 0
    const excessRange = windowRangeLabel(
      excessPreview?.pastWindowDays ?? (papaya ? PAPAYA_WINDOW_DAYS : COVER_PAST_DAYS),
      excessPreview?.windowDays ?? (papaya ? PAPAYA_WINDOW_DAYS : COVER_FUTURE_DAYS)
    )
    const isFull = totalFree >= excessCoverNeed
    const pct = excessCoverNeed > 0 ? Math.round((totalFree / excessCoverNeed) * 100) : 0
    const choice = sowingCoverChoice
    const isCover = choice?.decision === "COVER"
    const isSow = choice?.decision === "SOW"
    const coverDates = isCover
      ? summarizePicks(choice.picks || [])
          .map((g) => `${g.sowingDate || g.plantReadyDate || "—"} (${fmtCoverNum(g.plants)})`)
          .join(", ")
      : ""
    return (
      <Grid item xs={12}>
        <Box
          sx={{
            p: 1.25,
            borderRadius: 1.5,
            border: `${choice ? 1 : 2}px solid ${isFull ? "#16a34a" : "#f59e0b"}`,
            bgcolor: isFull ? "#f0fdf4" : "#fffbeb",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            flexWrap: "wrap",
          }}>
          <Box minWidth={0}>
            <Typography variant="body2" fontWeight={800} color={isFull ? "#166534" : "#92400e"}>
              {excessFromGh15
                ? isFull
                  ? `${excessPairLabel}: ${fmtCoverNum(totalFree)} excess plants ready within ${excessRange} days`
                  : `${excessPairLabel}: ${fmtCoverNum(totalFree)} excess plants within ${excessRange} days (${pct}%)`
                : isFull
                  ? `${fmtCoverNum(totalFree)} excess plants ready within ${excessRange} days`
                  : `${fmtCoverNum(totalFree)} excess plants within ${excessRange} days (${pct}%)`}
            </Typography>
            {excessFromGh15 && (
              <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                This order stays {coverPair?.booked.label}. Excess includes {coverPair?.ready.label} and{" "}
                {coverPair?.booked.label} sowings.
              </Typography>
            )}
            {choice && (
              <Typography variant="caption" color="text.secondary">
                {isCover
                  ? `Selected: cover from sowed ${coverDates} → Sow completed`
                  : `Selected: ${SOW_LABEL} (goes to sowing)`}
              </Typography>
            )}
          </Box>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button
              size="small"
              variant={isCover || (!choice && isFull) ? "contained" : "outlined"}
              color={isFull ? "success" : "inherit"}
              onClick={() => setExcessDialogOpen(true)}>
              {isCover ? "Change" : isFull ? `View · ${COVER_LABEL}` : "View"}
            </Button>
            {!isInstantOrder && (
              <Button
                size="small"
                variant={isSow ? "contained" : "outlined"}
                color="warning"
                onClick={() => handleExcessSow(totalFree)}>
                {isSow ? `✓ ${SOW_LABEL}` : SOW_LABEL}
              </Button>
            )}
          </Stack>
        </Box>
      </Grid>
    )
  }

  // ============================================================================
  // KEYBOARD SHORTCUTS
  // ============================================================================
  
  useEffect(() => {
    if (!open) return

    const handleKeyDown = (e) => {
      if (e.isComposing) return

      // Ctrl/Cmd + S to submit
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault()
        e.stopPropagation()
        if (!loading) handleSubmit()
        return
      }

      const target = e.target
      const popup = target?.closest?.(POPUP_SELECTOR)
      const backquote = !e.shiftKey && (e.key === "`" || e.code === "Backquote")
      const tabInPopup = e.key === "Tab" && Boolean(popup)

      // Tab moves to the next field. The key above Tab (`) moves to the previous field.
      if ((backquote || tabInPopup) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
        e.preventDefault()
        e.stopPropagation()
        const formDialog = formRootRef.current
        let dialog = formDialog
        if (!popup && target) {
          const host = target.closest('[role="dialog"]')
          if (host) dialog = host
        }
        const anchor = popup ? findFieldAnchor(formDialog, target) : target
        closeOpenPopup(target)
        const delta = backquote || e.shiftKey ? -1 : 1
        const focusRoot = popup ? formDialog : dialog
        setTimeout(() => moveFieldFocus(focusRoot, anchor, delta), 30)
        return
      }

      // Esc closes the form only when a dropdown / date popup is not open
      if (e.key === "Escape" && !showConfirmation && !popup) {
        handleClose()
      }
    }

    window.addEventListener("keydown", handleKeyDown, true)
    return () => window.removeEventListener("keydown", handleKeyDown, true)
  }, [open, loading, showConfirmation])

  const applyWhatsAppDraft = (draft, { toast = true } = {}) => {
    const plantId = draft?.plantId || ""
    const cavity = plantId ? cavityIdForPlant(plantId, plants, cavities) : ""
    keepPastedFarmerRef.current = !draft?.farmer
    setFarmerData(draft?.farmer || {})
    if (draft?.farmer?._id) fetchRecentFarmerOrders(draft.farmer._id)
    else setRecentOrders([])
    setFormData((prev) => {
      const next = { ...prev }
      if (draft?.phone) next.mobileNumber = draft.phone
      if (draft?.name) next.name = draft.name
      if (draft?.village) next.village = draft.village
      if (draft?.taluka) next.taluka = draft.taluka
      if (draft?.district) next.district = draft.district
      if (draft?.state) next.state = draft.state
      next.stateName = next.state || "Maharashtra"
      next.districtName = next.district || ""
      next.talukaName = next.taluka || ""
      if (plantId) {
        next.plant = plantId
        next.subtype = draft.subtypeId || ""
        if (cavity) next.cavity = cavity
      }
      if (draft?.deliveryDate) next.orderDate = draft.deliveryDate
      if (draft?.quantity) next.noOfPlants = String(draft.quantity)
      if (draft?.cavityCount) {
        pastedCavityRef.current = String(draft.cavityCount)
        const trayId = trayIdForCavityCount(cavities, draft.cavityCount)
        if (trayId) next.cavity = trayId
      }
      if (draft?.rate) {
        next.rate = String(draft.rate)
      } else if (plantId && draft?.subtypeId) {
        const detail = plantDetails.get(String(plantId))
        const raw = (detail?.subtypes || []).find((subtype) => String(subtype._id) === String(draft.subtypeId))
        if (raw) {
          const mapped = mapSubtypeOption({
            ...raw,
            subtypeName: raw.name,
            subtypeId: raw._id,
            rate: raw.rates || raw.rate,
          })
          const rateValue = resolveEffectiveRate(mapped, { deliveryDate: draft.deliveryDate || null })
          if (rateValue) next.rate = String(rateValue)
        }
      }
      if (draft?.salesId) {
        next.sales = draft.salesId
        next.dealer = null
      } else if (draft?.dealerId) {
        next.dealer = draft.dealerId
        next.sales = null
      }
      return next
    })
    if (draft?.rate) {
      setRate(parseFloat(draft.rate))
      setRateManuallySet(true)
    }
    if (draft?.advance || draft?.advanceMode || draft?.utrNumber || draft?.receiptPayeeName || draft?.receiptPhoto?.length) {
      setNewPayment((prev) => ({
        ...prev,
        ...(draft.advance ? { paidAmount: String(draft.advance) } : {}),
        ...(draft.advanceMode ? { modeOfPayment: draft.advanceMode } : {}),
        ...(draft.utrNumber ? { transactionId: String(draft.utrNumber) } : {}),
        ...(draft.receiptPayeeName ? { receiptPayeeName: draft.receiptPayeeName } : {}),
        ...(draft.paymentDate ? { paymentDate: draft.paymentDate } : {}),
        ...(draft.receiptPhoto?.length ? { receiptPhoto: draft.receiptPhoto } : {}),
      }))
      setPaymentAccordionExpanded(true)
    }
    if (draft?.salesId) {
      setAttributionMode("sales")
      setAttributionId(String(draft.salesId))
    } else if (draft?.dealerId) {
      setAttributionMode("dealer")
      setAttributionId(String(draft.dealerId))
      setQuotaType(null)
      loadDealerWallet(draft.dealerId)
    }
    if (plantId) void loadSubTypes(plantId)
    if (toast) Toast.success("Order form filled from the message")
  }

  useEffect(() => {
    if (!open) {
      whatsappPendingAppliedRef.current = false
      return
    }
    if (!whatsappPendingOrder?._id || whatsappPendingAppliedRef.current) return
    if (!plants?.length) return
    whatsappPendingAppliedRef.current = true

    const run = async () => {
      const parsed = whatsappPendingOrder.parsed || {}
      const catalog = (plants || []).map((plant) => {
        const detail = plantDetails?.get?.(String(plant.value))
        const subtypes = (detail?.subtypes || []).map((subtype) => ({
          id: String(subtype._id || subtype.subtypeId || ""),
          name: subtype.name || subtype.subtypeName || "",
        }))
        return { id: String(plant.value), name: plant.label || detail?.name || "", subtypes }
      })
      const plantMatch = matchPlant(parsed, catalog)
      let farmer = null
      if (parsed.phone) {
        try {
          const instance = NetworkManager(API.FARMER.GET_FARMER_BY_MOBILE)
          const response = await instance.request(null, [parsed.phone], { silent: true })
          farmer = response?.data?.data || null
        } catch {
          farmer = null
        }
      }
      const salesId =
        whatsappPendingOrder.salesId?._id ||
        whatsappPendingOrder.salesId ||
        (whatsappPendingOrder.attributionMode === "sales" ? whatsappPendingOrder.employeeId?._id || whatsappPendingOrder.employeeId : "") ||
        ""
      const dealerId =
        whatsappPendingOrder.dealerId?._id ||
        whatsappPendingOrder.dealerId ||
        (whatsappPendingOrder.attributionMode === "dealer" ? whatsappPendingOrder.employeeId?._id || whatsappPendingOrder.employeeId : "") ||
        ""
      let deliveryDate = null
      if (parsed.deliveryDate) {
        const d = new Date(parsed.deliveryDate)
        if (!Number.isNaN(d.getTime())) deliveryDate = d
      }
      applyWhatsAppDraft(
        {
          phone: parsed.phone,
          name: farmer?.name || parsed.name,
          farmer,
          village: farmer?.village || parsed.villageQuery || parsed.villageRaw || "",
          taluka: farmer?.talukaName || farmer?.taluka || parsed.talukaQuery || parsed.talukaRaw || "",
          district: farmer?.districtName || farmer?.district || parsed.districtQuery || parsed.districtRaw || "",
          state: farmer?.stateName || farmer?.state || "Maharashtra",
          plantId: plantMatch.plantId || "",
          subtypeId: plantMatch.subtypeId || "",
          quantity: parsed.quantity,
          rate: parsed.rate,
          advance: parsed.advance,
          advanceMode: parsed.advanceMode,
          utrNumber: parsed.utrNumber || parsed.transactionId,
          receiptPayeeName: parsed.receiptPayeeName,
          paymentDate: parsed.paymentDate,
          receiptPhoto: Array.isArray(parsed.receiptPhoto) ? parsed.receiptPhoto : [],
          cavityCount: parsed.cavityCount,
          deliveryDate,
          salesId: salesId ? String(salesId) : "",
          dealerId: dealerId ? String(dealerId) : "",
        },
        { toast: false }
      )
      Toast.success("Filled from WhatsApp booking group")
    }
    void run()
  }, [open, whatsappPendingOrder?._id, plants, plantDetails])

  // ============================================================================
  // MAIN RENDER
  // ============================================================================
  
  return (
    <Dialog
      open={open}
      onClose={(event, reason) => {
        // Clicking the backdrop dismisses the dialog but keeps what was already filled in.
        if (reason === "backdropClick") {
          setShowConfirmation(false)
          onClose()
          return
        }
        handleClose()
      }}
      maxWidth={fullScreen ? false : "sm"}
      fullWidth={!fullScreen}
      fullScreen={fullScreen}
      className={`${classes.dialog} ${fullScreen ? 'fullScreenDialog' : ''}`.trim()}
      PaperProps={{
        ref: formRootRef,
        style: fullScreen
          ? { maxWidth: '100%', width: '100%', height: '100%', maxHeight: '100%', borderRadius: 0, display: 'flex', flexDirection: 'column' }
          : { maxHeight: '75vh', minHeight: '50vh', maxWidth: 540 },
        sx: fullScreen ? { m: 0, maxWidth: '100vw', maxHeight: '100vh', overflow: 'hidden' } : undefined,
      }}
    >
      <DialogTitle className={classes.dialogTitle} sx={{ pb: 0.5, ...(fullScreen && { py: 1, px: 1.5 }) }}>
        <Box display="flex" alignItems="center" justifyContent="space-between">
          <Box display="flex" alignItems="center" gap={0.5}>
            <AddIcon fontSize="small" sx={fullScreen ? { fontSize: '1.2rem' } : undefined} />
            <Typography variant="h6" sx={fullScreen ? { fontSize: '1rem' } : undefined}>Add New Order</Typography>
          </Box>
          <Box display="flex" alignItems="center" gap={0.5}>
            {!fullScreen && (
                <Tooltip title="Tab: next field. ` (key above Tab): previous field. Ctrl+S to submit, Esc to close">
                <IconButton
                  className={classes.closeButton}
                  size="small"
                  sx={{ mr: 0.5 }}
                >
                  <InfoIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <IconButton className={classes.closeButton} onClick={handleClose} size="small">
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent
        sx={{
          p: fullScreen ? 0 : 0.5,
          overflowX: 'hidden',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          ...(fullScreen && {
            flex: 1,
            p: 0,
          }),
        }}
      >
        <Box
          className={`${classes.formContainer} ${fullScreen ? classes.compactForm : ''}`.trim()}
          sx={{
            overflowX: 'hidden',
            ...(fullScreen && {
              padding: '10px 14px',
              maxWidth: '100%',
              width: '100%',
              boxSizing: 'border-box',
              minWidth: 0,
              pb: 4,
            }),
          }}
        >
          {loading && (
            <Box className={classes.loadingOverlay}>
              <CircularProgress size={60} />
            </Box>
          )}

          {/* Quick Actions Bar - hidden on mobile fullScreen */}
          {!fullScreen && (user?.jobTitle === "SUPERADMIN" || user?.jobTitle === "OFFICE_ADMIN") ? (
            <Box sx={{ mb: 2, p: 1, bgcolor: '#f5f5f5', borderRadius: 1, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                Quick Actions:
              </Typography>
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  if (plants.length > 0 && subTypes.length > 0 && slots.length > 0) {
                    handleInputChange('plant', plants[0].value)
                    setTimeout(() => {
                      if (subTypes.length > 0) {
                        handleInputChange('subtype', subTypes[0].value)
                        setTimeout(() => {
                          if (slots.length > 0) {
                            handleInputChange('orderDate', moment(slots[0].startDay, 'DD-MM-YYYY').toDate())
                            handleInputChange('noOfPlants', '100')
                            handleInputChange('rate', subTypes[0]?.rate?.toString() || '10')
                          }
                        }, 500)
                      }
                    }, 500)
                    Toast.info('Quick fill applied - please review and adjust')
                  }
                }}
                sx={{ fontSize: '0.7rem', height: 24 }}
                disabled={!plants.length || loading}
              >
                Quick Fill Test Data
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  setFormData(prev => ({
                    ...prev,
                    mobileNumber: '9876543210',
                    name: 'Test Farmer',
                    village: 'Test Village',
                    taluka: 'Test Taluka',
                    district: 'Test District'
                  }))
                  Toast.info('Test farmer data filled')
                }}
                sx={{ fontSize: '0.7rem', height: 24 }}
                disabled={loading}
              >
                Fill Test Farmer
              </Button>
            </Box>
          ) : null}

          {renderOrderTypeSelector()}

          {whatsappPendingOrder ? (
            <Box sx={{ mb: 1.5 }}>
              <Alert severity="success" sx={{ mb: 1, py: 0.75 }}>
                <Typography variant="body2" fontWeight={600}>
                  WhatsApp booking order
                </Typography>
                <Typography variant="caption" display="block" color="text.secondary">
                  {whatsappPendingOrder.groupSubject || "Booking group"} · sender{" "}
                  {whatsappPendingOrder.senderName || "—"} ({whatsappPendingOrder.senderPhone || "—"})
                  {(whatsappPendingOrder.rawMessages || []).length > 1
                    ? ` · ${whatsappPendingOrder.rawMessages.length} messages merged`
                    : ""}
                </Typography>
              </Alert>
              {whatsappPendingOrder.alreadyOrderedToday ||
              (whatsappPendingOrder.duplicateHints || []).some((h) => h.placedToday) ? (
                <Alert severity="warning" sx={{ mb: 1, py: 0.75 }}>
                  <Typography variant="body2" fontWeight={600}>
                    Already ordered today — order already present
                  </Typography>
                  {(whatsappPendingOrder.duplicateHints || [])
                    .filter((h) => h.placedToday || h.kind === "today_order")
                    .slice(0, 4)
                    .map((hint, idx) => (
                      <Typography key={idx} variant="caption" display="block">
                        {hint.reason}
                        {hint.plantLabel ? ` · ${hint.plantLabel}` : ""}
                        {hint.quantity ? ` · qty ${hint.quantity}` : ""}
                      </Typography>
                    ))}
                </Alert>
              ) : (whatsappPendingOrder.duplicateHints || []).length > 0 ? (
                <Alert severity="warning" sx={{ mb: 1, py: 0.75 }}>
                  <Typography variant="body2" fontWeight={600}>
                    Possible duplicate — check qty before placing
                  </Typography>
                  {(whatsappPendingOrder.duplicateHints || []).slice(0, 3).map((hint, idx) => (
                    <Typography key={idx} variant="caption" display="block">
                      {hint.reason}
                      {hint.quantity ? ` · qty ${hint.quantity}` : ""}
                      {hint.farmerMobile ? ` · ${hint.farmerMobile}` : ""}
                    </Typography>
                  ))}
                </Alert>
              ) : null}
              {whatsappPendingOrder.aiHint ? (
                <Alert severity="info" sx={{ mb: 1, py: 0.75 }}>
                  <Typography variant="caption">{whatsappPendingOrder.aiHint}</Typography>
                </Alert>
              ) : null}
              {whatsappPendingOrder.rawMessage ? (
                <Paper variant="outlined" sx={{ p: 1, mb: 1, bgcolor: "grey.50", maxHeight: 120, overflow: "auto" }}>
                  <Typography variant="caption" component="pre" sx={{ m: 0, whiteSpace: "pre-wrap", fontFamily: "inherit" }}>
                    {whatsappPendingOrder.rawMessage}
                  </Typography>
                </Paper>
              ) : null}
            </Box>
          ) : null}

          {!bulkOrder && (
            <WhatsAppOrderPaste
              plants={plants}
              plantDetails={plantDetails}
              dealers={dealers}
              sales={sales}
              onFill={applyWhatsAppDraft}
            />
          )}

          {isInstantOrder && !bulkOrder && (
            <Alert severity="success" icon={<FlashIcon />} sx={{ mb: 1, py: 0.75 }}>
              <Typography variant="body2" fontWeight={600}>
                Quick order
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Order is placed as <strong>DISPATCHED</strong> when you confirm (same flow as dispatch quick order).
              </Typography>
              {(user?.jobTitle === "SUPERADMIN" ||
                user?.jobTitle === "OFFICE_ADMIN" ||
                user?.jobTitle === "SUPER_ADMIN") && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                  Sales person on the order: <strong>you</strong> (logged-in user); assign-order step is not required.
                </Typography>
              )}
            </Alert>
          )}

          {isInstantOrder && !bulkOrder && (
            <InstantAlreadyTookPlantsPanel
              enabled={alreadyTookPlants}
              onEnabledChange={(on) => {
                setAlreadyTookPlants(on)
                if (!on) {
                  setAlreadyTookSelection({
                    mode: "entry",
                    unlinkedLoadId: "",
                    inwardSelections: [],
                    sowBatchSelections: [],
                    shedBatchKey: "",
                    shedId: "",
                    sowBatchId: "",
                  })
                }
              }}
              plantLineItems={plantLineItems}
              value={alreadyTookSelection}
              onChange={setAlreadyTookSelection}
              onSelectUnlinkedEntry={(row) => {
                const qty = Math.max(0, Math.floor(Number(row?.qty) || 0))
                if (qty < 1) return
                handleInputChange("noOfPlants", String(qty))
                setWaQtyAutofill({ qty, token: Date.now() })
              }}
            />
          )}

          {/* Farmer Details Section */}
          {!bulkOrder && (
            <Card className={classes.formCard}>
              <div className={classes.cardHeader}>
                <Typography variant="subtitle1" className={classes.sectionTitle}>
                  <PersonIcon fontSize="small" /> Farmer Details
                </Typography>
              </div>
              <CardContent className={classes.formSection}>
                {farmerData?.name && (
                  <Box className={classes.farmerInfo}>
                    <Avatar className={classes.avatar}>
                      <PersonIcon />
                    </Avatar>
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="subtitle1" fontWeight={600}>
                        {farmerData.name}
                      </Typography>
                      <Chip
                        label="Existing Farmer"
                        size="small"
                        className={classes.successChip}
                        icon={<CheckIcon />}
                        sx={{ mr: 1 }}
                      />
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        Location: {farmerData.village}, {farmerData.talukaName || farmerData.taluka}
                        , {farmerData.districtName || farmerData.district}
                      </Typography>
                    </Box>
                  </Box>
                )}

                {farmerData?._id && (
                  <Paper
                    elevation={0}
                    sx={{
                      p: 1.25,
                      mt: 1.5,
                      borderRadius: 1.5,
                      border: "1px solid rgba(46, 125, 50, 0.22)",
                      background: "linear-gradient(135deg, rgba(232,245,233,0.95) 0%, rgba(255,255,255,0.98) 100%)",
                      display: "flex",
                      alignItems: "center",
                      gap: 1,
                      flexWrap: "wrap",
                    }}
                  >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 700, color: "#1b5e20", display: "block", lineHeight: 1.3 }}
                      >
                        Recent nursery orders
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ color: "text.secondary", fontSize: "0.68rem", display: "block" }}
                      >
                        Booking window, booked plants &amp; dispatched qty (last {RECENT_ORDER_LIMIT})
                      </Typography>
                    </Box>
                    <IconButton
                      size="small"
                      onClick={(e) => setHistoryAnchor(e.currentTarget)}
                      sx={{
                        bgcolor: "rgba(46, 125, 50, 0.12)",
                        border: "1px solid rgba(46, 125, 50, 0.28)",
                        "&:hover": { bgcolor: "rgba(46, 125, 50, 0.2)" },
                      }}
                      aria-label="View last orders"
                    >
                      <Badge
                        color="primary"
                        overlap="circular"
                        badgeContent={recentOrders.length}
                        invisible={recentOrdersLoading || recentOrders.length === 0}
                        sx={{ "& .MuiBadge-badge": { fontSize: "0.65rem", minWidth: 18, height: 18 } }}
                      >
                        <HistoryIcon sx={{ fontSize: "1.15rem", color: "#2e7d32" }} />
                      </Badge>
                    </IconButton>
                    {recentOrdersLoading && <CircularProgress size={18} sx={{ color: "#2e7d32" }} />}
                    <Popover
                      open={Boolean(historyAnchor)}
                      anchorEl={historyAnchor}
                      onClose={() => setHistoryAnchor(null)}
                      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
                      transformOrigin={{ vertical: "top", horizontal: "left" }}
                      slotProps={{
                        paper: {
                          sx: {
                            mt: 0.75,
                            width: { xs: "min(calc(100vw - 32px), 360px)", sm: 360 },
                            maxWidth: "calc(100vw - 24px)",
                            borderRadius: 2,
                            overflow: "hidden",
                            border: "1px solid rgba(0,0,0,0.08)",
                          },
                        },
                      }}
                    >
                      <Box sx={{ px: 1.5, py: 1, bgcolor: "#1b5e20", color: "#fff" }}>
                        <Typography sx={{ fontWeight: 700, fontSize: "0.82rem" }}>
                          Last {RECENT_ORDER_LIMIT} orders
                        </Typography>
                        <Typography sx={{ fontSize: "0.68rem", opacity: 0.9 }}>{farmerData?.name || "Farmer"}</Typography>
                      </Box>
                      <Box sx={{ maxHeight: 320, overflow: "auto" }}>
                        {recentOrdersLoading ? (
                          <Box sx={{ p: 2, display: "flex", justifyContent: "center" }}>
                            <CircularProgress size={22} />
                          </Box>
                        ) : recentOrders.length === 0 ? (
                          <Typography variant="body2" sx={{ p: 2, color: "text.secondary" }}>
                            No previous nursery orders for this mobile.
                          </Typography>
                        ) : (
                          recentOrders.map((o, idx) => {
                            const oid = String(o.orderId || o._id || "")
                            const shortId = oid.length > 6 ? oid.slice(-6) : oid || "—"
                            const booked = o.numberOfPlants ?? 0
                            const dispatched = totalDispatchedPlantsRecent(o)
                            const status = o.orderStatus || "—"
                            return (
                              <Box key={o._id || idx}>
                                {idx > 0 && <Divider />}
                                <Box sx={{ p: 1.5 }}>
                                  <Box
                                    sx={{
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "flex-start",
                                      gap: 1,
                                      mb: 0.5,
                                    }}
                                  >
                                    <Typography
                                      sx={{
                                        fontWeight: 800,
                                        fontSize: "0.78rem",
                                        fontFamily: "monospace",
                                        color: "#0d47a1",
                                      }}
                                    >
                                      #{shortId}
                                    </Typography>
                                    <Chip
                                      size="small"
                                      label={status}
                                      sx={{
                                        height: 22,
                                        fontSize: "0.65rem",
                                        fontWeight: 700,
                                        bgcolor:
                                          status === "DISPATCHED"
                                            ? "rgba(46,125,50,0.15)"
                                            : status === "CANCELLED"
                                              ? "rgba(183,28,28,0.12)"
                                              : "rgba(21,101,192,0.12)",
                                      }}
                                    />
                                  </Box>
                                  <Typography variant="caption" sx={{ color: "text.secondary", mb: 0.75, display: "block" }}>
                                    {formatRecentPlantSubtypeLine(o)}
                                  </Typography>
                                  <Box sx={{ display: "flex", flexDirection: "column", gap: 0.35 }}>
                                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                      <Typography sx={{ fontSize: "0.68rem", color: "text.secondary", minWidth: 72 }}>
                                        Booking
                                      </Typography>
                                      <Typography sx={{ fontSize: "0.72rem", fontWeight: 600 }}>
                                        {formatRecentBookingWindow(o)}
                                      </Typography>
                                    </Box>
                                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                      <InventoryIcon sx={{ fontSize: 14, color: "#2e7d32" }} />
                                      <Typography sx={{ fontSize: "0.72rem" }}>
                                        <strong>{booked}</strong> booked
                                        {dispatched != null && (
                                          <>
                                            {" · "}
                                            <strong>{dispatched}</strong> dispatched
                                            {booked > 0 && (
                                              <span style={{ color: "#666" }}>
                                                {" "}
                                                ({Math.min(100, Math.round((dispatched / booked) * 100))}%)
                                              </span>
                                            )}
                                          </>
                                        )}
                                      </Typography>
                                    </Box>
                                    {o.remainingPlants != null && o.remainingPlants !== "" && (
                                      <Typography sx={{ fontSize: "0.68rem", color: "text.secondary" }}>
                                        Remaining (nursery): {o.remainingPlants}
                                      </Typography>
                                    )}
                                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                      <Typography sx={{ fontSize: "0.68rem", color: "text.secondary", minWidth: 72 }}>
                                        Sales
                                      </Typography>
                                      <Typography sx={{ fontSize: "0.72rem", fontWeight: 600 }}>
                                        {resolveRecentOrderSalesPerson(o)}
                                        {resolveRecentOrderSalesPhone(o)
                                          ? ` · ${resolveRecentOrderSalesPhone(o)}`
                                          : ""}
                                      </Typography>
                                    </Box>
                                  </Box>
                                </Box>
                              </Box>
                            )
                          })
                        )}
                      </Box>
                    </Popover>
                  </Paper>
                )}

                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <LocalizationProvider dateAdapter={AdapterDateFns}>
                      <DatePicker
                        label="Order Date"
                        format={DATE_PICKER_FORMAT}
                        value={formData?.date}
                        onChange={(date) => handleInputChange("date", date)}
                        renderInput={(params) => <TextField {...params} fullWidth size="small" />}
                      />
                    </LocalizationProvider>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Mobile Number"
                      value={formData?.mobileNumber}
                      onChange={(e) => {
                        const value = e.target.value.replace(/[^0-9]/g, '').slice(0, 10)
                        keepPastedFarmerRef.current = false
                        handleInputChange("mobileNumber", value)
                      }}
                      inputProps={{ maxLength: 10, pattern: "[0-9]*" }}
                      InputProps={{
                        endAdornment: mobileLoading && (
                          <CircularProgress size={18} color="primary" />
                        ),
                        startAdornment: formData?.mobileNumber && (
                          <Box sx={{ mr: 1, color: 'text.secondary', fontSize: '0.8rem' }}>
                            +91
                          </Box>
                        )
                      }}
                      error={formData?.mobileNumber?.length > 0 && formData?.mobileNumber?.length !== 10}
                      helperText={
                        formData?.mobileNumber?.length > 0 && formData?.mobileNumber?.length !== 10
                          ? `Enter ${10 - formData.mobileNumber.length} more digits`
                          : farmerData?.name
                          ? "✓ Farmer found - location auto-filled"
                          : mobileLoading
                          ? "🔍 Searching..."
                          : "10 digits to auto-fill"
                      }
                      placeholder="10-digit mobile"
                    />
                  </Grid>

                  {!farmerData?.name && (
                    <Grid item xs={12} sm={7}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Farmer Name"
                        value={formData?.name}
                        onChange={(e) => handleInputChange("name", e.target.value)}
                      />
                    </Grid>
                  )}

                  {/* Order For Toggle - Beside Farmer Name */}
                  <Grid item xs={12} sm={5}>
                    <Box sx={{ display: 'flex', alignItems: 'center', height: '100%', pt: 0.5 }}>
                      <FormControlLabel
                        control={
                          <Checkbox
                            size="small"
                            checked={formData?.orderForEnabled}
                            onChange={(e) => {
                              const checked = e.target.checked
                              setFormData((prev) => {
                                const next = { ...prev, orderForEnabled: checked }
                                if (checked) {
                                  return {
                                    ...next,
                                    orderForState: prev.orderForState || prev.state || "Maharashtra",
                                    orderForStateName: prev.orderForStateName || prev.stateName || "Maharashtra",
                                    orderForDistrict: prev.orderForDistrict || prev.district || "",
                                    orderForDistrictName: prev.orderForDistrictName || prev.districtName || "",
                                    orderForTaluka: prev.orderForTaluka || prev.taluka || "",
                                    orderForTalukaName: prev.orderForTalukaName || prev.talukaName || "",
                                    orderForVillage: prev.orderForVillage || prev.village || "",
                                  }
                                }
                                return next
                              })
                            }}
                            color="primary"
                          />
                        }
                        label={
                          <Typography variant="body2">
                            Place order for someone else?
                          </Typography>
                        }
                      />
                    </Box>
                  </Grid>

                  {/* Book-for beneficiary — show when enabled */}
                  {formData?.orderForEnabled && (
                    <>
                      <Grid item xs={12}>
                        <Divider sx={{ my: 0.5 }}>
                          <Chip label="Book for (delivery)" size="small" color="primary" />
                        </Divider>
                      </Grid>
                      
                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Name *"
                          value={formData?.orderForName}
                          onChange={(e) => handleInputChange("orderForName", e.target.value)}
                          placeholder="Name of person order is for"
                        />
                      </Grid>
                      
                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Mobile (optional)"
                          value={formData?.orderForMobileNumber}
                          onChange={(e) => handleInputChange("orderForMobileNumber", e.target.value)}
                          placeholder="10-digit mobile if known"
                          inputProps={{ maxLength: 10 }}
                        />
                      </Grid>
                      
                      <Grid item xs={12}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Address (optional)"
                          value={formData?.orderForAddress}
                          onChange={(e) => handleInputChange("orderForAddress", e.target.value)}
                          placeholder="Extra address / landmark"
                          multiline
                          rows={2}
                        />
                      </Grid>

                      <Grid item xs={12}>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>
                          Location for beneficiary (state → village) *
                        </Typography>
                        <LocationSelector
                          selectedState={formData?.orderForState}
                          selectedDistrict={formData?.orderForDistrict}
                          selectedTaluka={formData?.orderForTaluka}
                          selectedVillage={formData?.orderForVillage}
                          onStateChange={(value) => handleInputChange("orderForState", value)}
                          onDistrictChange={(value) => handleInputChange("orderForDistrict", value)}
                          onTalukaChange={(value) => handleInputChange("orderForTaluka", value)}
                          onVillageChange={(value) => handleInputChange("orderForVillage", value)}
                          required={true}
                          showLabels={false}
                          compact={true}
                          className="mt-1"
                          disabled={false}
                          autoFill={true}
                        />
                      </Grid>
                      
                      <Grid item xs={12}>
                        <Alert severity="info" sx={{ py: 0.5, "& .MuiAlert-message": { fontSize: "0.75rem" } }}>
                          Book-for name and location are stored on the order and used in lists and search.
                        </Alert>
                      </Grid>
                    </>
                  )}

                  {!farmerData?.name && (
                  <Grid item xs={12}>

                    {farmerData?.name ? (
                      // Show location as read-only when farmer is found (hidden when farmer exists)
                      <Box sx={{ mt: 1 }}>
                        <Typography
                          variant="subtitle2"
                          sx={{ mb: 1, fontWeight: 600, color: "#2c3e50", fontSize: "0.8rem" }}>
                          Location (Auto-filled)
                        </Typography>
                        <Grid container spacing={2}>
                          <Grid item xs={6} sm={3}>
                            <TextField
                              fullWidth
                              label="State"
                              value={formData?.state || ""}
                              disabled
                              variant="outlined"
                              size="small"
                            />
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <TextField
                              fullWidth
                              size="small"
                              label="District"
                              value={formData?.district || ""}
                              disabled
                              variant="outlined"
                            />
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <TextField
                              fullWidth
                              size="small"
                              label="Taluka"
                              value={formData?.taluka || ""}
                              disabled
                              variant="outlined"
                            />
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <TextField
                              fullWidth
                              label="Village"
                              value={formData?.village || ""}
                              disabled
                              variant="outlined"
                              size="small"
                            />
                          </Grid>
                        </Grid>
                      </Box>
                    ) : (
                      // Show normal LocationSelector when no farmer is found
                      <LocationSelector
                        selectedState={formData?.state}
                        selectedDistrict={formData?.district}
                        selectedTaluka={formData?.taluka}
                        selectedVillage={formData?.village}
                        onStateChange={(value) => handleInputChange("state", value)}
                        onDistrictChange={(value) => handleInputChange("district", value)}
                        onTalukaChange={(value) => handleInputChange("taluka", value)}
                        onVillageChange={(value) => handleInputChange("village", value)}
                        required={true}
                        showLabels={false}
                        compact={true}
                        className="mt-2"
                        disabled={false}
                        autoFill={true}
                      />
                    )}
                    {farmerData?.name ? (
                      <Alert severity="success" sx={{ mt: 1, py: 0.5, "& .MuiAlert-message": { fontSize: "0.75rem" } }}>
                        Location auto-filled. Clear mobile to modify.
                      </Alert>
                    ) : (
                      <Alert severity="info" sx={{ mt: 1, py: 0.5, "& .MuiAlert-message": { fontSize: "0.75rem" } }}>
                        {user?.defaultState ? "Using your saved location. Modify if needed." : "Maharashtra pre-selected. Select district, taluka & village."}
                      </Alert>
                    )}
                  </Grid>
                  )}
                </Grid>
              </CardContent>
            </Card>
          )}

          {/* Assign order — radio + one dropdown (non-bulk, not instant); instant order uses logged-in user as salesPerson */}
          {(user?.jobTitle === "SUPERADMIN" || user?.jobTitle === "OFFICE_ADMIN" || user?.jobTitle === "SUPER_ADMIN") && !isInstantOrder && (
          <Card className={classes.formCard}>
            <div className={classes.cardHeader}>
              <Typography variant="h6" className={classes.sectionTitle}>
                <PersonIcon /> {bulkOrder ? "Select Dealer" : "Assign order"}
              </Typography>
            </div>
            <CardContent className={classes.formSection}>
              <Grid container spacing={2}>
                {bulkOrder ? (
                  <Grid item xs={12}>
                    <Box sx={{ display: "flex", alignItems: "flex-end", gap: 1 }}>
                      <Box sx={{ flex: 1 }}>
                        <SearchableSelect
                          label="Select Dealer"
                          items={[{ label: "Select a dealer", value: "" }, ...dealers]}
                          value={formData?.dealer || ""}
                          onOpen={() => {
                            void loadDealers()
                          }}
                          onChange={(e) => {
                            const selectedDealer = e.target.value
                            handleInputChange("dealer", selectedDealer)
                            if (selectedDealer) {
                              handleInputChange("sales", "")
                            }
                            void loadDealers()
                          }}
                          placeholder="Search dealer..."
                        />
                      </Box>
                      {formData?.dealer && (
                        <Button
                          variant="outlined"
                          color="secondary"
                          size="small"
                          onClick={() => {
                            handleInputChange("dealer", "")
                            setQuotaType(null)
                            setDealerWallet({})
                          }}
                          sx={{
                            minWidth: "auto",
                            px: 1,
                            height: "40px",
                            borderColor: "#f44336",
                            color: "#f44336",
                            "&:hover": {
                              borderColor: "#d32f2f",
                              backgroundColor: "#ffebee",
                            },
                          }}
                          title="Clear Dealer Selection"
                        >
                          <CloseIcon fontSize="small" />
                        </Button>
                      )}
                    </Box>
                  </Grid>
                ) : (
                  <Grid item xs={12}>
                    <FormControl component="fieldset" variant="standard" sx={{ width: "100%" }}>
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 600, color: "text.secondary", display: "block", mb: 0.5 }}
                      >
                        Assign order to
                      </Typography>
                      <RadioGroup
                        value={attributionMode}
                        onChange={(e) => {
                          const v = e.target.value
                          setAttributionMode(v)
                          setAttributionId("")
                          handleInputChange("dealer", null)
                          handleInputChange("sales", null)
                          setQuotaType(null)
                          setDealerWallet({})
                        }}
                      >
                        <FormControlLabel
                          value="dealer"
                          control={<Radio color="primary" size="small" />}
                          label={<Typography sx={{ fontSize: "0.9rem" }}>Dealer</Typography>}
                        />
                        <FormControlLabel
                          value="sales"
                          control={<Radio color="primary" size="small" />}
                          label={<Typography sx={{ fontSize: "0.9rem" }}>Sales person</Typography>}
                        />
                      </RadioGroup>
                      {(attributionMode === "dealer" || attributionMode === "sales") && (
                        <Box sx={{ mt: 1.5 }}>
                          <SearchableSelect
                            label={attributionMode === "dealer" ? "Dealer" : "Sales person"}
                            items={[
                              {
                                label: attributionMode === "dealer" ? "Select a dealer" : "Select a sales person",
                                value: "",
                              },
                              ...(attributionMode === "dealer" ? dealers : sales),
                            ]}
                            value={
                              attributionId ||
                              (attributionMode === "dealer" ? formData?.dealer || "" : formData?.sales || "")
                            }
                            onOpen={() => {
                              // Lists already load on dialog open; only refetch if still empty
                              if (attributionMode === "dealer") {
                                if (!dealers?.length) void loadDealers()
                              } else if (!sales?.length) {
                                void loadSales()
                              }
                            }}
                            onChange={(e) => {
                              const val = e.target.value
                              setAttributionId(val)
                              if (attributionMode === "dealer") {
                                handleInputChange("dealer", val || null)
                                handleInputChange("sales", null)
                              } else {
                                handleInputChange("sales", val || null)
                                handleInputChange("dealer", null)
                              }
                            }}
                            placeholder={
                              attributionMode === "dealer" ? "Search dealer…" : "Search sales…"
                            }
                          />
                        </Box>
                      )}
                    </FormControl>
                  </Grid>
                )}
              </Grid>

              {bulkOrder && (
                <Alert severity="info" sx={{ mt: 2 }}>
                  <Typography variant="body2">टीप: बल्क ऑर्डरसाठी फक्त डीलर निवड शक्य.</Typography>
                </Alert>
              )}
            </CardContent>
          </Card>
          )}

          {/* Plant Details */}
          <Card className={classes.formCard}>
            <div className={classes.cardHeader}>
              <Typography variant="subtitle1" className={classes.sectionTitle}>
                <PlantIcon fontSize="small" /> Plant & Slot Details
              </Typography>
            </div>
            <CardContent className={classes.formSection}>
              <Grid container spacing={2}>
                {isInstantOrder && !bulkOrder ? (
                  <>
                    <Grid item xs={12} md={6}>
                      {(() => {
                        const plantLabel = resolvePlantLabel(formData?.plant, plants)
                        const autoCavityCount = defaultCavityCountForPlantName(plantLabel)
                        const autoCavityId = cavityIdForPlant(formData?.plant, plants, cavities)
                        const cavityLocked = Boolean(autoCavityId)
                        const cavityValue = cavityLocked
                          ? autoCavityId
                          : formData?.cavity
                            ? String(formData.cavity)
                            : ""
                        return (
                          <>
                            <SearchableSelect
                              label={cavityLocked ? "Cavity" : "Select Cavity"}
                              items={
                                cavities.length === 0
                                  ? [
                                      {
                                        label: loading ? "Loading cavities..." : "No cavities available",
                                        value: "",
                                      },
                                    ]
                                  : cavities
                              }
                              value={cavityValue}
                              onChange={(e) => handleInputChange("cavity", e.target.value)}
                              placeholder="Search cavity..."
                              disabled={cavities.length === 0 || cavityLocked}
                            />
                            {cavityLocked && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                                {autoCavityCount} cavity is set for {plantLabel}. No need to choose.
                              </Typography>
                            )}
                          </>
                        )
                      })()}
                    </Grid>
                    <Grid item xs={12}>
                      <InstantPlantLineItems
                        cavities={cavities}
                        defaultCavity={formData?.cavity || ""}
                        onChange={setPlantLineItems}
                        qtyAutofill={waQtyAutofill}
                      />
                    </Grid>
                    {renderExcessSowingNotice()}
                  </>
                ) : (
                  <>
                <Grid item xs={12} md={6}>
                  <SearchableSelect
                    label="Select Plant"
                    items={plants || []}
                    value={formData?.plant || ""}
                    onOpen={() => {
                      void loadPlants()
                    }}
                    onChange={(e) => handleInputChange("plant", e.target.value)}
                    placeholder="Search plant..."
                  />
                </Grid>

                <Grid item xs={12} md={6}>
                  <SearchableSelect
                    label="Select Subtype"
                    items={visibleOrderSubtypes(subTypes)}
                    value={formData?.subtype || ""}
                    onOpen={() => {
                      if (formData?.plant) void loadSubTypes(formData.plant)
                    }}
                    onChange={(e) => handleInputChange("subtype", e.target.value)}
                    placeholder="Search subtype..."
                    disabled={!formData?.plant}
                  />
                </Grid>

                {/* Quota Type - after plant selection (DEALER or when dealer selected) */}
                {formData?.plant && (formData?.dealer || user?.jobTitle === "DEALER") && !bulkOrder && (
                  <Grid item xs={12}>
                    <Box sx={{ py: 1, borderTop: "1px solid #eee" }}>
                      <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 600, color: "#2c3e50" }}>
                        Quota Type
                      </Typography>
                      <RadioGroup value={quotaType || ""} onChange={(e) => setQuotaType(e.target.value)}
                        sx={{ flexDirection: fullScreen ? "column" : "row", gap: fullScreen ? 0.5 : 1 }}>
                        <FormControlLabel
                          value="dealer"
                          control={<Radio color="primary" size={fullScreen ? "medium" : "small"} />}
                          label={<Typography sx={{ fontSize: fullScreen ? "0.9rem" : "0.85rem" }}>From Dealer Quota</Typography>}
                        />
                        <FormControlLabel
                          value="company"
                          control={<Radio color="primary" size={fullScreen ? "medium" : "small"} />}
                          label={<Typography sx={{ fontSize: fullScreen ? "0.9rem" : "0.85rem" }}>From Company Quota</Typography>}
                        />
                      </RadioGroup>
                      {quotaType === "dealer" && (
                        <Box sx={{ mt: 1.5 }}>
                          {renderDealerQuotaSlotsAndSummary()}
                        </Box>
                      )}
                    </Box>
                  </Grid>
                )}

                {/* Ready Plants Product Selection - Show only when external products exist */}
                {formData?.plant && (plantProductMappings.length > 0 || mappingsLoading) && (
                  <Grid item xs={12}>
                    <Box sx={{ mb: 1 }}>
                      <Typography variant="subtitle2" sx={{ mb: 0.5, fontWeight: 600, color: "#2c3e50", fontSize: "0.8rem" }}>
                        Ready Plants Products (From Other Nursery)
                      </Typography>
                      {plants.find((p) => p.value === formData?.plant)?.sowingAllowed && (
                        <Typography variant="caption" sx={{ display: "block", mb: 0.5, color: "#2e7d32", fontWeight: 500 }}>
                          Unlimited booking available for this plant.
                        </Typography>
                      )}
                      {mappingsLoading ? (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, p: 2 }}>
                          <CircularProgress size={16} />
                          <Typography variant="caption" color="text.secondary">
                            Loading products...
                          </Typography>
                        </Box>
                      ) : plantProductMappings.length > 0 ? (
                        <>
                        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                        {/* Compact product cards */}
                        {plantProductMappings.map((mapping) => {
                          const availableQty = mapping.mappingAvailableQuantity !== undefined 
                            ? mapping.mappingAvailableQuantity 
                            : getAvailableQuantityForProduct(mapping)
                          const isSelected = formData?.productMappingId === mapping._id
                          
                          // Get subtype name using helper function
                          const plantIdForSubtype = mapping.plantId?._id || mapping.plantId || formData?.plant
                          const subtypeName = getSubtypeName(mapping.subtypeId, plantIdForSubtype)
                          
                          return (
                            <Box
                              key={mapping._id}
                              onClick={() => {
                                handleInputChange("productMappingId", mapping._id)
                                handleInputChange("productName", mapping.displayTitle || mapping.productName)
                                // Auto-select subtype if not selected
                                if (mapping.subtypeId && !formData?.subtype) {
                                  handleInputChange("subtype", mapping.subtypeId)
                                }
                                // Filter slots based on this mapping's date range
                                if (formData?.subtype) {
                                  const filtered = allSlots.filter(slot => {
                                    if (!slot.startDay || !slot.endDay) return false
                                    const slotStart = moment(slot.startDay, "DD-MM-YYYY")
                                    const slotEnd = moment(slot.endDay, "DD-MM-YYYY")
                                    const productStart = moment(mapping.dateRange.startDate, "DD-MM-YYYY")
                                    const productEnd = moment(mapping.dateRange.endDate, "DD-MM-YYYY")
                                    // Check if slot overlaps with product date range
                                    return (slotStart.isSameOrAfter(productStart, "day") && slotStart.isSameOrBefore(productEnd, "day")) ||
                                           (slotEnd.isSameOrAfter(productStart, "day") && slotEnd.isSameOrBefore(productEnd, "day")) ||
                                           (slotStart.isBefore(productStart, "day") && slotEnd.isAfter(productEnd, "day"))
                                  })
                                  setFilteredSlotsByProduct(filtered)
                                  setSlots(filtered)
                                }
                                handleInputChange("orderDate", null)
                              }}
                              sx={{
                                p: 1,
                                borderRadius: 1,
                                border: isSelected 
                                  ? "2px solid #2196f3" 
                                  : availableQty > 0 
                                  ? "1.5px solid #4caf50" 
                                  : "1px solid #e0e0e0",
                                backgroundColor: isSelected 
                                  ? "#e3f2fd" 
                                  : availableQty > 0 
                                  ? "#f1f8e9" 
                                  : "#ffffff",
                                cursor: "pointer",
                                transition: "all 0.2s",
                                position: "relative",
                                "&:hover": {
                                  backgroundColor: isSelected 
                                    ? "#bbdefb" 
                                    : availableQty > 0 
                                    ? "#e8f5e9" 
                                    : "#f5f5f5",
                                  transform: "translateY(-1px)",
                                  boxShadow: 2
                                },
                                minWidth: 130,
                                maxWidth: 165,
                                flex: "0 1 auto"
                              }}
                            >
                              {/* Product Name */}
                              <Typography 
                                variant="body2" 
                                fontWeight={600} 
                                color="#2c3e50"
                                sx={{ 
                                  mb: 0.25,
                                  fontSize: "0.8rem",
                                  lineHeight: 1.2,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  display: "-webkit-box",
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: "vertical"
                                }}
                              >
                                {mapping.displayTitle || mapping.productName}
                              </Typography>
                              
                              {/* Subtype */}
                              {subtypeName && (
                                <Typography variant="caption" display="block" color="text.secondary" sx={{ mb: 0.25, fontSize: "0.65rem" }}>
                                  {subtypeName}
                                </Typography>
                              )}
                              
                              {/* Date Range */}
                              <Typography variant="caption" display="block" color="text.secondary" sx={{ mb: 0.5, fontSize: "0.65rem" }}>
                                {mapping.dateRange.startDate} to {mapping.dateRange.endDate}
                              </Typography>
                              
                              {/* Available Quantity */}
                              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pt: 0.5, borderTop: "1px solid #e0e0e0" }}>
                                <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.65rem", fontWeight: 500 }}>Available:</Typography>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                  {availableQty > 0 && (
                                    <Box sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: '#4caf50', animation: availableQty > 0 ? 'pulse 2s infinite' : 'none', '@keyframes pulse': { '0%, 100%': { opacity: 1 }, '50%': { opacity: 0.5 } } }} />
                                  )}
                                  <Typography variant="body2" sx={{ fontWeight: 700, color: availableQty > 0 ? "#2e7d32" : "#757575", fontSize: "0.8rem" }}>
                                    {availableQty}
                                  </Typography>
                                </Box>
                              </Box>
                              
                              {isSelected && (
                                <Box sx={{ position: "absolute", top: 2, right: 2 }}>
                                  <CheckIcon color="primary" sx={{ fontSize: "14px", backgroundColor: "white", borderRadius: "50%", p: 0.2 }} />
                                </Box>
                              )}
                            </Box>
                          )
                        })}
                      </Box>

                      {/* Show selected product info */}
                      {formData?.productMappingId && (() => {
                        const mapping = plantProductMappings.find(m => m._id === formData.productMappingId)
                        if (mapping) {
                          const plantIdForSubtype = mapping.plantId?._id || mapping.plantId || formData?.plant
                          const subtypeName = getSubtypeName(mapping.subtypeId, plantIdForSubtype)
                          return (
                            <Box sx={{ mt: 1, p: 1, bgcolor: "#e3f2fd", borderRadius: 1, border: "2px solid #2196f3" }}>
                              <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
                                <CheckIcon color="primary" sx={{ fontSize: "14px" }} />
                                <Typography variant="body2" fontWeight={600} color="#1976d2" sx={{ fontSize: "0.8rem" }}>
                                  Selected: {mapping.displayTitle || mapping.productName}
                                </Typography>
                                {subtypeName && (
                                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.65rem" }}>
                                    • {subtypeName}
                                  </Typography>
                                )}
                                <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.65rem" }}>
                                  • {mapping.dateRange.startDate}–{mapping.dateRange.endDate} • Avail: {mapping.mappingAvailableQuantity !== undefined ? mapping.mappingAvailableQuantity : getAvailableQuantityForProduct(mapping)}
                                </Typography>
                              </Box>
                            </Box>
                          )
                        }
                        return null
                      })()}
                        </>
                      ) : null}
                    </Box>
                  </Grid>
                )}

                <Grid item xs={12} md={6}>
                  {(() => {
                    const plantLabel = resolvePlantLabel(formData?.plant, plants)
                    const autoCavityCount = defaultCavityCountForPlantName(plantLabel)
                    const autoCavityId = cavityIdForPlant(formData?.plant, plants, cavities)
                    const cavityLocked = Boolean(autoCavityId)
                    const cavityValue = cavityLocked
                      ? autoCavityId
                      : formData?.cavity
                        ? String(formData.cavity)
                        : ""
                    return (
                      <>
                        <SearchableSelect
                          label={cavityLocked ? "Cavity" : "Select Cavity"}
                          items={
                            cavities.length === 0
                              ? [{ label: loading ? "Loading cavities..." : "No cavities available", value: "" }]
                              : cavities
                          }
                          value={cavityValue}
                          onChange={(e) => handleInputChange("cavity", e.target.value)}
                          placeholder="Search cavity..."
                          disabled={cavities.length === 0 || cavityLocked}
                        />
                        {cavityLocked && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                            {autoCavityCount} cavity is set for {plantLabel}. No need to choose.
                          </Typography>
                        )}
                      </>
                    )
                  })()}
                </Grid>

                {/* Order Booking Date - for dealer orders only (Farmer Details hidden) */}
                {bulkOrder && (
                  <Grid item xs={12} md={6}>
                    <LocalizationProvider dateAdapter={AdapterDateFns}>
                      <DatePicker
                        label="Order Booking Date *"
                        format={DATE_PICKER_FORMAT}
                        value={formData?.date}
                        onChange={(date) => handleInputChange("date", date)}
                        renderInput={(params) => (
                          <TextField {...params} fullWidth helperText="Date when the order was placed" />
                        )}
                        maxDate={new Date()}
                      />
                    </LocalizationProvider>
                  </Grid>
                )}

                {/* Slot selection - ONLY for dealer order (bulk); dealer quota uses Delivery Date with mapped days */}
                {formData?.plant && formData?.subtype && bulkOrder && (
                  <Grid item xs={12}>
                    <Box sx={{
                      mb: 2,
                      p: 2,
                      borderRadius: 2,
                      bgcolor: "#f8fafc",
                      border: "1px solid #e2e8f0"
                    }}>
                      <Typography variant="subtitle1" sx={{ mb: 1.5, fontWeight: 700, color: "#1e293b", fontSize: "0.95rem" }}>
                        Select Slot
                      </Typography>
                      {slotsLoading ? (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 2 }}>
                          <CircularProgress size={20} sx={{ color: "#3b82f6" }} />
                          <Typography variant="body2" color="text.secondary">Loading slots...</Typography>
                        </Box>
                      ) : slots.length > 0 ? (
                        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          {bulkOrder ? (
                            <>
                              <FormControl fullWidth size="small" sx={{ mb: 2 }}>
                                <SearchableSelect
                                  label="Select Month"
                                  items={(() => {
                                    const byMonth = {}
                                    slots.forEach((slot) => {
                                      if (slot.startDay && moment(slot.startDay, "DD-MM-YYYY", true).isValid()) {
                                        const monthKey = moment(slot.startDay, "DD-MM-YYYY").format("YYYY-MM")
                                        const monthLabel = moment(slot.startDay, "DD-MM-YYYY").format("MMMM YYYY")
                                        if (!byMonth[monthKey]) byMonth[monthKey] = { label: monthLabel, slots: [] }
                                        byMonth[monthKey].slots.push(slot)
                                      }
                                    })
                                    return Object.entries(byMonth)
                                      .sort(([a], [b]) => a.localeCompare(b))
                                      .map(([key, { label }]) => ({ value: key, label }))
                                  })()}
                                  value={selectedSlotMonth}
                                  onChange={(e) => setSelectedSlotMonth(e.target.value)}
                                  placeholder="Search month..."
                                />
                              </FormControl>
                              {!selectedSlotMonth && (
                                <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                                  Select a month above to see available slots
                                </Typography>
                              )}
                              {selectedSlotMonth && (
                                <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                                  {slots
                                    .filter((slot) => slot.startDay && moment(slot.startDay, "DD-MM-YYYY", true).isValid() &&
                                      moment(slot.startDay, "DD-MM-YYYY").format("YYYY-MM") === selectedSlotMonth)
                                    .map((slot) => {
                                      const isSelected = formData?.orderDate && slot.startDay &&
                                        moment(formData.orderDate).format("DD-MM-YYYY") === slot.startDay
                                      return (
                                        <Box
                                          key={slot.value}
                                          onClick={() => {
                                            if (slot.startDay && moment(slot.startDay, "DD-MM-YYYY", true).isValid()) {
                                              handleInputChange("orderDate", moment(slot.startDay, "DD-MM-YYYY").toDate())
                                              handleInputChange("transferredSlotId", null)
                                              const availableQty = getAvailableQuantityForDate(moment(slot.startDay, "DD-MM-YYYY").toDate(), formData?.productMappingId, formData?.productName)
                                              setAvailable(availableQty)
                                            }
                                          }}
                                          sx={{
                                            cursor: "pointer",
                                            p: 1.25,
                                            borderRadius: 1.5,
                                            border: isSelected ? "2px solid #3b82f6" : "1px solid #e2e8f0",
                                            backgroundColor: isSelected ? "#eff6ff" : "#fff",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            transition: "all 0.2s",
                                            "&:active": { transform: "scale(0.98)" }
                                          }}
                                        >
                                          <Typography sx={{ fontSize: "0.9rem", fontWeight: 600, color: "#334155" }}>
                                            {formatSlotPeriod(slot.startDay, slot.endDay) || slot.label}
                                          </Typography>
                                          {(user?.jobTitle !== "DEALER" && user?.jobTitle !== "SALES") && (
                                            <Typography sx={{ fontSize: "0.8rem", color: "#64748b", fontWeight: 500 }}>
                                              {slot.availableQuantity ?? 0} available
                                            </Typography>
                                          )}
                                        </Box>
                                      )
                                    })}
                                </Box>
                              )}
                            </>
                          ) : (
                            (() => {
                              const byMonth = {}
                              slots.forEach((slot) => {
                                if (slot.startDay && moment(slot.startDay, "DD-MM-YYYY", true).isValid()) {
                                  const monthKey = moment(slot.startDay, "DD-MM-YYYY").format("YYYY-MM")
                                  const monthLabel = moment(slot.startDay, "DD-MM-YYYY").format("MMMM YYYY")
                                  if (!byMonth[monthKey]) byMonth[monthKey] = { label: monthLabel, slots: [] }
                                  byMonth[monthKey].slots.push(slot)
                                }
                              })
                              return Object.entries(byMonth)
                                .sort(([a], [b]) => a.localeCompare(b))
                                .map(([key, { label, slots: monthSlots }]) => (
                                  <Box key={key}>
                                    <Typography variant="caption" sx={{
                                      display: "block",
                                      mb: 1,
                                      fontWeight: 700,
                                      color: "#64748b",
                                      fontSize: "0.75rem",
                                      textTransform: "uppercase",
                                      letterSpacing: 0.5
                                    }}>
                                      {label}
                                    </Typography>
                                    <Box sx={{
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 0.75
                                    }}>
                                      {monthSlots.map((slot) => {
                                        const isSelected = formData?.orderDate && slot.startDay &&
                                          moment(formData.orderDate).format("DD-MM-YYYY") === slot.startDay
                                        return (
                                          <Box
                                            key={slot.value}
                                            onClick={() => {
                                              if (slot.startDay && moment(slot.startDay, "DD-MM-YYYY", true).isValid()) {
                                                handleInputChange("orderDate", moment(slot.startDay, "DD-MM-YYYY").toDate())
                                                handleInputChange("transferredSlotId", null)
                                                const availableQty = getAvailableQuantityForDate(moment(slot.startDay, "DD-MM-YYYY").toDate(), formData?.productMappingId, formData?.productName)
                                                setAvailable(availableQty)
                                              }
                                            }}
                                            sx={{
                                              cursor: "pointer",
                                              p: 1.25,
                                              borderRadius: 1.5,
                                              border: isSelected ? "2px solid #3b82f6" : "1px solid #e2e8f0",
                                              backgroundColor: isSelected ? "#eff6ff" : "#fff",
                                              display: "flex",
                                              alignItems: "center",
                                              justifyContent: "space-between",
                                              transition: "all 0.2s",
                                              "&:active": { transform: "scale(0.98)" }
                                            }}
                                          >
                                            <Typography sx={{ fontSize: "0.9rem", fontWeight: 600, color: "#334155" }}>
                                              {formatSlotPeriod(slot.startDay, slot.endDay) || slot.label}
                                            </Typography>
                                            {(user?.jobTitle !== "DEALER" && user?.jobTitle !== "SALES") && (
                                              <Typography sx={{ fontSize: "0.8rem", color: "#64748b", fontWeight: 500 }}>
                                                {slot.availableQuantity ?? 0} available
                                              </Typography>
                                            )}
                                          </Box>
                                        )
                                      })}
                                    </Box>
                                  </Box>
                                ))
                            })()
                          )}
                        </Box>
                      ) : (
                        <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                          No slots available. Select plant and subtype first.
                        </Typography>
                      )}
                    </Box>
                  </Grid>
                )}

                {/* Delivery Date - only for normal orders (dealer orders use slot selection directly) */}
                {!bulkOrder && (
                <Grid item xs={12} md={6}>
                  <LocalizationProvider dateAdapter={AdapterDateFns}>
                    <DatePicker
                      label="Delivery Date *"
                      format={DATE_PICKER_FORMAT}
                      value={formData?.orderDate}
                      onChange={(date) => {
                        handleInputChange("orderDate", date)
                        // Clear transferred slot when order date changes
                        handleInputChange("transferredSlotId", null)
                        // Update available quantity based on selected product
                        const availableQty = getAvailableQuantityForDate(date, formData?.productMappingId, formData?.productName)
                        setAvailable(availableQty)
                      }}
                      disabled={!formData?.subtype || (quotaType === "dealer" && !selectedDealerQuotaSlotId)}
                      shouldDisableDate={isDateDisabled}
                      renderInput={(params) => (
                        <TextField 
                          {...params} 
                          fullWidth 
                          helperText={
                            !formData?.subtype
                              ? "Select plant and subtype first"
                              : quotaType === "dealer" && !selectedDealerQuotaSlotId
                                ? "Tap a period chip under Advance Booking Quota, then pick delivery day"
                                : quotaType === "dealer"
                                  ? "Only dates in the selected quota slot are enabled"
                                  : "Select delivery date (only dates within available slots are enabled)"
                          }
                        />
                      )}
                      minDate={undefined}
                    />
                  </LocalizationProvider>
                </Grid>
                )}

                {/* Nearby Slots Suggestion - company quota only (dealer quota is tied to one wallet slot) */}
                {formData?.orderDate && quotaType !== "dealer" && (() => {
                  const selectedDate = formData.orderDate
                  const slotId = getSlotIdForDate(selectedDate)
                  const currentAvailability = getAvailableQuantityForDate(selectedDate, formData?.productMappingId, formData?.productName)
                  
                  // Check if current slot has insufficient availability
                  const requestedQty = parseInt(formData?.noOfPlants) || 0
                  const hasInsufficientAvailability = currentAvailability !== null && currentAvailability < requestedQty
                  
                  // Find nearby available slots
                  const nearbySlots = findNearbyAvailableSlots(selectedDate, formData?.productMappingId, formData?.productName)
                  
                  // Only show if there are slots with actual availability (> 0)
                  const hasAvailableSlots = nearbySlots.length > 0 && nearbySlots.some(slot => slot.calculatedAvailability > 0)
                  
                  // Show loading state or available slots
                  if (slotsLoading) {
                    return (
                      <Grid item xs={12}>
                        <Box
                          sx={{
                            p: 1.5,
                            borderRadius: 1.5,
                            border: "1px solid #ff9800",
                            backgroundColor: "#fff3e0",
                            mt: 1
                          }}>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 1 }}>
                            <CircularProgress size={14} sx={{ color: "#ff9800" }} />
                            <Typography variant="caption" fontWeight={600} color="#e65100">
                              Loading available slots...
                            </Typography>
                          </Box>
                        </Box>
                      </Grid>
                    )
                  }
                  
                  return null
                })()}

                {renderExcessSowingNotice()}

                {/* Product Name Selection - Show when slot is selected and has productStock */}
                {formData?.orderDate && (() => {
                  const slotId = getSlotIdForDate(formData.orderDate)
                  const selectedSlot = slots.find(s => s.value === slotId)
                  const hasProductStock = selectedSlot?.productStock && selectedSlot.productStock.length > 0
                  
                  if (hasProductStock) {
                    return (
                      <Grid item xs={12} md={6}>
                        <SearchableSelect
                          label="Select Product (From Other Nursery)"
                          items={[
                            { label: "None - Use Our Stock", value: "" },
                            ...(selectedSlot.productStock || []).map((product) => {
                              const receivedAvailable = (product.available || 0) - (product.booked || 0)
                              const pendingAvailable = product.poQuantity || 0
                              const totalAvailable = receivedAvailable + pendingAvailable
                              const statusText = product.received
                                ? `${receivedAvailable} available (received)`
                                : `${pendingAvailable} pending (GRN not approved)`
                              return {
                                value: product.productName,
                                label: `${product.productName} - ${totalAvailable} available (${statusText})`
                              }
                            })
                          ]}
                          value={formData?.productName || ""}
                          onChange={(e) => handleInputChange("productName", e.target.value)}
                          placeholder="Search product..."
                        />
                        {formData?.productName && (() => {
                            const product = selectedSlot.productStock.find(p => p.productName === formData.productName)
                            if (product) {
                              const receivedAvailable = (product.available || 0) - (product.booked || 0)
                              const pendingAvailable = product.poQuantity || 0
                              const totalAvailable = receivedAvailable + pendingAvailable
                              
                              return (
                                <Box sx={{ mt: 1, p: 1, bgcolor: "#e3f2fd", borderRadius: 1 }}>
                                  <Typography variant="caption" display="block">
                                    <strong>{product.productName}:</strong>
                                  </Typography>
                                  <Typography variant="caption" display="block">
                                    Available: {totalAvailable} ({receivedAvailable} received, {pendingAvailable} pending)
                                  </Typography>
                                  <Typography variant="caption" display="block">
                                    Booked: {product.booked || 0}
                                  </Typography>
                                </Box>
                              )
                            }
                            return null
                          })()}
                      </Grid>
                    )
                  }
                  return null
                })()}

                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    label="Number of Plants"
                    type="number"
                    value={formData?.noOfPlants}
                    onChange={(e) => {
                      const value = e.target.value.replace(/[^0-9]/g, '')
                      handleInputChange("noOfPlants", value)
                    }}
                    inputProps={{ min: 1, step: 1 }}
                    error={
                      !bulkOrder &&
                      quotaType === "dealer" &&
                      formData?.plant &&
                      formData?.subtype &&
                      formData?.orderDate &&
                      formData?.noOfPlants &&
                      parseInt(formData?.noOfPlants) > (getRemainingQuantity() || 0)
                    }
                    helperText={
                      !bulkOrder &&
                      quotaType === "dealer" &&
                      formData?.plant &&
                      formData?.subtype &&
                      formData?.orderDate &&
                      formData?.noOfPlants
                        ? parseInt(formData?.noOfPlants) > (getRemainingQuantity() || 0)
                          ? `⚠️ Exceeds available dealer quota (${getRemainingQuantity() || 0})`
                          : `✓ Available dealer quota: ${getRemainingQuantity() || 0}`
                        : formData?.noOfPlants && formData?.rate
                        ? `Estimated Total: ₹${(parseInt(formData.noOfPlants) || 0) * (parseFloat(formData.rate) || 0)}`
                        : ""
                    }
                    placeholder="Enter quantity"
                  />
                </Grid>

                <Grid item xs={12} md={6}>
                  <Box sx={{ position: "relative" }}>
                    <TextField
                      fullWidth
                      label="Rate per Plant"
                      type="text"
                      value={formData?.rate ?? ""}
                      onChange={(e) => handleInputChange("rate", sanitizeRateInput(e.target.value))}
                      placeholder="0.00"
                      inputProps={{ inputMode: "decimal", autoComplete: "off" }}
                      helperText={
                        isAdminRateEditor
                          ? formData?.subtype
                            ? "Rate auto-filled from selected subtype. You can edit it."
                            : "Select a subtype to auto-fill rate. You can edit it."
                          : formData?.farmerGivesSeed &&
                            parseFloat(resolveSubtypeForRate(formData?.subtype)?.raisingRate) > 0
                          ? `Raising rate ₹${resolveSubtypeForRate(formData?.subtype).raisingRate} applied (farmer gives seed)`
                          : formData?.subtype
                          ? "Rate auto-filled from selected subtype. You can edit it."
                          : "Select a subtype to auto-fill rate"
                      }
                    />
                    {isAdminRateEditor && (
                      <Chip
                        label="Admin Edit"
                        size="small"
                        color="primary"
                        variant="outlined"
                        sx={{
                          position: "absolute",
                          top: -8,
                          right: 8,
                          fontSize: "0.7rem",
                          height: 20
                        }}
                      />
                    )}
                  </Box>
                </Grid>

                {/* Slot Capacity Warning - Only show if NOT a sowing-allowed plant */}
                {available !== null &&
                  formData?.noOfPlants &&
                  parseInt(formData?.noOfPlants) > available &&
                  !plants.find((p) => p.value === formData?.plant)?.sowingAllowed && (
                    <Grid item xs={12}>
                      <Box
                        sx={{
                          p: 2,
                          borderRadius: 2,
                          border: "2px solid #fecaca",
                          backgroundColor: "#fef2f2",
                          display: "flex",
                          alignItems: "center",
                          gap: 2
                        }}>
                        <Box
                          sx={{
                            width: 24,
                            height: 24,
                            borderRadius: "50%",
                            backgroundColor: "#dc2626",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "white",
                            fontSize: "14px",
                            fontWeight: "bold"
                          }}>
                          ⚠️
                        </Box>
                        <Box sx={{ flex: 1 }}>
                          <Typography
                            variant="body2"
                            fontWeight={600}
                            color="#dc2626"
                            sx={{ mb: 0.5 }}>
                            Slot Capacity Exceeded!
                          </Typography>
                          <Typography variant="body2" color="#7f1d1d">
                            You&apos;re trying to book {formData?.noOfPlants} plants, but only{" "}
                            {available} are available in this slot.
                          </Typography>
                          <Typography variant="body2" color="#7f1d1d" sx={{ mt: 0.5 }}>
                            Please select a different slot or reduce the order quantity.
                          </Typography>
                        </Box>
                      </Box>
                    </Grid>
                  )}
                
                {/* Ready Plants Product Quantity Validation - Show if product is selected */}
                {formData?.productMappingId && formData?.noOfPlants && (() => {
                  const mapping = plantProductMappings.find(m => m._id === formData.productMappingId)
                  if (mapping) {
                    const availableQty = mapping.mappingAvailableQuantity !== undefined 
                      ? mapping.mappingAvailableQuantity 
                      : getAvailableQuantityForProduct(mapping)
                    const requestedQty = parseInt(formData?.noOfPlants) || 0
                    
                    if (requestedQty > availableQty) {
                      return (
                        <Grid item xs={12}>
                          <Box
                            sx={{
                              p: 2,
                              borderRadius: 2,
                              border: "2px solid #fecaca",
                              backgroundColor: "#fef2f2",
                              display: "flex",
                              alignItems: "center",
                              gap: 2
                            }}>
                            <Box
                              sx={{
                                width: 24,
                                height: 24,
                                borderRadius: "50%",
                                backgroundColor: "#dc2626",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: "white",
                                fontSize: "14px",
                                fontWeight: "bold"
                              }}>
                              ⚠️
                            </Box>
                            <Box sx={{ flex: 1 }}>
                              <Typography
                                variant="body2"
                                fontWeight={600}
                                color="#dc2626"
                                sx={{ mb: 0.5 }}>
                                Product Stock Exceeded!
                              </Typography>
                              <Typography variant="body2" color="#7f1d1d">
                                You&apos;re trying to book {requestedQty} plants, but only {availableQty} are available for {mapping.displayTitle || mapping.productName}.
                              </Typography>
                              <Typography variant="body2" color="#7f1d1d" sx={{ mt: 0.5 }}>
                                Please reduce the order quantity or select a different product.
                              </Typography>
                            </Box>
                          </Box>
                        </Grid>
                      )
                    }
                  }
                  return null
                })()}

                {/* Farmer seed checkbox (unlimited / sowing-allowed plants) */}
                {plants.find((p) => p.value === formData?.plant)?.sowingAllowed && 
                 formData?.noOfPlants && 
                 !formData?.productMappingId && (
                  <Grid item xs={12}>
                    <FormControlLabel
                      sx={{
                        alignItems: "flex-start",
                        m: 0,
                        p: 1.25,
                        borderRadius: 1.5,
                        bgcolor: formData.farmerGivesSeed ? "#fff8e1" : "#f1f8f2",
                        border: "1px solid",
                        borderColor: formData.farmerGivesSeed ? "#ffb300" : "#a5d6a7",
                        width: "100%",
                      }}
                      control={
                        <Checkbox
                          checked={Boolean(formData.farmerGivesSeed)}
                          onChange={(e) => handleFarmerGivesSeedChange(e.target.checked)}
                          sx={{ pt: 0, color: "#2e7d32", "&.Mui-checked": { color: "#ef6c00" } }}
                        />
                      }
                      label={
                        <Box>
                          <Typography fontWeight={800} color="#1b5e20" fontSize="0.95rem">
                            बियाणे शेतकरी देणार आहे का?
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Will the farmer give seeds?
                            {(() => {
                              const st = resolveSubtypeForRate(formData?.subtype)
                              const rr = parseFloat(st?.raisingRate) || 0
                              return rr > 0
                                ? ` · Raising rate ₹${rr} auto-selected`
                                : ""
                            })()}
                          </Typography>
                        </Box>
                      }
                    />
                    {formData.farmerGivesSeed && (
                      <TextField
                        fullWidth
                        required
                        type="number"
                        size="small"
                        label="किती packets देणार? / Packets farmer will give"
                        value={formData.raisingSeedPackets || ""}
                        onChange={(e) => handleInputChange("raisingSeedPackets", e.target.value)}
                        inputProps={{ min: 0.01, step: 0.01 }}
                        sx={{ mt: 1.5 }}
                        helperText="Raising seed packets to collect from the farmer"
                      />
                    )}
                  </Grid>
                )}

                {/* Dealer Quota Validation Display - only for normal farmer orders, not dealer orders */}
                {!bulkOrder &&
                  quotaType === "dealer" &&
                  formData?.plant &&
                  formData?.subtype &&
                  formData?.orderDate && (
                    <Grid item xs={12}>
                      <Box
                        sx={{
                          p: 0.5,
                          borderRadius: 1,
                          border: "1px solid",
                          backgroundColor: "#f8f9fa",
                          borderColor:
                            parseInt(formData?.noOfPlants || 0) > (getRemainingQuantity() || 0)
                              ? "#f44336"
                              : "#4caf50",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center"
                        }}>
                        <Box>
                          <Typography variant="body2" fontWeight={600} color="#2c3e50">
                            Dealer Quota Status
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formData?.plant && formData?.subtype
                              ? `${plants.find((p) => p.value === formData?.plant)?.label} - ${
                                  subTypes.find((s) => s.value === formData?.subtype)?.label
                                }`
                              : "Select plant and subtype"}
                          </Typography>
                        </Box>
                        <Box sx={{ textAlign: "right" }}>
                          <Typography variant="body2" fontWeight={600} color="#2c3e50">
                            Available: {getRemainingQuantity() || 0}
                          </Typography>
                          {formData?.noOfPlants && (
                            <Typography
                              variant="caption"
                              color={
                                parseInt(formData?.noOfPlants) > (getRemainingQuantity() || 0)
                                  ? "#f44336"
                                  : "#4caf50"
                              }
                              fontWeight={500}>
                              {parseInt(formData?.noOfPlants) > (getRemainingQuantity() || 0)
                                ? `Exceeds by ${
                                    parseInt(formData?.noOfPlants) - (getRemainingQuantity() || 0)
                                  }`
                                : `${
                                    (getRemainingQuantity() || 0) - parseInt(formData?.noOfPlants)
                                  } remaining`}
                            </Typography>
                          )}
                        </Box>
                      </Box>
                    </Grid>
                  )}
                  </>
                )}
              </Grid>
            </CardContent>
          </Card>

          {/* Screenshots Section - hidden for now */}

          {/* Payment Management */}
          <Card className={classes.formCard}>
            <div className={classes.cardHeader}>
              <Typography variant="subtitle1" className={classes.sectionTitle}>
                <CheckIcon fontSize="small" /> Payment Management
              </Typography>
            </div>
            <CardContent className={classes.formSection}>
              {/* Payment Summary - one line: Total | Paid | Balance (and Wallet when dealer) */}
              <Box sx={{ mb: 2, p: 1.5, bgcolor: "#f8f9fa", borderRadius: 1, border: "1px solid #e9ecef" }}>
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2, rowGap: 0.5 }}>
                  <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.5 }}>
                    <Typography variant="body2" color="text.secondary">Total:</Typography>
                    <Typography variant="body1" fontWeight={600} color="#2c3e50">₹{getTotalOrderAmount().toLocaleString()}</Typography>
                  </Box>
                  <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.5 }}>
                    <Typography variant="body2" color="text.secondary">Paid:</Typography>
                    <Typography variant="body1" fontWeight={600} color="#4caf50">₹{getTotalPaidAmount().toLocaleString()}</Typography>
                  </Box>
                  <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.5 }}>
                    <Typography variant="body2" color="text.secondary">Balance:</Typography>
                    <Typography variant="body1" fontWeight={600} color={getBalanceAmount() >= 0 ? "#2c3e50" : "#f44336"}>₹{getBalanceAmount().toLocaleString()}</Typography>
                  </Box>
                  {formData?.dealer && user?.jobTitle === "DEALER" && dealerWallet && (
                    <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.5 }}>
                      <Typography variant="body2" color="text.secondary">Wallet:</Typography>
                      <Typography variant="body1" fontWeight={600} color="#ff9800">₹{dealerWallet.availableAmount?.toLocaleString() || 0}</Typography>
                    </Box>
                  )}
                </Box>
              </Box>

              {/* Payment Entry - in accordion, expand when user wants to add payment */}
              <Accordion
                expanded={paymentAccordionExpanded}
                onChange={() => setPaymentAccordionExpanded(!paymentAccordionExpanded)}
                sx={{
                  mb: 2,
                  border: "1px solid #e0e0e0",
                  borderRadius: 1,
                  bgcolor: "#fafafa",
                  "&:before": { display: "none" },
                  boxShadow: "none"
                }}>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="subtitle2" fontWeight={600} color="#2c3e50">
                    {paymentAccordionExpanded ? "Hide payment form" : "Add Payment"}
                  </Typography>
                  {newPayment.paidAmount && (
                    <Chip
                      label={`₹${parseFloat(newPayment.paidAmount).toLocaleString()} added`}
                      size="small"
                      color="success"
                      sx={{ ml: 1 }}
                    />
                  )}
                </AccordionSummary>
                <AccordionDetails sx={{ pt: 0 }}>
                {/* Wallet Payment Option - Only when dealer is selected and logged-in user is DEALER (not SALES) */}
                {formData?.dealer && user?.jobTitle === "DEALER" && (
                  <Box
                    sx={{
                      mb: 2,
                      p: 2,
                      bgcolor: "#fff3e0",
                      borderRadius: 1,
                      border: "1px solid #ff9800"
                    }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={newPayment.isWalletPayment}
                          onChange={(e) =>
                            handlePaymentInputChange("isWalletPayment", e.target.checked)
                          }
                          color="primary"
                        />
                      }
                      label={
                        <Box>
                          <Typography variant="body2" fontWeight={600}>
                            Pay from Wallet
                          </Typography>
                          {dealerWallet && (
                            <Typography variant="caption" color="text.secondary">
                              Available Balance: ₹
                              {dealerWallet.availableAmount?.toLocaleString() || 0}
                            </Typography>
                          )}
                        </Box>
                      }
                    />
                    {newPayment.isWalletPayment && dealerWallet && (
                      <Typography
                        variant="caption"
                        color="success.main"
                        sx={{ display: "block", mt: 1 }}>
                        ✓ Payment will be deducted from your wallet balance
                      </Typography>
                    )}
                  </Box>
                )}

                <Grid container spacing={2}>
                  <Grid item xs={12}>
                    <Box sx={{ pb: 2, mb: 1, borderBottom: "1px solid #e0e0e0" }}>
                      <Typography
                        variant="subtitle2"
                        sx={{ mb: 0.75, fontWeight: 600, color: "#2c3e50" }}
                      >
                        Payment Receipt Photo
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
                        {newPayment.modeOfPayment &&
                        !["Cash", "NEFT/RTGS", "Cheque", "Wallet"].includes(newPayment.modeOfPayment) &&
                        !newPayment.isWalletPayment
                          ? `Required for ${newPayment.modeOfPayment}. `
                          : "Optional for Cash, Cheque & NEFT/RTGS. "}
                        Upload first — we scan the receipt to fill payee, amount, date, and UTR when possible.
                      </Typography>
                      <Box sx={{ width: "fit-content", maxWidth: "100%", mb: 2 }}>
                        {(loading || upiOcrLoading) && (
                          <LinearProgress sx={{ width: { xs: 220, sm: 280 }, maxWidth: "100%", height: 3, borderRadius: 1, mb: 1 }} />
                        )}
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                        <Button
                          variant="outlined"
                          component="label"
                          size="small"
                          disabled={loading || upiOcrLoading}
                          sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}
                        >
                          {(loading || upiOcrLoading) ? <CircularProgress size={16} color="inherit" /> : <UploadIcon />}
                          {upiOcrLoading ? "Reading receipt…" : loading ? "Uploading…" : "Upload receipt"}
                          <input
                            type="file"
                            hidden
                            accept="image/*"
                            multiple
                            onChange={handlePaymentImageUpload}
                          />
                        </Button>
                        {(loading || upiOcrLoading) && (
                          <Typography variant="caption" color="text.secondary">Wait for scan to finish</Typography>
                        )}
                        </Box>
                      </Box>
                      <Box sx={{ mb: 1 }}>
                        {newPayment.modeOfPayment &&
                          newPayment.modeOfPayment !== "Cash" &&
                          newPayment.modeOfPayment !== "NEFT/RTGS" &&
                          newPayment.modeOfPayment !== "Cheque" &&
                          !newPayment.isWalletPayment && (
                          <Typography variant="caption" color="error" sx={{ ml: 2, display: "inline-block" }}>
                            {newPayment.modeOfPayment === "UPI"
                              ? "Receipt photo is mandatory for UPI."
                              : `Payment image is mandatory for ${newPayment.modeOfPayment} payments`}
                          </Typography>
                        )}
                      </Box>
                      {newPayment.receiptPhoto && newPayment.receiptPhoto.length > 0 && (
                        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mt: 2 }}>
                          {newPayment.receiptPhoto.map((photo, index) => (
                            <Box
                              key={index}
                              sx={{
                                position: 'relative',
                                display: 'inline-block',
                                border: '2px solid #e0e0e0',
                                borderRadius: 2,
                                overflow: 'hidden'
                              }}
                            >
                              <img
                                src={photo}
                                alt={`Receipt ${index + 1}`}
                                style={{
                                  width: 120,
                                  height: 120,
                                  objectFit: 'cover',
                                  display: 'block'
                                }}
                              />
                              <IconButton
                                onClick={() => removePaymentImage(index)}
                                sx={{
                                  position: 'absolute',
                                  top: 4,
                                  right: 4,
                                  backgroundColor: 'rgba(244, 67, 54, 0.8)',
                                  color: 'white',
                                  width: 24,
                                  height: 24,
                                  '&:hover': {
                                    backgroundColor: 'rgba(244, 67, 54, 1)'
                                  }
                                }}
                                size="small"
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Box>
                          ))}
                        </Box>
                      )}
                    </Box>
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Payee name (from receipt)"
                      value={newPayment.receiptPayeeName || ""}
                      onChange={(e) => handlePaymentInputChange("receiptPayeeName", e.target.value)}
                      placeholder="Filled when you upload a UPI receipt"
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      label="Amount (₹)"
                      type="number"
                      value={newPayment.paidAmount}
                      onChange={(e) => handlePaymentInputChange("paidAmount", e.target.value)}
                      placeholder="Enter amount"
                    />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      label="Payment Date"
                      type="date"
                      value={newPayment.paymentDate}
                      onChange={(e) => handlePaymentInputChange("paymentDate", e.target.value)}
                      size="small"
                      InputLabelProps={{
                        shrink: true
                      }}
                    />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <SearchableSelect
                      label="Payment Mode"
                      items={[
                        { label: "Select Mode", value: "" },
                        { label: "Cash", value: "Cash" },
                        { label: "UPI", value: "UPI" },
                        { label: "Cheque", value: "Cheque" },
                        { label: "NEFT/RTGS", value: "NEFT/RTGS" },
                        { label: "1341", value: "1341" },
                        { label: "434", value: "434" },
                      ]}
                      value={newPayment.modeOfPayment}
                      onChange={(e) => handlePaymentInputChange("modeOfPayment", e.target.value)}
                      placeholder="Search payment mode..."
                      disabled={newPayment.isWalletPayment}
                    />
                    {newPayment.isWalletPayment && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ mt: 0.5, display: "block" }}>
                        Payment mode not required for wallet payments
                      </Typography>
                    )}
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      label="Bank Name"
                      value={newPayment.bankName}
                      onChange={(e) => handlePaymentInputChange("bankName", e.target.value)}
                      placeholder={
                        newPayment.modeOfPayment === "Cheque" || newPayment.modeOfPayment === "NEFT/RTGS"
                          ? "Enter bank name"
                          : "N/A"
                      }
                      disabled={
                        newPayment.isWalletPayment ||
                        (newPayment.modeOfPayment !== "Cheque" &&
                          newPayment.modeOfPayment !== "NEFT/RTGS")
                      }
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Transaction / UTR (optional)"
                      value={newPayment.transactionId}
                      onChange={(e) => handlePaymentInputChange("transactionId", e.target.value)}
                      placeholder="UPI ref / bank txn id — optional"
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Remark"
                      value={newPayment.remark}
                      onChange={(e) => handlePaymentInputChange("remark", e.target.value)}
                      placeholder="Optional remark"
                      size="small"
                      multiline
                      rows={2}
                    />
                  </Grid>
                </Grid>
                </AccordionDetails>
              </Accordion>

            </CardContent>
          </Card>
        </Box>
      </DialogContent>

      <DialogActions
        sx={{
          p: fullScreen ? 1.25 : 0.75,
          background: '#fafafa',
          borderTop: '1px solid #e0e0e0',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 0.5,
          flexShrink: 0,
          ...(fullScreen && { position: 'sticky', bottom: 0, zIndex: 10 }),
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          {formData?.noOfPlants && formData?.rate && (
            <Chip
              label={`Total: ₹${((parseInt(formData.noOfPlants) || 0) * (parseFloat(formData.rate) || 0)).toLocaleString()}`}
              color="primary"
              variant="outlined"
              size="small"
              sx={{ fontWeight: 600 }}
            />
          )}
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
          <Button
            onClick={handleClose}
            color="secondary"
            variant="outlined"
            size="small"
            disabled={loading}
          >
            {fullScreen ? 'Cancel' : 'Cancel (Esc)'}
          </Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            color="primary"
            disabled={loading}
            className={classes.submitButton}
            size="small"
            startIcon={loading ? <CircularProgress size={14} /> : <AddIcon fontSize="small" />}
            title="Press Ctrl+S to submit"
          >
            {loading ? 'Adding Order...' : 'Add Order'}
          </Button>
        </Box>
      </DialogActions>

      <CollectionExcessPopup
        open={excessDialogOpen}
        onClose={handleExcessDialogClose}
        saving={excessLoading}
        need={excessCoverNeed}
        initialPicks={sowingCoverChoice?.decision === "COVER" ? sowingCoverChoice.picksMap : null}
        onCover={handleExcessCover}
        onSow={handleExcessSow}
        allowNewSow={!isInstantOrder}
        query={{
          plantId: coverPlantId,
          subtypeId: excessCoverSubtypeId || coverSubtypeSelected,
          deliveryDate: excessCoverDateYmd,
          plantName: excessCoverPlantName,
        }}
      />

      {/* Confirmation Dialog */}
      <Dialog
        open={showConfirmation}
        onClose={(event, reason) => {
          if (reason === "backdropClick") return
          setShowConfirmation(false)
        }}
        maxWidth="sm"
        fullWidth
        className={classes.dialog}>
        <DialogTitle className={classes.dialogTitle}>
          <Box display="flex" alignItems="center" gap={2}>
            <CheckIcon />
            Review order
          </Box>
        </DialogTitle>
        <DialogContent sx={{ p: 2 }}>
          <Box sx={{ mb: 2 }}>
            <Typography variant="h6" sx={{ mb: 2, color: "#2c3e50" }}>
              Verify details below, then confirm to create the order.
            </Typography>

            {confirmationData.isOfficeAdminPlacement ? (
              <Box
                sx={{
                  mb: 2,
                  p: 1.5,
                  bgcolor: "#fff8e1",
                  borderRadius: 1,
                  border: "1px solid #ffc107",
                }}>
                <Typography variant="body2" sx={{ fontWeight: 600, color: "#b45309" }}>
                  Office booking
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                  This order will be saved with the office-admin placement flag. The selected sales / dealer
                  remains the attributed rep (<strong>{confirmationData.salesPerson || "—"}</strong>
                  ). Your account is recorded as who submitted the booking for reports.
                </Typography>
              </Box>
            ) : null}

            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              {/* Farmer Details */}
              <Box sx={{ p: 2, bgcolor: "#f8f9fa", borderRadius: 1, border: "1px solid #e9ecef" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, color: "#2c3e50", mb: 1 }}>
                  Farmer Information
                </Typography>
                <Typography
                  variant="body1"
                  sx={{ fontWeight: 700, color: "#e74c3c", fontSize: "1.1rem" }}>
                  {confirmationData.farmerName}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Mobile: {confirmationData.mobileNumber}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Location: {confirmationData.location}
                </Typography>
              </Box>

              {/* Order Details */}
              <Box sx={{ p: 2, bgcolor: "#f8f9fa", borderRadius: 1, border: "1px solid #e9ecef" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, color: "#2c3e50", mb: 1 }}>
                  Order Details
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.5 }}>
                  <strong>Order Type:</strong> {confirmationData.orderType}
                </Typography>
                {Array.isArray(confirmationData.plantLines) &&
                confirmationData.plantLines.length > 0 ? (
                  <Box sx={{ mb: 1 }}>
                    <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 600 }}>
                      Plants ({confirmationData.plantLines.length} lines ·{" "}
                      {confirmationData.numberOfPlants} total)
                    </Typography>
                    {confirmationData.plantLines.map((line, idx) => (
                      <Box
                        key={`confirm-line-${idx}`}
                        sx={{
                          mb: 0.5,
                          p: 1,
                          borderRadius: 1,
                          bgcolor: "#fff",
                          border: "1px solid #e2e8f0",
                        }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {line.plant} · {line.subtype}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {line.qty} plants × ₹{line.rate}
                          {line.deliveryDate
                            ? ` · ${moment(line.deliveryDate).format(DISPLAY_DATE_FORMAT)}`
                            : ""}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                ) : (
                  <>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                      <strong>Plant:</strong> {confirmationData.plantName} -{" "}
                      {confirmationData.plantSubtype}
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                      <strong>Quantity:</strong> {confirmationData.numberOfPlants} plants
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                      <strong>Rate:</strong> ₹{confirmationData.rate} per plant
                    </Typography>
                  </>
                )}
                <Typography variant="body2" sx={{ mb: 0.5 }}>
                  <strong>Sales Person:</strong> {confirmationData.salesPerson}
                </Typography>
                {/* Show product info if explicitly selected */}
                {confirmationData.isReadyPlantsProduct && confirmationData.productName && (
                  <Box sx={{ mt: 1.5, p: 1.5, bgcolor: "#e3f2fd", borderRadius: 1, border: "1px solid #2196f3" }}>
                    <Typography variant="body2" sx={{ mb: 0.5, fontWeight: 600, color: "#1976d2" }}>
                      📦 Ready Plants Product (Explicitly Selected)
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                      <strong>Product:</strong> {confirmationData.productName}
                    </Typography>
                    {confirmationData.productDateRange && (
                      <Typography variant="body2" sx={{ mb: 0.5 }}>
                        <strong>Date Range:</strong> {confirmationData.productDateRange}
                      </Typography>
                    )}
                    <Typography variant="caption" color="text.secondary" sx={{ fontStyle: "italic" }}>
                      This order will be booked against the selected ready plants product from other nursery
                    </Typography>
                  </Box>
                )}
                {sowingCoverChoice?.decision === "COVER" && sowingCoverChoice.picks?.length > 0 && (
                  <Box sx={{ mt: 1.5, p: 1.5, bgcolor: "#f0fdf4", borderRadius: 1, border: "1px solid #16a34a" }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: "#166534" }}>
                      ✅ Will be marked sow completed from:
                    </Typography>
                    {summarizePicks(sowingCoverChoice.picks).map((p) => (
                      <Typography key={p.key} variant="caption" sx={{ display: "block" }}>
                        Sowed {p.sowingDate || "—"} · ready {p.plantReadyDate || "—"} (
                        {offsetChipLabel(p.offsetDays)}) · {fmtCoverNum(p.plants)} plants
                      </Typography>
                    ))}
                  </Box>
                )}
                {sowingCoverChoice?.decision === "SOW" && (
                  <Box sx={{ mt: 1.5, p: 1.5, bgcolor: "#fffbeb", borderRadius: 1, border: "1px solid #f59e0b" }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: "#92400e" }}>
                      🌱 Goes to sowing ({SOW_LABEL})
                    </Typography>
                  </Box>
                )}
                {!confirmationData.isReadyPlantsProduct && (
                  <Box sx={{ mt: 1.5, p: 1.5, bgcolor: "#e8f5e9", borderRadius: 1, border: "1px solid #4caf50" }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, color: "#2e7d32" }}>
                      🌱 Using Our Own Stock
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Order will be fulfilled from our nursery&apos;s stock
                    </Typography>
                  </Box>
                )}
              </Box>

              {/* Book-for summary */}
              {formData?.orderForEnabled && (
                <Box sx={{ p: 2, bgcolor: "#e8f5e8", borderRadius: 1, border: "1px solid #4caf50" }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, color: "#2e7d32", mb: 1 }}>
                    Book for
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                    <strong>Name:</strong> {formData?.orderForName}
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                    <strong>Location:</strong>{" "}
                    {[formData?.orderForVillage, formData?.orderForTalukaName || formData?.orderForTaluka, formData?.orderForDistrictName || formData?.orderForDistrict].filter(Boolean).join(", ")}
                  </Typography>
                  {formData?.orderForMobileNumber ? (
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                      <strong>Mobile:</strong> {formData?.orderForMobileNumber}
                    </Typography>
                  ) : null}
                  {formData?.orderForAddress ? (
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                      <strong>Address:</strong> {formData?.orderForAddress}
                    </Typography>
                  ) : null}
                </Box>
              )}

              {/* Dates */}
              <Box sx={{ p: 2, bgcolor: "#e3f2fd", borderRadius: 1, border: "1px solid #2196f3" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, color: "#1976d2", mb: 1 }}>
                  Important Dates
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.5 }}>
                  <strong>Order Booking Date:</strong>{" "}
                  {moment(confirmationData.orderDate).format(DISPLAY_DATE_FORMAT)}
                </Typography>
                {confirmationData.deliveryDate && (
                  <Typography variant="body2" sx={{ fontWeight: 700, color: "#e74c3c", mb: 0.5 }}>
                    <strong>Delivery Date:</strong>{" "}
                    {moment(confirmationData.deliveryDate).format(DISPLAY_DATE_FORMAT)}
                  </Typography>
                )}
                {confirmationData.slotPeriod && (
                  <Typography variant="body2" sx={{ fontSize: "0.875rem", color: "#1976d2" }}>
                    <strong>Slot Period:</strong> {confirmationData.slotPeriod}
                  </Typography>
                )}
              </Box>

              {/* Payment Details */}
              {getTotalPaidAmount() > 0 && (
                <Box
                  sx={{ p: 2, bgcolor: "#f0f8ff", borderRadius: 1, border: "1px solid #2196f3" }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, color: "#1976d2", mb: 1 }}>
                    Payment Details
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                    <strong>Total Order Amount:</strong> ₹{getTotalOrderAmount().toLocaleString()}
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                    <strong>Total Paid:</strong> ₹{getTotalPaidAmount().toLocaleString()}
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                    <strong>Balance:</strong> ₹{getBalanceAmount().toLocaleString()}
                  </Typography>
                  {newPayment.paidAmount && newPayment.modeOfPayment && (
                    <Box sx={{ mt: 1, p: 1, bgcolor: "white", borderRadius: 0.5 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, color: "#2c3e50" }}>
                        Payment: ₹{parseFloat(newPayment.paidAmount).toLocaleString()} (
                        {newPayment.modeOfPayment})
                      </Typography>
                      {newPayment.bankName && (
                        <Typography variant="caption" color="text.secondary">
                          Bank: {newPayment.bankName}
                        </Typography>
                      )}
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block" }}>
                        Status: PENDING
                      </Typography>
                    </Box>
                  )}
                </Box>
              )}
            </Box>
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 2, background: "#fafafa" }}>
          <Button
            onClick={() => setShowConfirmation(false)}
            color="secondary"
            variant="outlined"
            size="large">
            Cancel
          </Button>
          <Button
            onClick={handleConfirmSubmit}
            variant="contained"
            color="primary"
            disabled={loading}
            className={classes.submitButton}
            startIcon={loading ? <CircularProgress size={20} /> : <CheckIcon />}>
            {loading ? "Creating Order..." : "Confirm & Create Order"}
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  )
}

export default AddOrderForm
