import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LayoutGrid, List, Package, RefreshCw, Search, Truck, Undo2, User } from "lucide-react";
import { NetworkManager, API } from "network/core";
import { Toast } from "helpers/toasts/toastHelper";
import { useIsAccountantAssistant, useIsOfficeAdmin, useIsSuperAdmin } from "utils/roleUtils";
import DispatchAccordion from "../dashboard/DispatchAccordion";
import DispatchForm from "../dashboard/DispatchedForm";
import DeliveryChallanPDF from "../dashboard/DeliveryChallan";
import RamBiotechInvoicePDF from "../dashboard/RamBiotechInvoicePDF";
import CollectSlipPDF from "../dashboard/CollectSlipPDF";
import OrderCompleteDialog from "../dashboard/OrderCompleteDialog";
import InstantOrderCompleteDialog from "./InstantOrderCompleteDialog";
import CompletedDeliveryViewDialog from "../dashboard/CompletedDeliveryViewDialog";
import DispatchedVehiclesTable from "./DispatchedVehiclesTable";
import ChangeFleetDialog from "./ChangeFleetDialog";
import VehicleReturnsDialog from "./VehicleReturnsDialog";
import DispatchedVehiclesStats from "./DispatchedVehiclesStats";
import DispatchDateFilter from "./DispatchDateFilter";
import { useDispatchVehicleDialogs } from "./useDispatchVehicleDialogs";
import { useInvoiceAadharPrompt } from "./useInvoiceAadharPrompt";
import { useDuplicateInvoicePrompt } from "./useDuplicateInvoicePrompt";
import {
  runDeliveryChallanFlow,
  runInvoiceFlow,
  saveOrderPrintAdvanceOnDc,
} from "./dispatchDocumentActions";
import {
  STATUS_TABS,
  LOAD_FILTER_TABS,
  computeDispatchStats,
  collectDispatchSearchHits,
  resolveDatePresetRange,
  groupDispatchesByDate,
  summarizeDispatchRow,
  matchesLoadFilter,
  toYmd,
} from "./dispatchVehiclesUtils";
import PendingVehicleCompleteWizardDialog from "./PendingVehicleCompleteWizardDialog";
import {
  computeFocusDay,
  fetchPendingForFocusDay,
  shouldAutoOpenWizard,
} from "./pendingVehicleCompleteQueue";

const PAGE_SIZE = 20;
const WIZARD_PAGE_SIZE = 50;
/** Last 7 days so yesterday’s loaded vehicles (e.g. #1479) still show. */
const DEFAULT_DATE_PRESET = "last7";

export default function DispatchedVehiclesPage() {
  const isAccountantAssistant = useIsAccountantAssistant();
  const isSuperAdmin = useIsSuperAdmin();
  const isOfficeAdmin = useIsOfficeAdmin();
  const canSeeWizard = isSuperAdmin || isOfficeAdmin;
  const initialRange = isAccountantAssistant
    ? { startDate: "", endDate: "" }
    : resolveDatePresetRange(DEFAULT_DATE_PRESET);
  const [dispatches, setDispatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [ledger, setLedger] = useState("new");
  const [statusTab, setStatusTab] = useState("ALL");
  const [loadFilter, setLoadFilter] = useState("ALL");
  const [datePreset, setDatePreset] = useState(isAccountantAssistant ? "all" : DEFAULT_DATE_PRESET);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [viewMode, setViewMode] = useState("table");
  const [pdfBusyId, setPdfBusyId] = useState(null);
  const [completeViewDispatch, setCompleteViewDispatch] = useState(null);
  const [fleetDispatch, setFleetDispatch] = useState(null);
  const [returnsOpen, setReturnsOpen] = useState(false);
  const pageRef = useRef(1);
  const loadMoreInFlightRef = useRef(false);
  /** Drops a slow response after the date range or filters change. */
  const requestGen = useRef(0);
  const focusDay = useMemo(() => computeFocusDay(toYmd()), []);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardQueue, setWizardQueue] = useState([]);
  const [wizardLoading, setWizardLoading] = useState(false);
  const [wizardError, setWizardError] = useState("");
  const [wizardTotalCount, setWizardTotalCount] = useState(0);
  const [wizardMinimized, setWizardMinimized] = useState(false);
  const [wizardChainStarted, setWizardChainStarted] = useState(false);
  const wizardAutoOpenChecked = useRef(false);
  const wizardChainActiveRef = useRef(false);
  const lastWizardCompleteOpenIdRef = useRef("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const loadPage = useCallback(
    async (page) => {
      const inst = NetworkManager(API.DISPATCHED.GET_TRAYS);
      const query = { paged: "1", page, limit: PAGE_SIZE, ledger, summary: "1" };
      if (debouncedSearch) query.search = debouncedSearch;
      // Search across dates — date range would hide matches like yesterday's #1479.
      if (!debouncedSearch && startDate && endDate) {
        query.startDate = startDate;
        query.endDate = endDate;
      }
      if (statusTab !== "ALL") query.transportStatus = statusTab;
      if (isAccountantAssistant) query.paymentPending = "1";
      const response = await inst.request({}, query);
      const body = response?.data || {};
      const rows = Array.isArray(body.data) ? body.data : [];
      const pag =
        body.pagination && typeof body.pagination === "object" ? body.pagination : body;
      const curPage = Number(pag?.page) || page;
      const totalPages = Number(pag?.pages);
      let more = true;
      if (Number.isFinite(totalPages) && totalPages > 0) {
        more = curPage < totalPages;
      } else if (Number.isFinite(Number(pag?.total))) {
        more = (curPage - 1) * PAGE_SIZE + rows.length < Number(pag.total);
      } else {
        more = rows.length >= PAGE_SIZE;
      }
      return { rows, curPage, more };
    },
    [debouncedSearch, endDate, isAccountantAssistant, ledger, startDate, statusTab]
  );

  const loadWizardPage = useCallback(async (page, dayYmd) => {
    const inst = NetworkManager(API.DISPATCHED.GET_TRAYS);
    const query = {
      paged: "1",
      page,
      limit: WIZARD_PAGE_SIZE,
      ledger: "new",
      summary: "1",
      startDate: dayYmd,
      endDate: dayYmd,
    };
    const response = await inst.request({}, query);
    const body = response?.data || {};
    const rows = Array.isArray(body.data) ? body.data : [];
    const pag =
      body.pagination && typeof body.pagination === "object" ? body.pagination : body;
    const curPage = Number(pag?.page) || page;
    const totalPages = Number(pag?.pages);
    let more = true;
    if (Number.isFinite(totalPages) && totalPages > 0) {
      more = curPage < totalPages;
    } else if (Number.isFinite(Number(pag?.total))) {
      more = (curPage - 1) * WIZARD_PAGE_SIZE + rows.length < Number(pag.total);
    } else {
      more = rows.length >= WIZARD_PAGE_SIZE;
    }
    return { rows, curPage, more };
  }, []);

  const refreshWizardQueue = useCallback(async () => {
    if (!canSeeWizard) return [];
    setWizardLoading(true);
    setWizardError("");
    try {
      const queue = await fetchPendingForFocusDay({
        focusDay,
        loadPage: loadWizardPage,
        includePending: true,
      });
      setWizardQueue(queue);
      setWizardTotalCount((prev) => (prev > 0 ? prev : queue.length));
      return queue;
    } catch (err) {
      console.error(err);
      setWizardError(err?.response?.data?.message || err?.message || "Failed to load pending vehicles");
      setWizardQueue([]);
      return [];
    } finally {
      setWizardLoading(false);
    }
  }, [canSeeWizard, focusDay, loadWizardPage]);

  const handleLedger = useCallback((next) => {
    setLedger(next);
    if (next === "old" || isAccountantAssistant) {
      setDatePreset("all");
      setStartDate("");
      setEndDate("");
      return;
    }
    const range = resolveDatePresetRange(DEFAULT_DATE_PRESET);
    setDatePreset(DEFAULT_DATE_PRESET);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  }, [isAccountantAssistant]);

  const handleDatePreset = useCallback((presetId) => {
    const range = resolveDatePresetRange(presetId);
    setDatePreset(presetId);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  }, []);

  const handleDateRangeChange = useCallback((from, to, preset = "custom") => {
    setDatePreset(preset);
    setStartDate(from);
    setEndDate(to);
  }, []);

  const refreshList = useCallback(async () => {
    const gen = ++requestGen.current;
    setLoading(true);
    setHasMore(true);
    try {
      pageRef.current = 1;
      // List API already attaches agriLoadBlocked / agriLoadBlockedBy — no second bulk status call.
      const { rows, curPage, more } = await loadPage(1);
      if (gen !== requestGen.current) return;
      pageRef.current = curPage;
      setHasMore(more);
      setDispatches(rows);
    } catch (err) {
      if (gen !== requestGen.current) return;
      console.error(err);
      Toast.error("Failed to load dispatches");
    } finally {
      if (gen === requestGen.current) setLoading(false);
    }
  }, [loadPage]);

  const patchPdfFields = useCallback((dispatchId, patch) => {
    setDispatches((prev) =>
      prev.map((d) => (String(d._id) === String(dispatchId) ? { ...d, ...patch } : d))
    );
  }, []);

  const dialogs = useDispatchVehicleDialogs({ onRefresh: refreshList });

  const openNextWizardComplete = useCallback(
    async (queue) => {
      const next = queue?.[0];
      if (!next?._id || !wizardChainActiveRef.current || !wizardOpen) return;
      const id = String(next._id);
      if (lastWizardCompleteOpenIdRef.current === id) return;
      lastWizardCompleteOpenIdRef.current = id;
      await dialogs.openCompleteOrder(next);
    },
    [dialogs, wizardOpen]
  );

  const handleOrderCompleteSuccess = useCallback(() => {
    lastWizardCompleteOpenIdRef.current = "";
    void refreshList();
    void refreshWizardQueue().then((queue) => {
      if (wizardChainActiveRef.current && wizardOpen && queue.length > 0) {
        void openNextWizardComplete(queue);
      }
    });
  }, [openNextWizardComplete, refreshList, refreshWizardQueue, wizardOpen]);

  useEffect(() => {
    if (!canSeeWizard) return undefined;
    if (wizardAutoOpenChecked.current) return undefined;
    wizardAutoOpenChecked.current = true;
    let cancelled = false;
    void refreshWizardQueue().then((queue) => {
      if (cancelled) return;
      if (shouldAutoOpenWizard({ focusDay, pendingCount: queue.length })) {
        setWizardOpen(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [canSeeWizard, focusDay, refreshWizardQueue]);

  useEffect(() => {
    if (!wizardOpen) {
      wizardChainActiveRef.current = false;
      lastWizardCompleteOpenIdRef.current = "";
      setWizardTotalCount(0);
      setWizardMinimized(false);
      setWizardChainStarted(false);
      return undefined;
    }
    return undefined;
  }, [wizardOpen]);

  useEffect(() => {
    wizardChainActiveRef.current = wizardChainStarted;
  }, [wizardChainStarted]);

  const handleWizardStartChain = useCallback(() => {
    wizardChainActiveRef.current = true;
    setWizardChainStarted(true);
    lastWizardCompleteOpenIdRef.current = "";
    void openNextWizardComplete(wizardQueue);
  }, [openNextWizardComplete, wizardQueue]);

  useEffect(() => {
    if (!canSeeWizard || !wizardOpen || !wizardChainStarted || wizardLoading || wizardMinimized) {
      return undefined;
    }
    if (dialogs.isOrderCompleteOpen) return undefined;
    if (!wizardQueue.length) return undefined;
    void openNextWizardComplete(wizardQueue);
  }, [
    canSeeWizard,
    wizardOpen,
    wizardChainStarted,
    wizardLoading,
    wizardMinimized,
    wizardQueue,
    dialogs.isOrderCompleteOpen,
    openNextWizardComplete,
  ]);
  const { prompt: promptInvoiceAadhar, dialog: invoiceAadharDialog } = useInvoiceAadharPrompt();
  const { prompt: promptDuplicateInvoice, dialog: duplicateInvoiceDialog } =
    useDuplicateInvoicePrompt();

  const handleDeliveryChallan = useCallback(
    async (dispatch) => {
      const id = String(dispatch._id);
      if (pdfBusyId === id) return;
      setPdfBusyId(id);
      try {
        await runDeliveryChallanFlow(dispatch, {
          agriLoadBlocked: Boolean(dispatch?.agriLoadBlocked),
          onOpenDcPreview: (merged) => dialogs.openDc(merged),
          onRefresh: refreshList,
        });
      } finally {
        setPdfBusyId(null);
      }
    },
    [dialogs, pdfBusyId, refreshList]
  );

  const handlePrintDc = useCallback(
    async (dispatch) => {
      await dialogs.openDc(dispatch);
    },
    [dialogs]
  );

  const handleTogglePrintAdvance = useCallback(async (dispatch, orderMongoId, printAdvanceOnDc) => {
    try {
      await saveOrderPrintAdvanceOnDc(orderMongoId, printAdvanceOnDc);
      setDispatches((prev) =>
        prev.map((row) => {
          if (String(row._id) !== String(dispatch?._id)) return row;
          return {
            ...row,
            orderIds: (row.orderIds || []).map((order) =>
              String(order?._id) === String(orderMongoId)
                ? {
                    ...order,
                    printAdvanceOnDc,
                    details: { ...(order.details || {}), printAdvanceOnDc },
                  }
                : order
            ),
          };
        })
      );
    } catch (error) {
      Toast.error(error?.response?.data?.message || error?.message || "Could not save print advance");
    }
  }, []);

  const handleInvoice = useCallback(
    async (dispatch, force = false) => {
      const id = String(dispatch._id);
      if (pdfBusyId === id) return;
      setPdfBusyId(id);
      try {
        await runInvoiceFlow(dispatch, {
          force,
          promptInvoiceAadhar,
          promptDuplicateInvoice,
          onPatchPdfFields: patchPdfFields,
          onOpenInvoicePreview: (merged, aadharByOrderId) =>
            dialogs.openInvoice(merged, aadharByOrderId),
          onRefresh: refreshList,
        });
      } finally {
        setPdfBusyId(null);
      }
    },
    [
      dialogs,
      patchPdfFields,
      pdfBusyId,
      promptDuplicateInvoice,
      promptInvoiceAadhar,
      refreshList,
    ]
  );

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore || loadMoreInFlightRef.current || loading) return;
    const gen = requestGen.current;
    loadMoreInFlightRef.current = true;
    setLoadingMore(true);
    try {
      const next = pageRef.current + 1;
      const { rows, curPage, more } = await loadPage(next);
      if (gen !== requestGen.current) return;
      pageRef.current = curPage;
      setHasMore(more);
      setDispatches((prev) => {
        const seen = new Set(prev.map((d) => String(d._id)));
        return [...prev, ...rows.filter((d) => !seen.has(String(d._id)))];
      });
    } catch (err) {
      console.error(err);
    } finally {
      loadMoreInFlightRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, loadPage, loading, loadingMore]);

  useEffect(() => {
    void refreshList();
  }, [refreshList]);

  const filteredDispatches = useMemo(() => {
    if (loadFilter === "ALL") return dispatches;
    return dispatches.filter((dispatch) =>
      matchesLoadFilter(summarizeDispatchRow(dispatch).loadState, loadFilter)
    );
  }, [dispatches, loadFilter]);
  const stats = useMemo(() => computeDispatchStats(filteredDispatches), [filteredDispatches]);
  const dateGroups = useMemo(() => groupDispatchesByDate(filteredDispatches), [filteredDispatches]);
  const searchActive = debouncedSearch.length >= 2;
  const searchHits = useMemo(
    () => (searchActive ? collectDispatchSearchHits(dispatches) : []),
    [dispatches, searchActive]
  );

  const scrollToDispatch = (dispatchId) => {
    const el = document.getElementById(`dispatch-accordion-${dispatchId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      el.classList.add("ring-2", "ring-teal-400", "ring-offset-2");
      window.setTimeout(() => el.classList.remove("ring-2", "ring-teal-400", "ring-offset-2"), 2400);
    }
  };

  return (
    <div className="max-w-[1500px] mx-auto px-4 py-6 space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-100 text-green-700">
            <Truck size={26} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Complete Orders</h1>
            <a
              href="/u/unlinked-shed-loads"
              className="ml-3 text-sm font-medium text-emerald-700 underline"
            >
              Unlinked WA loads
            </a>
            <p className="text-sm text-gray-500">
              {isAccountantAssistant
                ? "Dispatched orders with a payment balance — remaining amount and office notes"
                : "Vehicles & instant pickups — documents, complete & invoice"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isAccountantAssistant ? <ViewToggle active={viewMode} onChange={setViewMode} /> : null}
          <button
            type="button"
            onClick={() => setReturnsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
          >
            <Undo2 size={16} /> Returns
          </button>
          <button
            type="button"
            onClick={() => void refreshList()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold border border-gray-300 bg-white hover:bg-gray-50"
          >
            <RefreshCw size={16} /> Refresh
          </button>
          {canSeeWizard && !isAccountantAssistant ? (
            <button
              type="button"
              onClick={() => {
                setWizardTotalCount(0);
                setWizardChainStarted(false);
                setWizardOpen(true);
                void refreshWizardQueue();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold border border-green-600 bg-green-50 text-green-900 hover:bg-green-100"
            >
              <Package size={16} /> बाकी गाड्या पूर्ण करा
            </button>
          ) : null}
        </div>
      </header>

      <DispatchedVehiclesStats stats={stats} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
          {[
            { id: "new", label: "New" },
            { id: "old", label: "Old" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleLedger(tab.id)}
              className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition ${
                ledger === tab.id
                  ? "bg-green-600 text-white shadow-sm"
                  : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-500">
          {ledger === "new"
            ? "Vehicles created after the fresh start. This stays empty until a new vehicle is added."
            : "Vehicles already in the system. Their status and stock are unchanged."}
        </p>
      </div>

      <DispatchDateFilter
        startDate={startDate}
        endDate={endDate}
        activePreset={datePreset}
        onPreset={handleDatePreset}
        onRangeChange={handleDateRangeChange}
        showAll={ledger === "old" || isAccountantAssistant}
      />

      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 max-w-lg">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Transport #, driver, farmer, order, mobile…"
            className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 bg-white shadow-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                statusTab === tab.id
                  ? "bg-green-600 text-white border-green-600 shadow-sm"
                  : "bg-white text-gray-600 border-gray-200 hover:border-green-300 hover:text-green-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {LOAD_FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLoadFilter(tab.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                loadFilter === tab.id
                  ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                  : "bg-white text-gray-600 border-gray-200 hover:border-amber-300 hover:text-amber-800"
              }`}
              title="Loaded = batch plants have batch number; sowingAllowed plants have sowing date"
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {searchActive && searchHits.length > 0 ? (
        <div className="rounded-xl border border-teal-200 bg-gradient-to-br from-teal-50 to-white p-3 shadow-sm">
          <p className="text-xs font-bold uppercase text-teal-800 mb-2">
            Search matches for &ldquo;{debouncedSearch}&rdquo;
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {searchHits.slice(0, 3).map((hit) => (
              <button
                key={hit.orderMongoId}
                type="button"
                onClick={() => scrollToDispatch(hit.dispatchId)}
                className="rounded-lg border border-teal-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-md transition"
              >
                <div className="flex justify-between gap-2 mb-1">
                  <span className="font-bold text-sm">#{hit.orderId}</span>
                  <span className="text-[10px] font-semibold bg-green-100 text-green-800 px-2 py-0.5 rounded-full">
                    T#{hit.transportId}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-gray-800">
                  <User size={12} /> {hit.farmerName}
                </div>
                {hit.plantLabel && hit.plantLabel !== "—" ? (
                  <p className="text-xs text-gray-900 mt-0.5">
                    {hit.plantName ? <span className="font-bold">{hit.plantName}</span> : null}
                    {hit.plantName && hit.plantSubtype ? (
                      <span className="text-gray-500 font-normal"> · </span>
                    ) : null}
                    {hit.plantSubtype ? <span className="font-bold">{hit.plantSubtype}</span> : null}
                    {!hit.plantName && !hit.plantSubtype ? (
                      <span className="font-bold">{hit.plantLabel}</span>
                    ) : null}
                  </p>
                ) : null}
                <p className="text-xs font-semibold text-blue-700 mt-1">
                  {hit.quantity.toLocaleString()} plants · ₹{hit.amount.toLocaleString()}
                </p>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {viewMode === "table" || isAccountantAssistant ? (
        <>
          <DispatchedVehiclesTable
            dateGroups={dateGroups}
            dispatches={filteredDispatches}
            loading={loading}
            pdfBusyId={pdfBusyId}
            onDeliveryChallan={handleDeliveryChallan}
            onPrintDc={handlePrintDc}
            onTogglePrintAdvance={handleTogglePrintAdvance}
            onInvoice={handleInvoice}
            onOpenForm={dialogs.openForm}
            onCollectSlip={dialogs.openCollectSlip}
            onCompleteOrder={dialogs.openCompleteOrder}
            onViewCompleteForm={setCompleteViewDispatch}
            onCancelDispatch={dialogs.cancelDispatch}
            onDeleteDispatch={dialogs.deleteDispatch}
            onChangeFleet={setFleetDispatch}
            readOnly={isAccountantAssistant}
            emptyHint={
              isAccountantAssistant
                ? "No dispatched orders with a payment balance in this filter."
                : ledger === "new"
                  ? "New vehicles show up here after they are created."
                  : "No older vehicles in this filter."
            }
          />
          <InfiniteScrollSentinel
            hasMore={hasMore}
            loadingMore={loadingMore}
            disabled={loading}
            onLoadMore={loadMore}
          />
        </>
      ) : loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600" />
        </div>
      ) : filteredDispatches.length === 0 ? (
        <EmptyState
          search={debouncedSearch}
          statusTab={statusTab}
          startDate={startDate}
          endDate={endDate}
          ledger={ledger}
        />
      ) : (
        <div className="space-y-6">
          {dateGroups.map((group) => (
            <section key={group.dateKey} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <h2 className="text-sm font-bold text-gray-800">{group.label}</h2>
                <span className="text-xs font-semibold text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">
                  {group.rows.length} vehicle{group.rows.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="space-y-4">
                {group.rows.map((dispatch) => (
                  <DispatchAccordion
                    key={dispatch._id}
                    dispatch={dispatch}
                    onRefresh={refreshList}
                    onDispatchPdfFields={patchPdfFields}
                    onViewDispatch={dialogs.openForm}
                    onCollectSlip={dialogs.openCollectSlip}
                    onDeliveryChallan={dialogs.openDc}
                    onCompleteInvoice={(dispatch, aadharByOrderId) =>
                      dialogs.openInvoice(dispatch, aadharByOrderId)
                    }
                    onCompleteOrder={dialogs.openCompleteOrder}
                    onCancelDispatch={dialogs.cancelDispatch}
                    onDeleteDispatch={dialogs.deleteDispatch}
                    onChangeFleet={setFleetDispatch}
                  />
                ))}
              </div>
            </section>
          ))}
          <InfiniteScrollSentinel
            hasMore={hasMore}
            loadingMore={loadingMore}
            disabled={loading}
            onLoadMore={loadMore}
          />
        </div>
      )}

      {dialogs.isFormOpen && dialogs.selectedDispatch && (
        <DispatchForm
          open={dialogs.isFormOpen}
          onClose={() => {
            dialogs.setIsFormOpen(false);
            dialogs.setSelectedDispatch(null);
            void refreshList();
          }}
          dispatchData={dialogs.selectedDispatch}
          mode="view"
          selectedOrders={dialogs.selectedOrders}
        />
      )}

      {dialogs.isCollectSlipOpen && dialogs.selectedDispatch && (
        <CollectSlipPDF
          open={dialogs.isCollectSlipOpen}
          onClose={() => {
            dialogs.setIsCollectSlipOpen(false);
            dialogs.setSelectedDispatch(null);
          }}
          dispatchData={dialogs.selectedDispatch}
        />
      )}

      {dialogs.isDcOpen && dialogs.selectedDispatch && (
        <DeliveryChallanPDF
          open={dialogs.isDcOpen}
          onClose={() => {
            dialogs.setIsDcOpen(false);
            dialogs.setSelectedDispatch(null);
          }}
          dispatchData={dialogs.selectedDispatch}
        />
      )}

      {dialogs.isInvoiceOpen && dialogs.selectedDispatch && (
        <RamBiotechInvoicePDF
          open={dialogs.isInvoiceOpen}
          onClose={() => {
            dialogs.setIsInvoiceOpen(false);
            dialogs.setSelectedDispatch(null);
          }}
          dispatchData={dialogs.selectedDispatch}
          aadharByOrderId={dialogs.invoiceAadharByOrderId}
        />
      )}

      {invoiceAadharDialog}
      {duplicateInvoiceDialog}

      {dialogs.isOrderCompleteOpen && dialogs.selectedDispatch ? (
        dialogs.selectedDispatch.isInstantPickup ? (
          <InstantOrderCompleteDialog
            open={dialogs.isOrderCompleteOpen}
            onClose={() => {
              lastWizardCompleteOpenIdRef.current = "";
              dialogs.setIsOrderCompleteOpen(false);
              dialogs.setSelectedDispatch(null);
            }}
            dispatchData={dialogs.selectedDispatch}
            onSuccess={handleOrderCompleteSuccess}
          />
        ) : (
          <OrderCompleteDialog
            open={dialogs.isOrderCompleteOpen}
            onClose={() => {
              lastWizardCompleteOpenIdRef.current = "";
              dialogs.setIsOrderCompleteOpen(false);
              dialogs.setSelectedDispatch(null);
            }}
            dispatchData={dialogs.selectedDispatch}
            onSuccess={handleOrderCompleteSuccess}
          />
        )
      ) : null}

      {canSeeWizard ? (
        <PendingVehicleCompleteWizardDialog
          open={wizardOpen}
          hideDuringComplete={wizardChainStarted && wizardQueue.length > 0}
          chainStarted={wizardChainStarted}
          onStartChain={handleWizardStartChain}
          onClose={() => setWizardOpen(false)}
          focusDay={focusDay}
          pendingCount={wizardQueue.length}
          totalCount={wizardTotalCount}
          loading={wizardLoading}
          error={wizardError}
          isSuperAdmin={isSuperAdmin}
          isOfficeAdmin={isOfficeAdmin}
          minimized={wizardMinimized}
          onMinimizedChange={setWizardMinimized}
        />
      ) : null}

      <CompletedDeliveryViewDialog
        open={Boolean(completeViewDispatch)}
        onClose={() => setCompleteViewDispatch(null)}
        dispatch={completeViewDispatch}
      />

      <VehicleReturnsDialog
        open={returnsOpen}
        onClose={() => setReturnsOpen(false)}
        onOpenVehicle={(row) => {
          if (!row?.dispatchId) return;
          setReturnsOpen(false);
          void dialogs.openCompleteOrder({ _id: row.dispatchId, transportId: row.transportId });
        }}
      />

      <ChangeFleetDialog
        open={Boolean(fleetDispatch)}
        dispatch={fleetDispatch}
        onClose={() => setFleetDispatch(null)}
        onSaved={() => void refreshList()}
      />
    </div>
  );
}

function ViewToggle({ active, onChange }) {
  return (
    <div className="inline-flex rounded-lg border border-gray-300 overflow-hidden bg-white">
      <button
        type="button"
        onClick={() => onChange("table")}
        className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-semibold ${
          active === "table" ? "bg-green-600 text-white" : "text-gray-700 hover:bg-gray-50"
        }`}
      >
        <List size={16} /> Table
      </button>
      <button
        type="button"
        onClick={() => onChange("cards")}
        className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-semibold ${
          active === "cards" ? "bg-green-600 text-white" : "text-gray-700 hover:bg-gray-50"
        }`}
      >
        <LayoutGrid size={16} /> Cards
      </button>
    </div>
  );
}

function InfiniteScrollSentinel({ hasMore, loadingMore, disabled = false, onLoadMore }) {
  const sentinelRef = useRef(null);

  useEffect(() => {
    if (!hasMore || disabled) return undefined;
    const el = sentinelRef.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void onLoadMore?.();
        }
      },
      { root: null, rootMargin: "280px 0px", threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [disabled, hasMore, onLoadMore]);

  if (!hasMore && !loadingMore) {
    return (
      <p className="py-3 text-center text-xs text-gray-400">End of list</p>
    );
  }

  return (
    <div ref={sentinelRef} className="flex justify-center py-4" aria-hidden={!loadingMore}>
      {loadingMore ? (
        <div className="inline-flex items-center gap-2 text-sm text-gray-500">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-green-600 border-t-transparent" />
          Loading more vehicles…
        </div>
      ) : (
        <span className="h-1 w-1" />
      )}
    </div>
  );
}

function EmptyState({ search, statusTab, startDate, endDate, ledger = "new" }) {
  return (
    <div className="text-center py-16 rounded-xl border border-dashed border-gray-200 bg-white">
      <Package className="mx-auto text-gray-300 mb-3" size={48} />
      <h3 className="text-lg font-semibold text-gray-800">No vehicles in this view</h3>
      <p className="text-sm text-gray-500 mt-1">
        {search
          ? `No results for "${search}".`
          : ledger === "new" && statusTab === "ALL" && !startDate
            ? "New vehicles show up here after they are created."
            : statusTab !== "ALL"
              ? `No dispatches with status ${statusTab}.`
              : startDate && endDate
                ? `No dispatches between ${startDate} and ${endDate}.`
                : ledger === "new"
                  ? "New vehicles show up here after they are created."
                  : "No older vehicles in this filter."}
      </p>
    </div>
  );
}
