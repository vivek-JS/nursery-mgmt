import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react"
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  TextField,
  useTheme,
  useMediaQuery
} from "@mui/material"
import { Leaf, Truck, ChevronDown, ChevronUp } from "lucide-react"
import { ArrowLeft, X } from "lucide-react"

import { NetworkManager, API } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { formatOrderFarmerDisplayName, normalizeOrderFor } from "utils/orderCustomerDisplay"
import FleetAssignmentPanel from "components/fleet/FleetAssignmentPanel"
import {
  emptyFleetAssignment,
  formatFleetDriverLabel,
  loadFleetForOwner,
} from "components/fleet/fleetPickersUtils"
import {
  getCavityIdString,
  getCavityLabelForDispatchOrder,
  orderRowHasTrayRef,
} from "utils/cavityDisplay"
import {
  applyTrayToOrderDetails,
  buildOrderCavityPatch,
  getOrderCavityIdFromRow,
  getTrayOptionLabel,
  patchOrderInMap,
  resolveTrayLabelById,
} from "utils/dispatchOrderCavityUtils"
import OrderCavitySelect from "./OrderCavitySelect"
import { packFromOrder } from "./packCratesFromOrder"
import { useUserData } from "utils/roleUtils"
import {
  dispatchExtraQtyForUser,
  getMaxDispatchQty,
  orderRemainingForDispatch,
} from "utils/dispatchManagerExtra"
import LinkedDispatchLoadsPanel from "../Dispatch/components/LinkedDispatchLoadsPanel"
import OrderDispatchGiftLines from "../Dispatch/components/OrderDispatchGiftLines"
import { useDispatchOrderGifts } from "../Dispatch/components/useDispatchOrderGifts"
import { syncDispatchOrderGiftLines } from "utils/dispatchOrderGifts"
import { formatSplitAttributionLineage } from "./orderEditUtils"
import { transformGetDispatchToMap } from "../DispatchedVehicles/dispatchFormHelpers"
import {
  autofillLoadMoreQuantities,
  buildDispatchOrderQuantityMaps,
  orderDispatchDetailKey,
  orderRowKeyFromOrder,
  pendingLoadMoreQty,
  repairDispatchOrderQuantities,
  resolveDispatchQtyForOrder,
  withDispatchPlantFallback,
} from "utils/dispatchFormQuantityUtils"

const cavityKey = (v) => (v != null && v !== "" ? String(v) : "")

const resolveMongoId = (v) => {
  if (v == null || v === "") return ""
  if (typeof v === "object") return String(v._id ?? v.id ?? "")
  return String(v)
}

/** View/edit plants from API lack `orders`; attach from selected dispatch orders when possible. */
const attachOrdersToPlantsForView = (plants, ordersArray) => {
  if (!Array.isArray(plants) || !ordersArray?.length) return plants
  return plants.map((plant) => {
    if (Array.isArray(plant.orders) && plant.orders.length > 0) return plant
    const pid = resolveMongoId(plant.plantId) || resolveMongoId(plant.id)
    const sid = resolveMongoId(plant.subTypeId)
    const matched = ordersArray.filter((order) => {
      const d = order.details || order
      const op = resolveMongoId(d?.plantID)
      const os = resolveMongoId(d?.plantSubtypeID)
      if (pid && sid) return op === pid && os === sid
      if (pid) return op === pid
      return String(order.plantType || "").trim() === String(plant.name || "").trim()
    })
    return matched.length > 0 ? { ...plant, orders: matched } : plant
  })
}

const formatPlantationDateShort = (raw) => {
  if (!raw) return ""
  const d = new Date(raw)
  if (!Number.isFinite(d.getTime())) return ""
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" })
}

const clearPickupBatchMetaOnDetail = (detail) => {
  if (!detail || typeof detail !== "object") return
  detail.batchId = ""
  detail.batchNumber = ""
  detail.plantOutwardId = ""
  detail.secondaryInwardId = ""
  detail.secondaryInwardDate = null
  detail.pollyhouseMatched = ""
}

const applyRecommendedBatchToDetail = (detail, rec) => {
  if (!detail || !rec) return
  detail.batchId = rec.batchId != null ? String(rec.batchId) : ""
  detail.batchNumber = rec.batchNumber != null ? String(rec.batchNumber) : ""
  detail.plantOutwardId = rec.plantOutwardId != null ? String(rec.plantOutwardId) : ""
  detail.secondaryInwardId = rec.secondaryInwardId != null ? String(rec.secondaryInwardId) : ""
  detail.secondaryInwardDate = rec.secondaryInwardDate ?? null
  detail.pollyhouseMatched = rec.pollyhouse ? String(rec.pollyhouse) : ""
}

/** Same tray id resolution as Add Cavity + backend — cavityId field OR populated cavity object. */
const getOrderCavityKey = (order) => {
  const d = order?.details
  if (!d) return ""
  const fromId = cavityKey(d.cavityId)
  if (fromId) return fromId
  const c = d.cavity
  if (c != null && typeof c === "object") {
    return cavityKey(c._id ?? c.id)
  }
  return cavityKey(c)
}

const formatOrderDateForCard = (value) => {
  if (!value) return "-"
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("en-IN")
}

const mapOrderToDispatchRow = (order) => {
  const quantity = Number(order?.numberOfPlants || order?.totalPlants || 0)
  const cavityIdStr = getCavityIdString(order?.cavity)
  const hasTrayRef = cavityIdStr !== ""
  const rate = Number(order?.rate || 0)
  return {
    order: order?.orderId,
    farmerName: formatOrderFarmerDisplayName(order) || (order?.dealerOrder ? "Dealer" : "Unknown"),
    plantType: `${order?.plantType?.name || "Unknown"} -> ${order?.plantSubtype?.name || "Unknown"}`,
    quantity,
    orderDate: order?.orderBookingDate ? formatOrderDateForCard(order.orderBookingDate) : "-",
    rate,
    total: quantity * rate,
    "Paid Amt": 0,
    "remaining Amt": quantity * rate,
    orderStatus: order?.orderStatus || "",
    Delivery: order?.deliveryDate ? formatOrderDateForCard(order.deliveryDate) : "-",
    oldDeliveryDate: order?.oldDeliveryDate || null,
    dispatchedFromAnotherSlot: !!order?.dispatchedFromAnotherSlot,
    details: {
      orderid: order?._id || order?.id,
      oldDeliveryDate: order?.oldDeliveryDate || null,
      dispatchedFromAnotherSlot: !!order?.dispatchedFromAnotherSlot,
      remainingPlants: Number(order?.remainingPlants ?? quantity),
      plantID: order?.plantType?._id || order?.plantType?.id,
      plantSubtypeID: order?.plantSubtype?._id || order?.plantSubtype?.id,
      cavity: order?.cavity ?? null,
      cavityId: cavityIdStr || undefined,
      cavityName:
        getCavityLabelForDispatchOrder(
          { cavity: order?.cavity, cavityId: cavityIdStr || undefined },
          [],
          () => ""
        ) ||
        (hasTrayRef ? "Not specified" : "No tray on order"),
      farmer: order?.farmer || null,
      orderFor: normalizeOrderFor(order?.orderFor) || null,
      dealerOrder: order?.dealerOrder,
      salesPerson: order?.salesPerson || null,
      isSplit: Boolean(order?.isSplit),
      splitHistory: Array.isArray(order?.splitHistory) ? order.splitHistory : [],
    },
  }
}

/**
 * Pack crates from original dispatch qty (order + free on full crates).
 * plantCount = pack qty. DC/invoice must keep using dispatchQuantity.
 */
const buildCratesPayloadForQuantity = ({
  dispatchQuantity,
  cavityId,
  cavityName,
  cavitySize,
  numberPerCrate,
  freePlantsPerCrate = 0,
}) => {
  const pack = packFromOrder({
    orderQty: dispatchQuantity,
    cavitySize,
    numberPerCrate,
    freePlantsPerCrate,
  })
  if (!pack.crateDetails.length) return null

  return {
    cavity: cavityId,
    cavityName: cavityName || "",
    crateCount: pack.crateCount,
    plantCount: pack.plantCount,
    orderPlantCount: pack.orderQty,
    freePlantBonus: pack.bonus,
    crateDetails: pack.crateDetails,
  }
}

/** UI rows for Crate Details (numberOfCrates + plant quantity per line). */
const buildDisplayCrateLines = (
  qty,
  cavitySize,
  numberPerCrate,
  freePlantsPerCrate = 0,
) => {
  const row = buildCratesPayloadForQuantity({
    dispatchQuantity: qty,
    cavityId: "",
    cavityName: "",
    cavitySize,
    numberPerCrate,
    freePlantsPerCrate,
  })
  if (!row?.crateDetails?.length) return []
  return row.crateDetails.map((d) => ({
    numberOfCrates: d.crateCount,
    quantity: d.plantCount
  }))
}

const formatCratePreviewLine = (
  qty,
  cavitySize,
  numberPerCrate,
  freePlantsPerCrate = 0,
) => {
  const lines = buildDisplayCrateLines(
    qty,
    cavitySize,
    numberPerCrate,
    freePlantsPerCrate,
  )
  if (!lines.length) return "—"
  const pack = packFromOrder({
    orderQty: qty,
    cavitySize,
    numberPerCrate,
    freePlantsPerCrate,
  })
  const base = lines
    .map((l) => `${l.numberOfCrates} crate(s) · ${Number(l.quantity).toLocaleString("en-IN")} plants`)
    .join(" + ")
  if (pack.bonus > 0) {
    return `${base} (order ${Number(pack.orderQty).toLocaleString("en-IN")} + ${pack.bonus} free)`
  }
  return base
}

const QTY_DELTAS = [-300, -500, -100, 500, 1000]

const freePerCrateForPlant = (plant, plantCmsById) => {
  const direct = Number(plant?.freePlantsPerCrate)
  if (Number.isFinite(direct) && direct > 0) return direct
  const id = String(plant?.id || plant?.plantId || "")
  if (id && plantCmsById?.has(id)) {
    return Math.max(0, Number(plantCmsById.get(id)?.freePlantsPerCrate) || 0)
  }
  const name = String(plant?.name || "").trim().toLowerCase()
  if (name && plantCmsById) {
    for (const p of plantCmsById.values()) {
      if (String(p?.name || "").trim().toLowerCase() === name) {
        return Math.max(0, Number(p.freePlantsPerCrate) || 0)
      }
    }
  }
  return 0
}

/** Office dispatch: crates from order cavity + dispatch qty — no shed/pickup UI. */
const syncPlantsWithAutoTargets = (plants, qtyMap, cavities, getId, plantCmsById) =>
  (plants || [])
    .map((plant) => {
    const freePlantsPerCrate = freePerCrateForPlant(plant, plantCmsById)
    const orders = (plant.orders || []).filter((order) => {
      const rk = orderRowKeyFromOrder(order)
      return rk && Number(qtyMap.get(rk) || 0) > 0
    })
    const byCavity = new Map()
    let plantQty = 0

    for (const order of orders) {
      const rk = orderRowKeyFromOrder(order)
      if (!rk) continue
      const dispatchQty = Number(qtyMap.get(rk) || 0)
      if (dispatchQty <= 0) continue
      plantQty += dispatchQty
      const cKey = getOrderCavityKey(order)
      if (!cKey) continue
      const tray = (cavities || []).find((t) => getId(t) === cKey)
      if (!byCavity.has(cKey)) {
        byCavity.set(cKey, {
          cavity: cKey,
          cavityName: tray?.name || order.details?.cavityName || "Cavity",
          cavitySize: Number(tray?.cavity) || 0,
          numberPerCrate: Number(tray?.numberPerCrate) || 0,
          qty: 0,
        })
      }
      byCavity.get(cKey).qty += dispatchQty
    }

    const cavityGroups = [...byCavity.values()].map((g) => ({
      cavity: g.cavity,
      cavityName: g.cavityName,
      cavitySize: g.cavitySize,
      numberPerCrate: g.numberPerCrate,
      freePlantsPerCrate,
      billedQuantity: g.qty,
      pickupDetails: [],
      autoSelected: true,
      crates: buildDisplayCrateLines(
        g.qty,
        g.cavitySize,
        g.numberPerCrate,
        freePlantsPerCrate,
      ),
    }))

    return {
      ...plant,
      orders,
      quantity: plantQty,
      freePlantsPerCrate,
      cavityGroups,
    }
  })
    .filter((plant) => plant.quantity > 0 && (plant.cavityGroups || []).length > 0)

const totalCratesOnPlant = (plant) =>
  (plant.cavityGroups || []).reduce(
    (sum, g) =>
      sum + (g.crates || []).reduce((s, c) => s + Number(c.numberOfCrates || 0), 0),
    0,
  )

/** Build cavityGroups[] for view/edit from API plant row (pickups + crates), same shape as create flow. */
const buildCavityGroupsFromPlantForView = (plant) => {
  const groups = {}
  const ensure = (rawCavity, meta = {}) => {
    const k =
      rawCavity != null && rawCavity !== ""
        ? String(rawCavity)
        : "default"
    if (!groups[k]) {
      groups[k] = {
        cavity: meta.cavity != null ? meta.cavity : rawCavity,
        cavityName: meta.cavityName || "",
        cavitySize: meta.cavitySize,
        numberPerCrate: meta.numberPerCrate,
        pickupDetails: [],
        crates: []
      }
    }
    return groups[k]
  }

  if (Array.isArray(plant.pickupDetails)) {
    plant.pickupDetails.forEach((detail) => {
      const cid = detail.cavity
      const g = ensure(cid, {
        cavity: cid,
        cavityName: detail.cavityName,
        cavitySize: detail.cavitySize,
        numberPerCrate: detail.numberPerCrate
      })
      g.pickupDetails.push({
        shade: detail.shade,
        shadeName: detail.shadeName,
        quantity: detail.quantity,
        cavity: cid,
        cavityName: detail.cavityName,
        batchId: detail.batchId != null ? String(detail.batchId) : "",
        batchNumber: detail.batchNumber != null ? String(detail.batchNumber) : "",
        plantOutwardId: detail.plantOutwardId != null ? String(detail.plantOutwardId) : "",
        secondaryInwardId: detail.secondaryInwardId != null ? String(detail.secondaryInwardId) : "",
        secondaryInwardDate: detail.secondaryInwardDate ?? null,
        pollyhouseMatched: detail.pollyhouseMatched != null ? String(detail.pollyhouseMatched) : "",
      })
    })
  }

  if (Array.isArray(plant.crates)) {
    plant.crates.forEach((crate) => {
      const cid = crate.cavity
      const g = ensure(cid, {
        cavity: cid,
        cavityName: crate.cavityName,
        cavitySize: crate.cavitySize,
        numberPerCrate: crate.numberPerCrate
      })
      const cs = Number(g.cavitySize) || 0
      const transformedCrates =
        crate.crateDetails?.map((detail) => ({
          numberOfCrates: detail.crateCount || 0,
          quantity: detail.plantCount || 0,
          numberOfCavityTrays:
            cs && detail.plantCount ? Math.ceil(detail.plantCount / cs) || 0 : 0
        })) || []
      if (transformedCrates.length > 0) {
        g.crates = transformedCrates
      }
    })
  }

  return Object.values(groups)
}

const DispatchForm = ({
  open,
  onClose,
  onDispatchSuccess,
  selectedOrders,
  mode = "create",
  dispatchData = null,
  readyDispatchGroupId = null,
  initialFleet = null,
  startInEdit = false,
}) => {
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"))
  const currentUser = useUserData()
  const dispatchExtraQty = dispatchExtraQtyForUser(currentUser)
  /** Dispatch quantity already persisted per order on this dispatch, keyed by order row key. */
  const savedDispatchQtyRef = useRef(new Map())
  const [formData, setFormData] = useState({
    name: "",
    driverName: "",
    vehicleName: "",
    plants: []
  })
  const [expandedPlants, setExpandedPlants] = useState({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [fleetAssignment, setFleetAssignment] = useState(emptyFleetAssignment)
  const [fleetDrivers, setFleetDrivers] = useState([])
  const [fleetVehicles, setFleetVehicles] = useState([])
  const [shades, setShades] = useState([])
  const [cavities, setCavities] = useState([])
  const [plantCmsById, setPlantCmsById] = useState(() => new Map())
  /** `"${plantIndex}-${groupIndex}-${detailIndex}"` while fetching FIFO batch for shade */
  const [pickupBatchLoadingKey, setPickupBatchLoadingKey] = useState("")
  const [isEditing, setIsEditing] = useState(false)
  /** Snapshot of selected orders while editing in view mode (supports remove-from-dispatch). */
  const [editOrdersMap, setEditOrdersMap] = useState(null)
  /** Local copy of selected orders in create mode (supports cavity PATCH). */
  const [createOrdersMap, setCreateOrdersMap] = useState(null)
  const [cavitySavingKey, setCavitySavingKey] = useState("")
  /** Tray picks for add-order dialog when order has no cavity. */
  const [addOrderCavityById, setAddOrderCavityById] = useState(() => new Map())
  const [eligibleAddOrders, setEligibleAddOrders] = useState([])
  const [addOrderDialogOpen, setAddOrderDialogOpen] = useState(false)
  const [addOrderLoading, setAddOrderLoading] = useState(false)
  const [eligibleAddLoading, setEligibleAddLoading] = useState(false)
  const [selectedAddOrderIds, setSelectedAddOrderIds] = useState(new Set())
  const [addOrderSearch, setAddOrderSearch] = useState("")
  const [addOrderShadeId, setAddOrderShadeId] = useState("")
  const [linkedAgriBlockedBy, setLinkedAgriBlockedBy] = useState([])
  const [linkedAgriCheckLoading, setLinkedAgriCheckLoading] = useState(false)
  const [nurserySites, setNurserySites] = useState([])
  const [expectedNursery, setExpectedNursery] = useState("RB")
  // Track dispatch quantities per order (orderId -> quantity to dispatch)
  const [orderQuantities, setOrderQuantities] = useState(new Map())
  const [orderShedLoadedMap, setOrderShedLoadedMap] = useState(new Map())
  /** Raw digits while a quantity box is focused, so min/max do not rewrite each keystroke. */
  const [qtyDrafts, setQtyDrafts] = useState({})
  const qtyDraftsRef = useRef({})
  const qtySkipBlurRef = useRef({})
  const qtyTouchedRef = useRef(false)
  const startInEditBootRef = useRef("")
  const orderQuantitiesRef = useRef(new Map())
  const initialViewSnapshotRef = useRef(null)
  /** Avoid re-init create form when parent passes a new Map ref for the same orders. */
  const createInitKeyRef = useRef("")
  const getId = (obj) => String(obj?._id || obj?.id || "")
  const getOrderId = (order) =>
    order?.details?.orderid || order?.details?.orderId || order?._id || order?.id || ""
  /** Stable string key for Maps (orderDispatchDetails uses string ids). */
  const orderRowKey = (order) => {
    const id = getOrderId(order)
    return id != null && id !== "" ? String(id) : ""
  }
  const getOrdersSourceMap = () => {
    if (mode === "view" && isEditing && editOrdersMap != null) return editOrdersMap
    if (mode !== "view") return createOrdersMap ?? selectedOrders
    return selectedOrders
  }

  const getSelectedOrdersArray = () =>
    Array.from(getOrdersSourceMap()?.values?.() || []).filter((order) => Boolean(orderRowKey(order)))

  /** Office top-up not yet on this line. A partial leftover does not count. */
  const ordersNeedMoreLoad = useMemo(() => {
    const details = dispatchData?.orderDispatchDetails || []
    return getSelectedOrdersArray().some((order) => {
      const key = orderRowKey(order)
      const row = details.find((d) => orderDispatchDetailKey(d?.orderId) === key)
      const saved = Math.max(0, Number(row?.dispatchQuantity) || 0)
      return pendingLoadMoreQty(order, saved, row) > 0
    })
  }, [open, mode, isEditing, editOrdersMap, createOrdersMap, selectedOrders, dispatchData])

  const transportStatus = String(dispatchData?.transportStatus || "").toUpperCase()
  const canEditDispatch = transportStatus !== "DELIVERED" && transportStatus !== "CANCELLED"

  const dispatchOrderKeys = useMemo(
    () => getSelectedOrdersArray().map((order) => orderRowKey(order)).filter(Boolean),
    [open, mode, isEditing, editOrdersMap, createOrdersMap, selectedOrders]
  )

  const {
    giftCatalog,
    giftDraftsByOrder,
    giftsLoading,
    getLinesForOrder,
    addGiftLine,
    updateGiftLine,
    removeGiftLine,
  } = useDispatchOrderGifts({ open, orderKeys: dispatchOrderKeys })

  const applyDispatchDataToForm = (dispatchDoc) => {
    if (!dispatchDoc || qtyTouchedRef.current) return
    const plantSource = dispatchDoc.plants || dispatchDoc.plantsDetails || []
    const transformedPlants = plantSource.map((plant) => {
      const cavityGroups = buildCavityGroupsFromPlantForView(plant)
      const pickupSum = cavityGroups.reduce(
        (sum, g) =>
          sum +
          (g.pickupDetails || []).reduce(
            (s, d) => s + Number(d.quantity || 0),
            0
          ),
        0
      )
      return {
        ...plant,
        cavityGroups,
        quantity: pickupSum > 0 ? pickupSum : plant.quantity
      }
    })
    const plantsWithOrders = attachOrdersToPlantsForView(
      transformedPlants,
      getSelectedOrdersArray()
    )

    const nextForm = {
      name: dispatchDoc.name || "",
      driverName: dispatchDoc.driverName || "",
      vehicleName: dispatchDoc.vehicleName || "",
      plants: plantsWithOrders
    }
    setFormData(nextForm)

    setFleetAssignment({
      ownerId: getId(dispatchDoc.ownerId) || "",
      driverId: getId(dispatchDoc.driverId) || "",
      vehicleId: getId(dispatchDoc.vehicleId) || "",
      routeNotes: dispatchDoc.routeNotes || "",
      driverRemark: dispatchDoc.driverRemark || "",
      vehicleRemark: dispatchDoc.vehicleRemark || "",
    })

    const ordersForQty = getSelectedOrdersArray()
    const { qtyMap, shedMap } = buildDispatchOrderQuantityMaps(dispatchDoc, ordersForQty)
    setOrderQuantities(qtyMap)
    orderQuantitiesRef.current = qtyMap
    setOrderShedLoadedMap(shedMap)
    savedDispatchQtyRef.current = new Map(qtyMap)

    const oidRows = Array.isArray(dispatchDoc.orderIds) ? dispatchDoc.orderIds : []
    const exView = oidRows
      .map((o) => o?.expectedNursery)
      .find((x) => x != null && String(x).trim() !== "")
    const exNorm = exView ? String(exView).trim().toUpperCase() : "RB"
    setExpectedNursery(exNorm)

    initialViewSnapshotRef.current = {
      formData: JSON.parse(JSON.stringify(nextForm)),
      orderQuantities: new Map(qtyMap),
      expectedNursery: exNorm,
      fleetAssignment: {
        ownerId: getId(dispatchDoc.ownerId) || "",
        driverId: getId(dispatchDoc.driverId) || "",
        vehicleId: getId(dispatchDoc.vehicleId) || "",
        routeNotes: dispatchDoc.routeNotes || "",
        driverRemark: dispatchDoc.driverRemark || "",
        vehicleRemark: dispatchDoc.vehicleRemark || "",
      },
    }

    const initialExpandedState = plantsWithOrders?.reduce((acc, plant) => {
      acc[plant.id] = true
      return acc
    }, {})
    setExpandedPlants(initialExpandedState)
  }

  const refreshDispatchViewData = async () => {
    const dispatchId = dispatchData?._id
    if (!dispatchId) return null
    const inst = NetworkManager(API.DISPATCHED.GET_BY_ID)
    const response = await inst.request({}, [String(dispatchId)])
    const raw = response?.data?.data ?? response?.data
    const doc =
      raw && typeof raw === "object" && !Array.isArray(raw) && raw._id
        ? raw
        : raw?.data
    if (!doc?._id) throw new Error("Could not refresh dispatch data")
    applyDispatchDataToForm(doc)
    return doc
  }

  /** Enter edit with live remainingPlants; autofill qty = already on dispatch + remaining to load. */
  const startDispatchEdit = async () => {
    let liveOrdersMap = selectedOrders ? new Map(selectedOrders) : new Map()
    let docForQty = dispatchData
    try {
      const doc = await refreshDispatchViewData()
      if (doc?._id) {
        docForQty = doc
        const live = transformGetDispatchToMap(doc)
        if (live?.size) liveOrdersMap = live
      }
    } catch {
      /* keep current snapshot */
    }
    const orders = [...liveOrdersMap.values()]
    const { qtyMap: baseQty } = buildDispatchOrderQuantityMaps(docForQty, orders)
    // Snapshot of what was already on this dispatch before we raise for load-more.
    const savedBeforeFill = new Map(baseQty)
    const { qtyMap, raised } = autofillLoadMoreQuantities(
      orders,
      baseQty,
      dispatchExtraQty,
      docForQty?.orderDispatchDetails || []
    )
    savedDispatchQtyRef.current = savedBeforeFill
    if (!qtyTouchedRef.current) {
      setEditOrdersMap(liveOrdersMap)
      setOrderQuantities(qtyMap)
      orderQuantitiesRef.current = qtyMap
    }
    setIsEditing(true)
    if (raised > 0 && !qtyTouchedRef.current) {
      Toast.info(
        `Autofilled +${raised.toLocaleString("en-IN")} remaining plants to load. Save so shed can load the extra.`
      )
    }
  }

  useLayoutEffect(() => {
    if (!open) {
      startInEditBootRef.current = ""
      return
    }
    if (!startInEdit || mode !== "view" || !canEditDispatch || !dispatchData?._id) return
    const id = String(dispatchData._id)
    if (startInEditBootRef.current === id) return
    startInEditBootRef.current = id
    applyDispatchDataToForm(dispatchData)
    setEditOrdersMap(selectedOrders ? new Map(selectedOrders) : new Map())
    setIsEditing(true)
    void startDispatchEdit()
  }, [open, startInEdit, mode, canEditDispatch, dispatchData?._id])

  const fetchEligibleOrdersForEditAdd = async () => {
    if (!isViewMode || !isEditing) return
    setEligibleAddLoading(true)
    try {
      const params = {
        search: "",
        dispatched: false,
        status: "READY_FOR_DISPATCH,DISPATCH_PROCESS",
        limit: 500,
        page: 1,
        sortKey: "deliveryDate",
        sortOrder: "asc",
      }
      const instance = NetworkManager(API.ORDER.GET_ORDERS)
      const response = await instance.request({}, params)
      const payload = response?.data?.data
      const list = Array.isArray(payload?.data)
        ? payload.data
        : response?.data?.data?.data || response?.data?.data || []
      const existingKeys = new Set(getSelectedOrdersArray().map((o) => orderRowKey(o)))
      const eligible = list.filter((order) => {
        const oid = String(order?._id || order?.id || "")
        if (!oid) return false
        return !existingKeys.has(oid)
      })
      setEligibleAddOrders(eligible)
    } catch (err) {
      setEligibleAddOrders([])
      setError(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          "Failed to load eligible orders"
      )
    } finally {
      setEligibleAddLoading(false)
    }
  }

  const toggleAddOrderSelection = (orderId) => {
    setSelectedAddOrderIds((prev) => {
      const next = new Set(prev)
      if (next.has(orderId)) next.delete(orderId)
      else next.add(orderId)
      return next
    })
  }

  const setAddOrderTrayPick = (orderId, trayId) => {
    setAddOrderCavityById((prev) => {
      const next = new Map(prev)
      if (!trayId) next.delete(orderId)
      else next.set(orderId, trayId)
      return next
    })
  }

  const handleOrderCavityChange = async (order, rowKey, newTrayId) => {
    if (!rowKey || !newTrayId) return
    const origId = getOrderCavityIdFromRow(order)
    if (String(newTrayId) === String(origId)) return

    const newTray = cavities.find((c) => getId(c) === String(newTrayId))
    if (!newTray) {
      setError("Selected tray is invalid.")
      return
    }

    const oldLabel =
      getCavityLabelForDispatchOrder(order.details, cavities, getId) || "Not set"
    const newLabel = getTrayOptionLabel(newTray)

    if (
      typeof window !== "undefined" &&
      !window.confirm(`Change tray from "${oldLabel}" to "${newLabel}"? This updates the order.`)
    ) {
      return
    }

    setCavitySavingKey(rowKey)
    setError("")
    try {
      const instance = NetworkManager(API.ORDER.UPDATE_ORDER)
      await instance.request(buildOrderCavityPatch(order, newTrayId))

      const updatedOrder = {
        ...order,
        details: applyTrayToOrderDetails(order.details, newTray, getId),
      }

      const patchOrdersMap = (prev) => {
        const base =
          prev ??
          (selectedOrders ? new Map(selectedOrders) : new Map())
        return patchOrderInMap(base, rowKey, updatedOrder)
      }

      if (mode === "view" && isEditing) {
        setEditOrdersMap(patchOrdersMap)
      } else {
        setCreateOrdersMap(patchOrdersMap)
      }

      setFormData((prev) => {
        const updatedPlants = (prev.plants || []).map((p) => ({
          ...p,
          orders: (p.orders || []).map((o) =>
            orderRowKey(o) === rowKey ? updatedOrder : o
          ),
        }))
        return {
          ...prev,
          plants: withDispatchPlantFallback(
            syncPlantsWithAutoTargets(
              updatedPlants,
              orderQuantitiesRef.current,
              cavities,
              getId,
              plantCmsById
            ),
            updatedPlants
          ),
        }
      })

      Toast.success("Tray updated on order.")
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          "Failed to update order tray"
      )
    } finally {
      setCavitySavingKey("")
    }
  }

  const handleConfirmAddOrders = async () => {
    if (!dispatchData?._id || selectedAddOrderIds.size === 0) return
    if (!addOrderShadeId) {
      setError("Please select a shade before adding orders.")
      return
    }
    const shade = shades.find((s) => getId(s) === addOrderShadeId)
    if (!shade) {
      setError("Selected shade is invalid.")
      return
    }

    setAddOrderLoading(true)
    setError("")
    let addedCount = 0
    let skippedNoCavity = 0
    const nextMap = new Map(editOrdersMap || selectedOrders || new Map())

    try {
      const selectedOrdersToAdd = eligibleAddOrders.filter((o) =>
        selectedAddOrderIds.has(String(o?._id || o?.id || ""))
      )
      for (const order of selectedOrdersToAdd) {
        const orderId = String(order?._id || order?.id || "")
        const row = mapOrderToDispatchRow(order)
        const rowKey = orderRowKey(row)
        if (!orderId || !rowKey) continue
        if (nextMap.has(rowKey)) continue

        let cavityId =
          row?.details?.cavityId ||
          getCavityIdString(row?.details?.cavity) ||
          getCavityIdString(order?.cavity) ||
          addOrderCavityById.get(orderId) ||
          ""
        if (!cavityId) {
          skippedNoCavity += 1
          continue
        }

        const hadCavityOnOrder = Boolean(
          getCavityIdString(order?.cavity) ||
            getCavityIdString(row?.details?.cavity)
        )
        if (!hadCavityOnOrder) {
          const tray = cavities.find((c) => getId(c) === String(cavityId))
          if (!tray) {
            skippedNoCavity += 1
            continue
          }
          await NetworkManager(API.ORDER.UPDATE_ORDER).request(
            buildOrderCavityPatch(row, cavityId)
          )
          row.details = applyTrayToOrderDetails(row.details, tray, getId)
        }

        const dispatchQuantity = Number(row?.details?.remainingPlants ?? row?.quantity ?? 0)
        if (dispatchQuantity <= 0) continue

        const instance = NetworkManager(API.DISPATCHED.ADD_ORDER_TO_DISPATCH)
        await instance.request(
          {
            orderId,
            dispatchQuantity,
            cavityId,
            shadeId: addOrderShadeId,
            shadeName: shade?.name || "",
          },
          [dispatchData._id]
        )
        nextMap.set(rowKey, row)
        addedCount += 1
      }

      setEditOrdersMap(nextMap)
      await refreshDispatchViewData()
      setSelectedAddOrderIds(new Set())
      setAddOrderCavityById(new Map())
      setAddOrderSearch("")
      setAddOrderDialogOpen(false)
      if (addedCount > 0) {
        Toast.success(`${addedCount} order${addedCount > 1 ? "s" : ""} added to dispatch.`)
      }
      if (skippedNoCavity > 0) {
        setError(
          `${skippedNoCavity} selected order${skippedNoCavity > 1 ? "s were" : " was"} skipped — select a tray for orders missing cavity.`
        )
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          "Failed to add selected orders"
      )
    } finally {
      setAddOrderLoading(false)
    }
  }

  useEffect(() => {
    if (!open || mode === "view") {
      setLinkedAgriBlockedBy([])
      setLinkedAgriCheckLoading(false)
      return
    }

    const selectedOrdersArray = getSelectedOrdersArray()
    const orderIds = selectedOrdersArray.map((order) => orderRowKey(order)).filter(Boolean)
    if (!orderIds.length) {
      setLinkedAgriBlockedBy([])
      return
    }

    let mounted = true
    const CHUNK = 25
    const timer = window.setTimeout(() => {
      const loadLinkedAgriGuard = async () => {
        try {
          setLinkedAgriCheckLoading(true)
          const instance = NetworkManager(API.INVENTORY.GET_DISPATCH_LOAD_STATUS)
          const blockedBy = []
          for (let i = 0; i < orderIds.length; i += CHUNK) {
            if (!mounted) return
            const slice = orderIds.slice(i, i + CHUNK)
            const response = await instance.request({ orderIds: slice })
            const part = Array.isArray(response?.data?.data?.blockedBy)
              ? response.data.data.blockedBy
              : []
            blockedBy.push(...part)
          }
          if (mounted) {
            setLinkedAgriBlockedBy(blockedBy)
          }
        } catch (error) {
          if (mounted) {
            setLinkedAgriBlockedBy([])
          }
        } finally {
          if (mounted) setLinkedAgriCheckLoading(false)
        }
      }
      void loadLinkedAgriGuard()
    }, 200)

    return () => {
      mounted = false
      window.clearTimeout(timer)
    }
  }, [open, mode, selectedOrders, isEditing, editOrdersMap])

  const getShades = async () => {
    try {
      const instance = NetworkManager(API.SHADE.GET_SHADES)
      const response = await instance.request({}, {})
      if (response.data?.data) {
        setShades(response.data.data.data)
      }
    } catch (error) {
      console.error("Error fetching shades:", error)
    }
  }

  const getCavities = async () => {
    try {
      const instance = NetworkManager(API.TRAY.GET_TRAYS)
      const response = await instance.request({}, {})
      if (response.data?.data) {
        setCavities(response.data.data.data)
      }
    } catch (error) {
      console.error("Error fetching cavities:", error)
    }
  }

  const getPlantCms = async () => {
    try {
      const instance = NetworkManager(API.plantCms.GET_PLANTS)
      const response = await instance.request({}, {})
      const list = response.data?.data?.data || response.data?.data || []
      const map = new Map()
      for (const p of Array.isArray(list) ? list : []) {
        const id = String(p?._id || p?.id || "")
        if (id) map.set(id, p)
      }
      setPlantCmsById(map)
    } catch (error) {
      console.error("Error fetching plants for free/crate:", error)
    }
  }

  // Validation
  const validateForm = () => {
    setError("")

    const selectedOrdersArray = getSelectedOrdersArray()
    if (selectedOrdersArray.length > 0) {
      const repaired = repairDispatchOrderQuantities(
        dispatchData || { orderDispatchDetails: [] },
        selectedOrdersArray,
        orderQuantitiesRef.current,
        savedDispatchQtyRef.current
      )
      orderQuantitiesRef.current = repaired
      setOrderQuantities(repaired)
    }

    if (mode !== "view" && !fleetAssignment.ownerId) {
      throw new Error("Please select an owner")
    }

    // Removing every order deletes the dispatch — no plant/driver validation needed.
    if (mode === "view" && selectedOrdersArray.length === 0) {
      return true
    }

    if (!formData.driverName && !fleetAssignment.driverId) {
      throw new Error("Please select a driver")
    }
    if (!formData.vehicleName && !fleetAssignment.vehicleId) {
      throw new Error("Please select a vehicle")
    }

    // Validate order quantities
    for (const order of selectedOrdersArray) {
      const orderId = orderRowKey(order)
      const dispatchQty = resolveDispatchQtyForOrder(
        order,
        orderQuantitiesRef.current,
        savedDispatchQtyRef.current
      )
      const orderTotal = Number(order.quantity) || 0
      const remainingQty = orderRemainingForDispatch(order)

      if (dispatchQty <= 0) {
        throw new Error(`Dispatch quantity for order #${order.order} must be greater than 0`)
      }

      if (mode === "view" && isEditing) {
        const maxAllowed = getMaxDispatchQty(remainingQty, dispatchExtraQty, {
          isEditMode: true,
          savedDispatchQty: savedDispatchQtyRef.current.get(orderId) ?? 0,
        })
        const minLoaded = orderShedLoadedMap.get(orderId) ?? 0
        if (dispatchQty < minLoaded) {
          throw new Error(
            `Dispatch quantity (${dispatchQty}) is below ${minLoaded} plants already loaded from shed for order #${order.order}`
          )
        }
        if (dispatchQty > maxAllowed) {
          throw new Error(
            `Dispatch quantity (${dispatchQty}) exceeds allowed quantity (${maxAllowed}) for order #${order.order}`
          )
        }
      } else if (mode === "view") {
        if (orderTotal > 0 && dispatchQty > orderTotal) {
          throw new Error(
            `Dispatch quantity (${dispatchQty}) cannot exceed order quantity (${orderTotal}) for order #${order.order}`
          )
        }
      } else {
        const maxAllowed = getMaxDispatchQty(remainingQty, dispatchExtraQty, {
          isEditMode: mode === "view" && isEditing,
          savedDispatchQty: savedDispatchQtyRef.current.get(orderId) ?? 0,
        })
        if (dispatchQty > maxAllowed) {
          const zeroRemainingHint =
            remainingQty <= 0
              ? " — this order has 0 plants remaining (may already be fully dispatched)"
              : ""
          throw new Error(
            `Dispatch quantity (${dispatchQty}) exceeds allowed quantity (${maxAllowed}) for order #${order.order}${zeroRemainingHint}${dispatchExtraQty > 0 ? ` (+${dispatchExtraQty} extra-plant allowance)` : ""}`
          )
        }
      }
    }

    const plantsToValidate = withDispatchPlantFallback(
      syncPlantsWithAutoTargets(
        formData.plants,
        orderQuantitiesRef.current,
        cavities,
        getId,
        plantCmsById
      ),
      formData.plants
    )

    // Edit: allow driver/vehicle/details save even when plants cannot re-sync from API shape.
    if (!plantsToValidate.length) {
      if (mode === "view") return true
      throw new Error("No plants on this dispatch.")
    }

    for (const order of selectedOrdersArray) {
      if (!getOrderCavityKey(order)) {
        throw new Error(
          `Order #${order.order} has no cavity/tray — set tray on the order first`,
        )
      }
    }

    plantsToValidate.forEach((plant) => {
      if (!plant.quantity || plant.quantity <= 0) {
        throw new Error(`Plant quantity must be greater than 0 for ${plant.name}`)
      }
      if (!plant.cavityGroups?.length) {
        throw new Error(
          `Could not calculate crates for ${plant.name}. Check order cavity/tray.`,
        )
      }
    })

    return true
  }

  // Data transformation
  const transformDispatchData = (formData, selectedOrders) => {
    const selectedOrdersArray = getSelectedOrdersArray()
    const orderIds = selectedOrdersArray.map((order) => getOrderId(order))
    const syncedPlants = withDispatchPlantFallback(
      syncPlantsWithAutoTargets(
        formData.plants,
        orderQuantitiesRef.current,
        cavities,
        getId,
        plantCmsById
      ),
      formData.plants
    )

    let selectedDriver = fleetAssignment.driverId
      ? fleetDrivers.find((d) => getId(d) === fleetAssignment.driverId)
      : null
    if (!selectedDriver && formData.driverName) {
      const driverDisplayName = formData.driverName.includes("(")
        ? formData.driverName.split(" (")[0].trim()
        : formData.driverName.trim()
      selectedDriver = fleetDrivers.find((d) => (d.name || "").trim() === driverDisplayName)
    }

    const formattedDriverName = selectedDriver
      ? formatFleetDriverLabel(selectedDriver)
      : formData.driverName

    const driverMobile =
      selectedDriver?.mobile?.toString?.() ||
      selectedDriver?.phoneNumber?.toString?.() ||
      ""

    const selectedVehicle = fleetAssignment.vehicleId
      ? fleetVehicles.find((v) => getId(v) === fleetAssignment.vehicleId)
      : fleetVehicles.find((v) => (v.name || "") === (formData.vehicleName || ""))

    const vehicleNameOut = selectedVehicle?.name || formData.vehicleName
    
    // Map plants to their orders to group crate information
    const plantsByOrder = new Map()
    syncedPlants?.forEach(plant => {
      plant.orders?.forEach(order => {
        const k = orderRowKey(order)
        if (k && !plantsByOrder.has(k)) {
          plantsByOrder.set(k, plant)
        }
      })
    })
    
    // Prepare order dispatch details with quantities, driver info, vehicle info, and crates
    const orderDispatchDetails = selectedOrdersArray.map(order => {
      const orderId = getOrderId(order)
      const rowKey = orderRowKey(order)
      const dispatchQty = resolveDispatchQtyForOrder(
        order,
        orderQuantitiesRef.current,
        savedDispatchQtyRef.current
      )
      const remainingQty = orderRemainingForDispatch(order)
      const plantForOrder = plantsByOrder.get(rowKey)
      
      // Calculate crate details for this specific order based on its dispatch quantity
      const cratesForOrder = []
      if (plantForOrder?.cavityGroups && dispatchQty > 0) {
        const orderCavityKey = getOrderCavityKey(order)
        let matchingCavityGroup = plantForOrder.cavityGroups.find(
          (group) => cavityKey(group.cavity) === orderCavityKey
        )
        if (!matchingCavityGroup && plantForOrder.cavityGroups.length === 1) {
          matchingCavityGroup = plantForOrder.cavityGroups[0]
        }

        if (matchingCavityGroup?.cavitySize && matchingCavityGroup?.numberPerCrate) {
          const built = buildCratesPayloadForQuantity({
            dispatchQuantity: dispatchQty,
            cavityId: matchingCavityGroup.cavity,
            cavityName: matchingCavityGroup.cavityName,
            cavitySize: matchingCavityGroup.cavitySize,
            numberPerCrate: matchingCavityGroup.numberPerCrate,
            freePlantsPerCrate:
              matchingCavityGroup.freePlantsPerCrate ??
              plantForOrder.freePlantsPerCrate ??
              0,
          })
          if (built) cratesForOrder.push(built)
        }
      }
      
      return {
        orderId: orderId,
        dispatchQuantity: dispatchQty,
        remainingAfterDispatch: remainingQty - dispatchQty,
        isPartialDispatch: dispatchQty < remainingQty,
        driverName: formattedDriverName,
        driverMobile,
        vehicleName: vehicleNameOut,
        crates: cratesForOrder
      }
    })
    
    const plantsDetails = syncedPlants?.map((plant) => {
      const firstOrder = plant.orders?.[0]?.details

      // Transform cavity groups into the expected API format
      const pickupDetailsList = []
      const cratesList = []

      ;(plant.cavityGroups || []).forEach((cavityGroup) => {
        if (!cavityGroup.cavity) return

        // Process pickup details for this cavity
        cavityGroup.pickupDetails?.forEach((detail) => {
          if (!detail.shade || Number(detail.quantity) <= 0) return

          pickupDetailsList.push({
            shade: detail.shade,
            shadeName: detail.shadeName || "",
            quantity: Number(detail.quantity),
            cavity: cavityGroup.cavity,
            cavityName: cavityGroup.cavityName,
            ...(detail.batchId ? { batchId: detail.batchId } : {}),
            ...(detail.batchNumber ? { batchNumber: detail.batchNumber } : {}),
            ...(detail.plantOutwardId ? { plantOutwardId: detail.plantOutwardId } : {}),
            ...(detail.secondaryInwardId ? { secondaryInwardId: detail.secondaryInwardId } : {}),
            ...(detail.secondaryInwardDate != null
              ? { secondaryInwardDate: detail.secondaryInwardDate }
              : {}),
            ...(detail.pollyhouseMatched ? { pollyhouseMatched: detail.pollyhouseMatched } : {}),
          })
        })

        // Process crates for this cavity. plantCount is pack qty (order + free).
        const billedQty = Number(cavityGroup.billedQuantity) || 0
        const packed =
          billedQty > 0 && cavityGroup.cavitySize && cavityGroup.numberPerCrate
            ? buildCratesPayloadForQuantity({
                dispatchQuantity: billedQty,
                cavityId: cavityGroup.cavity,
                cavityName: cavityGroup.cavityName,
                cavitySize: cavityGroup.cavitySize,
                numberPerCrate: cavityGroup.numberPerCrate,
                freePlantsPerCrate:
                  cavityGroup.freePlantsPerCrate ?? plant.freePlantsPerCrate ?? 0,
              })
            : null
        if (packed) {
          cratesList.push(packed)
        } else if (cavityGroup.crates && cavityGroup.crates.length > 0) {
          const totalCrateCount = cavityGroup.crates.reduce(
            (sum, crate) => sum + (crate.numberOfCrates || 0),
            0
          )

          const totalPlantCount = cavityGroup.crates.reduce(
            (sum, crate) => sum + Number(crate.quantity || 0),
            0
          )

          const crateDetails = cavityGroup.crates
            .map((crate) => ({
              crateCount: crate.numberOfCrates || 0,
              plantCount: Number(crate.quantity || 0)
            }))
            .filter((detail) => detail.crateCount > 0)

          if (crateDetails.length > 0) {
            cratesList.push({
              cavity: cavityGroup.cavity,
              cavityName: cavityGroup.cavityName,
              crateCount: totalCrateCount,
              plantCount: totalPlantCount,
              crateDetails: crateDetails
            })
          }
        }
      })

      return {
        name: plant.name,
        id: plant.id,
        plantId:
          resolveMongoId(firstOrder?.plantID) ||
          resolveMongoId(plant.plantId) ||
          resolveMongoId(plant.id) ||
          "",
        subTypeId:
          resolveMongoId(firstOrder?.plantSubtypeID) ||
          resolveMongoId(plant.subTypeId) ||
          "",
        quantity: plant.quantity,
        totalPlants:
          pickupDetailsList.length > 0
            ? pickupDetailsList.reduce((sum, detail) => sum + Number(detail.quantity), 0)
            : Number(plant.quantity) || 0,
        pickupDetails: pickupDetailsList,
        crates: cratesList
      }
    })

    const exp = String(expectedNursery || "").trim().toUpperCase()
    const vehicleNumberOut =
      selectedVehicle?.number != null
        ? String(selectedVehicle.number).trim()
        : selectedVehicle?.vehicleNumber != null
          ? String(selectedVehicle.vehicleNumber).trim()
          : ""

    return {
      name: formData.name?.trim() || "",
      driverName: formattedDriverName,
      driverMobile,
      vehicleName: vehicleNameOut,
      vehicleNumber: vehicleNumberOut,
      vehicleId: fleetAssignment.vehicleId || null,
      driverId: fleetAssignment.driverId || null,
      ownerId: fleetAssignment.ownerId || null,
      routeNotes: fleetAssignment.routeNotes || "",
      driverRemark: fleetAssignment.driverRemark || "",
      vehicleRemark: fleetAssignment.vehicleRemark || "",
      orderIds: orderIds,
      orderDispatchDetails: orderDispatchDetails,
      plantsDetails: plantsDetails,
      ...(exp ? { expectedNursery: exp } : {})
    }
  }

  // Handlers
  const handleSubmit = async () => {
    setLoading(true)
    try {
      validateForm()
      const payload = transformDispatchData(formData, selectedOrders)
      if (readyDispatchGroupId) {
        payload.readyDispatchGroupId = readyDispatchGroupId
      }
      if (linkedAgriBlockedBy.length > 0) {
        payload.autoMarkLinkedAgriLoaded = true
      }
      console.log("[DispatchForm] Creating dispatch with payload:", payload)
      const instance = NetworkManager(API.DISPATCHED.CREATE_TRAY)
      const response = await instance.request(payload)
      if (response.data) {
        await syncDispatchOrderGiftLines(giftDraftsByOrder)
        console.log("[DispatchForm] Dispatch created successfully:", response.data)
        // Trigger refresh of parent components
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("dispatchCreated"))
        }
        onDispatchSuccess?.({
          orderIds: payload.orderIds,
          driverName: payload.driverName,
          vehicleName: payload.vehicleName,
          driverMobile: payload.driverMobile,
        })
        onClose()
      }
    } catch (error) {
      const apiMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Error creating dispatch"
      console.error("[DispatchForm] Failed to create dispatch", {
        message: apiMessage,
        status: error?.response?.status,
        responseData: error?.response?.data,
        validationError: error?.name === "Error" ? error?.message : null,
      })
      setError(apiMessage)
    } finally {
      setLoading(false)
    }
  }

  const handleAddCavityGroup = (plantIndex) => {
    setFormData((prev) => {
      const updatedPlants = [...prev.plants]
      if (!updatedPlants[plantIndex].cavityGroups) {
        updatedPlants[plantIndex].cavityGroups = []
      }

      // Get the plant's orders to check for cavity information
      const plant = updatedPlants[plantIndex]
      const plantOrders = plant.orders || []
      
      // Extract unique cavity IDs from all orders for this plant
      const cavityIds = new Set()
      const cavityDetails = new Map()
      const cavityQuantities = new Map() // Track quantity per cavity
      
      plantOrders.forEach(order => {
        const cavityId =
          cavityKey(order.details?.cavityId) ||
          cavityKey(
            order.details?.cavity && typeof order.details.cavity === "object"
              ? order.details.cavity._id ?? order.details.cavity.id
              : order.details?.cavity
          )
        const cavityName =
          getCavityLabelForDispatchOrder(order.details, cavities, getId) ||
          "" ||
          ""
        const rowKey = orderRowKey(order)

        if (cavityId) {
          cavityIds.add(cavityId)
          if (!cavityDetails.has(cavityId)) {
            cavityDetails.set(cavityId, { id: cavityId, name: cavityName })
          }

          // Calculate dispatched quantity for this cavity
          const dispatchQty = resolveDispatchQtyForOrder(
            order,
            orderQuantities,
            savedDispatchQtyRef.current
          )
          const currentQty = cavityQuantities.get(cavityId) || 0
          cavityQuantities.set(cavityId, currentQty + dispatchQty)
        }
      })
      
      // Auto-select cavity if:
      // 1. All orders have the same cavity (cavityIds size is 1)
      // 2. This cavity is not already selected in another cavity group
      let autoSelectedCavity = ""
      let autoSelectedCavityName = ""
      let autoFilledQuantity = 0
      
      if (cavityIds.size === 1) {
        const [singleCavityId] = Array.from(cavityIds)
        const isAlreadySelected = updatedPlants[plantIndex].cavityGroups?.some(
          (group) => cavityKey(group.cavity) === cavityKey(singleCavityId)
        )
        
        if (!isAlreadySelected) {
          autoSelectedCavity = singleCavityId
          autoSelectedCavityName = cavityDetails.get(singleCavityId)?.name || ""
          autoFilledQuantity = cavityQuantities.get(singleCavityId) || 0
        }
      }

      const newCavityGroup = {
        cavity: autoSelectedCavity,
        cavityName: autoSelectedCavityName,
        pickupDetails: [],
        crates: [],
        autoSelected: !!autoSelectedCavity // Track if cavity was auto-selected
      }
      
      // If cavity is auto-selected, initialize with one pickup detail
      if (autoSelectedCavity) {
          const selectedCavity = cavities.find((c) => getId(c) === String(autoSelectedCavity))
        if (selectedCavity) {
          newCavityGroup.cavitySize = selectedCavity.cavity || 1
          newCavityGroup.numberPerCrate = selectedCavity.numberPerCrate || 1
          newCavityGroup.pickupDetails = [{
            shade: "",
            quantity: autoFilledQuantity, // Auto-fill with dispatched quantity
            cavity: autoSelectedCavity,
            cavityName: autoSelectedCavityName,
            batchId: "",
            batchNumber: "",
            plantOutwardId: "",
            secondaryInwardId: "",
            secondaryInwardDate: null,
            pollyhouseMatched: "",
          }]
          
          if (autoFilledQuantity > 0) {
            newCavityGroup.crates = buildDisplayCrateLines(
              autoFilledQuantity,
              selectedCavity.cavity,
              selectedCavity.numberPerCrate
            )
          }
        }
      }

      updatedPlants[plantIndex].cavityGroups.push(newCavityGroup)

      return { ...prev, plants: updatedPlants }
    })
  }

  const handleCavityChange = (plantIndex, groupIndex, value) => {
    setFormData((prev) => {
      const updatedPlants = [...prev.plants]
      const selectedCavity = cavities.find((cavity) => getId(cavity) === String(value))

      // Check if this cavity is already selected in another group
      const isDuplicate = updatedPlants[plantIndex].cavityGroups.some(
        (group, idx) => idx !== groupIndex && String(group.cavity) === String(value)
      )

      if (isDuplicate) {
        setError(
          `Cavity ${selectedCavity?.name} is already selected. Please choose a different cavity.`
        )
        return prev
      }

      const cavitySize = selectedCavity?.cavity || 1
      const numberPerCrate = selectedCavity?.numberPerCrate || 1

      updatedPlants[plantIndex].cavityGroups[groupIndex] = {
        ...updatedPlants[plantIndex].cavityGroups[groupIndex],
        cavity: value,
        cavityName: selectedCavity?.name || "",
        cavitySize: cavitySize,
        numberPerCrate: numberPerCrate
      }

      // Reset pickup details whenever cavity changes, and ensure they have the cavity reference
      updatedPlants[plantIndex].cavityGroups[groupIndex].pickupDetails = [
        {
          shade: "",
          quantity: 0,
          cavity: value,
          cavityName: selectedCavity?.name || "",
          batchId: "",
          batchNumber: "",
          plantOutwardId: "",
          secondaryInwardId: "",
          secondaryInwardDate: null,
          pollyhouseMatched: "",
        }
      ]

      // Reset crates
      updatedPlants[plantIndex].cavityGroups[groupIndex].crates = []

      return { ...prev, plants: updatedPlants }
    })
  }

  const handleDeleteCavityGroup = (plantIndex, groupIndex) => {
    setFormData((prev) => {
      const updatedPlants = [...prev.plants]
      updatedPlants[plantIndex].cavityGroups = updatedPlants[plantIndex].cavityGroups.filter(
        (_, index) => index !== groupIndex
      )
      return { ...prev, plants: updatedPlants }
    })
  }

  const handleAddPickupDetail = (plantIndex, groupIndex) => {
    setFormData((prev) => {
      const updatedPlants = [...prev.plants]
      const cavityGroup = updatedPlants[plantIndex].cavityGroups[groupIndex]

      // Add the new pickup detail with cavity reference
      cavityGroup.pickupDetails.push({
        shade: "",
        quantity: 0,
        cavity: cavityGroup.cavity,
        cavityName: cavityGroup.cavityName,
        batchId: "",
        batchNumber: "",
        plantOutwardId: "",
        secondaryInwardId: "",
        secondaryInwardDate: null,
        pollyhouseMatched: "",
      })

      return { ...prev, plants: updatedPlants }
    })
  }

  const handlePickupDetailChange = (plantIndex, groupIndex, detailIndex, field, value) => {
    setFormData((prev) => {
      const updatedPlants = [...prev.plants]
      const cavityGroup = updatedPlants[plantIndex].cavityGroups[groupIndex]

      if (field === "shade") {
        const selectedShade = shades.find((shade) => getId(shade) === String(value))
        cavityGroup.pickupDetails[detailIndex][field] = value
        cavityGroup.pickupDetails[detailIndex].shadeName = selectedShade?.name || ""

        // Make sure each pickup detail has the cavity reference
        cavityGroup.pickupDetails[detailIndex].cavity = cavityGroup.cavity
        cavityGroup.pickupDetails[detailIndex].cavityName = cavityGroup.cavityName
        if (!value) {
          clearPickupBatchMetaOnDetail(cavityGroup.pickupDetails[detailIndex])
        }
      } else {
        cavityGroup.pickupDetails[detailIndex][field] = value
      }

      // Recalculate crates based on the total pickup quantity for this cavity
      const totalQuantity = cavityGroup.pickupDetails.reduce(
        (sum, detail) => sum + Number(detail.quantity),
        0
      )

      if (totalQuantity > 0 && cavityGroup.cavitySize && cavityGroup.numberPerCrate) {
        cavityGroup.crates = buildDisplayCrateLines(
          totalQuantity,
          cavityGroup.cavitySize,
          cavityGroup.numberPerCrate
        )
      } else {
        cavityGroup.crates = []
      }

      return { ...prev, plants: updatedPlants }
    })
  }

  const handleShadeSelectWithBatchLookup = async (
    plantIndex,
    groupIndex,
    detailIndex,
    shadeId,
    plant,
    cavityGroup
  ) => {
    handlePickupDetailChange(plantIndex, groupIndex, detailIndex, "shade", shadeId)
    const loadKey = `${plantIndex}-${groupIndex}-${detailIndex}`
    if (!shadeId) {
      setPickupBatchLoadingKey("")
      return
    }
    const firstDetails = plant?.orders?.[0]?.details
    const plantCmsId = resolveMongoId(firstDetails?.plantID) || resolveMongoId(plant?.id)
    const plantSubtypeId = resolveMongoId(firstDetails?.plantSubtypeID)
    if (!plantCmsId || !plantSubtypeId) {
      return
    }
    const selectedShade = shades.find((s) => getId(s) === String(shadeId))
    const tray = cavities.find((c) => getId(c) === String(cavityGroup.cavity))
    const trayCavity = tray != null && tray.cavity != null ? Number(tray.cavity) : null
    setPickupBatchLoadingKey(loadKey)
    try {
      const inst = NetworkManager(API.PLANT_OUTWARD.FARMER_DISPATCH_PICKUP_BATCH_SUGGESTIONS)
      const res = await inst.request(
        {},
        {
          plantCmsId,
          plantSubtypeId,
          shadeName: selectedShade?.name || "",
          shadeNumber: selectedShade?.number || "",
          ...(trayCavity != null && Number.isFinite(trayCavity) && trayCavity > 0
            ? { trayCavity }
            : {}),
        }
      )
      const payload = res?.data?.data ?? res?.data
      const rec = payload?.recommended
      setFormData((prev) => {
        const plants = prev.plants.map((p, pi) => {
          if (pi !== plantIndex) return p
          return {
            ...p,
            cavityGroups: p.cavityGroups.map((g, gi) => {
              if (gi !== groupIndex) return g
              return {
                ...g,
                pickupDetails: g.pickupDetails.map((d, di) => {
                  if (di !== detailIndex) return d
                  if (String(d.shade) !== String(shadeId)) return d
                  const next = { ...d }
                  if (rec) applyRecommendedBatchToDetail(next, rec)
                  else clearPickupBatchMetaOnDetail(next)
                  return next
                }),
              }
            }),
          }
        })
        return { ...prev, plants }
      })
    } catch {
      setFormData((prev) => {
        const plants = prev.plants.map((p, pi) => {
          if (pi !== plantIndex) return p
          return {
            ...p,
            cavityGroups: p.cavityGroups.map((g, gi) => {
              if (gi !== groupIndex) return g
              return {
                ...g,
                pickupDetails: g.pickupDetails.map((d, di) => {
                  if (di !== detailIndex) return d
                  if (String(d.shade) !== String(shadeId)) return d
                  const next = { ...d }
                  clearPickupBatchMetaOnDetail(next)
                  return next
                }),
              }
            }),
          }
        })
        return { ...prev, plants }
      })
    } finally {
      setPickupBatchLoadingKey("")
    }
  }

  const handleDeletePickupDetail = (plantIndex, groupIndex, detailIndex) => {
    setFormData((prev) => {
      const updatedPlants = [...prev.plants]
      const pickupDetails = updatedPlants[plantIndex].cavityGroups[groupIndex].pickupDetails

      if (pickupDetails.length === 1) {
        return prev
      }

      updatedPlants[plantIndex].cavityGroups[groupIndex].pickupDetails = pickupDetails.filter(
        (_, index) => index !== detailIndex
      )

      return { ...prev, plants: updatedPlants }
    })
  }

  const togglePlantExpansion = (plantId) => {
    setExpandedPlants((prev) => ({
      ...prev,
      [plantId]: !prev[plantId]
    }))
  }

  // Handle order quantity change
  const clearQtyDraft = (rowKey) => {
    if (!Object.prototype.hasOwnProperty.call(qtyDraftsRef.current, rowKey)) return
    const next = { ...qtyDraftsRef.current }
    delete next[rowKey]
    qtyDraftsRef.current = next
    setQtyDrafts(next)
  }

  const handleOrderQuantityChange = (
    changedOrderId,
    newQuantity,
    maxQuantity,
    minQuantity = 0
  ) => {
    qtyTouchedRef.current = true
    const chKey = String(changedOrderId ?? "")
    if (newQuantity === "" || newQuantity === undefined || newQuantity === null) {
      setOrderQuantities((prev) => {
        const updated = new Map(prev)
        updated.delete(chKey)
        orderQuantitiesRef.current = updated
        return updated
      })
      return
    }

    const qty = Math.max(
      minQuantity,
      Math.min(Number(newQuantity) || 0, maxQuantity)
    )

    setOrderQuantities((prev) => {
      const updated = new Map(prev)
      updated.set(chKey, qty)
      orderQuantitiesRef.current = updated
      return updated
    })

    setFormData((prev) => {
      const selectedOrdersArray = getSelectedOrdersArray()
      const plantGroups = selectedOrdersArray?.reduce((acc, order) => {
        const plantId = order.details?.plantID
        const plantSubtypeId = order.details?.plantSubtypeID
        const key = `${plantId}_${plantSubtypeId}`
        const rk = orderRowKey(order)

        const dispatchQty =
          rk === chKey
            ? qty
            : (orderQuantitiesRef.current.get(rk) || order.quantity || 0)

        if (!acc[key]) {
          acc[key] = {
            id: plantId,
            name: order.plantType,
            quantity: dispatchQty,
            cavityGroups: [],
            orders: []
          }
        } else {
          acc[key].quantity += dispatchQty
        }

        acc[key].orders.push(order)
        return acc
      }, {})

      const plants = syncPlantsWithAutoTargets(
        Object.values(plantGroups),
        orderQuantitiesRef.current,
        cavities,
        getId,
        plantCmsById
      )

      return {
        ...prev,
        plants
      }
    })
  }

  /** Drop an order from this dispatch while editing (saved via PATCH; backend reverts order to ready queue). */
  const handleRemoveOrderFromDispatch = (rowKey) => {
    if (!rowKey || mode !== "view" || !isEditing) return
    setEditOrdersMap((prev) => {
      const base = prev != null ? prev : selectedOrders ? new Map(selectedOrders) : new Map()
      const next = new Map(base)
      next.delete(rowKey)
      return next
    })
    const nextQty = new Map(orderQuantitiesRef.current)
    nextQty.delete(rowKey)
    orderQuantitiesRef.current = nextQty
    setOrderQuantities(nextQty)
    savedDispatchQtyRef.current.delete(rowKey)
    setFormData((prev) => {
      const nextPlants = (prev.plants || [])
        .map((p) => ({
          ...p,
          orders: (p.orders || []).filter((o) => orderRowKey(o) !== rowKey),
        }))
        .filter((p) => (p.orders || []).length > 0)
        .map((p) => {
          const po = p.orders || []
          const q = po.reduce((sum, o) => {
            const k = orderRowKey(o)
            const v = nextQty.get(k)
            return sum + (v !== undefined ? Number(v) : Number(o.quantity) || 0)
          }, 0)
          return { ...p, quantity: q }
        })
      const synced = withDispatchPlantFallback(
        syncPlantsWithAutoTargets(nextPlants, nextQty, cavities, getId, plantCmsById),
        nextPlants
      )
      return { ...prev, plants: synced }
    })
  }

  useEffect(() => {
    getShades()
    getCavities()
    getPlantCms()
  }, [])

  useEffect(() => {
    if (!open || !cavities?.length || isEditing) return
    setFormData((prev) => {
      if (!prev.plants?.length) return prev
      return {
        ...prev,
        plants: withDispatchPlantFallback(
          syncPlantsWithAutoTargets(
            prev.plants,
            orderQuantitiesRef.current,
            cavities,
            getId,
            plantCmsById
          ),
          prev.plants
        ),
      }
    })
  }, [cavities, open, orderQuantities, isEditing])

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const inst = NetworkManager(API.NURSERY_SITE.LIST)
        const res = await inst.request({}, { activeOnly: "true" })
        const raw = res?.data?.data
        if (!cancelled) setNurserySites(Array.isArray(raw) ? raw : [])
      } catch {
        if (!cancelled) setNurserySites([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open])

  useEffect(() => {
    if (!open) {
      setIsEditing(false)
      setEditOrdersMap(null)
      qtyTouchedRef.current = false
      qtyDraftsRef.current = {}
      setQtyDrafts({})
      setEligibleAddOrders([])
      setAddOrderDialogOpen(false)
      setSelectedAddOrderIds(new Set())
      setAddOrderSearch("")
      setAddOrderShadeId("")
      setError("")
      setFleetAssignment(emptyFleetAssignment())
      setFleetDrivers([])
      setFleetVehicles([])
      createInitKeyRef.current = ""
    }
  }, [open])

  useEffect(() => {
    if (!open || !readyDispatchGroupId) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const inst = NetworkManager(API.READY_DISPATCH_GROUP.GET_BY_ID)
        const res = await inst.request({}, { pathParams: [String(readyDispatchGroupId)] })
        const g = res?.data?.data
        if (cancelled || !g) return
        const ownerId = getId(g.ownerId)
        const driverId = getId(g.driverId)
        const vehicleId = getId(g.vehicleId)
        setFleetAssignment({
          ownerId,
          driverId,
          vehicleId,
          routeNotes: g.routeNotes || "",
          driverRemark: g.driverRemark || "",
          vehicleRemark: g.vehicleRemark || "",
        })
        const runName = (g.notes || "").trim() || g.groupCode || ""
        if (runName) {
          setFormData((prev) => ({ ...prev, name: runName }))
        }
        if (g.driverName || g.vehicleName) {
          setFormData((prev) => ({
            ...prev,
            driverName: g.driverName || prev.driverName,
            vehicleName: g.vehicleName || prev.vehicleName,
          }))
        }
      } catch (e) {
        console.error("Failed to load ready dispatch group", e)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, readyDispatchGroupId])

  const initialFleetVehicleId = initialFleet?.vehicleId ? String(initialFleet.vehicleId) : ""
  const initialFleetOwnerId = initialFleet?.ownerId ? String(initialFleet.ownerId) : ""
  const initialFleetDriverId = initialFleet?.driverId ? String(initialFleet.driverId) : ""
  const initialFleetDriverName = initialFleet?.driverName || ""
  const initialFleetVehicleName = initialFleet?.vehicleName || ""
  const initialFleetRouteNotes = initialFleet?.routeNotes || ""
  const initialFleetDriverRemark = initialFleet?.driverRemark || ""
  const initialFleetVehicleRemark = initialFleet?.vehicleRemark || ""

  useEffect(() => {
    if (!open || mode === "view" || !initialFleetVehicleId) return
    setFleetAssignment({
      ownerId: initialFleetOwnerId,
      driverId: initialFleetDriverId,
      vehicleId: initialFleetVehicleId,
      routeNotes: initialFleetRouteNotes,
      driverRemark: initialFleetDriverRemark,
      vehicleRemark: initialFleetVehicleRemark,
    })
    setFormData((prev) => ({
      ...prev,
      ...(initialFleetDriverName ? { driverName: initialFleetDriverName } : {}),
      ...(initialFleetVehicleName ? { vehicleName: initialFleetVehicleName } : {}),
    }))
  }, [
    open,
    mode,
    initialFleetVehicleId,
    initialFleetOwnerId,
    initialFleetDriverId,
    initialFleetDriverName,
    initialFleetVehicleName,
    initialFleetRouteNotes,
    initialFleetDriverRemark,
    initialFleetVehicleRemark,
  ])

  useEffect(() => {
    if (!fleetAssignment.ownerId) {
      setFleetDrivers([])
      setFleetVehicles([])
      return undefined
    }
    let cancelled = false
    ;(async () => {
      const { drivers, vehicles } = await loadFleetForOwner(fleetAssignment.ownerId)
      if (cancelled) return
      setFleetDrivers(drivers)
      setFleetVehicles(vehicles)
    })()
    return () => {
      cancelled = true
    }
  }, [fleetAssignment.ownerId])

  /** Sync display names when driver/vehicle pickers change — do not reload fleet or plants. */
  useEffect(() => {
    if (!open) return
    const d = fleetAssignment.driverId
      ? fleetDrivers.find((x) => getId(x) === fleetAssignment.driverId)
      : null
    const v = fleetAssignment.vehicleId
      ? fleetVehicles.find((x) => getId(x) === fleetAssignment.vehicleId)
      : null
    if (!d && !v) return
    setFormData((prev) => ({
      ...prev,
      ...(d ? { driverName: formatFleetDriverLabel(d) } : {}),
      ...(v?.name ? { vehicleName: v.name } : {}),
    }))
  }, [
    open,
    fleetAssignment.driverId,
    fleetAssignment.vehicleId,
    fleetDrivers,
    fleetVehicles,
  ])

  // Keep ref in sync with state
  useEffect(() => {
    orderQuantitiesRef.current = orderQuantities
  }, [orderQuantities])

  useEffect(() => {
    if (!open) {
      setCreateOrdersMap(null)
      setCavitySavingKey("")
      setAddOrderCavityById(new Map())
    }
  }, [open])

  const createOrderIdsKey = useMemo(() => {
    if (!selectedOrders?.size) return ""
    return [...selectedOrders.keys()].sort().join(",")
  }, [selectedOrders])

  useEffect(() => {
    if (mode === "view" && dispatchData && !isEditing) {
      if (startInEdit) return
      applyDispatchDataToForm(dispatchData)
      return
    }
    if (mode !== "view" && createOrderIdsKey && open) {
      if (createInitKeyRef.current === createOrderIdsKey && createOrdersMap?.size) {
        return
      }
      createInitKeyRef.current = createOrderIdsKey

      setCreateOrdersMap(new Map(selectedOrders))
      const selectedOrdersArray = Array.from(selectedOrders.values()).filter((order) =>
        Boolean(orderRowKey(order))
      )

      const { qtyMap: initialQuantities } = buildDispatchOrderQuantityMaps(
        { orderDispatchDetails: [] },
        selectedOrdersArray
      )
      setOrderQuantities(initialQuantities)
      orderQuantitiesRef.current = initialQuantities
      
      const plantGroups = selectedOrdersArray?.reduce((acc, order) => {
        const plantId = order.details?.plantID
        const plantSubtypeId = order.details?.plantSubtypeID
        const key = `${plantId}_${plantSubtypeId}`
        const rk = orderRowKey(order)

        const dispatchQty = initialQuantities.get(rk) || order.quantity || 0

        if (!acc[key]) {
          acc[key] = {
            id: plantId,
            name: order.plantType,
            quantity: dispatchQty,
            cavityGroups: [],
            orders: []
          }
        } else {
          acc[key].quantity += dispatchQty
        }

        acc[key].orders.push(order)
        return acc
      }, {})

      setFormData((prev) => ({
        ...prev,
        plants: syncPlantsWithAutoTargets(
          Object.values(plantGroups),
          initialQuantities,
          cavities,
          getId,
          plantCmsById
        )
      }))

      const initialExpandedState = Object.keys(plantGroups)?.reduce((acc, key) => {
        acc[key] = true
        return acc
      }, {})
      setExpandedPlants(initialExpandedState)

      const exCreate = selectedOrdersArray
        .map((o) => o?.details?.expectedNursery || o?.expectedNursery)
        .find((x) => x != null && String(x).trim() !== "")
      setExpectedNursery(exCreate ? String(exCreate).trim().toUpperCase() : "RB")
    }
  }, [mode, dispatchData, open, isEditing, createOrderIdsKey, cavities, selectedOrders, createOrdersMap?.size])

  useEffect(() => {
    if (!open || mode !== "view" || !dispatchData || isEditing || startInEdit) return
    const orders = getSelectedOrdersArray()
    if (!orders.length) return
    const { qtyMap, shedMap } = buildDispatchOrderQuantityMaps(dispatchData, orders)
    setOrderQuantities(qtyMap)
    orderQuantitiesRef.current = qtyMap
    setOrderShedLoadedMap(shedMap)
    savedDispatchQtyRef.current = new Map(qtyMap)
  }, [open, mode, isEditing, dispatchData?._id, selectedOrders?.size])

  const handleCancelEdit = () => {
    const snap = initialViewSnapshotRef.current
    if (snap?.formData) {
      setFormData(JSON.parse(JSON.stringify(snap.formData)))
    }
    if (snap?.orderQuantities) {
      const m = new Map(snap.orderQuantities)
      setOrderQuantities(m)
      orderQuantitiesRef.current = m
    }
    if (snap?.expectedNursery != null && String(snap.expectedNursery).trim() !== "") {
      setExpectedNursery(String(snap.expectedNursery).trim().toUpperCase())
    } else {
      setExpectedNursery("RB")
    }
    setIsEditing(false)
    setEditOrdersMap(null)
    setError("")
    if (snap?.fleetAssignment) {
      setFleetAssignment({ ...emptyFleetAssignment(), ...snap.fleetAssignment })
    } else if (dispatchData) {
      setFleetAssignment({
        ownerId: getId(dispatchData.ownerId) || "",
        driverId: getId(dispatchData.driverId) || "",
        vehicleId: getId(dispatchData.vehicleId) || "",
        routeNotes: dispatchData.routeNotes || "",
        driverRemark: dispatchData.driverRemark || "",
        vehicleRemark: dispatchData.vehicleRemark || "",
      })
    } else {
      setFleetAssignment(emptyFleetAssignment())
    }
    setFleetDrivers([])
    setFleetVehicles([])
  }

  const handleUpdate = async () => {
    if (!dispatchData?._id) {
      setError("Missing dispatch id — cannot save.")
      return
    }
    setLoading(true)
    setError("")
    try {
      validateForm()
      const selectedOrdersArray = getSelectedOrdersArray()
      if (selectedOrdersArray.length === 0) {
        const transportId = dispatchData?.transportId
        if (!transportId) {
          throw new Error(
            "All orders removed — cannot save. Transport id missing; use Cancel and delete transport from the list."
          )
        }
        const delInst = NetworkManager(API.DISPATCHED.DELETE_TRANSPORT)
        await delInst.request({}, [transportId])
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("dispatchCreated"))
        }
        onDispatchSuccess?.({ deleted: true })
        setIsEditing(false)
        setEditOrdersMap(null)
        onClose()
        return
      }
      const payload = transformDispatchData(formData, selectedOrders)
      if (!payload.driverMobile && dispatchData?.driverMobile) {
        payload.driverMobile = dispatchData.driverMobile
      }
      // Empty [] would wipe server plantsDetails — omit so driver-only edits keep plants.
      if (!Array.isArray(payload.plantsDetails) || payload.plantsDetails.length === 0) {
        delete payload.plantsDetails
      }
      const instance = NetworkManager(API.DISPATCHED.UPDATE_DISPATCH)
      await instance.request(payload, [dispatchData._id])
      await syncDispatchOrderGiftLines(giftDraftsByOrder)
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("dispatchCreated"))
      }
      onDispatchSuccess?.({
        orderIds: payload.orderIds,
        driverName: payload.driverName,
        vehicleName: payload.vehicleName,
        driverMobile: payload.driverMobile,
      })
      setIsEditing(false)
      setEditOrdersMap(null)
      initialViewSnapshotRef.current = {
        formData: JSON.parse(JSON.stringify(formData)),
        orderQuantities: new Map(orderQuantitiesRef.current || orderQuantities)
      }
      onClose()
    } catch (error) {
      const apiMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Error updating dispatch"
      setError(apiMessage)
    } finally {
      setLoading(false)
    }
  }

  const isViewMode = mode === "view"
  const filteredEligibleAddOrders = eligibleAddOrders.filter((order) => {
    if (!addOrderSearch.trim()) return true
    const s = addOrderSearch.trim().toLowerCase()
    const farmer = formatOrderFarmerDisplayName(order).toLowerCase()
    const orderCode = String(order?.orderId || "").toLowerCase()
    const plant = `${order?.plantType?.name || ""} ${order?.plantSubtype?.name || ""}`.toLowerCase()
    return farmer.includes(s) || orderCode.includes(s) || plant.includes(s)
  })
  const selectedCount = selectedAddOrderIds.size
  const handleHeaderClose = () => {
    if (isEditing) {
      handleCancelEdit()
      return
    }
    onClose()
  }
  const handleDialogClose = (_event, reason) => {
    // Prevent accidental immediate close when opening from mobile sticky actions.
    if (reason === "backdropClick") return
    onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={handleDialogClose}
      fullScreen={isMobile}
      maxWidth="md"
      fullWidth
      PaperProps={{
        className: isMobile ? "max-h-[100vh] overflow-y-auto" : "max-h-[90vh] overflow-y-auto"
      }}>
      <DialogTitle className={`bg-green-50 border-b border-green-100 flex items-center justify-between ${isMobile ? "py-3 px-3" : ""}`}>
        <div className="flex items-center gap-2">
          <Truck className="text-green-600" size={24} />
          <span className={`text-green-800 ${isMobile ? "text-base font-semibold" : ""}`}>
            {!isViewMode ? "Create New Dispatch" : isEditing ? "Edit Dispatch" : "View Dispatch"}
          </span>
        </div>
        <IconButton
          onClick={handleHeaderClose}
          size="small"
          className="text-green-700"
          aria-label={isMobile ? "Back" : "Close"}
        >
          {isMobile ? <ArrowLeft size={18} /> : <X size={18} />}
        </IconButton>
      </DialogTitle>

      <DialogContent className={`space-y-6 bg-gray-50 ${isMobile ? "mt-2 px-2 pb-2" : "mt-6"}`}>
        {isViewMode && isEditing && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Qty changes recalculate crates on save. Shed app will show +/− office adjustment.
          </div>
        )}
        {isViewMode && !isEditing && ordersNeedMoreLoad && canEditDispatch && (
          <div className="flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <div className="text-sm text-amber-950 font-semibold">
              Office added plants on an order. Edit adds that extra once — it is not added again,
              and plants left for a later vehicle stay there.
            </div>
            <Button
              variant="contained"
              onClick={() => void startDispatchEdit()}
              className="bg-amber-600 hover:bg-amber-700 text-white shrink-0">
              Edit — load more
            </Button>
          </div>
        )}
        {isViewMode && isEditing && (
          <div className="flex items-center justify-between gap-2 bg-white border border-blue-100 rounded-lg p-3">
            <div className="text-sm text-blue-900">
              Add more ready orders to this dispatch.
            </div>
            <Button
              variant="outlined"
              onClick={async () => {
                setAddOrderDialogOpen(true)
                setSelectedAddOrderIds(new Set())
                await fetchEligibleOrdersForEditAdd()
              }}
              className="border-blue-300 text-blue-700">
              Add Order
            </Button>
          </div>
        )}

        {/* Order Summary Cards with Quantity Input */}
        <div className={`grid grid-cols-1 md:grid-cols-2 ${isMobile ? "gap-2" : "gap-3"}`}>
          {getSelectedOrdersArray().map((order) => {
            const rk = orderRowKey(order)
            const orderId = rk || getOrderId(order)
            const totalQty = order.quantity || 0
            const remainingQty = orderRemainingForDispatch(order)
            const dispatchQty = resolveDispatchQtyForOrder(
              order,
              orderQuantities,
              savedDispatchQtyRef.current
            )
            const isPartialDispatch = dispatchQty < remainingQty
            const minDispatchQty =
              isViewMode && isEditing ? orderShedLoadedMap.get(rk) ?? 0 : 0
            const maxDispatchQty = getMaxDispatchQty(remainingQty, dispatchExtraQty, {
              isEditMode: isViewMode && isEditing,
              savedDispatchQty: savedDispatchQtyRef.current.get(rk) ?? 0,
            })
            const baselineQty =
              initialViewSnapshotRef.current?.orderQuantities?.get(rk)
            const draftRaw = qtyDrafts[rk]
            const draftQty =
              draftRaw != null && draftRaw !== "" && Number.isFinite(Number(draftRaw))
                ? Number(draftRaw)
                : null
            const liveQty = draftQty != null ? draftQty : dispatchQty
            const sessionDelta =
              baselineQty != null ? liveQty - baselineQty : 0
            const plantForPreview = formData.plants?.find((p) =>
              p.orders?.some((o) => orderRowKey(o) === rk)
            )
            const cavityGroupForPreview =
              plantForPreview?.cavityGroups?.find(
                (g) => cavityKey(g.cavity) === getOrderCavityKey(order)
              ) || plantForPreview?.cavityGroups?.[0]
            const cratePreview = cavityGroupForPreview
              ? formatCratePreviewLine(
                  liveQty,
                  cavityGroupForPreview.cavitySize,
                  cavityGroupForPreview.numberPerCrate
                )
              : "—"

            return (
              <div
                key={orderId}
                className={`bg-white rounded-lg border ${
                  isPartialDispatch ? "border-orange-200" : "border-green-100"
                } hover:border-green-200 transition-colors shadow-sm`}>
                <div className={isMobile ? "p-2.5" : "p-3"}>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between items-start">
                      <span className="font-medium text-gray-900">{order.farmerName}</span>
                      <span className="text-xs text-gray-500 font-mono">#{order.order}</span>
                    </div>
                    {order.details?.isSplit && order.details?.splitHistory?.[0] && (
                      <p
                        className="text-[10px] text-orange-700 leading-snug"
                        title={formatSplitAttributionLineage(order.details.splitHistory[0])}>
                        Split child
                        {order.details.splitHistory[0].relatedOrderNumber
                          ? ` ← #${order.details.splitHistory[0].relatedOrderNumber}`
                          : ""}
                        {formatSplitAttributionLineage(order.details.splitHistory[0])
                          ? ` · ${formatSplitAttributionLineage(order.details.splitHistory[0])}`
                          : ""}
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-sm">
                      <div>
                        <span className="text-gray-500">Plant: </span>
                        <span className="text-gray-700">{order.plantType}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Village: </span>
                        <span className="text-gray-700">
                          {order.details?.farmer?.village || "N/A"}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-gray-500">Total Qty: </span>
                        <span className="text-gray-700">{totalQty.toLocaleString()}</span>
                        {remainingQty < totalQty && (
                          <span className="text-orange-600 ml-2">
                            (Remaining: {remainingQty.toLocaleString()})
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-gray-500">Cavity: </span>
                        {!isViewMode || isEditing ? (
                          <OrderCavitySelect
                            value={getOrderCavityIdFromRow(order)}
                            trays={cavities}
                            getId={getId}
                            saving={cavitySavingKey === rk}
                            disabled={Boolean(cavitySavingKey && cavitySavingKey !== rk)}
                            onChange={(trayId) => handleOrderCavityChange(order, rk, trayId)}
                            className="mt-1 max-w-full"
                          />
                        ) : (
                          <span className="text-gray-700 font-medium">
                            {getCavityLabelForDispatchOrder(order.details, cavities, getId) ||
                              (orderRowHasTrayRef(order.details)
                                ? "Not specified"
                                : "No tray on order")}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-gray-500">Delivery: </span>
                        <span className="text-gray-700">{order.Delivery}</span>
                        {order.dispatchedFromAnotherSlot && order.oldDeliveryDate && (
                          <div className="text-[10px] text-gray-500 mt-0.5">
                            Was: {formatOrderDateForCard(order.oldDeliveryDate)}
                            <span className="ml-1 text-sky-700">(from another slot)</span>
                          </div>
                        )}
                      </div>
                      <div className="col-span-2">
                        <span className="text-gray-500">Booking: </span>
                        <span className="text-gray-700">{order.orderDate}</span>
                      </div>
                    </div>
                    
                    {isViewMode && isEditing && (
                      <div className="mt-2 pt-2 border-t border-red-100">
                        <button
                          type="button"
                          onClick={() => handleRemoveOrderFromDispatch(rk)}
                          className={`text-xs font-medium text-red-700 hover:text-red-900 underline ${isMobile ? "py-2" : ""}`}>
                          Remove from this dispatch
                        </button>
                      </div>
                    )}
                    {(!isViewMode || isEditing) && (
                      <div className="mt-2 pt-2 border-t border-gray-100">
                        <label className="block text-xs text-gray-600 mb-1">
                          Dispatch Quantity{" "}
                          {isPartialDispatch && (
                            <span className="text-orange-600">(Split Order)</span>
                          )}
                          {sessionDelta !== 0 && (
                            <span
                              className={`ml-2 font-semibold ${
                                sessionDelta > 0 ? "text-amber-700" : "text-sky-700"
                              }`}>
                              {sessionDelta > 0 ? "+" : ""}
                              {sessionDelta.toLocaleString("en-IN")} this edit
                            </span>
                          )}
                        </label>
                        <div className="flex flex-wrap gap-1 items-center">
                          {QTY_DELTAS.filter((delta) => delta < 0).map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              disabled={liveQty <= minDispatchQty}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                const raw = qtyDraftsRef.current[rk]
                                const base =
                                  raw != null && raw !== "" && Number.isFinite(Number(raw))
                                    ? Number(raw)
                                    : liveQty
                                const nextDrafts = { ...qtyDraftsRef.current }
                                delete nextDrafts[rk]
                                qtyDraftsRef.current = nextDrafts
                                setQtyDrafts(nextDrafts)
                                qtySkipBlurRef.current[rk] = true
                                handleOrderQuantityChange(
                                  rk,
                                  base + delta,
                                  maxDispatchQty,
                                  minDispatchQty
                                )
                              }}
                              className={`text-xs font-semibold px-2 ${isMobile ? "py-2" : "py-1"} rounded bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-40 disabled:pointer-events-none`}
                              title={`${delta.toLocaleString("en-IN")}`}>
                              {delta.toLocaleString("en-IN")}
                            </button>
                          ))}
                          <input
                            key={`${rk}-${dispatchQty}`}
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            defaultValue={dispatchQty === 0 ? "" : String(dispatchQty)}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, "")
                              if (digits !== e.target.value) e.target.value = digits
                              qtyTouchedRef.current = true
                              const nextDrafts = { ...qtyDraftsRef.current, [rk]: digits }
                              qtyDraftsRef.current = nextDrafts
                              setQtyDrafts(nextDrafts)
                            }}
                            onBlur={(e) => {
                              if (qtySkipBlurRef.current[rk]) {
                                delete qtySkipBlurRef.current[rk]
                                return
                              }
                              const digits = e.target.value.replace(/\D/g, "")
                              const next = { ...qtyDraftsRef.current }
                              delete next[rk]
                              qtyDraftsRef.current = next
                              setQtyDrafts(next)
                              handleOrderQuantityChange(
                                rk,
                                digits === "" ? minDispatchQty : digits,
                                maxDispatchQty,
                                minDispatchQty
                              )
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur()
                            }}
                            className={`w-28 px-2 text-center font-semibold tabular-nums ${isMobile ? "py-2 text-base" : "py-1 text-sm"} border border-gray-300 rounded focus:ring-2 focus:ring-green-500 focus:border-green-500`}
                            placeholder="Qty"
                          />
                          {QTY_DELTAS.filter((delta) => delta > 0).map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              disabled={liveQty >= maxDispatchQty}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                const raw = qtyDraftsRef.current[rk]
                                const base =
                                  raw != null && raw !== "" && Number.isFinite(Number(raw))
                                    ? Number(raw)
                                    : liveQty
                                const nextDrafts = { ...qtyDraftsRef.current }
                                delete nextDrafts[rk]
                                qtyDraftsRef.current = nextDrafts
                                setQtyDrafts(nextDrafts)
                                qtySkipBlurRef.current[rk] = true
                                handleOrderQuantityChange(
                                  rk,
                                  base + delta,
                                  maxDispatchQty,
                                  minDispatchQty
                                )
                              }}
                              className={`text-xs font-semibold px-2 ${isMobile ? "py-2" : "py-1"} rounded bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-40 disabled:pointer-events-none`}
                              title={`+${delta.toLocaleString("en-IN")}`}>
                              +{delta.toLocaleString("en-IN")}
                            </button>
                          ))}
                          {!isViewMode && (
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                clearQtyDraft(rk)
                                handleOrderQuantityChange(
                                  rk,
                                  remainingQty,
                                  maxDispatchQty,
                                  minDispatchQty
                                )
                              }}
                              className={`text-xs px-2 ${isMobile ? "py-2 min-w-[64px]" : "py-1"} bg-green-50 text-green-600 rounded hover:bg-green-100`}
                              title="Use full quantity">
                              Full
                            </button>
                          )}
                        </div>
                        {dispatchExtraQty > 0 && !isViewMode && (
                          <p className="text-xs text-violet-700 mt-1">
                            Up to +{dispatchExtraQty.toLocaleString("en-IN")} extra plants per order (slot may go negative).
                          </p>
                        )}
                        {minDispatchQty > 0 && (
                          <p className="text-xs text-amber-700 mt-1">
                            Min {minDispatchQty.toLocaleString("en-IN")} — already loaded from shed
                          </p>
                        )}
                        <p className="text-xs text-teal-800 mt-1 font-medium">
                          Crates: {cratePreview}
                        </p>
                        {isPartialDispatch && !isViewMode && (
                          <p className="text-xs text-orange-600 mt-1">
                            {remainingQty - dispatchQty} plants will remain for later dispatch
                          </p>
                        )}
                      </div>
                    )}
                    <OrderDispatchGiftLines
                      orderKey={rk}
                      lines={getLinesForOrder(rk)}
                      giftCatalog={giftCatalog}
                      giftsLoading={giftsLoading}
                      disabled={isViewMode && !isEditing}
                      onAddLine={addGiftLine}
                      onUpdateLine={updateGiftLine}
                      onRemoveLine={removeGiftLine}
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative">
            <span className="block sm:inline">{error}</span>
            <button className="absolute top-0 right-0 px-4 py-3" onClick={() => setError("")}>
              <span className="text-2xl">&times;</span>
            </button>
          </div>
        )}

        {!isViewMode && (
          <LinkedDispatchLoadsPanel
            loading={linkedAgriCheckLoading}
            blockedBy={linkedAgriBlockedBy}
            isViewMode={isViewMode}
          />
        )}

        <div className="space-y-6">
          <div className="space-y-3">
            <input
              type="text"
              className={`${isMobile ? "p-3 text-base" : "p-2"} border rounded-lg w-full`}
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              disabled={isViewMode && !isEditing}
              placeholder="Dispatch name (e.g., Nashik Morning Run)"
            />
            {isViewMode && !isEditing ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm space-y-1">
                <div>
                  <span className="text-slate-500">Driver:</span> {formData.driverName || "—"}
                </div>
                <div>
                  <span className="text-slate-500">Vehicle:</span> {formData.vehicleName || "—"}
                </div>
                {fleetAssignment.routeNotes ? (
                  <div>
                    <span className="text-slate-500">Route notes:</span> {fleetAssignment.routeNotes}
                  </div>
                ) : null}
                {fleetAssignment.driverRemark ? (
                  <div>
                    <span className="text-slate-500">Driver remark:</span> {fleetAssignment.driverRemark}
                  </div>
                ) : null}
                {fleetAssignment.vehicleRemark ? (
                  <div>
                    <span className="text-slate-500">Vehicle remark:</span> {fleetAssignment.vehicleRemark}
                  </div>
                ) : null}
              </div>
            ) : (
              <FleetAssignmentPanel
                value={fleetAssignment}
                onChange={setFleetAssignment}
                disabled={isViewMode && !isEditing}
                autoSelectSingle={mode !== "view"}
                remarksExpandedDefault={Boolean(
                  fleetAssignment.driverRemark ||
                    fleetAssignment.vehicleRemark ||
                    fleetAssignment.routeNotes
                )}
              />
            )}
          </div>

          <div className={`flex flex-wrap items-center gap-2 ${isMobile ? "text-base" : ""}`}>
            <label className="text-sm text-gray-600 shrink-0">Expected nursery</label>
            <select
              className={`border rounded-lg bg-white ${isMobile ? "p-3 flex-1 min-w-[120px]" : "p-2"}`}
              value={expectedNursery}
              disabled={isViewMode && !isEditing}
              onChange={(e) => setExpectedNursery(String(e.target.value || "").toUpperCase())}>
              {nurserySites.length === 0 ? (
                <option value="RB">RB (RAMBIOTECH)</option>
              ) : (
                nurserySites.map((s) => (
                  <option key={s._id} value={String(s.code || "").toUpperCase()}>
                    {s.name} ({String(s.code || "").toUpperCase()})
                  </option>
                ))
              )}
            </select>
          </div>



          {/* Plants Details — auto crates from order cavity (office; no shed pickup) */}
          <div className="space-y-4">
            {(() => {
              const vehicleTotalPlants =
                formData.plants?.reduce((s, p) => s + Number(p.quantity || 0), 0) || 0
              const vehicleTotalCrates =
                formData.plants?.reduce((s, p) => s + totalCratesOnPlant(p), 0) || 0
              return (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
                  <div className="text-sm font-semibold text-emerald-950">Vehicle load · plant wise</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(formData.plants || []).map((plant) => (
                      <div
                        key={plant.id}
                        className="min-w-[150px] rounded-lg border-2 border-emerald-700 bg-white px-3 py-2">
                        <div className="text-sm font-bold text-slate-900">{plant.name}</div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <span className="rounded bg-emerald-700 px-2 py-0.5 text-xs font-bold text-white">
                            {Number(plant.quantity || 0).toLocaleString("en-IN")} plants
                          </span>
                          <span className="rounded bg-amber-600 px-2 py-0.5 text-xs font-bold text-white">
                            {totalCratesOnPlant(plant).toLocaleString("en-IN")} crates
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold text-emerald-900">
                    <span>{vehicleTotalPlants.toLocaleString("en-IN")} plants</span>
                    <span>{vehicleTotalCrates.toLocaleString("en-IN")} crates</span>
                  </div>
                </div>
              )
            })()}

            {formData.plants?.map((plant, plantIndex) => (
              <div key={plant.id} className="border rounded-lg">
                <div
                  className="flex items-center justify-between p-4 bg-green-50 cursor-pointer"
                  onClick={() => togglePlantExpansion(plant.id)}>
                  <div className="flex items-center gap-2">
                    <Leaf className="text-green-600" size={20} />
                    <span className="font-medium">{plant.name}</span>
                    <div className="flex items-center gap-1">
                      <span className="text-sm text-green-600 bg-green-100 px-2 py-0.5 rounded-full">
                        {plant.quantity.toLocaleString()} plants
                      </span>
                      <span className="text-sm text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full">
                        {totalCratesOnPlant(plant).toLocaleString()} crates
                      </span>
                    </div>
                  </div>
                  {expandedPlants[plant.id] ? (
                    <ChevronUp className="text-green-600" size={20} />
                  ) : (
                    <ChevronDown className="text-green-600" size={20} />
                  )}
                </div>

                {expandedPlants[plant.id] && (
                  <div className="p-4 space-y-4">
                    {!cavities?.length ? (
                      <p className="text-sm text-gray-500 italic">Loading tray data…</p>
                    ) : plant.cavityGroups?.length > 0 ? (
                      <div className="space-y-4">
                        {plant.cavityGroups.map((cavityGroup, groupIndex) => (
                          <div
                            key={groupIndex}
                            className="rounded-lg border bg-white p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="font-medium">{cavityGroup.cavityName || "Tray"}</h4>
                              <span className="text-xs text-green-700 bg-green-50 px-2 py-0.5 rounded">
                                From order tray
                              </span>
                            </div>
                            {cavityGroup.crates?.length > 0 ? (
                              <div className="space-y-2">
                                {cavityGroup.crates.map((crate, crateIndex) => (
                                  <div
                                    key={crateIndex}
                                    className="grid grid-cols-2 gap-4 rounded bg-gray-50 p-2 text-sm">
                                    <div>
                                      <span className="text-gray-500">Crates: </span>
                                      <span className="font-medium">{crate.numberOfCrates}</span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">Plants: </span>
                                      <span className="font-medium">
                                        {Number(crate.quantity).toLocaleString("en-IN")}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-sm text-gray-500">No crates for this tray.</p>
                            )}
                          </div>
                        ))}

                        <div className="border-t pt-3 space-y-2">
                          <h4 className="text-sm font-medium text-gray-700">By order</h4>
                          {(plant.orders || []).map((order) => {
                            const rk = orderRowKey(order)
                            const dispatchQty = resolveDispatchQtyForOrder(
                              order,
                              orderQuantities,
                              savedDispatchQtyRef.current
                            )
                            const cKey = getOrderCavityKey(order)
                            const tray = cavities.find((t) => getId(t) === cKey)
                            const cavitySize = Number(tray?.cavity) || 0
                            const numberPerCrate = Number(tray?.numberPerCrate) || 0
                            const free = freePerCrateForPlant(plant, plantCmsById)
                            return (
                              <div
                                key={rk}
                                className="flex flex-wrap items-center justify-between gap-2 rounded border bg-gray-50 px-3 py-2 text-sm">
                                <span>
                                  #{order.order}{" "}
                                  {formatOrderFarmerDisplayName(order)
                                    ? `· ${formatOrderFarmerDisplayName(order)}`
                                    : ""}
                                </span>
                                <span className="text-gray-600">
                                  {Number(dispatchQty).toLocaleString("en-IN")} plants ·{" "}
                                  {formatCratePreviewLine(
                                    dispatchQty,
                                    cavitySize,
                                    numberPerCrate,
                                    free,
                                  )}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className="text-center py-4 text-sm text-amber-700 italic">
                        Set tray/cavity on each order to calculate crates.
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </DialogContent>

      <DialogActions className={`${isMobile ? "p-2 pb-3" : "p-4"} bg-gray-50 border-t`}>
        <Button
          onClick={isEditing ? handleCancelEdit : onClose}
          variant="outlined"
          className={`text-gray-600 border-gray-400 hover:bg-gray-100 ${isMobile ? "flex-1 min-h-[42px]" : ""}`}>
          {isEditing || !isViewMode ? "Cancel" : "Close"}
        </Button>
        {isViewMode && !isEditing && canEditDispatch && (
          <Button
            onClick={() => void startDispatchEdit()}
            variant="contained"
            className={
              ordersNeedMoreLoad
                ? "bg-amber-600 hover:bg-amber-700 text-white"
                : "bg-blue-600 hover:bg-blue-700 text-white"
            }>
            {ordersNeedMoreLoad ? "Edit — load more" : "Edit"}
          </Button>
        )}
        {isEditing && (
          <Button
            onClick={handleUpdate}
            variant="contained"
            disabled={loading}
            className={`bg-green-600 hover:bg-green-700 text-white ${isMobile ? "flex-1 min-h-[42px]" : ""}`}>
            {loading ? "Updating..." : "Save Changes"}
          </Button>
        )}
        {!isViewMode && (
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={loading}
            className={`bg-green-600 hover:bg-green-700 text-white ${isMobile ? "flex-1 min-h-[42px]" : ""}`}>
            {loading ? "Creating..." : "Create Dispatch"}
          </Button>
        )}
      </DialogActions>

      <Dialog
        open={addOrderDialogOpen}
        onClose={() => {
          if (!addOrderLoading) setAddOrderDialogOpen(false)
        }}
        fullScreen={isMobile}
        maxWidth="sm"
        fullWidth>
        <DialogTitle className="bg-blue-50 border-b border-blue-100">Add Orders to Dispatch</DialogTitle>
        <DialogContent className={`space-y-4 ${isMobile ? "mt-2 px-3 pb-3" : "mt-4"}`}>
          <TextField
            fullWidth
            size="small"
            label="Search order/farmer/plant"
            value={addOrderSearch}
            onChange={(e) => setAddOrderSearch(e.target.value)}
          />

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Shade for quick add</label>
            <select
              value={addOrderShadeId}
              onChange={(e) => setAddOrderShadeId(e.target.value)}
              className="w-full p-2 border rounded-md bg-white">
              <option value="">Select shade</option>
              {shades.map((s) => {
                const sid = getId(s)
                return (
                  <option key={sid} value={sid}>
                    {s.name}
                  </option>
                )
              })}
            </select>
          </div>

          <div className="max-h-[360px] overflow-y-auto border rounded-md bg-white">
            {eligibleAddLoading ? (
              <div className="p-4 text-sm text-gray-600">Loading eligible orders...</div>
            ) : filteredEligibleAddOrders.length === 0 ? (
              <div className="p-4 text-sm text-gray-500">No eligible orders found.</div>
            ) : (
              filteredEligibleAddOrders.map((order) => {
                const oid = String(order?._id || order?.id || "")
                const cavityId = getCavityIdString(order?.cavity)
                const selected = selectedAddOrderIds.has(oid)
                const pickedTrayId = addOrderCavityById.get(oid) || cavityId || ""
                return (
                  <div
                    key={oid}
                    className={`flex items-start gap-3 p-3 border-b last:border-b-0 ${
                      selected ? "bg-blue-50" : "hover:bg-gray-50"
                    }`}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleAddOrderSelection(oid)}
                      className="mt-1 cursor-pointer"
                    />
                    <div className="text-sm flex-1">
                      <div className="font-semibold text-gray-900">
                        #{order?.orderId || "N/A"} - {formatOrderFarmerDisplayName(order) || "Unknown"}
                      </div>
                      <div className="text-gray-700">
                        {(order?.plantType?.name || "Unknown")} {"->"} {(order?.plantSubtype?.name || "Unknown")}
                      </div>
                      <div className="text-gray-500">
                        Remaining: {Number(order?.remainingPlants ?? order?.numberOfPlants ?? order?.totalPlants ?? 0).toLocaleString()}
                      </div>
                      <div className="text-gray-500 mt-1">
                        Tray: {cavityId ? resolveTrayLabelById(cavityId, cavities) : "Not set"}
                      </div>
                      {selected && !cavityId && (
                        <div className="mt-2">
                          <label className="block text-xs text-gray-600 mb-1">Select tray for this order</label>
                          <OrderCavitySelect
                            value={pickedTrayId}
                            trays={cavities}
                            getId={getId}
                            onChange={(trayId) => setAddOrderTrayPick(oid, trayId)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </DialogContent>
        <DialogActions className={`${isMobile ? "p-2 pb-3" : "p-4"} bg-gray-50 border-t`}>
          <Button
            variant="outlined"
            onClick={() => setAddOrderDialogOpen(false)}
            disabled={addOrderLoading}>
            Close
          </Button>
          <Button
            variant="contained"
            onClick={handleConfirmAddOrders}
            disabled={addOrderLoading || selectedCount === 0 || !addOrderShadeId}
            className="bg-blue-600 hover:bg-blue-700 text-white">
            {addOrderLoading ? "Adding..." : `Add Selected (${selectedCount})`}
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  )
}

export default DispatchForm
