import React, { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Download,
  Eye,
  FileText,
  Trash2,
  Ban,
  CheckCircle,
  Receipt,
  Truck,
  Printer,
  X,
} from "lucide-react";
import {
  summarizeDispatchRow,
  canShowInvoice,
  LOAD_STATE_LABEL,
} from "./dispatchVehiclesUtils";
import { openDispatchPdfUrl } from "utils/dispatchPdfHelpers";
import { Toast } from "helpers/toasts/toastHelper";
import { fetchFreightSlip, printFreightSlip } from "../dashboard/FreightSlipPrint";

async function handleFreightSlip(dispatch) {
  try {
    const slip = await fetchFreightSlip(dispatch?._id);
    if (!slip) {
      Toast.error("No freight slip yet — create the driver slip from the app");
      return;
    }
    printFreightSlip(slip);
  } catch (e) {
    Toast.error(e?.response?.data?.message || "Could not load freight slip");
  }
}

function ActionBtn({ onClick, children, className = "", disabled = false, title = "" }) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded-md border transition disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

export default function DispatchedVehiclesTable({
  dateGroups = [],
  dispatches = [],
  loading = false,
  pdfBusyId = null,
  onDeliveryChallan,
  onPrintDc,
  onTogglePrintAdvance,
  onInvoice,
  onOpenForm,
  onCollectSlip,
  onCompleteOrder,
  onViewCompleteForm,
  onCancelDispatch,
  onDeleteDispatch,
  onChangeFleet,
  readOnly = false,
  emptyHint = "Try another date range, status tab, or search term.",
}) {
  const [expandedId, setExpandedId] = useState(null);
  const groups = dateGroups.length ? dateGroups : [{ dateKey: "all", label: "", rows: dispatches }];
  const colSpan = 10;

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[240px] rounded-xl border border-gray-200 bg-white">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600" />
      </div>
    );
  }

  if (!dispatches.length) {
    return (
      <div className="text-center py-16 text-gray-500 border border-dashed border-gray-200 rounded-xl bg-white">
        <TruckPlaceholder />
        <p className="mt-3 font-medium text-gray-700">No orders to complete</p>
        <p className="text-sm text-gray-500">{emptyHint}</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gradient-to-r from-gray-50 to-green-50/60 text-left text-[11px] uppercase tracking-wide text-gray-600">
            <tr>
              <th className="px-3 py-3 w-8" />
              <th className="px-3 py-3">Transport</th>
              <th className="px-3 py-3">Date</th>
              <th className="px-3 py-3">Vehicle / Driver</th>
              <th className="px-3 py-3 text-right">Orders</th>
              <th className="px-3 py-3 text-right">Plants</th>
              <th className="px-3 py-3 text-right">Remaining ₹</th>
              <th className="px-3 py-3 min-w-[140px]">Office note</th>
              <th className="px-3 py-3">Documents</th>
              <th className="px-3 py-3 min-w-[320px]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {groups.map((group) => (
              <React.Fragment key={group.dateKey}>
                {group.label ? (
                  <tr className="bg-green-50/80">
                    <td colSpan={colSpan} className="px-3 py-2 text-xs font-bold text-green-900 border-y border-green-100">
                      {group.label}
                      <span className="ml-2 font-semibold text-green-700">
                        · {group.rows.length} entr{group.rows.length === 1 ? "y" : "ies"}
                      </span>
                    </td>
                  </tr>
                ) : null}
                {group.rows.map((dispatch) => {
                  const row = summarizeDispatchRow(dispatch);
                  const id = String(dispatch._id);
                  const expanded = expandedId === id;
                  const pdfBusy = pdfBusyId === id;
                  const showInvoice = canShowInvoice(dispatch);
                  const isDelivered = String(row.status).toUpperCase() === "DELIVERED";
                  const isCancelled = String(row.status).toUpperCase() === "CANCELLED";
                  const agriLoadBlocked = Boolean(dispatch?.agriLoadBlocked);

                  return (
                    <React.Fragment key={id}>
                      <tr
                        className={`hover:bg-green-50/50 cursor-pointer ${expanded ? "bg-green-50/30" : ""}`}
                        onClick={() => setExpandedId(expanded ? null : id)}
                      >
                        <td className="px-3 py-2.5">
                          {expanded ? (
                            <ChevronDown size={16} className="text-gray-500" />
                          ) : (
                            <ChevronRight size={16} className="text-gray-500" />
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {row.orderCount > 0 ? (
                            <div className="mb-0.5">
                              <LoadTag state={row.loadState} compact />
                            </div>
                          ) : null}
                          <div className="font-bold text-gray-900">#{row.transportId}</div>
                          {row.loadSowingDates?.length ? (
                            <div className="text-[10px] text-emerald-800 font-medium leading-snug">
                              Sow {row.loadSowingDates.slice(0, 3).join(", ")}
                              {row.loadSowingDates.length > 3
                                ? ` +${row.loadSowingDates.length - 3}`
                                : ""}
                            </div>
                          ) : null}
                          {row.loadBatches?.length ? (
                            <div className="text-[10px] text-slate-600 leading-snug truncate max-w-[140px]" title={row.loadBatches.join(", ")}>
                              {row.loadBatches.slice(0, 2).join(", ")}
                              {row.loadBatches.length > 2 ? ` +${row.loadBatches.length - 2}` : ""}
                            </div>
                          ) : null}
                          {row.isInstantPickup ? (
                            <span className="mt-0.5 inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 border border-amber-200">
                              Instant
                            </span>
                          ) : row.dispatchName ? (
                            <div className="text-[10px] text-gray-500 truncate max-w-[120px]" title={row.dispatchName}>
                              {row.dispatchName}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-gray-700 whitespace-nowrap">
                          <div className="text-xs font-medium">{row.dispatchTimeLabel || "—"}</div>
                          {!group.label && row.dispatchDateLabel !== "—" ? (
                            <div className="text-[10px] text-gray-500">{row.dispatchDateLabel}</div>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-gray-700">
                          <div className="font-medium">{row.vehicleLabel}</div>
                          <div className="text-xs text-gray-500">
                            {row.driverName}
                            {row.driverMobile ? ` · ${row.driverMobile}` : ""}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium">{row.orderCount}</td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="font-semibold text-gray-900">
                            {row.plantTotal.toLocaleString()}
                          </div>
                          {row.plantSummary?.length ? (
                            <div className="mt-0.5 text-[10px] leading-snug max-w-[140px] sm:ml-auto">
                              {row.plantSummary.slice(0, 2).map((label) => {
                                const parts = label.split(" · ");
                                return (
                                  <div key={label}>
                                    <PlantSubtypeBold
                                      plantName={parts[0]}
                                      plantSubtype={parts.length > 1 ? parts.slice(1).join(" · ") : ""}
                                    />
                                  </div>
                                );
                              })}
                              {row.plantSummary.length > 2 ? (
                                <span className="text-gray-500 font-normal">
                                  +{row.plantSummary.length - 2} more
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <span className={row.dueTotal > 0 ? "text-amber-700 font-semibold" : "text-green-700"}>
                            ₹{row.dueTotal.toLocaleString()}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 max-w-[220px]">
                          {row.officeNote ? (
                            <span className="line-clamp-2 text-[11px] text-gray-700" title={row.officeNote}>
                              {row.officeNote}
                            </span>
                          ) : (
                            <span className="text-[11px] text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-wrap gap-1">
                            {row.dcPdfUrl ? (
                              <ActionBtn
                                onClick={() => {
                                  if (!openDispatchPdfUrl(row.dcPdfUrl)) {
                                    Toast.error("Could not open DC PDF");
                                  }
                                }}
                                className="border-blue-200 text-blue-700 hover:bg-blue-50"
                                title="Open DC PDF"
                              >
                                <Download size={10} /> DC PDF
                              </ActionBtn>
                            ) : null}
                            {row.invPdfUrl ? (
                              <ActionBtn
                                onClick={() => {
                                  if (!showInvoice) {
                                    Toast.error("Complete the order form first to generate the invoice");
                                    return;
                                  }
                                  if (!openDispatchPdfUrl(row.invPdfUrl)) {
                                    Toast.error("Could not open invoice PDF");
                                  }
                                }}
                                className="border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                                title="Open Invoice PDF"
                              >
                                <Download size={10} /> Invoice PDF
                              </ActionBtn>
                            ) : null}
                            {!row.dcPdfUrl && !row.invPdfUrl ? (
                              <span className="text-[10px] text-gray-400">—</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-wrap items-center gap-1">
                            {!readOnly ? (
                              <>
                                <ActionBtn
                                  onClick={() => onOpenForm?.(dispatch)}
                                  className="border-blue-200 text-blue-700 hover:bg-blue-50"
                                  title="Open dispatch form"
                                >
                                  <Eye size={10} /> View
                                </ActionBtn>
                                <ActionBtn
                                  onClick={() => onChangeFleet?.(dispatch)}
                                  className="border-teal-200 text-teal-800 hover:bg-teal-50"
                                  title="Change owner, driver, and vehicle"
                                >
                                  <Truck size={10} /> Change fleet
                                </ActionBtn>
                              </>
                            ) : null}
                            {!row.isInstantPickup ? (
                              <>
                                {!readOnly ? (
                                  <ActionBtn
                                    onClick={() => onCollectSlip?.(dispatch)}
                                    className="border-green-200 text-green-700 hover:bg-green-50"
                                  >
                                    <ClipboardList size={10} /> Collect Slip
                                  </ActionBtn>
                                ) : null}
                                <ActionBtn
                                  onClick={() => handleFreightSlip(dispatch)}
                                  className="border-amber-200 text-amber-800 hover:bg-amber-50"
                                  title="Print driver slip"
                                >
                                  <Receipt size={10} /> Driver slip
                                </ActionBtn>
                              </>
                            ) : null}
                            {!readOnly ? (
                              <>
                                {row.allDcGenerated ? (
                                  <>
                                    <span
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded-md border border-green-200 bg-green-50 text-green-800"
                                      title="All delivery challan PDFs are generated"
                                    >
                                      All DC generated
                                    </span>
                                    <ActionBtn
                                      disabled={agriLoadBlocked || pdfBusy}
                                      onClick={() => onPrintDc?.(dispatch)}
                                      className={
                                        agriLoadBlocked || pdfBusy
                                          ? "border-gray-200 text-gray-400"
                                          : "border-purple-200 text-purple-700 hover:bg-purple-50"
                                      }
                                      title="Print delivery challans"
                                    >
                                      <Printer size={10} />
                                      Print
                                    </ActionBtn>
                                  </>
                                ) : (
                                  <ActionBtn
                                    disabled={agriLoadBlocked || pdfBusy}
                                    onClick={() => onDeliveryChallan?.(dispatch)}
                                    className={
                                      agriLoadBlocked || pdfBusy
                                        ? "border-gray-200 text-gray-400"
                                        : "border-purple-200 text-purple-700 hover:bg-purple-50"
                                    }
                                    title={
                                      agriLoadBlocked
                                        ? "Agri Input pending load by Agri admin"
                                        : pdfBusy
                                          ? "Preparing DC…"
                                          : "Delivery Challan"
                                    }
                                  >
                                    <FileText size={10} />
                                    {pdfBusy ? "DC…" : "Delivery Challan"}
                                  </ActionBtn>
                                )}
                                <ActionBtn
                                  disabled={pdfBusy}
                                  onClick={() => {
                                    if (!showInvoice) {
                                      Toast.error("Complete the order form first to generate the invoice");
                                      return;
                                    }
                                    onInvoice?.(dispatch, false);
                                  }}
                                  className={
                                    !showInvoice
                                      ? "border-gray-200 text-gray-400"
                                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                                  }
                                  title={
                                    !showInvoice
                                      ? "Complete the order form first to generate the invoice"
                                      : row.invPdfUrl
                                        ? "Open server invoice PDF"
                                        : "Generate server invoice PDF"
                                  }
                                >
                                  <Receipt size={10} />
                                  {pdfBusy && showInvoice ? "Invoice…" : "Invoice"}
                                </ActionBtn>
                                {showInvoice && row.invPdfUrl ? (
                                  <ActionBtn
                                    disabled={pdfBusy}
                                    onClick={() => onInvoice?.(dispatch, true)}
                                    className="border-amber-200 text-amber-900 hover:bg-amber-50"
                                    title="Duplicate invoice PDF (edit numbers; keeps previous in history)"
                                  >
                                    Duplicate invoice
                                  </ActionBtn>
                                ) : null}
                              </>
                            ) : null}
                            {!readOnly && !isDelivered && !isCancelled ? (
                              <>
                                <ActionBtn
                                  onClick={() => onCompleteOrder?.(dispatch)}
                                  className="border-orange-200 text-orange-700 hover:bg-orange-50"
                                  title="Complete order form"
                                >
                                  <CheckCircle size={10} /> Complete Order
                                </ActionBtn>
                                <ActionBtn
                                  onClick={() => onCancelDispatch?.(dispatch)}
                                  className="border-red-300 text-red-800 hover:bg-red-50"
                                  title="Cancel this dispatch and regenerate the delivery challan as cancelled"
                                >
                                  <Ban size={10} /> Cancel
                                </ActionBtn>
                                <ActionBtn
                                  onClick={() => onDeleteDispatch?.(dispatch)}
                                  className="border-red-200 text-red-700 hover:bg-red-50"
                                  title="Delete transport"
                                >
                                  <Trash2 size={10} /> Delete
                                </ActionBtn>
                              </>
                            ) : isDelivered && !isCancelled ? (
                              <ActionBtn
                                onClick={() => onViewCompleteForm?.(dispatch)}
                                className="border-green-300 text-green-800 hover:bg-green-50"
                                title="View the submitted complete form (read-only) and print"
                              >
                                <CheckCircle size={10} /> View Complete Form
                              </ActionBtn>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                      {expanded ? (
                        <tr className="bg-gray-50/90">
                          <td colSpan={colSpan} className="px-4 py-4">
                            <ExpandedDispatchDetail
                              row={row}
                              dispatch={dispatch}
                              readOnly={readOnly}
                              onOpenForm={() => onOpenForm?.(dispatch)}
                              onCompleteOrder={
                                !readOnly && !isDelivered ? () => onCompleteOrder?.(dispatch) : null
                              }
                              onViewCompleteForm={() => onViewCompleteForm?.(dispatch)}
                              onTogglePrintAdvance={onTogglePrintAdvance}
                            />
                          </td>
                        </tr>
                      ) : null}
                    </React.Fragment>
                  );
                })}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ExpandedDispatchDetail({
  row,
  dispatch,
  readOnly = false,
  onOpenForm,
  onCompleteOrder,
  onViewCompleteForm,
  onTogglePrintAdvance,
}) {
  const [savingAdvanceId, setSavingAdvanceId] = useState("");
  const delivered = String(row.status || "").toUpperCase() === "DELIVERED";
  const notes = [
    row.routeNotes && `Route: ${row.routeNotes}`,
    row.driverRemark && `Driver: ${row.driverRemark}`,
    row.vehicleRemark && `Vehicle: ${row.vehicleRemark}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <StatPill label="Total amount" value={`₹${row.amountTotal.toLocaleString()}`} />
          <StatPill label="Paid" value={`₹${row.paidTotal.toLocaleString()}`} good />
          <StatPill label="Remaining" value={`₹${row.dueTotal.toLocaleString()}`} warn={row.dueTotal > 0} />
          <StatPill label="Farmers" value={row.farmersLabel} />
        </div>
        <div className="flex flex-wrap gap-2">
          {!readOnly ? (
          <button
            type="button"
            onClick={onOpenForm}
            className="shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg bg-green-600 text-white hover:bg-green-700"
          >
            Open full dispatch form
          </button>
          ) : null}
          {onCompleteOrder ? (
            <button
              type="button"
              onClick={onCompleteOrder}
              className="shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg bg-orange-600 text-white hover:bg-orange-700"
            >
              Complete Order
            </button>
          ) : delivered ? (
            <>
              <span className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-green-100 text-green-800 border border-green-200">
                <CheckCircle size={12} /> Closed by office admin
              </span>
              <button
                type="button"
                onClick={onViewCompleteForm}
                className="shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg border border-green-600 text-green-700 bg-white hover:bg-green-50"
              >
                View Complete Form
              </button>
            </>
          ) : null}
        </div>
      </div>
      {notes ? (
        <p className="text-xs text-slate-600 bg-white border border-gray-200 rounded-lg px-3 py-2">{notes}</p>
      ) : null}
      {dispatch.agriLoadBlocked ? (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Agri Input pending load — delivery challan may be blocked until loaded.
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-gray-100 text-gray-600">
            <tr>
              <th className="px-2 py-2 text-left">Order #</th>
              <th className="px-2 py-2 text-left">Farmer</th>
              <th className="px-2 py-2 text-left">Plant / subtype</th>
              <th className="px-2 py-2 text-left">Load</th>
              <th className="px-2 py-2 text-left">Village</th>
              <th className="px-2 py-2 text-right">Qty</th>
              <th className="px-2 py-2 text-right">Rate</th>
              <th className="px-2 py-2 text-left">DC #</th>
              <th className="px-2 py-2 text-center">Print advance</th>
              <th className="px-2 py-2 text-right">Paid</th>
              <th className="px-2 py-2 text-right">Remaining</th>
              <th className="px-2 py-2 text-left">Office note</th>
            </tr>
          </thead>
          <tbody>
            {row.orderRows.map((o, i) => {
              const note = [
                o.returnReason,
                o.freightRemark && o.freightRemark !== o.returnReason ? o.freightRemark : "",
              ]
                .filter(Boolean)
                .join(" · ");
              return (
              <tr key={o.mongoId || i} className="border-t border-gray-100 hover:bg-green-50/40">
                <td className="px-2 py-1.5 font-semibold">{o.orderId}</td>
                <td className="px-2 py-1.5">{o.farmerName}</td>
                <td className="px-2 py-1.5">
                  <PlantSubtypeBold plantName={o.plantName} plantSubtype={o.plantSubtype} fallback={o.plantLabel} />
                </td>
                <td className="px-2 py-1.5">
                  <LoadTag state={o.loadState} />
                  {o.loadState !== "not_loaded" && (o.loadBatches?.length || o.loadSowingDates?.length) ? (
                    <div className="mt-1 text-[10px] leading-snug text-gray-600">
                      {o.loadBatches?.map((batch) => (
                        <div key={batch}>{batch}</div>
                      ))}
                      {o.loadSowingDates?.map((date) => (
                        <div key={date}>{date}</div>
                      ))}
                    </div>
                  ) : null}
                </td>
                <td className="px-2 py-1.5">{o.village || "—"}</td>
                <td className="px-2 py-1.5 text-right">{o.quantity.toLocaleString()}</td>
                <td className="px-2 py-1.5 text-right">₹{o.rate}</td>
                <td className="px-2 py-1.5">
                  <div className="flex items-center gap-1.5">
                    <span>{o.dcNo || "—"}</span>
                    {o.dcPdfUrl ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!openDispatchPdfUrl(o.dcPdfUrl)) {
                            Toast.error("Could not open DC PDF");
                          }
                        }}
                        className="text-[10px] font-semibold text-blue-700 hover:underline"
                      >
                        Open DC
                      </button>
                    ) : null}
                  </div>
                </td>
                <td className="px-2 py-1.5 text-center" onClick={(e) => e.stopPropagation()}>
                  <label
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                      readOnly || o.dcPdfFinal ? "text-gray-400" : "text-gray-700 cursor-pointer"
                    }`}
                    title={
                      o.dcPdfFinal
                        ? "DC PDF already generated — print advance cannot be changed"
                        : "Print advance on this order's delivery challan"
                    }
                  >
                    <input
                      type="checkbox"
                      checked={o.printAdvanceOnDc !== false}
                      disabled={readOnly || o.dcPdfFinal || savingAdvanceId === o.mongoId}
                      onChange={async (e) => {
                        const next = e.target.checked;
                        if (!o.mongoId || typeof onTogglePrintAdvance !== "function") return;
                        setSavingAdvanceId(o.mongoId);
                        try {
                          await onTogglePrintAdvance(dispatch, o.mongoId, next);
                        } catch {
                          /* parent already toasts the save failure */
                        } finally {
                          setSavingAdvanceId("");
                        }
                      }}
                    />
                    Advance
                  </label>
                </td>
                <td className="px-2 py-1.5 text-right text-green-700">₹{o.paid.toLocaleString()}</td>
                <td className="px-2 py-1.5 text-right font-medium text-amber-700">₹{o.due.toLocaleString()}</td>
                <td className="px-2 py-1.5 max-w-[220px] text-gray-700" title={note || undefined}>
                  {note || "—"}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LoadTag({ state, compact = false }) {
  const kind = state === "loaded" || state === "partial" ? state : "not_loaded";
  const className =
    kind === "loaded"
      ? "bg-green-100 text-green-800 border-green-200"
      : kind === "partial"
        ? "bg-amber-100 text-amber-900 border-amber-300"
        : "bg-gray-100 text-gray-600 border-gray-200";
  const label = compact
    ? kind === "loaded"
      ? "Loaded"
      : kind === "partial"
        ? "Partial"
        : "Not loaded"
    : LOAD_STATE_LABEL[kind];
  return (
    <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${className}`}>
      {kind === "partial" ? <X size={10} strokeWidth={3} /> : null}
      {label}
    </span>
  );
}

function StatPill({ label, value, good = false, warn = false }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`font-bold ${good ? "text-green-700" : warn ? "text-amber-700" : "text-gray-900"}`}>{value}</p>
    </div>
  );
}

function PlantSubtypeBold({ plantName, plantSubtype, fallback = "—" }) {
  const p = String(plantName || "").trim();
  const s = String(plantSubtype || "").trim();
  if (!p && !s) {
    const fb = String(fallback || "—").trim();
    if (fb && fb !== "—") {
      const parts = fb.split(" · ");
      if (parts.length >= 2) {
        return (
          <span className="text-gray-900">
            <span className="font-bold">{parts[0]}</span>
            <span className="text-gray-500 font-normal"> · </span>
            <span className="font-bold">{parts.slice(1).join(" · ")}</span>
          </span>
        );
      }
      return <span className="font-bold text-gray-900">{fb}</span>;
    }
    return <span className="text-gray-400">—</span>;
  }
  return (
    <span className="text-gray-900">
      {p ? <span className="font-bold">{p}</span> : null}
      {p && s ? <span className="text-gray-500 font-normal"> · </span> : null}
      {s ? <span className="font-bold">{s}</span> : null}
    </span>
  );
}

function TruckPlaceholder() {
  return (
    <svg className="mx-auto h-12 w-12 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0zM5 11h11l2-4H6l-1 4zm0 0L4 7H2" />
    </svg>
  );
}
