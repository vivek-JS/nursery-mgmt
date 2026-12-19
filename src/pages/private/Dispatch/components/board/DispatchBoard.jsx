import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, IconButton, Tooltip, Typography } from "@mui/material";
import { Refresh, TextDecrease, TextIncrease, ViewColumn } from "@mui/icons-material";
import { API, NetworkManager } from "network/core";
import { isApiErrorResponse } from "network/core/responseParser";
import QuickOrderDialog from "../QuickOrderDialog";
import EditOrderModal from "../EditOrderModal";
import SplitOrderDialog from "../SplitOrderDialog";
import CallingListColumn from "./CallingListColumn";
import ReadyColumn from "./ReadyColumn";
import VehiclesColumn from "./VehiclesColumn";
import DispatchedBoardDrawer from "./DispatchedBoardDrawer";
import useDispatchBoardData from "./useDispatchBoardData";
import { BoardUiProvider } from "./BoardUiContext";
import {
  DEFAULT_WIDTHS,
  loadBoardLayoutPrefs,
  nudgeFontScale,
  saveBoardLayoutPrefs,
} from "./boardLayoutPrefs";
import {
  dispatchMatchesVehicle,
  buildBoardDispatchPayload,
  dispatchPlantTotal,
  orderDayLabel,
  orderFarmerName,
  orderFreightDraftValue,
  parseFreightAmount,
  orderMongoId,
  orderPlantCount,
  orderPlantLabel,
  orderPhone,
  orderTaluka,
  orderVariety,
  orderVillage,
} from "./orderBoardUtils";
import {
  emptyFleetAssignment,
  formatFleetDriverLabel,
  getFleetDriverId,
  loadFleetForOwner,
} from "components/fleet/fleetPickersUtils";
import { Toast } from "helpers/toasts/toastHelper";

export default function DispatchBoard() {
  const {
    callingOrders,
    callingFilters,
    patchCallingFilters,
    readyOrders,
    openDispatches,
    callingLoading,
    readyLoading,
    callingHasMore,
    readyHasMore,
    callingLoadingMore,
    readyLoadingMore,
    loadMoreCalling,
    loadMoreReady,
    markingIds,
    refresh,
    markReady,
  } = useDispatchBoardData();

  const [dayKey, setDayKey] = useState("TODAY");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [fleetAssignment, setFleetAssignment] = useState(() => emptyFleetAssignment());
  const [ownerFleet, setOwnerFleet] = useState({ drivers: [], vehicles: [] });
  const [stagedByVehicle, setStagedByVehicle] = useState({});
  const [freightByOrderId, setFreightByOrderId] = useState({});
  const [freightCollectByOrderId, setFreightCollectByOrderId] = useState({});
  const [dispatching, setDispatching] = useState(false);
  const [quickTarget, setQuickTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [splitOrder, setSplitOrder] = useState(null);
  const [layoutPrefs, setLayoutPrefs] = useState(() => loadBoardLayoutPrefs());
  const gridRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    saveBoardLayoutPrefs(layoutPrefs);
  }, [layoutPrefs]);

  const setFontScale = (dir) => {
    setLayoutPrefs((prev) => ({ ...prev, fontScale: nudgeFontScale(prev.fontScale, dir) }));
  };

  const resetLayout = () => {
    setLayoutPrefs({ widths: [...DEFAULT_WIDTHS], fontScale: 1.12 });
  };

  const onResizeStart = useCallback((index, event) => {
    event.preventDefault();
    const grid = gridRef.current;
    if (!grid) return;
    dragRef.current = {
      index,
      startX: event.clientX,
      startWidths: [...layoutPrefs.widths],
      totalWidth: grid.getBoundingClientRect().width,
    };
    const onMove = (moveEvent) => {
      const drag = dragRef.current;
      if (!drag || !drag.totalWidth) return;
      const deltaFr = ((moveEvent.clientX - drag.startX) / drag.totalWidth) * 3.15;
      const next = [...drag.startWidths];
      const left = Math.max(0.55, drag.startWidths[drag.index] + deltaFr);
      const right = Math.max(0.55, drag.startWidths[drag.index + 1] - deltaFr);
      const used = left + right;
      const original = drag.startWidths[drag.index] + drag.startWidths[drag.index + 1];
      const scale = original / used;
      next[drag.index] = left * scale;
      next[drag.index + 1] = right * scale;
      setLayoutPrefs((prev) => ({ ...prev, widths: next }));
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [layoutPrefs.widths]);
  const readyById = useMemo(() => {
    const map = new Map();
    readyOrders.forEach((order) => {
      const id = orderMongoId(order);
      if (id) map.set(id, order);
    });
    return map;
  }, [readyOrders]);

  useEffect(() => {
    setStagedByVehicle((prev) => {
      let changed = false;
      const next = {};
      Object.entries(prev).forEach(([vehicleId, list]) => {
        const kept = (list || []).filter((id) => readyById.has(id));
        if (kept.length !== (list || []).length) changed = true;
        next[vehicleId] = kept;
      });
      return changed ? next : prev;
    });
  }, [readyById]);

  const stagedIds = useMemo(() => {
    const ids = new Set();
    Object.values(stagedByVehicle).forEach((list) => {
      (list || []).forEach((id) => ids.add(id));
    });
    return ids;
  }, [stagedByVehicle]);

  useEffect(() => {
    if (!fleetAssignment.ownerId) {
      setOwnerFleet({ drivers: [], vehicles: [] });
      return undefined;
    }
    let cancelled = false;
    loadFleetForOwner(fleetAssignment.ownerId).then((result) => {
      if (!cancelled) setOwnerFleet(result);
    });
    return () => {
      cancelled = true;
    };
  }, [fleetAssignment.ownerId]);

  const selectedDriver = ownerFleet.drivers.find((driver) => getFleetDriverId(driver) === fleetAssignment.driverId) || null;
  const selectedVehicle =
    ownerFleet.vehicles.find((vehicle) => getFleetDriverId(vehicle) === fleetAssignment.vehicleId) || null;
  const driverLabel = selectedDriver ? formatFleetDriverLabel(selectedDriver) : "";

  const openDispatch = useMemo(() => {
    if (!selectedVehicle) return null;
    return openDispatches.find((dispatch) => dispatchMatchesVehicle(dispatch, selectedVehicle)) || null;
  }, [openDispatches, selectedVehicle]);

  const stagedOrders = useMemo(() => {
    const vehicleId = fleetAssignment.vehicleId;
    if (!vehicleId) return [];
    return (stagedByVehicle[vehicleId] || [])
      .map((orderId) => readyById.get(orderId))
      .filter(Boolean)
      .map((order) => ({
        id: orderMongoId(order),
        name: orderFarmerName(order),
        plants: orderPlantCount(order),
        plant: orderPlantLabel(order),
        variety: orderVariety(order),
        taluka: orderTaluka(order),
        village: orderVillage(order),
        phone: orderPhone(order),
        day: orderDayLabel(order),
        freightCharges: order.freightCharges,
      }));
  }, [fleetAssignment.vehicleId, stagedByVehicle, readyById]);

  useEffect(() => {
    setFreightByOrderId((prev) => {
      let changed = false;
      const next = { ...prev };
      stagedIds.forEach((id) => {
        if (next[id] != null) return;
        const order = readyById.get(id);
        next[id] = orderFreightDraftValue(order || { _id: id }, null);
        changed = true;
      });
      Object.keys(next).forEach((id) => {
        if (stagedIds.has(id)) return;
        delete next[id];
        changed = true;
      });
      return changed ? next : prev;
    });
    setFreightCollectByOrderId((prev) => {
      let changed = false;
      const next = { ...prev };
      stagedIds.forEach((id) => {
        if (next[id] != null) return;
        const order = readyById.get(id);
        next[id] = parseFreightAmount(orderFreightDraftValue(order || { _id: id }, null)) > 0;
        changed = true;
      });
      Object.keys(next).forEach((id) => {
        if (stagedIds.has(id)) return;
        delete next[id];
        changed = true;
      });
      return changed ? next : prev;
    });
  }, [stagedIds, readyById]);

  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;

  const assignToVehicle = (ids) => {
    const nextIds = [...new Set(ids.map(String).filter((id) => readyById.has(id)))];
    if (!nextIds.length) {
      Toast.error("Select a ready order, or drop one onto the vehicle");
      return false;
    }
    const vehicleId = fleetAssignment.vehicleId;
    if (!vehicleId) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        nextIds.forEach((id) => next.add(id));
        return next;
      });
      return true;
    }
    const moving = new Set(nextIds);
    setStagedByVehicle((prev) => {
      const next = {};
      Object.entries(prev).forEach(([id, list]) => {
        next[id] = (list || []).filter((orderId) => !moving.has(orderId));
      });
      next[vehicleId] = [...new Set([...(next[vehicleId] || []), ...nextIds])];
      return next;
    });
    setSelectedIds((prev) => {
      const next = new Set(prev);
      nextIds.forEach((id) => next.delete(id));
      return next;
    });
    return true;
  };

  useEffect(() => {
    const vehicleId = fleetAssignment.vehicleId;
    if (!vehicleId) return;
    const waiting = [...selectedIdsRef.current].filter((id) => readyById.has(id));
    if (!waiting.length) return;
    assignToVehicle(waiting);
  }, [fleetAssignment.vehicleId]);

  const toggleReady = (id) => {
    if (fleetAssignment.vehicleId) {
      assignToVehicle([id]);
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleReadyGroup = (ids, select) => {
    if (fleetAssignment.vehicleId && select) {
      assignToVehicle(ids);
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((orderId) => {
        if (select) next.add(orderId);
        else next.delete(orderId);
      });
      return next;
    });
  };

  const submitDispatch = async () => {
    if (dispatching) return;
    if (!fleetAssignment.ownerId || !fleetAssignment.driverId || !fleetAssignment.vehicleId) {
      Toast.error("Select an owner, driver, and vehicle");
      return;
    }
    const ids = stagedOrders.map((row) => row.id);
    const orders = ids.map((id) => readyById.get(id)).filter(Boolean);
    if (!orders.length) {
      Toast.error(ids.length ? "Those orders are no longer ready" : "Assign orders to this vehicle first");
      return;
    }
    const missingFreight = orders.find(
      (order) =>
        freightCollectByOrderId[orderMongoId(order)] &&
        parseFreightAmount(freightByOrderId[orderMongoId(order)]) <= 0
    );
    if (missingFreight) {
      Toast.error("शेतकऱ्याकडून घेणे ticked — enter freight amount");
      return;
    }
    const vehicleId = fleetAssignment.vehicleId;
    const payload = buildBoardDispatchPayload({
      orders,
      freightByOrderId,
      freightCollectByOrderId,
      fleet: {
        ownerId: fleetAssignment.ownerId,
        driverId: fleetAssignment.driverId,
        vehicleId,
        routeNotes: fleetAssignment.routeNotes || "",
        driverRemark: fleetAssignment.driverRemark || "",
        vehicleRemark: fleetAssignment.vehicleRemark || "",
        driverName: driverLabel,
        driverMobile: String(selectedDriver?.mobile ?? selectedDriver?.phoneNumber ?? "").trim(),
        vehicleName: selectedVehicle?.name || "",
        vehicleNumber: String(selectedVehicle?.number || selectedVehicle?.vehicleNumber || "").trim(),
      },
    });
    if (!payload.orderIds.length) {
      Toast.error("Those orders have no plants left to dispatch");
      return;
    }
    setDispatching(true);
    try {
      const response = await NetworkManager(API.DISPATCHED.CREATE_TRAY).request(payload);
      if (isApiErrorResponse(response) || response?.success === false) return;
      const created = response?.data?.data || response?.data || {};
      const transportId = created?.transportId;
      Toast.success(transportId ? `Dispatched #${transportId}` : "Dispatched");
      setStagedByVehicle((prev) => ({ ...prev, [vehicleId]: [] }));
      setFleetAssignment(emptyFleetAssignment());
      setSelectedIds(new Set());
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("dispatchCreated"));
      await refresh();
    } catch (error) {
      if (error?.code === "ERR_CANCELED" || error?.name === "CanceledError") return;
      console.error("[DispatchBoard] create dispatch failed", error);
    } finally {
      setDispatching(false);
    }
  };

  const [wCalling, wReady, wVehicles] = layoutPrefs.widths;

  return (
    <BoardUiProvider fontScale={layoutPrefs.fontScale}>
    <Box sx={{ flex: 1, minHeight: 0, height: "100%", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 1, px: 0.25 }}>
        <Typography sx={{ flex: 1, color: "#475569", fontSize: "0.78rem", fontWeight: 700 }}>
          Tick ready orders first, then pick a vehicle. Drag column edges to resize · A± for text size.
        </Typography>
        <Tooltip title="Smaller text">
          <IconButton size="small" onClick={() => setFontScale(-1)} aria-label="Decrease font">
            <TextDecrease sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
        <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color: "#64748b", minWidth: 36, textAlign: "center" }}>
          {Math.round(layoutPrefs.fontScale * 100)}%
        </Typography>
        <Tooltip title="Larger text">
          <IconButton size="small" onClick={() => setFontScale(1)} aria-label="Increase font">
            <TextIncrease sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
        <Tooltip title="Reset column widths and text size">
          <IconButton size="small" onClick={resetLayout} aria-label="Reset layout">
            <ViewColumn sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
        <IconButton size="small" title="Refresh" onClick={refresh}>
          <Refresh sx={{ fontSize: 18 }} />
        </IconButton>
      </Box>
      <Box
        ref={gridRef}
        sx={{
          flex: "1 1 0",
          minHeight: 0,
          height: "100%",
          display: "grid",
          gridTemplateRows: { lg: "minmax(0, 1fr)" },
          gridTemplateColumns: {
            xs: "1fr",
            lg: `minmax(260px, ${wCalling}fr) 8px minmax(280px, ${wReady}fr) 8px minmax(280px, ${wVehicles}fr)`,
          },
          gap: { xs: 1.25, lg: 0 },
          columnGap: { lg: 0 },
          overflow: { xs: "auto", lg: "hidden" },
          "& > .board-col": {
            minHeight: 0,
            minWidth: 0,
            height: { lg: "100%" },
            maxHeight: { lg: "100%" },
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            "& > *": { flex: "1 1 0", minHeight: 0, height: "100%", maxHeight: "100%" },
          },
        }}
      >
        <Box className="board-col">
          <CallingListColumn
            orders={callingOrders}
            loading={callingLoading}
            filters={callingFilters}
            onFiltersChange={patchCallingFilters}
            dayKey={dayKey}
            onDayKey={setDayKey}
            markingIds={markingIds}
            onReady={(order) => markReady([order], dayKey)}
            onReadyAll={() => markReady(callingOrders, dayKey)}
            onEdit={(order, openDate) => setEditTarget({ order, openDate: Boolean(openDate) })}
            onSplit={setSplitOrder}
            hasMore={callingHasMore}
            loadingMore={callingLoadingMore}
            onLoadMore={loadMoreCalling}
          />
        </Box>
        <Box
          onMouseDown={(event) => onResizeStart(0, event)}
          title="Drag to resize Calling / Ready"
          sx={{
            display: { xs: "none", lg: "block" },
            cursor: "col-resize",
            bgcolor: "transparent",
            position: "relative",
            "&:hover::after, &:active::after": { bgcolor: "#93c5fd" },
            "&::after": {
              content: '""',
              position: "absolute",
              top: 8,
              bottom: 8,
              left: "50%",
              width: 3,
              ml: "-1.5px",
              borderRadius: 99,
              bgcolor: "#cbd5e1",
            },
          }}
        />
        <Box className="board-col">
          <ReadyColumn
            orders={readyOrders}
            loading={readyLoading}
            stagedIds={stagedIds}
            selectedIds={selectedIds}
            onToggle={toggleReady}
            onToggleGroup={toggleReadyGroup}
            onEdit={(order, openDate) => setEditTarget({ order, openDate: Boolean(openDate) })}
            onSplit={setSplitOrder}
            hasMore={readyHasMore}
            loadingMore={readyLoadingMore}
            onLoadMore={loadMoreReady}
          />
        </Box>
        <Box
          onMouseDown={(event) => onResizeStart(1, event)}
          title="Drag to resize Ready / Vehicles"
          sx={{
            display: { xs: "none", lg: "block" },
            cursor: "col-resize",
            bgcolor: "transparent",
            position: "relative",
            "&:hover::after, &:active::after": { bgcolor: "#93c5fd" },
            "&::after": {
              content: '""',
              position: "absolute",
              top: 8,
              bottom: 8,
              left: "50%",
              width: 3,
              ml: "-1.5px",
              borderRadius: 99,
              bgcolor: "#cbd5e1",
            },
          }}
        />
        <Box className="board-col">
          <VehiclesColumn
            assignment={fleetAssignment}
            onAssignmentChange={setFleetAssignment}
            vehicle={selectedVehicle}
            driverLabel={driverLabel}
            openDispatch={
              openDispatch
                ? {
                    ...openDispatch,
                    loadedPlants: dispatchPlantTotal(openDispatch),
                  }
                : null
            }
            stagedOrders={stagedOrders}
            freightByOrderId={freightByOrderId}
            freightCollectByOrderId={freightCollectByOrderId}
            onFreightChange={(orderId, value) => {
              setFreightByOrderId((prev) => ({ ...prev, [orderId]: value }));
            }}
            onFreightCollectChange={(orderId, checked) => {
              setFreightCollectByOrderId((prev) => ({ ...prev, [orderId]: checked }));
            }}
            onAssignIds={assignToVehicle}
            onRemoveStaged={(orderId) => {
              const vehicleId = fleetAssignment.vehicleId;
              if (!vehicleId) return;
              setStagedByVehicle((prev) => ({
                ...prev,
                [vehicleId]: (prev[vehicleId] || []).filter((id) => id !== orderId),
              }));
            }}
            onDispatch={submitDispatch}
            dispatching={dispatching}
            dispatchedPanel={
              <DispatchedBoardDrawer
                embedded
                open
                onClose={() => {}}
                onQuickOrder={(dispatch) => {
                  const title = dispatch?.vehicleNumber || dispatch?.vehicleName || "Vehicle";
                  setQuickTarget({
                    dispatchId: String(dispatch?._id || dispatch?.id || ""),
                    label: `${title}${dispatch?.transportId ? ` · #${dispatch.transportId}` : ""}`,
                    snapshot: dispatch,
                  });
                }}
              />
            }
            onInstant={() => {
              if (!openDispatch) return;
              const title = selectedVehicle?.number || selectedVehicle?.name || "Vehicle";
              setQuickTarget({
                dispatchId: String(openDispatch._id || openDispatch.id || ""),
                label: `${title}${openDispatch.transportId ? ` · #${openDispatch.transportId}` : ""}`,
                snapshot: openDispatch,
              });
            }}
            onQuickOrder={() => {
              if (!openDispatch) return;
              const title = selectedVehicle?.number || selectedVehicle?.name || "Vehicle";
              setQuickTarget({
                dispatchId: String(openDispatch._id || openDispatch.id || ""),
                label: `${title}${openDispatch.transportId ? ` · #${openDispatch.transportId}` : ""}`,
                snapshot: openDispatch,
              });
            }}
          />
        </Box>
      </Box>

      <EditOrderModal
        open={Boolean(editTarget)}
        order={editTarget?.order || null}
        openDatePicker={Boolean(editTarget?.openDate)}
        dispatchManager
        onClose={() => setEditTarget(null)}
        onSuccess={() => {
          setEditTarget(null);
          refresh();
        }}
      />
      <SplitOrderDialog
        open={Boolean(splitOrder)}
        order={splitOrder}
        onClose={() => setSplitOrder(null)}
        onSplitSuccess={() => {
          setSplitOrder(null);
          refresh();
        }}
      />
      <QuickOrderDialog
        open={Boolean(quickTarget)}
        onClose={() => setQuickTarget(null)}
        onSuccess={() => {
          setQuickTarget(null);
          refresh();
        }}
        dispatchId={quickTarget?.dispatchId || ""}
        dispatchLabel={quickTarget?.label || ""}
        dispatchSnapshot={quickTarget?.snapshot || null}
      />
    </Box>
    </BoardUiProvider>
  );
}
