import React, { useState, useEffect, useCallback, useRef } from "react"
import { Grid, Button, Box, Badge, Tabs, Tab, Alert, IconButton } from "@mui/material"
import { makeStyles } from "tss-react/mui"
import {
  Add as AddIcon,
  Phone as PhoneIcon,
  Backup as BackupIcon,
  Close as CloseIcon,
  WhatsApp as WhatsAppIcon,
} from "@mui/icons-material"
import { useNavigate, useLocation } from "react-router-dom"
import { useSelector } from "react-redux"
import FarmerOrdersTable from "./FarmerOrdersTable"
import AvailableStockView from "./AvailableStockView"
import { DASHBOARD_TAB_KEY, readAndClearStockPrefill } from "./availableStockUtils"
import {
  readAndClearCopyOrderPrefill,
  COPY_ORDER_OPEN_EVENT,
} from "utils/copyOrderPrefill"
import AddOrderForm from "../order/AddOrderForm"
import ReadyPlantsMessageDialog from "../Sowing/components/ReadyPlantsMessageDialog"
import { FarmerPhoneCorrectionModal, ExcelExport } from "components"
import useInvalidPhoneFarmers from "hooks/useInvalidPhoneFarmers"
import { useWorkspace } from "workspace/WorkspaceContext"
import { isAgriLockedRole } from "workspace/agriAccess"
import { useUserData } from "utils/roleUtils"
import { API, NetworkManager } from "network/core"

const TAB_BOOKING = 0
const TAB_STOCK = 1

function Dashboard() {
  const { classes } = useStyles()
  const navigate = useNavigate()
  const location = useLocation()
  const user = useUserData()
  const { isAgriMode } = useWorkspace()
  const isAgriWorkspace = isAgriMode || isAgriLockedRole(user)
  const openAgriSalesOrderRef = useRef(null)
  const userRole = useSelector((state) => state?.userData?.userData?.role)
  const jobTitle = useSelector((state) => state?.userData?.userData?.jobTitle)
  const isSuperAdmin =
    userRole === "SUPER_ADMIN" ||
    userRole === "SUPERADMIN" ||
    jobTitle === "SUPER_ADMIN" ||
    jobTitle === "SUPERADMIN"
  const isAccountantAssistant =
    jobTitle === "ACCOUNTANT_ASSISTANT" || userRole === "ACCOUNTANT_ASSISTANT"
  const [mainTab, setMainTab] = useState(() => {
    const saved = sessionStorage.getItem(DASHBOARD_TAB_KEY)
    return saved === "stock" ? TAB_STOCK : TAB_BOOKING
  })
  const [isAddOrderOpen, setIsAddOrderOpen] = useState(false)
  const [orderPrefill, setOrderPrefill] = useState(null)
  const [copyOrderPrefill, setCopyOrderPrefill] = useState(null)
  const [whatsappPendingOrder, setWhatsappPendingOrder] = useState(null)
  const [ordersSlotFilter, setOrdersSlotFilter] = useState(null)
  const [isFarmerPhoneModalOpen, setIsFarmerPhoneModalOpen] = useState(false)
  const [isReadyMessageOpen, setIsReadyMessageOpen] = useState(false)
  const { count: invalidPhoneCount, refetch: refetchInvalidPhoneCount } = useInvalidPhoneFarmers()

  const handleMainTabChange = (_e, value) => {
    setMainTab(value)
    sessionStorage.setItem(DASHBOARD_TAB_KEY, value === TAB_STOCK ? "stock" : "booking")
  }

  const handleAddOrderSuccess = async (created) => {
    if (whatsappPendingOrder?._id) {
      try {
        const instance = NetworkManager(API.WHATSAPP_ORDER_PENDING.PLACED)
        await instance.request(
          { orderId: created?._id || created?.order || null },
          [whatsappPendingOrder._id]
        )
      } catch (err) {
        console.warn("[WhatsAppOrderPending] mark placed failed:", err?.message || err)
      }
      setWhatsappPendingOrder(null)
    }
    window.location.reload()
  }

  const openAddOrder = useCallback((prefill = null, copyPrefill = null) => {
    setOrderPrefill(prefill)
    setCopyOrderPrefill(copyPrefill)
    setWhatsappPendingOrder(null)
    setIsAddOrderOpen(true)
  }, [])

  const handleOpenWhatsAppPendingOrder = useCallback((pending) => {
    setOrderPrefill(null)
    setCopyOrderPrefill(null)
    setWhatsappPendingOrder(pending || null)
    setIsAddOrderOpen(true)
  }, [])

  const openRamAgriInputOrderModal = useCallback(() => {
    openAgriSalesOrderRef.current?.()
  }, [])

  const registerOpenAgriOrder = useCallback((fn) => {
    openAgriSalesOrderRef.current = fn
  }, [])

  const handleAddOrderClick = useCallback(() => {
    if (isAgriWorkspace) {
      openRamAgriInputOrderModal()
      return
    }
    openAddOrder()
  }, [isAgriWorkspace, openAddOrder, openRamAgriInputOrderModal])

  const handleCloseAddOrder = useCallback(() => {
    setIsAddOrderOpen(false)
    setOrderPrefill(null)
    setCopyOrderPrefill(null)
    setWhatsappPendingOrder(null)
  }, [])

  const handleCopyOrderFromTable = useCallback(
    (copyPrefill) => {
      openAddOrder(null, copyPrefill)
    },
    [openAddOrder]
  )

  const handleBookFromStock = useCallback((row) => {
    openAddOrder({
      initialPlantId: row.plantId,
      initialSubtypeId: row.subtypeId,
      initialSlotId: row.slotId,
      initialStartDay: row.startDay,
    })
  }, [openAddOrder])

  const handleViewOrdersFromStock = useCallback((row) => {
    setOrdersSlotFilter({
      slotId: row.slotId,
      plantId: row.plantId,
      subtypeId: row.subtypeId,
      monthName: row.month,
      startDay: row.startDay,
      endDay: row.endDay,
      plantName: row.plantName,
      subtypeName: row.subtypeName,
      remainingToDispatch: row.remainingToDispatch,
    })
    setMainTab(TAB_BOOKING)
    sessionStorage.setItem(DASHBOARD_TAB_KEY, "booking")
  }, [])

  const clearOrdersSlotFilter = useCallback(() => {
    setOrdersSlotFilter(null)
  }, [])

  useEffect(() => {
    const fromStorage = readAndClearStockPrefill()
    const prefill =
      fromStorage ||
      (location.state?.bookSlot
        ? {
            initialPlantId: location.state.bookSlot.plantId,
            initialSubtypeId: location.state.bookSlot.subtypeId,
            initialSlotId: location.state.bookSlot.slotId,
            initialStartDay: location.state.bookSlot.startDay,
          }
        : null)
    if (isAccountantAssistant) return
    if (prefill) {
      if (isAgriWorkspace) {
        openRamAgriInputOrderModal()
      } else {
        openAddOrder(prefill)
      }
      navigate(location.pathname, { replace: true, state: {} })
    } else if (location.state?.openAddOrder || location.state?.openAgriSalesOrder) {
      if (isAgriWorkspace) {
        openRamAgriInputOrderModal()
      } else {
        openAddOrder()
      }
      navigate(location.pathname, { replace: true, state: {} })
    }
  }, []) // run once on mount for MIS → Book handoff

  useEffect(() => {
    if (!location.state?.openAgriSalesOrder) return undefined
    setMainTab(TAB_BOOKING)
    sessionStorage.setItem(DASHBOARD_TAB_KEY, "booking")
    const id = window.requestAnimationFrame(() => {
      openAgriSalesOrderRef.current?.()
      navigate(location.pathname, { replace: true, state: {} })
    })
    return () => window.cancelAnimationFrame(id)
  }, [location.state?.openAgriSalesOrder, location.pathname, navigate])

  useEffect(() => {
    const onCopyOrderEvent = () => {
      if (isAccountantAssistant) return
      const copyPrefill = readAndClearCopyOrderPrefill()
      if (copyPrefill) openAddOrder(null, copyPrefill)
    }
    window.addEventListener(COPY_ORDER_OPEN_EVENT, onCopyOrderEvent)
    return () => window.removeEventListener(COPY_ORDER_OPEN_EVENT, onCopyOrderEvent)
  }, [openAddOrder, isAccountantAssistant])

  useEffect(() => {
    if ((isAgriWorkspace || isAccountantAssistant) && mainTab !== TAB_BOOKING) {
      setMainTab(TAB_BOOKING)
      sessionStorage.setItem(DASHBOARD_TAB_KEY, "booking")
    }
  }, [isAgriWorkspace, isAccountantAssistant, mainTab])

  useEffect(() => {
    const handleKeyDown = (event) => {
      const tag = event.target?.tagName?.toLowerCase?.() || ""
      const isTextField =
        tag === "input" || tag === "textarea" || tag === "select" || event.target?.isContentEditable

      if (isTextField) return

      const mod = event.ctrlKey || event.metaKey
      if (!mod) return
      if (event.shiftKey) return
      if (event.altKey) return
      if (event.code !== "KeyA") return

      event.preventDefault()
      handleAddOrderClick()
    }

    window.addEventListener("keydown", handleKeyDown, true)
    return () => window.removeEventListener("keydown", handleKeyDown, true)
  }, [handleAddOrderClick])

  const headerActions = (
    <Box display="flex" gap={2} flexWrap="wrap">
      {mainTab === TAB_BOOKING && isSuperAdmin && !isAccountantAssistant ? (
        <Button
          variant="outlined"
          color="secondary"
          startIcon={<BackupIcon />}
          onClick={() => navigate("/u/database-backup")}
          className={classes.addButton}>
          Database Backup
        </Button>
      ) : null}
      {mainTab === TAB_BOOKING && !isAccountantAssistant ? (
        <ExcelExport
          title="Export All Orders"
          onExportComplete={() => {
            console.log("Orders exported successfully!")
          }}
        />
      ) : null}
      {mainTab === TAB_BOOKING && !isAccountantAssistant ? (
        <Badge badgeContent={invalidPhoneCount} color="error" max={99}>
          <Button
            variant="outlined"
            color="warning"
            startIcon={<PhoneIcon />}
            onClick={() => setIsFarmerPhoneModalOpen(true)}
            className={classes.addButton}
            disabled={invalidPhoneCount === 0}>
            Fix Invalid Phones
          </Button>
        </Badge>
      ) : null}
      {!isAgriWorkspace && !isAccountantAssistant ? (
        <Button
          variant="contained"
          startIcon={<WhatsAppIcon />}
          onClick={() => setIsReadyMessageOpen(true)}
          className={classes.addButton}
          sx={{ bgcolor: "#25d366", "&:hover": { bgcolor: "#1ebe5a" } }}>
          Ready Plants Message
        </Button>
      ) : null}
      <Button
        variant="contained"
        color="primary"
        startIcon={<AddIcon />}
        onClick={handleAddOrderClick}
        className={classes.addButton}>
        Add Order
      </Button>
    </Box>
  )

  return (
    <Grid className={classes.padding14}>
      <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={2} flexWrap="wrap" gap={2}>
        <Box>
          <h1 style={{ margin: 0 }}>{isAgriWorkspace ? "Ram Agri Input Orders" : "Orders"}</h1>
          {!isAgriWorkspace && !isAccountantAssistant ? (
            <Tabs value={mainTab} onChange={handleMainTabChange} sx={{ mt: 1 }}>
              <Tab label="Booking & Dispatch" sx={{ textTransform: "none", fontWeight: 600 }} />
              <Tab label="Stock & Lagwad" sx={{ textTransform: "none", fontWeight: 600 }} />
            </Tabs>
          ) : null}
        </Box>
        {headerActions}
      </Box>

      {mainTab === TAB_BOOKING && ordersSlotFilter ? (
        <Alert
          severity="info"
          sx={{ mb: 2, alignItems: "center" }}
          action={
            <IconButton size="small" aria-label="Clear slot filter" onClick={clearOrdersSlotFilter}>
              <CloseIcon fontSize="small" />
            </IconButton>
          }>
          Showing orders for{" "}
          <strong>
            {ordersSlotFilter.plantName} · {ordersSlotFilter.subtypeName} ·{" "}
            {ordersSlotFilter.startDay}–{ordersSlotFilter.endDay}
          </strong>
          {ordersSlotFilter.remainingToDispatch > 0
            ? ` · ${Number(ordersSlotFilter.remainingToDispatch).toLocaleString("en-IN")} plants to dispatch`
            : ""}
        </Alert>
      ) : null}

      {mainTab === TAB_BOOKING ? (
        <FarmerOrdersTable
          slotId={ordersSlotFilter?.slotId}
          monthName={ordersSlotFilter?.monthName}
          startDay={ordersSlotFilter?.startDay}
          endDay={ordersSlotFilter?.endDay}
          plantId={ordersSlotFilter?.plantId}
          subtypeId={ordersSlotFilter?.subtypeId}
          slotOrderFilter="all_active"
          expectedPlantsTotal={ordersSlotFilter?.remainingToDispatch ?? null}
          onCopyOrder={handleCopyOrderFromTable}
          onOpenWhatsAppPendingOrder={handleOpenWhatsAppPendingOrder}
          registerOpenAgriOrder={registerOpenAgriOrder}
        />
      ) : null}
      {mainTab === TAB_STOCK ? (
        <AvailableStockView
          variant="dashboard"
          onBookSlot={handleBookFromStock}
          onViewOrders={handleViewOrdersFromStock}
          showBookAction
        />
      ) : null}

      {!isAgriWorkspace ? (
        <AddOrderForm
          open={isAddOrderOpen}
          onClose={handleCloseAddOrder}
          onSuccess={handleAddOrderSuccess}
          initialPlantId={orderPrefill?.initialPlantId}
          initialSubtypeId={orderPrefill?.initialSubtypeId}
          initialSlotId={orderPrefill?.initialSlotId}
          initialStartDay={orderPrefill?.initialStartDay}
          copyFromOrder={copyOrderPrefill}
          whatsappPendingOrder={whatsappPendingOrder}
        />
      ) : null}

      <FarmerPhoneCorrectionModal
        open={isFarmerPhoneModalOpen}
        onClose={() => {
          setIsFarmerPhoneModalOpen(false)
          refetchInvalidPhoneCount()
        }}
      />

      {isReadyMessageOpen ? (
        <ReadyPlantsMessageDialog open onClose={() => setIsReadyMessageOpen(false)} />
      ) : null}
    </Grid>
  )
}

export default Dashboard

const useStyles = makeStyles()(() => ({
  padding14: {
    padding: 14,
  },
  addButton: {
    height: 40,
    textTransform: "none",
    fontSize: "1rem",
    fontWeight: 500,
  },
  searchContainer: {
    boxShadow: " 0px 4px 5px 0px rgba(0, 0, 0, 0.10)",
    paddingBottom: 12,
  },
  btnContainer: {
    marginLeft: 15,
  },
  flexDisplay: {
    display: "flex",
  },
  statsContainer: {
    marginTop: 24,
    justifyContent: "center",
    gap: 12,
  },
  listandgraphcontainer: {
    marginTop: 16,
    height: "85vh",
    marginLeft: 16,
  },
  listContainer: {},
  graphscontainer: {
    paddingLeft: 8,
  },
  nurseListHeader: {
    padding: "20px 10px 10px 10px",
  },
  todayTxt: {
    fontSize: 20,
    fontWeight: 700,
  },
  calender: {
    color: "#4E43D6",
    fontSize: "16px",
    fontWeight: "400",
  },
  nurseListContainer: {
    background: "#E4E5E7",
    height: "75vh",
    padding: 4,
    paddingTop: "unset",
    overflow: "overlay",
  },
  graphs: {
    background: "#E4E5E7",
    width: "100%",
    height: "100%",
    padding: 6,
    borderRadius: 6,
  },
  graphOne: {
    background: "#FFFFFF",
    height: "49.5%",
  },
  graphTwo: {
    background: "#FFFFFF",
    height: "49.5%",
  },
  multiSelect: {
    backgroundColor: "#EEEEEE",
    borderRadius: 4,
    width: 180,
    marginRight: 10,
    marginLeft: 10,
    height: "45px !important",
  },
}))
