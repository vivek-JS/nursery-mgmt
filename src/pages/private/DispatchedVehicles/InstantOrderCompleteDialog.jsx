import React, { useEffect, useMemo, useState } from "react";
import { NetworkManager, API } from "network/core";
import { Toast } from "helpers/toasts/toastHelper";
import { parseDispatchFromGetByIdResponse } from "./dispatchFormHelpers";

const IST = "Asia/Kolkata";

function orderMongoId(order) {
  const id = order?._id ?? order?.details?.orderid ?? order?.details?.orderId;
  return id != null ? String(id) : "";
}

function formatDay(value) {
  if (value == null || value === "") return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const [year, month, day] = value.trim().split("-").map(Number);
    const dt = new Date(Date.UTC(year, month - 1, day));
    return dt.toLocaleDateString("en-IN", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return dt.toLocaleDateString("en-IN", {
    timeZone: IST,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function farmerLabel(order) {
  return (
    order?.farmer?.name ||
    order?.farmerName ||
    order?.details?.farmer?.name ||
    "Farmer"
  );
}

function plantLabel(order) {
  const plant =
    order?.plantName?.name ||
    order?.plantType?.name ||
    order?.plantDetails?.name ||
    order?.details?.plant?.name ||
    "";
  const subtype =
    (typeof order?.plantSubtype === "object" ? order?.plantSubtype?.name : "") ||
    order?.plantDetails?.subtypeName ||
    order?.details?.plantSubtype?.name ||
    "";
  return [plant, subtype].filter(Boolean).join(" · ") || "Plant";
}

function orderCode(order) {
  return order?.orderId ?? order?.order ?? order?.details?.order ?? "";
}

function linesForOrder(lines, orderId) {
  return (lines || []).filter((line) => {
    if (!line?.linkedOrderId) return true;
    return String(line.linkedOrderId) === String(orderId);
  });
}

function isSowingLine(line) {
  return (
    line?.stockSource === "SOW_READY" ||
    Boolean(line?.sowingDate) ||
    Boolean(line?.sowingBatchId) ||
    Boolean(line?.sowBucket)
  );
}

function shedBatches(dispatch, orderId) {
  const row = (dispatch?.orderDispatchDetails || []).find(
    (detail) => String(detail?.orderId?._id ?? detail?.orderId ?? "") === String(orderId)
  );
  return (Array.isArray(row?.shedLoadedBatches) ? row.shedLoadedBatches : []).filter((batch) =>
    String(batch?.batchNumber || "").trim()
  );
}

function pickupBatches(dispatch) {
  const plants = Array.isArray(dispatch?.plantsDetails) ? dispatch.plantsDetails : [];
  const out = [];
  for (const plant of plants) {
    for (const row of Array.isArray(plant?.pickupDetails) ? plant.pickupDetails : []) {
      const batchNumber = String(row?.batchNumber || "").trim();
      if (!batchNumber) continue;
      out.push({
        batchNumber,
        batchId: row?.batchId,
        pollyhouse: String(row?.pollyhouseMatched || row?.shadeName || row?.shade || "").trim(),
        secondaryInwardId: row?.secondaryInwardId,
        date: row?.secondaryInwardDate || null,
        plants: Number(row?.quantity) || 0,
      });
    }
  }
  return out;
}

function batchSourceForOrder(dispatch, order, lines) {
  const oid = orderMongoId(order);
  const line = (lines || []).find(
    (row) =>
      String(row?.batchNumber || "").trim() &&
      (!row.linkedOrderId || String(row.linkedOrderId) === oid)
  );
  if (line) {
    return {
      batchNumber: String(line.batchNumber).trim(),
      batchId: line.batchId,
      pollyhouse: String(line.pollyhouse || "").trim(),
      secondaryInwardId: line.secondaryInwardId || undefined,
      batchSource: "vehicle_load",
    };
  }
  const shed = shedBatches(dispatch, oid)[0];
  if (shed) {
    return {
      batchNumber: String(shed.batchNumber).trim(),
      batchId: shed.batchId,
      pollyhouse: String(shed.pollyhouse || "").trim(),
      secondaryInwardId: shed.secondaryInwardId || undefined,
      batchSource: "vehicle_load",
    };
  }
  const pickup = pickupBatches(dispatch)[0];
  if (pickup) return { ...pickup, batchSource: "vehicle_load" };
  return { batchNumber: "", batchSource: "manual" };
}

function sowingCards(order, lines) {
  const sowLines = (lines || []).filter(isSowingLine);
  if (sowLines.length) {
    return sowLines.map((line) => ({
      title: line.sowBucket ? String(line.sowBucket) : "Sowing",
      dateLabel: formatDay(line.sowingDate),
      plants: Number(line.plants) || 0,
      extra: line.batchNumber ? `Batch ${line.batchNumber}` : "",
    }));
  }
  const covers = Array.isArray(order?.sowingCoverSources) ? order.sowingCoverSources : [];
  return covers.map((source) => ({
    title: source.requestNumber || source.shedName || "Sowing",
    dateLabel: formatDay(source.sowingDate),
    plants: Number(source.plants) || 0,
    extra: source.shedName && source.requestNumber ? String(source.shedName) : "",
  }));
}

function batchCards(dispatch, order, lines) {
  const oid = orderMongoId(order);
  const fromLines = (lines || []).filter(
    (line) =>
      String(line?.batchNumber || "").trim() &&
      (!line.linkedOrderId || String(line.linkedOrderId) === oid)
  );
  if (fromLines.length) {
    return fromLines.map((line) => ({
      title: String(line.batchNumber).trim(),
      dateLabel: formatDay(line.secondaryInwardDate),
      plants: Number(line.plants) || 0,
      extra: "",
    }));
  }
  const loaded = shedBatches(dispatch, oid);
  if (loaded.length) {
    return loaded.map((batch) => ({
      title: String(batch.batchNumber).trim(),
      dateLabel: formatDay(batch.loadedAt),
      plants: Number(batch.plants) || 0,
      extra: "",
    }));
  }
  return pickupBatches(dispatch).map((pickup) => ({
    title: pickup.batchNumber,
    dateLabel: formatDay(pickup.date),
    plants: pickup.plants,
    extra: "",
  }));
}

function presentOrder(dispatch, order, lines) {
  const sowingLines = (lines || []).some(isSowingLine);
  const covers = Array.isArray(order?.sowingCoverSources) && order.sowingCoverSources.length > 0;
  const sowingAllowed = Boolean(
    order?.plantName && typeof order.plantName === "object" && order.plantName.sowingAllowed
  );
  if (sowingLines || covers) {
    return { sowing: true, cards: sowingCards(order, lines) };
  }
  const batches = batchCards(dispatch, order, lines);
  if (batches.length) return { sowing: false, cards: batches };
  if (sowingAllowed) return { sowing: true, cards: [] };
  return { sowing: false, cards: [] };
}

function plantsLabel(count) {
  const n = Number(count) || 0;
  if (n <= 0) return "";
  return `${n.toLocaleString("en-IN")} plants`;
}

export default function InstantOrderCompleteDialog({ open, onClose, dispatchData, onSuccess }) {
  const [dispatch, setDispatch] = useState(dispatchData || null);
  const [lines, setLines] = useState([]);
  const [sowBatches, setSowBatches] = useState([]);
  const [sowPick, setSowPick] = useState({ date: "", batchId: "" });
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !dispatchData?._id) return undefined;
    let cancelled = false;
    setDispatch(dispatchData);
    setLines([]);
    setSowBatches([]);
    setSowPick({ date: "", batchId: "" });
    setLoading(true);
    const id = String(dispatchData._id);
    (async () => {
      let fresh = null;
      let loaded = [];
      let batches = [];
      try {
        const detailRes = await NetworkManager(API.DISPATCHED.GET_BY_ID).request({}, [id]);
        fresh = parseDispatchFromGetByIdResponse(detailRes);
      } catch (error) {
        console.error(error);
      }
      try {
        const linesRes = await NetworkManager(API.PLANT_OUTWARD.SECONDARY_VEHICLE_LOADED_LINES).request(
          {},
          [id]
        );
        const data = linesRes?.data?.data || {};
        loaded = Array.isArray(data.lines) ? data.lines : [];
      } catch (error) {
        console.error(error);
      }
      try {
        const sowRes = await NetworkManager(API.PLANT_OUTWARD.SECONDARY_VEHICLE_SOW_BATCH_OPTIONS).request(
          {},
          { pathParams: [id], plantRowIndex: 0 }
        );
        const rows = sowRes?.data?.data?.batches;
        batches = Array.isArray(rows) ? rows : [];
      } catch (error) {
        console.error(error);
      }
      if (cancelled) return;
      if (fresh?._id) {
        setDispatch({
          ...dispatchData,
          ...fresh,
          isInstantPickup: true,
          plantsDetails: fresh.plantsDetails ?? dispatchData.plantsDetails,
          orderDispatchDetails: fresh.orderDispatchDetails ?? dispatchData.orderDispatchDetails,
          orderIds:
            Array.isArray(fresh.orderIds) && fresh.orderIds.length
              ? fresh.orderIds
              : dispatchData.orderIds,
        });
      }
      setLines(loaded);
      setSowBatches(batches);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, dispatchData]);

  const orders = useMemo(
    () => (Array.isArray(dispatch?.orderIds) ? dispatch.orderIds : []),
    [dispatch]
  );

  const handleConfirm = async () => {
    if (!dispatch?._id || submitting) return;
    try {
      setSubmitting(true);
      const needsSowLoad = orders.some((order) => {
        const orderLines = linesForOrder(lines, orderMongoId(order));
        return orderLines.length === 0 && sowBatches.length > 0;
      });
      if (needsSowLoad) {
        const picked = sowBatches.find((batch) => String(batch.batchId) === String(sowPick.batchId));
        if (!picked) {
          Toast.error("Select the sowing date and batch");
          setSubmitting(false);
          return;
        }
        const selections = orders
          .map((order) => {
            const oid = orderMongoId(order);
            if (!oid || linesForOrder(lines, oid).length) return null;
            const row = (dispatch.orderDispatchDetails || []).find(
              (detail) => String(detail?.orderId?._id ?? detail?.orderId ?? "") === oid
            );
            const plants = Math.max(
              0,
              Math.floor(Number(row?.dispatchQuantity ?? order?.numberOfPlants ?? order?.quantity ?? 0) || 0)
            );
            if (plants < 1) return null;
            return {
              orderId: oid,
              slotId: String(picked.slotId || ""),
              batchId: String(picked.batchId),
              plants,
            };
          })
          .filter(Boolean);
        if (!selections.length) {
          Toast.error("No plants to take from this sowing");
          setSubmitting(false);
          return;
        }
        const loadInst = NetworkManager(API.PLANT_OUTWARD.SECONDARY_VEHICLE_LOAD);
        await loadInst.request(
          {
            sowBatchSelections: selections,
            plantRowIndex: 0,
            source: "SOW_READY",
            remarks: "Office complete — sowing was not loaded in the shed app",
          },
          [String(dispatch._id)]
        );
        setLines((prev) => [
          ...prev,
          ...selections.map((row) => ({
            linkedOrderId: row.orderId,
            sowingBatchId: row.batchId,
            sowingDate: picked?.sowingDate || "",
            sowBucket: picked?.requestNumber || "",
            batchNumber: picked?.requestNumber || "",
            pollyhouse: picked?.shedName || "",
            plants: row.plants,
            stockSource: "SOW_READY",
          })),
        ]);
      }
      const orderUpdates = orders
        .map((order) => {
          const oid = orderMongoId(order);
          if (!oid) return null;
          const orderLines = linesForOrder(lines, oid);
          const pickedSow = sowBatches.find((batch) => String(batch.batchId) === String(sowPick.batchId));
          const batch =
            orderLines.length === 0 && pickedSow
              ? {
                  batchNumber: pickedSow.requestNumber || pickedSow.sowingDate || "SOW",
                  batchId: pickedSow.batchId,
                  pollyhouse: pickedSow.shedName || "",
                  batchSource: "vehicle_load",
                }
              : batchSourceForOrder(dispatch, order, orderLines);
          const remainingRaw = order?.remainingPlants ?? order?.details?.remainingPlants;
          const remaining = Number(remainingRaw);
          const stillAtNursery = Number.isFinite(remaining) && remaining > 0;
          const update = {
            orderId: oid,
            returnedPlants: 0,
            damagedPlants: 0,
            batchNumber: batch.batchNumber || "",
            pollyhouse: batch.pollyhouse || "",
            batchSource: batch.batchNumber ? batch.batchSource || "vehicle_load" : "manual",
            actions: {
              completeOrder: !stillAtNursery,
              finalStatus: stillAtNursery ? "READY_FOR_DISPATCH" : "COMPLETED",
            },
          };
          if (batch.batchId) update.batchId = String(batch.batchId);
          if (batch.secondaryInwardId) update.secondaryInwardId = String(batch.secondaryInwardId);
          return update;
        })
        .filter(Boolean);

      if (!orderUpdates.length) {
        Toast.error("This pickup has no order to complete");
        return;
      }

      const instance = NetworkManager(API.DISPATCHED.UPDATE_COMPLETE);
      const res = await instance.request({ orderUpdates }, [String(dispatch._id)]);
      if (res?.data?.status) {
        Toast.success(res?.data?.message || "Delivery completed");
        onSuccess?.();
        onClose?.();
        const dispatchId = String(dispatch._id);
        window.setTimeout(() => {
          void (async () => {
            try {
              const pdfInst = NetworkManager(API.DISPATCHED.GENERATE_PDFS);
              await pdfInst.request({ types: ["complete_invoice"] }, [dispatchId]);
            } catch (error) {
              console.warn("Invoice PDF auto-generate after complete:", error?.message || error);
            }
          })();
        }, 400);
      }
    } catch (error) {
      Toast.error(
        error?.response?.data?.message || error?.message || "Could not complete this pickup"
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const transportId = dispatch?.transportId || dispatchData?.transportId || "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <style>{`@keyframes instantCompleteIn { from { opacity: 0; transform: translateY(12px) scale(0.98); } to { opacity: 1; transform: none; } }`}</style>
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        style={{ animation: "instantCompleteIn 220ms ease-out" }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="instant-complete-title"
      >
        <div className="border-b border-amber-100 bg-gradient-to-br from-amber-50 to-white px-5 py-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800">Instant pickup</p>
          <h2 id="instant-complete-title" className="mt-0.5 text-lg font-semibold text-gray-900">
            Complete delivery{transportId ? ` · ${transportId}` : ""}
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            {dispatch?.vehicleName || "Farmer pickup"}
            {dispatch?.driverName ? ` · ${dispatch.driverName}` : ""}
          </p>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-amber-600 border-t-transparent" />
            </div>
          ) : orders.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">No order on this pickup.</p>
          ) : (
            orders.map((order) => {
              const oid = orderMongoId(order);
              const orderLines = linesForOrder(lines, oid);
              const { sowing, cards } = presentOrder(dispatch, order, orderLines);
              const sowDates = [
                ...new Set(
                  sowBatches.map((batch) => String(batch.sowingDate || "").trim()).filter(Boolean)
                ),
              ];
              const batchesForDate = sowPick.date
                ? sowBatches.filter((batch) => String(batch.sowingDate || "").trim() === sowPick.date)
                : sowBatches;
              const selectedOnDispatch =
                shedBatches(dispatch, oid).length > 0 || pickupBatches(dispatch).length > 0;
              const canPickSowing =
                orderLines.length === 0 && sowBatches.length > 0 && !selectedOnDispatch;
              return (
                <section key={oid || plantLabel(order)} className="rounded-xl border border-gray-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">{farmerLabel(order)}</p>
                      <p className="truncate text-xs text-gray-600">{plantLabel(order)}</p>
                    </div>
                    {orderCode(order) ? (
                      <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700">
                        #{orderCode(order)}
                      </span>
                    ) : null}
                  </div>
                  {canPickSowing ? (
                    <div className="mt-3 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
                        Sowing date
                      </p>
                      <select
                        className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-sm"
                        value={sowPick.date}
                        onChange={(e) => setSowPick({ date: e.target.value, batchId: "" })}
                      >
                        <option value="">Select sowing date</option>
                        {sowDates.map((date) => (
                          <option key={date} value={date}>
                            {date}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
                        Sowing batch
                      </p>
                      <select
                        className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-sm disabled:bg-gray-100"
                        value={sowPick.batchId}
                        disabled={!sowPick.date}
                        onChange={(e) => setSowPick((prev) => ({ ...prev, batchId: e.target.value }))}
                      >
                        <option value="">{sowPick.date ? "Select batch" : "Select sowing date first"}</option>
                        {batchesForDate.map((batch) => (
                          <option key={batch.batchId} value={batch.batchId}>
                            {[batch.requestNumber, batch.shedName].filter(Boolean).join(" · ") || batch.batchId}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-gray-500">
                        This sowing has not been loaded in the shed app, so complete will take it once.
                      </p>
                    </div>
                  ) : null}
                  {!canPickSowing ? (
                  <>
                  <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    {sowing ? "Sowing" : "Batch"}
                  </p>
                  {cards.length === 0 ? (
                    <p className="mt-1 text-sm text-gray-500">
                      {sowing
                        ? "Sowing is allowed for this plant. No sowing is linked on this pickup yet."
                        : "No batch is linked on this pickup yet."}
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {cards.map((card, index) => (
                        <li
                          key={`${card.title}-${card.dateLabel}-${index}`}
                          className={`rounded-lg border px-3 py-2 ${
                            sowing
                              ? "border-emerald-200 bg-emerald-50"
                              : "border-sky-200 bg-sky-50"
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-sm font-semibold text-gray-900">{card.title}</p>
                            {plantsLabel(card.plants) ? (
                              <p className="text-xs font-semibold text-gray-700">{plantsLabel(card.plants)}</p>
                            ) : null}
                          </div>
                          {sowing ? (
                            <p className="text-xs text-gray-600">
                              {card.dateLabel ? `Sowing date ${card.dateLabel}` : "Sowing date not on file"}
                              {card.extra ? ` · ${card.extra}` : ""}
                            </p>
                          ) : (
                            <p className="text-xs text-gray-600">
                              {card.dateLabel ? `Batch date ${card.dateLabel}` : "Batch date not on file"}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  </>
                  ) : null}
                </section>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={submitting || loading || orders.length === 0}
            className="rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
          >
            {submitting ? "Completing…" : "Complete delivery"}
          </button>
        </div>
      </div>
    </div>
  );
}
