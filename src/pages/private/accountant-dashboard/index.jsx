import React, { useCallback, useEffect, useRef, useState } from "react"
import moment from "moment"
import { Box, Card, CardContent, Typography } from "@mui/material"
import { Shield } from "@mui/icons-material"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import { PageLoader } from "components"
import {
  useHasPaymentsAccess,
  useHasPaymentAccess,
  useHasAgriPaymentCollectAccess,
  useIsAccountant,
  useIsAccountantAssistant,
  useIsSuperAdmin,
  useUserData,
} from "utils/roleUtils"
import { useWorkspace } from "workspace/WorkspaceContext"
import { forceRamAgriAccountingOrg } from "workspace/agriAccess"
import { DashboardHeader } from "features/accountant-dashboard/DashboardHeader"
import { KpiCards } from "features/accountant-dashboard/KpiCards"
import { UnifiedPaymentsTable } from "features/accountant-dashboard/UnifiedPaymentsTable"
import { BankReconciliationLive } from "features/accountant-dashboard/BankReconciliationLive"
import { LedgerPanel } from "features/accountant-dashboard/LedgerPanel"
import { PayoutsMakerChecker } from "features/accountant-dashboard/PayoutsMakerChecker"
import {
  mapRamAgriCustomerLedgerApiToFullPanel,
  mapCentralPartyStatementToPanel
} from "features/accountant-dashboard/normalize"
import { CentralLedgerTab } from "features/accountant-dashboard/CentralLedgerTab"
import { MoneyLedgerAccountantTab } from "features/accountant-dashboard/MoneyLedgerAccountantTab"
import { DriverPaymentsTab } from "features/accountant-dashboard/DriverPaymentsTab"
import { OutstandingBalancesTab } from "features/accountant-dashboard/OutstandingBalancesTab"
import {
  fetchCentralPartyStatement,
  fetchCentralLedgerSyncStatus,
  startCentralLedgerSync
} from "features/accountant-dashboard/financeApi"
import {
  fetchFarmerOrderPayments,
  fetchAgriOrderPayments,
  fetchBulkPaymentsList,
  fetchFarmerPlantLedger,
  fetchMoneyLedgerPartyPendingRows,
  acceptMoneyLedgerPartyPending,
  rejectMoneyLedgerPartyPending,
  normalizeFarmerIdForLedger,
  searchRamAgriCustomersForLedgerTransfer,
  transferRamAgriCustomerAdvance,
  createRamAgriLedgerManualEntry
} from "features/accountant-dashboard/paymentsApi"
import { LedgerPartiesTable } from "features/accountant-dashboard/LedgerPartiesTable"
import BulkPaymentEntryDialog from "components/Modals/BulkPaymentEntryDialog"
import DealerWalletCreditDialog from "components/Modals/DealerWalletCreditDialog"
import PaymentTransferDialog from "components/Modals/PaymentTransferDialog"
import OrderTransferRequestDialog from "components/Modals/OrderTransferRequestDialog"

const ROWS = 25
const BULK_STATUS_BY_UI_FILTER = {
  PENDING: "PENDING",
  COLLECTED: "ACCEPTED",
  REJECTED: "REJECTED"
}

function getTotalPagesFromPagination(pagination, fallbackPage) {
  if (!pagination) return fallbackPage
  const totalPages = Number(
    pagination.totalPages ??
      pagination.pages ??
      (pagination.total && pagination.limit ? Math.ceil(Number(pagination.total) / Math.max(1, Number(pagination.limit))) : 1)
  )
  return Math.max(1, Number.isFinite(totalPages) ? totalPages : fallbackPage)
}

const AccountantDashboard = () => {
  const hasPaymentsAccess = useHasPaymentsAccess()
  const hasPaymentAccessPlant = useHasPaymentAccess()
  const hasAgriPaymentCollectAccess = useHasAgriPaymentCollectAccess()
  const userData = useUserData()
  const isAccountant = useIsAccountant()
  const isAccountantAssistant = useIsAccountantAssistant()
  const isSuperAdmin = useIsSuperAdmin()
  /** Org-wide outstanding / collected totals are for super admin, not accountants. */
  const hideKpis = isAccountant && !isSuperAdmin
  const { isAgriMode } = useWorkspace()
  const agriOnly = forceRamAgriAccountingOrg(userData, isAgriMode)

  const [selectedOrg, setSelectedOrg] = useState(/** @type {"ram-biotech"|"ram-agri"} */ (
    agriOnly ? "ram-agri" : "ram-biotech"
  ))
  const [activeTab, setActiveTab] = useState("payments")

  useEffect(() => {
    if (!isAccountantAssistant) return
    if (activeTab !== "payments" && activeTab !== "advances") setActiveTab("payments")
  }, [isAccountantAssistant, activeTab])

  /** Collect: plant = accountant/super; agri = Master + accountant/super */
  const hasPaymentAccess =
    selectedOrg === "ram-agri" ? hasAgriPaymentCollectAccess : hasPaymentAccessPlant
  const [searchTerm, setSearchTerm] = useState("")
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("")
  const [selectedDateRange, setSelectedDateRange] = useState(() => {
    const endDate = new Date()
    const startDate = new Date()
    startDate.setDate(endDate.getDate() - 15)
    return [startDate, endDate]
  })
  const [startDate, endDate] = selectedDateRange

  const [orderPayments, setOrderPayments] = useState([])
  const [bulkPayments, setBulkPayments] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadingMorePayments, setLoadingMorePayments] = useState(false)
  const [page, setPage] = useState(1)
  const [typeFilter, setTypeFilter] = useState("ALL")
  const [paymentsTotals, setPaymentsTotals] = useState({
    orderTotal: 0,
    bulkTotal: 0,
    collectedSum: 0,
    pendingCount: 0,
    collectedCount: 0,
    rejectedCount: 0,
    fromServer: false
  })

  useEffect(() => {
    if (agriOnly && selectedOrg !== "ram-agri") {
      setSelectedOrg("ram-agri")
      setPage(1)
    }
  }, [agriOnly, selectedOrg])
  const [hasMorePayments, setHasMorePayments] = useState(false)
  const [statusFilter, setStatusFilter] = useState("ALL")
  /** advances tab: pending_advance | all_advance | PENDING | COLLECTED | REJECTED | ALL */
  const [advanceViewFilter, setAdvanceViewFilter] = useState("pending_advance")
  const [pendingAdvanceCount, setPendingAdvanceCount] = useState(0)
  const prevPaymentsFilterKeyRef = useRef("")
  const prevAdvancesFilterKeyRef = useRef("")

  const [unclearedList, setUnclearedList] = useState([])
  const [forApprovalList, setForApprovalList] = useState([])
  const [reconcileDateFrom, setReconcileDateFrom] = useState("2024-01-01")
  const [reconcileDateTo, setReconcileDateTo] = useState("2024-02-10")
  const [loadingUncleared, setLoadingUncleared] = useState(false)
  const [loadingForApproval, setLoadingForApproval] = useState(false)
  const [reconcileLoading, setReconcileLoading] = useState(false)
  const [reconcileResult, setReconcileResult] = useState(null)
  const [bankStatementLoading, setBankStatementLoading] = useState(false)
  const [bankStatementMessage, setBankStatementMessage] = useState(null)
  const [updatingPaymentId, setUpdatingPaymentId] = useState(null)

  const [ledgerData, setLedgerData] = useState(null)
  const [centralLedgerData, setCentralLedgerData] = useState(null)
  const [ledgerSource, setLedgerSource] = useState(/** @type {"sub"|"central"} */ ("sub"))
  const [loadingLedger, setLoadingLedger] = useState(false)
  const [loadingCentralLedger, setLoadingCentralLedger] = useState(false)
  const [centralSyncRunning, setCentralSyncRunning] = useState(false)
  const [centralSyncStatusText, setCentralSyncStatusText] = useState("")
  /** When ledger panel is open, used to re-fetch after farmer plant payment transfer. */
  const ledgerRefreshContextRef = useRef(null)

  const [acceptingBulkId, setAcceptingBulkId] = useState(null)
  const [bulkPaymentEntryOpen, setBulkPaymentEntryOpen] = useState(false)
  const [dealerWalletCreditOpen, setDealerWalletCreditOpen] = useState(false)
  const [paymentTransferOpen, setPaymentTransferOpen] = useState(false)
  const [transferRequestOpen, setTransferRequestOpen] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearchTerm(searchTerm), 400)
    return () => clearTimeout(t)
  }, [searchTerm])

  useEffect(() => {
    if (!hasPaymentsAccess) return
    let cancelled = false
    ;(async () => {
      try {
        const { pagination } = await fetchFarmerOrderPayments({
          debouncedSearchTerm: "",
          page: 1,
          rowsPerPage: 1,
          pendingAdvanceOnly: true
        })
        if (!cancelled) {
          setPendingAdvanceCount(Number(pagination?.total) || 0)
        }
      } catch {
        /* badge is optional */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [hasPaymentsAccess])

  const loadPaymentsPage = useCallback(async ({ targetPage, append, advancesMode = false }) => {
    const orderStatusFilter = advancesMode
      ? advanceViewFilter === "pending_advance" || advanceViewFilter === "all_advance" || advanceViewFilter === "ALL"
        ? undefined
        : advanceViewFilter
      : statusFilter === "ALL"
        ? undefined
        : statusFilter
    const bulkStatusFilter = statusFilter === "ALL" ? "" : BULK_STATUS_BY_UI_FILTER[statusFilter] || ""
    const wantOrder = advancesMode || typeFilter === "ALL" || typeFilter === "ORDER"
    const wantBulk = !advancesMode && (typeFilter === "ALL" || typeFilter === "BULK")

    try {
      let nextOrderRows = []
      let orderPagination = null
      let orderSummary = null
      if (wantOrder && selectedOrg === "ram-biotech") {
        const farmerParams = {
          debouncedSearchTerm,
          page: targetPage,
          rowsPerPage: ROWS,
          allStatuses: advancesMode
            ? advanceViewFilter === "all_advance" || advanceViewFilter === "ALL"
            : statusFilter === "ALL",
          paymentStatus: orderStatusFilter
        }
        if (advancesMode) {
          if (advanceViewFilter === "pending_advance") {
            farmerParams.pendingAdvanceOnly = true
          } else {
            farmerParams.paymentTiming = "advance"
            if (advanceViewFilter === "all_advance" || advanceViewFilter === "ALL") {
              farmerParams.allStatuses = true
            }
          }
        }
        const { rows, pagination, summary } = await fetchFarmerOrderPayments(farmerParams)
        nextOrderRows = rows
        orderPagination = pagination
        orderSummary = summary
      } else if (wantOrder && !advancesMode && selectedOrg !== "ram-biotech") {
        const { rows, pagination } = await fetchAgriOrderPayments({
          debouncedSearchTerm,
          page: targetPage,
          rowsPerPage: ROWS,
          paymentStatusFilter: orderStatusFilter || ""
        })
        nextOrderRows = rows
        orderPagination = pagination
      }

      let nextBulkRows = []
      let bulkPagination = null
      if (wantBulk) {
        const bulkResult = await fetchBulkPaymentsList({
          bulkPage: targetPage,
          rowsPerPage: ROWS,
          bulkStatusFilter,
          debouncedSearchTerm
        })
        nextBulkRows = bulkResult.rows
        bulkPagination = bulkResult.pagination
      }

      let pendingLedgerRows = []
      let pendingLedgerPagination = null
      const wantLedgerPending =
        !advancesMode &&
        (typeFilter === "ALL" || typeFilter === "ORDER") &&
        (statusFilter === "ALL" ||
          statusFilter === "PENDING" ||
          statusFilter === "COLLECTED" ||
          statusFilter === "REJECTED")
      if (wantLedgerPending) {
        const led = await fetchMoneyLedgerPartyPendingRows({
          selectedOrg,
          statusFilter: statusFilter === "ALL" ? "PENDING" : statusFilter,
          debouncedSearchTerm,
          page: targetPage,
          rowsPerPage: ROWS
        })
        pendingLedgerRows = led.rows
        pendingLedgerPagination = led.pagination
      }

      const mergedOrderRows = wantLedgerPending
        ? [...pendingLedgerRows, ...nextOrderRows]
        : nextOrderRows

      setOrderPayments((prev) => (append ? [...prev, ...mergedOrderRows] : mergedOrderRows))
      setBulkPayments((prev) => (append && wantBulk ? [...prev, ...nextBulkRows] : wantBulk ? nextBulkRows : []))

      const orderTotalPages = wantOrder ? getTotalPagesFromPagination(orderPagination, targetPage) : 0
      const bulkTotalPages = wantBulk ? getTotalPagesFromPagination(bulkPagination, targetPage) : 0
      const ledgerPendingPages = wantLedgerPending
        ? getTotalPagesFromPagination(pendingLedgerPagination, targetPage)
        : 0
      setHasMorePayments(targetPage < Math.max(orderTotalPages, bulkTotalPages, ledgerPendingPages))

      if (!append || targetPage === 1) {
        const orderTotal =
          (wantOrder ? Number(orderPagination?.total) || 0 : 0) +
          (wantLedgerPending ? Number(pendingLedgerPagination?.total) || 0 : 0)
        const bulkTotal = wantBulk ? Number(bulkPagination?.total) || 0 : 0
        const ledgerPendingCount = wantLedgerPending
          ? Number(pendingLedgerPagination?.pendingCount) || 0
          : 0
        setPaymentsTotals({
          orderTotal,
          bulkTotal,
          collectedSum:
            (Number(orderSummary?.paidAmountSum) || 0) +
            (Number(bulkPagination?.totalAmountSum) || 0),
          pendingCount:
            (Number(orderSummary?.pendingCount) || 0) +
            (Number(bulkPagination?.pendingCount) || 0) +
            ledgerPendingCount,
          collectedCount:
            (Number(orderSummary?.collectedCount) || 0) +
            (Number(bulkPagination?.collectedCount) || 0),
          rejectedCount:
            (Number(orderSummary?.rejectedCount) || 0) +
            (Number(bulkPagination?.rejectedCount) || 0),
          fromServer: Boolean(orderPagination || bulkPagination || pendingLedgerPagination || advancesMode)
        })
      }

      if (advancesMode && targetPage === 1 && advanceViewFilter === "pending_advance") {
        setPendingAdvanceCount(
          Number(orderPagination?.total) ||
            nextOrderRows.length ||
            nextOrderRows.filter((p) => p.payment?.paymentStatus === "PENDING").length
        )
      }
    } catch (e) {
      console.error(e)
      Toast.error("Failed to load payments")
      if (!append) {
        setOrderPayments([])
        setBulkPayments([])
        setPaymentsTotals({
          orderTotal: 0,
          bulkTotal: 0,
          collectedSum: 0,
          pendingCount: 0,
          collectedCount: 0,
          rejectedCount: 0,
          fromServer: false
        })
      }
      setHasMorePayments(false)
    }
  }, [selectedOrg, debouncedSearchTerm, statusFilter, advanceViewFilter, typeFilter])

  useEffect(() => {
    if (activeTab !== "payments") return
    let mounted = true
    const paymentsFilterKey = JSON.stringify({
      selectedOrg,
      debouncedSearchTerm,
      statusFilter,
      typeFilter
    })

    if (prevPaymentsFilterKeyRef.current !== paymentsFilterKey) {
      prevPaymentsFilterKeyRef.current = paymentsFilterKey
      setOrderPayments([])
      setBulkPayments([])
      setHasMorePayments(false)
      if (page !== 1) {
        setPage(1)
        return
      }
    }

    const load = async () => {
      if (page === 1) setLoading(true)
      else setLoadingMorePayments(true)
      await loadPaymentsPage({ targetPage: page, append: page > 1 })
      if (mounted) {
        setLoading(false)
        setLoadingMorePayments(false)
      }
    }

    load()
    return () => {
      mounted = false
    }
  }, [activeTab, page, loadPaymentsPage, selectedOrg, debouncedSearchTerm, statusFilter, typeFilter])

  useEffect(() => {
    if (activeTab !== "advances") return
    let mounted = true
    const advancesFilterKey = JSON.stringify({
      selectedOrg,
      debouncedSearchTerm,
      advanceViewFilter
    })

    if (prevAdvancesFilterKeyRef.current !== advancesFilterKey) {
      prevAdvancesFilterKeyRef.current = advancesFilterKey
      setOrderPayments([])
      setBulkPayments([])
      setHasMorePayments(false)
      if (page !== 1) {
        setPage(1)
        return
      }
    }

    const load = async () => {
      if (page === 1) setLoading(true)
      else setLoadingMorePayments(true)
      await loadPaymentsPage({ targetPage: page, append: page > 1, advancesMode: true })
      if (mounted) {
        setLoading(false)
        setLoadingMorePayments(false)
      }
    }

    load()
    return () => {
      mounted = false
    }
  }, [activeTab, page, loadPaymentsPage, selectedOrg, debouncedSearchTerm, advanceViewFilter])

  const refreshPayments = useCallback(async () => {
    if (activeTab !== "payments" && activeTab !== "advances") return
    if (page !== 1) {
      setPage(1)
      return
    }
    setPage(1)
    setLoading(true)
    await loadPaymentsPage({
      targetPage: 1,
      append: false,
      advancesMode: activeTab === "advances"
    })
    setLoading(false)
  }, [activeTab, loadPaymentsPage, page])

  const fetchUncleared = async () => {
    setLoadingUncleared(true)
    try {
      const instance = NetworkManager(API.BANKING.GET_PENDING_PAYMENTS)
      const res = await instance.request({}, { dateFrom: reconcileDateFrom, dateTo: reconcileDateTo })
      setUnclearedList(res?.data?.data ?? [])
    } catch (e) {
      Toast.error(e?.response?.data?.message || "Failed to load uncleared payments")
      setUnclearedList([])
    } finally {
      setLoadingUncleared(false)
    }
  }

  const fetchForApproval = async () => {
    setLoadingForApproval(true)
    try {
      const instance = NetworkManager(API.BANKING.GET_VERIFIED_PAYMENTS)
      const res = await instance.request({}, { dateFrom: reconcileDateFrom, dateTo: reconcileDateTo })
      setForApprovalList(res?.data?.data ?? [])
    } catch (e) {
      Toast.error(e?.response?.data?.message || "Failed to load payments for approval")
      setForApprovalList([])
    } finally {
      setLoadingForApproval(false)
    }
  }

  useEffect(() => {
    if (activeTab === "bank") {
      fetchUncleared()
      fetchForApproval()
    }
  }, [activeTab, reconcileDateFrom, reconcileDateTo])

  const handleFetchBankStatement = async () => {
    setBankStatementLoading(true)
    setBankStatementMessage(null)
    try {
      const instance = NetworkManager(API.BANKING.POST_STATEMENT_SYNC)
      const res = await instance.request({
        fromDate: reconcileDateFrom,
        toDate: reconcileDateTo,
      })
      const body = res?.data ?? {}
      const inserted = body.inserted ?? 0
      const skipped = body.skipped ?? 0
      const msg = body.message || `Inserted ${inserted} new statement row(s), skipped ${skipped} duplicate(s).`
      setBankStatementMessage(msg)
      Toast.success(msg)
    } catch (e) {
      const errText = e?.message || e?.response?.data?.message || "Statement fetch failed"
      Toast.error(errText)
      setBankStatementMessage(errText)
    } finally {
      setBankStatementLoading(false)
    }
  }

  const handleReconcile = async () => {
    setReconcileLoading(true)
    setReconcileResult(null)
    try {
      const instance = NetworkManager(API.BANKING.POST_RECONCILE)
      const res = await instance.request({ dateFrom: reconcileDateFrom, dateTo: reconcileDateTo })
      setReconcileResult(res?.data ?? {})
      Toast.success(
        res?.data?.message ||
          (res?.data?.updatedCount ? `${res.data.updatedCount} payment(s) verified by bank` : "Reconciliation complete")
      )
      fetchUncleared()
      fetchForApproval()
    } catch (e) {
      Toast.error(e?.response?.data?.message || "Reconciliation failed")
      setReconcileResult({ errors: [{ message: e?.response?.data?.message || "Reconciliation failed" }] })
    } finally {
      setReconcileLoading(false)
    }
  }

  const handleApproveOrReject = async (orderIdNum, paymentId, newStatus, source, orderMongoId, paymentIndex) => {
    setUpdatingPaymentId(paymentId)
    try {
      if (source === "agriSales") {
        const instance = NetworkManager(API.INVENTORY.UPDATE_AGRI_SALES_ORDER_PAYMENT_STATUS)
        await instance.request({ paymentStatus: newStatus }, [`${orderMongoId}/payment/${paymentIndex}/status`])
      } else {
        const instance = NetworkManager(API.ORDER.UPDATE_PAYMENT_STATUS)
        await instance.request({ orderId: orderIdNum, paymentId, paymentStatus: newStatus })
      }
      Toast.success(
        newStatus === "COLLECTED"
          ? "Payment approved"
          : "Payment rejected (transfer requests restore source order when applicable)"
      )
      fetchForApproval()
    } catch (e) {
      Toast.error(e?.response?.data?.message || "Update failed")
    } finally {
      setUpdatingPaymentId(null)
    }
  }

  const runPaymentStatusUpdate = async (row, newStatus) => {
    try {
      if (row?.__source === "moneyLedgerPending" || row?.kind) {
        const id = row._id || row.payment?._id
        if (newStatus === "COLLECTED") {
          await acceptMoneyLedgerPartyPending(id)
          Toast.success("Accepted — posted to Money Ledger")
        } else if (newStatus === "REJECTED") {
          await rejectMoneyLedgerPartyPending(id)
          Toast.success("Adjustment rejected")
        } else {
          Toast.error("Use Completed to accept or Rejected to decline")
          return false
        }
        refreshPayments()
        return true
      }
      if (selectedOrg === "ram-agri") {
        const paymentIndex = row.paymentIndex !== undefined ? row.paymentIndex : 0
        const instance = NetworkManager(API.INVENTORY.UPDATE_AGRI_SALES_ORDER_PAYMENT_STATUS)
        await instance.request({ paymentStatus: newStatus }, [`${row._id}/payment/${paymentIndex}/status`])
      } else {
        const instance = NetworkManager(API.ORDER.UPDATE_PAYMENT_STATUS)
        await instance.request({
          orderId: row.orderId,
          paymentId: row.payment?._id,
          paymentStatus: newStatus
        })
      }
      Toast.success("Payment status updated")
      refreshPayments()
      return true
    } catch (e) {
      Toast.error(e?.response?.data?.message || "Update failed")
      return false
    }
  }

  const handleOrderStatusSave = async (displayRow, newStatus) => {
    const raw = displayRow.__raw
    if (!raw) return false
    if (displayRow.__source === "moneyLedgerPending") {
      const label = newStatus === "COLLECTED" ? "accept & post to ledger" : String(newStatus).toLowerCase()
      if (!window.confirm(`${label}?`)) return false
      return runPaymentStatusUpdate({ ...raw, __source: "moneyLedgerPending" }, newStatus)
    }
    if (!window.confirm(`Change payment status to ${newStatus}?`)) return false
    return runPaymentStatusUpdate(raw, newStatus)
  }

  const handleAcceptBulk = async (bulkId) => {
    setAcceptingBulkId(bulkId)
    try {
      const instance = NetworkManager(API.ORDER.ACCEPT_BULK_PAYMENT)
      await instance.request({}, { pathParams: [bulkId] })
      Toast.success("Bulk payment accepted.")
      refreshPayments()
    } catch (e) {
      Toast.error(e?.response?.data?.message || "Failed to accept bulk payment")
    } finally {
      setAcceptingBulkId(null)
    }
  }

  const loadCentralLedgerForContext = useCallback(
    async (ctx) => {
      if (!ctx?.customerMobile) return
      setLoadingCentralLedger(true)
      try {
        const partyType = ctx.org === "ram-agri" ? "AGRI_CUSTOMER" : "FARMER"
        const accountCode = ctx.org === "ram-agri" ? "AR_AGRI" : "AR_FARMER"
        const mobile = String(ctx.customerMobile).replace(/\D/g, "").slice(-10)
        const data = await fetchCentralPartyStatement({
          partyType,
          partyId: mobile,
          accountCode,
          startDate,
          endDate
        })
        const mapped = mapCentralPartyStatementToPanel(data, {
          name: ctx.customerName,
          mobile
        })
        setCentralLedgerData(mapped)
      } catch (e) {
        console.error(e)
        Toast.error(e?.response?.data?.message || "Failed to load central ledger")
        setCentralLedgerData(null)
      } finally {
        setLoadingCentralLedger(false)
      }
    },
    [startDate, endDate]
  )

  const pollCentralSyncStatus = useCallback(async () => {
    try {
      const job = await fetchCentralLedgerSyncStatus()
      if (job?.running) {
        setCentralSyncRunning(true)
        setCentralSyncStatusText("Central sync in progress…")
        return true
      }
      setCentralSyncRunning(false)
      if (job?.stats) {
        const posted =
          (job.stats.farmer?.posted || 0) +
          (job.stats.agri?.posted || 0) +
          (job.stats.dealer?.posted || 0) +
          (job.stats.wallet?.posted || 0) +
          (job.stats.bank?.posted || 0)
        setCentralSyncStatusText(
          job.error
            ? `Sync failed: ${job.error}`
            : `Last sync: ${posted} lines posted`
        )
      }
      return false
    } catch {
      setCentralSyncRunning(false)
      return false
    }
  }, [])

  useEffect(() => {
    if (!hasPaymentsAccess) return undefined
    pollCentralSyncStatus()
    if (!centralSyncRunning) return undefined
    const id = setInterval(async () => {
      const still = await pollCentralSyncStatus()
      if (!still && ledgerSource === "central" && ledgerRefreshContextRef.current) {
        void loadCentralLedgerForContext(ledgerRefreshContextRef.current)
      }
    }, 3000)
    return () => clearInterval(id)
  }, [
    centralSyncRunning,
    hasPaymentsAccess,
    pollCentralSyncStatus,
    ledgerSource,
    loadCentralLedgerForContext
  ])

  const handleStartCentralSync = async () => {
    try {
      await startCentralLedgerSync({
        sources: ["farmer", "agri", "dealer", "wallet", "bank"]
      })
      setCentralSyncRunning(true)
      setCentralSyncStatusText("Sync started…")
      Toast.success("Central ledger sync started")
    } catch (e) {
      if (e?.response?.status === 409) {
        setCentralSyncRunning(true)
        Toast.info("Sync already running")
        pollCentralSyncStatus()
      } else {
        Toast.error(e?.response?.data?.message || "Failed to start sync")
      }
    }
  }

  const handleLedgerSourceChange = async (next) => {
    setLedgerSource(next)
    if (next === "central") {
      const ctx = ledgerRefreshContextRef.current
      if (ctx) await loadCentralLedgerForContext(ctx)
    }
  }

  const fetchLedgerForCustomer = async (customerMobile, customerName, farmerId) => {
    setLoadingLedger(true)
    setLedgerData(null)
    setCentralLedgerData(null)
    setLedgerSource("sub")
    ledgerRefreshContextRef.current = null
    try {
      if (selectedOrg === "ram-agri") {
        const params = {}
        if (customerMobile) params.customerMobile = customerMobile
        if (customerName) params.customerName = customerName
        if (startDate && endDate) {
          params.startDate = moment(startDate).format("YYYY-MM-DD")
          params.endDate = moment(endDate).format("YYYY-MM-DD")
        }
        const instance = NetworkManager(API.INVENTORY.GET_RAM_AGRI_CUSTOMER_LEDGER)
        const response = await instance.request({}, params)
        const apiResponse = response?.data
        if (apiResponse?.status === "Success" || apiResponse?.success) {
          const mapped = mapRamAgriCustomerLedgerApiToFullPanel(apiResponse.data || {})
          if (mapped) {
            ledgerRefreshContextRef.current = {
              org: "ram-agri",
              customerMobile,
              customerName,
              farmerId
            }
            setLedgerData({
              ...mapped,
              meta: {
                ...(mapped.meta || {}),
                ledgerTitle: "Ram Agri customer ledger",
                partyWord: "customer",
                transferSearchLabel: "Search customer (name/mobile)",
                ledgerApis: {
                  searchTargets: searchRamAgriCustomersForLedgerTransfer,
                  transferAdvance: transferRamAgriCustomerAdvance,
                  createManualEntry: createRamAgriLedgerManualEntry
                },
                canTransferAdvance: hasPaymentAccess,
                onRefresh: async () => {
                  await fetchLedgerForCustomer(customerMobile, customerName, farmerId)
                }
              }
            })
          } else {
            Toast.error("No ledger data for this customer")
          }
        } else {
          Toast.error(apiResponse?.message || "Failed to load ledger")
        }
      } else {
        const mobile = (customerMobile && String(customerMobile).replace(/\D/g, "")) || ""
        const fid = normalizeFarmerIdForLedger(farmerId)
        if (!fid && mobile.length < 10) {
          Toast.error("Enter a valid 10-digit mobile or farmer ID to open the nursery ledger")
          setLoadingLedger(false)
          return
        }
        const mapped = await fetchFarmerPlantLedger({
          farmerId: fid,
          customerMobile: mobile.length >= 10 ? mobile.slice(-10) : mobile || undefined,
          startDate,
          endDate
        })
        if (mapped) {
          ledgerRefreshContextRef.current = {
            org: "ram-biotech",
            customerMobile,
            customerName,
            farmerId
          }
          // Add transfer helpers for plant ledger UI (kept in meta to avoid changing the ledger shape).
          const withMeta = {
            ...mapped,
            meta: {
              ...(mapped.meta || {}),
              canTransferAdvance: hasPaymentAccess,
              onRefresh: async () => {
                const m = (customerMobile && String(customerMobile).replace(/\D/g, "")) || ""
                await fetchLedgerForCustomer(m, customerName, farmerId)
              }
            }
          }
          setLedgerData(withMeta)
        }
        else Toast.error("No ledger data for this farmer (check mobile / ID and date range)")
      }
    } catch (e) {
      console.error(e)
      Toast.error(selectedOrg === "ram-agri" ? "Failed to fetch customer ledger" : "Failed to fetch farmer plant ledger")
    } finally {
      setLoadingLedger(false)
    }
  }

  const pendingCount =
    paymentsTotals.fromServer && activeTab === "payments"
      ? paymentsTotals.pendingCount
      : orderPayments.filter((p) => p.orderPaymentStatus === "PENDING").length +
        bulkPayments.filter((b) => b.paymentStatus === "PENDING").length

  const paymentsTotalCount =
    typeFilter === "ORDER"
      ? paymentsTotals.orderTotal
      : typeFilter === "BULK"
        ? paymentsTotals.bulkTotal
        : paymentsTotals.orderTotal + paymentsTotals.bulkTotal

  const kpiTotals =
    paymentsTotals.fromServer
      ? {
          fromServer: true,
          totalEntries: paymentsTotals.orderTotal + paymentsTotals.bulkTotal,
          collectedSum: paymentsTotals.collectedSum,
          pendingCount: paymentsTotals.pendingCount,
          collectedCount: paymentsTotals.collectedCount,
          rejectedCount: paymentsTotals.rejectedCount
        }
      : undefined

  const handleLoadMorePayments = useCallback(() => {
    if (loading || loadingMorePayments || !hasMorePayments) return
    setPage((prev) => prev + 1)
  }, [loading, loadingMorePayments, hasMorePayments])

  const initials =
    (userData?.name || userData?.firstName || "AC")
      .split(" ")
      .map((s) => s[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "AC"

  if (!hasPaymentsAccess) {
    return (
      <Box sx={{ p: 3 }}>
        <Card sx={{ maxWidth: 600, mx: "auto", mt: 4 }}>
          <CardContent sx={{ textAlign: "center", p: 4 }}>
            <Shield sx={{ fontSize: 64, color: "#f44336", mb: 2 }} />
            <Typography variant="h5" gutterBottom color="error">
              Access Denied
            </Typography>
            <Typography variant="body2" color="text.secondary">
              This feature is only available to Accountant, Super Admin, and Ram
              Agri Input Master (Ram Agri only).
            </Typography>
          </CardContent>
        </Card>
      </Box>
    )
  }

  if (
    loading &&
    ((activeTab === "payments" && orderPayments.length === 0 && bulkPayments.length === 0) ||
      (activeTab === "advances" && orderPayments.length === 0))
  ) {
    return <PageLoader />
  }

  return (
    <div className="agri-ledger-dashboard w-full min-w-0 overflow-x-hidden bg-background">
      <DashboardHeader
        selectedOrg={selectedOrg}
        onOrgChange={(id) => {
          if (agriOnly && id !== "ram-agri") return
          setSelectedOrg(id)
          setPage(1)
        }}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        pendingCount={pendingCount}
        pendingAdvanceCount={pendingAdvanceCount}
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        userInitials={initials}
        agriOnly={agriOnly}
        showPayouts={hasPaymentAccessPlant}
        viewOnly={isAccountantAssistant}
      />

      <main className="px-5 py-4 space-y-4 max-w-[1600px] mx-auto w-full min-w-0 box-border">
        {activeTab === "drivers" && <DriverPaymentsTab />}

        {activeTab === "balances" && (
          <OutstandingBalancesTab
            selectedOrg={selectedOrg}
            search={debouncedSearchTerm}
            onViewLedger={(mobile, name, farmerId) => fetchLedgerForCustomer(mobile, name, farmerId)}
          />
        )}

        {activeTab === "payments" && (
          <>
            <div className="flex flex-wrap gap-3 items-end mb-2">
              <button
                type="button"
                className="btn-primary text-xs"
                onClick={() => {
                  refreshPayments()
                }}
              >
                Refresh
              </button>
              {hasPaymentAccess && (
                <button
                  type="button"
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-violet-600 text-violet-800 bg-white hover:bg-violet-50"
                  onClick={() => setBulkPaymentEntryOpen(true)}
                >
                  New bulk payment
                </button>
              )}
              {hasPaymentAccess && (
                <button
                  type="button"
                  className="rounded-md border border-amber-600 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 shadow-sm hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  onClick={() => setPaymentTransferOpen(true)}
                >
                  Transfer payment
                </button>
              )}
              {hasPaymentAccess && (
                <button
                  type="button"
                  className="rounded-md border border-sky-600 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-950 shadow-sm hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  onClick={() => setTransferRequestOpen(true)}
                >
                  New transfer request
                </button>
              )}
              {hasPaymentAccess && selectedOrg === "ram-biotech" && (
                <button
                  type="button"
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-emerald-700 text-emerald-900 bg-white hover:bg-emerald-50"
                  onClick={() => setDealerWalletCreditOpen(true)}
                >
                  Credit dealer wallet
                </button>
              )}
            </div>

            {!hideKpis && (
              <KpiCards orderPayments={orderPayments} bulkPayments={bulkPayments} totals={kpiTotals} />
            )}

            <UnifiedPaymentsTable
              orderPayments={orderPayments}
              bulkPayments={bulkPayments}
              onOrderStatusSave={handleOrderStatusSave}
              onBulkAccept={handleAcceptBulk}
              onViewLedger={(mobile, name, farmerId) => fetchLedgerForCustomer(mobile, name, farmerId)}
              acceptingBulkId={acceptingBulkId}
              canEditStatus={hasPaymentAccess}
              statusFilter={statusFilter}
              onStatusFilterChange={(next) => {
                setStatusFilter(next)
                setPage(1)
              }}
              typeFilter={typeFilter}
              onTypeFilterChange={(next) => {
                setTypeFilter(next)
                setPage(1)
              }}
              totalCount={paymentsTotalCount}
              hasMore={hasMorePayments}
              loadingMore={loadingMorePayments}
              onLoadMore={handleLoadMorePayments}
              onRefresh={refreshPayments}
              refreshing={loading}
              filterTotals={{
                byType: {
                  ALL: paymentsTotals.orderTotal + paymentsTotals.bulkTotal,
                  ORDER: paymentsTotals.orderTotal,
                  BULK: paymentsTotals.bulkTotal
                }
              }}
            />

            <p className="text-[11px] text-muted-foreground text-center">
              Scroll inside the table to load older pages. Totals come from the server.
            </p>
          </>
        )}

        {activeTab === "advances" && (
          <>
            {selectedOrg !== "ram-biotech" ? (
              <div className="erp-card p-6 text-center text-sm text-muted-foreground">
                Advances apply to farmer plant orders (Ram Biotech) only.
              </div>
            ) : (
              <>
                <UnifiedPaymentsTable
                  advancesMode
                  orderPayments={orderPayments}
                  bulkPayments={[]}
                  onOrderStatusSave={handleOrderStatusSave}
                  onBulkAccept={handleAcceptBulk}
                  onViewLedger={(mobile, name, farmerId) => fetchLedgerForCustomer(mobile, name, farmerId)}
                  acceptingBulkId={acceptingBulkId}
                  canEditStatus={hasPaymentAccess}
                  advanceViewFilter={advanceViewFilter}
                  onAdvanceViewFilterChange={(next) => {
                    setAdvanceViewFilter(next)
                    setPage(1)
                  }}
                  totalCount={paymentsTotals.orderTotal}
                  hasMore={hasMorePayments}
                  loadingMore={loadingMorePayments}
                  onLoadMore={handleLoadMorePayments}
                  onRefresh={refreshPayments}
                  refreshing={loading}
                />
              </>
            )}
          </>
        )}

        {activeTab === "ledger-parties" && (
          <LedgerPartiesTable
            selectedOrg={selectedOrg}
            onOpenLedger={(mobile, name, farmerId) => fetchLedgerForCustomer(mobile, name, farmerId)}
            dateRangeLabel={
              startDate && endDate
                ? `${moment(startDate).format("DD MMM YYYY")} – ${moment(endDate).format("DD MMM YYYY")}`
                : ""
            }
          />
        )}

        {activeTab === "central-ledger" && (
          <CentralLedgerTab
            selectedOrg={selectedOrg}
            startDate={startDate}
            endDate={endDate}
            onStartDateChange={(d) => setSelectedDateRange([d, endDate])}
            onEndDateChange={(d) => setSelectedDateRange([startDate, d])}
            canSync={hasPaymentAccess}
            onOpenPartyLedger={(partyId, partyType) => {
              const org =
                partyType === "AGRI_CUSTOMER" ? "ram-agri" : "ram-biotech"
              if (org !== selectedOrg) setSelectedOrg(org)
              void (async () => {
                await fetchLedgerForCustomer(partyId, partyId, undefined)
                setLedgerSource("central")
                const ctx = ledgerRefreshContextRef.current
                if (ctx) await loadCentralLedgerForContext(ctx)
              })()
            }}
          />
        )}

        {activeTab === "money-ledger" && (
          <MoneyLedgerAccountantTab
            selectedOrg={selectedOrg}
            canAdjust={hasPaymentAccess}
          />
        )}

        {activeTab === "payouts" && hasPaymentAccessPlant && <PayoutsMakerChecker />}

        {activeTab === "bank" && (
          <BankReconciliationLive
            reconcileDateFrom={reconcileDateFrom}
            reconcileDateTo={reconcileDateTo}
            onDateFromChange={setReconcileDateFrom}
            onDateToChange={setReconcileDateTo}
            unclearedList={unclearedList}
            forApprovalList={forApprovalList}
            loadingUncleared={loadingUncleared}
            loadingForApproval={loadingForApproval}
            reconcileLoading={reconcileLoading}
            reconcileResult={reconcileResult}
            bankStatementLoading={bankStatementLoading}
            bankStatementMessage={bankStatementMessage}
            onFetchBankStatement={handleFetchBankStatement}
            updatingPaymentId={updatingPaymentId}
            onRefreshUncleared={fetchUncleared}
            onRefreshForApproval={fetchForApproval}
            onReconcile={handleReconcile}
            onApproveOrReject={handleApproveOrReject}
          />
        )}
      </main>

      <BulkPaymentEntryDialog
        open={bulkPaymentEntryOpen}
        onClose={() => setBulkPaymentEntryOpen(false)}
        mode={selectedOrg === "ram-agri" ? "agri" : "plant"}
        onSuccess={() => {
          refreshPayments()
        }}
      />

      <PaymentTransferDialog
        open={paymentTransferOpen}
        onClose={() => setPaymentTransferOpen(false)}
        onSuccess={() => {
          refreshPayments()
          const ctx = ledgerRefreshContextRef.current
          if (ctx?.org === selectedOrg) {
            void fetchLedgerForCustomer(ctx.customerMobile, ctx.customerName, ctx.farmerId)
          }
        }}
      />

      <OrderTransferRequestDialog
        open={transferRequestOpen}
        onClose={() => setTransferRequestOpen(false)}
        onSuccess={() => refreshPayments()}
      />

      <DealerWalletCreditDialog
        open={dealerWalletCreditOpen}
        onClose={() => setDealerWalletCreditOpen(false)}
      />

      <LedgerPanel
        ledger={ledgerData}
        centralLedger={centralLedgerData}
        ledgerSource={ledgerSource}
        onLedgerSourceChange={handleLedgerSourceChange}
        loadingCentral={loadingCentralLedger}
        onRefreshCentral={() => {
          const ctx = ledgerRefreshContextRef.current
          if (ctx) void loadCentralLedgerForContext(ctx)
        }}
        canSyncCentral={hasPaymentAccess}
        onSyncCentral={handleStartCentralSync}
        syncRunning={centralSyncRunning}
        syncStatusText={centralSyncStatusText}
        onClose={() => {
          ledgerRefreshContextRef.current = null
          setLedgerData(null)
          setCentralLedgerData(null)
          setLedgerSource("sub")
        }}
        canTransferOrderPayment={hasPaymentAccess}
        onOpenPaymentTransfer={() => setPaymentTransferOpen(true)}
      />
      {loadingLedger && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-foreground/10 text-sm text-foreground">
          Loading ledger…
        </div>
      )}
    </div>
  )
}

export default AccountantDashboard
