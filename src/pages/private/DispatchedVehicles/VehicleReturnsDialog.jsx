import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, RefreshCw, Search, Undo2, X } from "lucide-react";
import { NetworkManager, API } from "network/core";
import { Toast } from "helpers/toasts/toastHelper";

const fmtQty = (n) => Number(n || 0).toLocaleString("en-IN");

function fmtWhen(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Stat({ label, value, tone }) {
  return (
    <div className={`rounded-xl border px-3 py-2 ${tone}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide opacity-70">{label}</p>
      <p className="text-lg font-bold leading-tight">{value}</p>
    </div>
  );
}

/**
 * Popup: every return on every vehicle, Sr no. wise. "Open" jumps to that vehicle's
 * Complete delivery dialog so the return can be checked in place.
 */
export default function VehicleReturnsDialog({ open, onClose, onOpenVehicle }) {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ total: 0, totalPlants: 0, vehicles: 0 });
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const inst = NetworkManager(API.PLANT_OUTWARD.VEHICLE_RETURNS);
      const res = await inst.request({}, { search: debounced, limit: 500 });
      const data = res?.data?.data || res?.data || {};
      setRows(Array.isArray(data.rows) ? data.rows : []);
      setSummary({
        total: Number(data.total) || 0,
        totalPlants: Number(data.totalPlants) || 0,
        vehicles: Number(data.vehicles) || 0,
      });
    } catch (err) {
      Toast.error(err?.message || "Failed to load returns");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [debounced]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="shrink-0 border-b border-gray-200 bg-gradient-to-r from-amber-50 to-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                <Undo2 size={20} />
              </span>
              <div>
                <h2 className="text-lg font-bold text-gray-900">Return requests</h2>
                <p className="text-xs text-gray-500">
                  All returns on all vehicles — shed app, delivery complete and WhatsApp
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void load()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-gray-50"
              >
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 sm:max-w-md">
            <Stat label="Returns" value={fmtQty(summary.total)} tone="border-amber-200 bg-amber-50 text-amber-900" />
            <Stat label="Vehicles" value={fmtQty(summary.vehicles)} tone="border-slate-200 bg-slate-50 text-slate-800" />
            <Stat label="Plants back" value={fmtQty(summary.totalPlants)} tone="border-emerald-200 bg-emerald-50 text-emerald-900" />
          </div>

          <label className="mt-3 flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 shadow-sm focus-within:border-amber-400">
            <Search size={16} className="text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transport #, order, farmer, driver, batch, shed…"
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {loading && rows.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500">Loading returns…</p>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-gray-800">No returns found</p>
              <p className="mt-1 text-xs text-gray-500">
                Returns show up here after they are applied on a vehicle.
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="sticky top-0 z-10 bg-gray-50 text-[11px] uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">Sr</th>
                  <th className="px-3 py-2 font-semibold">When</th>
                  <th className="px-3 py-2 font-semibold">Transport</th>
                  <th className="px-3 py-2 font-semibold">Order / farmer</th>
                  <th className="px-3 py-2 font-semibold">Batch</th>
                  <th className="px-3 py-2 font-semibold">Shed</th>
                  <th className="px-3 py-2 font-semibold">Restored to</th>
                  <th className="px-3 py-2 text-right font-semibold">Plants</th>
                  <th className="px-3 py-2 font-semibold">Source</th>
                  <th className="px-3 py-2 text-right font-semibold">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((r) => (
                  <tr key={`${r.dispatchId}-${r.srNo}`} className="align-top hover:bg-amber-50/40" title={r.reason || undefined}>
                    <td className="px-3 py-2.5 font-mono text-gray-500">{r.srNo}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-gray-700">{fmtWhen(r.returnedAt)}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        #{r.transportId || "—"}
                      </span>
                      <p className="mt-1 max-w-[180px] truncate text-[11px] text-gray-500">
                        {[r.driverName, r.vehicleName].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-gray-900">
                        {r.orderNumber != null ? `#${r.orderNumber}` : "No order"}
                      </p>
                      <p className="max-w-[160px] truncate text-[11px] text-gray-500">{r.farmerName || "—"}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-gray-800">{r.batchNumber || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-gray-800">{r.pollyhouse || "—"}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          r.restoredTo === "sowing"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {r.restoredTo === "sowing" ? "Sowing" : "Shed"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right text-sm font-bold text-amber-900">{fmtQty(r.quantity)}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          r.source === "whatsapp"
                            ? "bg-green-600 text-white"
                            : "border border-blue-200 bg-blue-50 text-blue-800"
                        }`}
                      >
                        {r.source === "whatsapp" ? "WhatsApp" : "App / form"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenVehicle?.(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <ExternalLink size={12} /> Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
