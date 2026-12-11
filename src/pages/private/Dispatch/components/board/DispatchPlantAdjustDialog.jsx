import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { Close, Edit, FlashOn } from "@mui/icons-material";
import { API, NetworkManager } from "network/core";
import { isApiErrorResponse } from "network/core/responseParser";
import { Toast } from "helpers/toasts/toastHelper";

function idOf(value) {
  if (value == null) return "";
  if (typeof value === "object") return String(value._id || value.id || "");
  return String(value);
}

function orderTotalOf(order) {
  const booked = Number(order?.numberOfPlants ?? order?.quantity ?? 0);
  const extra = Number(order?.additionalPlants || 0);
  return Math.max(0, (Number.isFinite(booked) ? booked : 0) + (Number.isFinite(extra) ? extra : 0));
}

function orderNumberOf(order) {
  const raw = order?.order ?? order?.orderId;
  if (raw == null || typeof raw === "object") return "";
  return String(raw);
}

function farmerOf(order) {
  return order?.farmer?.name || order?.farmerName || order?.details?.farmer?.name || "Order";
}

function plantLabel(order) {
  const name = order?.plantName?.name || "Plant";
  const subtypes = Array.isArray(order?.plantName?.subtypes) ? order.plantName.subtypes : [];
  const sub =
    subtypes.find((row) => String(row?._id) === String(order?.plantSubtype))?.name || "";
  return sub ? `${name} → ${sub}` : name;
}

function buildRows(doc) {
  const orders = Array.isArray(doc?.orderIds) ? doc.orderIds : [];
  const orderById = new Map();
  orders.forEach((order) => {
    const id = idOf(order);
    if (id && typeof order === "object") orderById.set(id, order);
  });
  const details = Array.isArray(doc?.orderDispatchDetails) ? doc.orderDispatchDetails : [];
  return details
    .map((row) => {
      const orderId = idOf(row?.orderId);
      if (!orderId) return null;
      const order = orderById.get(orderId) || {};
      const plantFromList = [order?.plantDetails?.name, order?.plantDetails?.subtypeName || order?.plantSubtype?.name]
        .filter(Boolean)
        .join(" → ");
      return {
        orderId,
        orderNo: orderNumberOf(order),
        farmerName: farmerOf(order),
        plant: order?.plantName?.name ? plantLabel(order) : plantFromList || "Plant",
        totalQty: orderTotalOf(order),
        dispatchQty: Math.max(0, Number(row.dispatchQuantity) || 0),
        shedLoaded: Math.max(0, Number(row.shedLoadedQuantity) || 0),
        driverName: row.driverName || doc.driverName || "",
        driverMobile: row.driverMobile || doc.driverMobile || "",
        vehicleName: row.vehicleName || doc.vehicleName || "",
      };
    })
    .filter(Boolean);
}

export default function DispatchPlantAdjustDialog({
  open,
  dispatch,
  onClose,
  onSaved,
  onQuickOrder,
}) {
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState([]);
  const [deltas, setDeltas] = useState({});
  const [editingId, setEditingId] = useState("");
  const [mode, setMode] = useState("add");
  const [amount, setAmount] = useState("");

  const dispatchId = idOf(dispatch);

  useEffect(() => {
    if (!open || !dispatchId) return undefined;
    let cancelled = false;
    setRows([]);
    setDeltas({});
    setEditingId("");
    setMode("add");
    setAmount("");
    setLoading(true);
    (async () => {
      try {
        const res = await NetworkManager(API.DISPATCHED.GET_BY_ID).request({}, [dispatchId]);
        if (cancelled || isApiErrorResponse(res)) return;
        const raw = res?.data?.data ?? res?.data;
        const doc = raw?._id ? raw : raw?.data;
        if (!cancelled) setRows(buildRows(doc || dispatch));
      } catch (error) {
        console.error(error);
        if (!cancelled) setRows(buildRows(dispatch || {}));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, dispatchId, dispatch, reloadKey]);

  useEffect(() => {
    if (!open) return undefined;
    const onDispatchChanged = () => setReloadKey((key) => key + 1);
    window.addEventListener("dispatchCreated", onDispatchChanged);
    return () => window.removeEventListener("dispatchCreated", onDispatchChanged);
  }, [open]);

  const orderTotalSum = rows.reduce((sum, row) => sum + row.totalQty, 0);
  const vehicleQtySum = rows.reduce((sum, row) => sum + row.dispatchQty + (deltas[row.orderId] || 0), 0);

  const title = useMemo(() => {
    const vehicle = String(dispatch?.vehicleName || dispatch?.vehicleNumber || "Vehicle").trim();
    const transport = dispatch?.transportId ? ` · #${dispatch.transportId}` : "";
    return `${vehicle}${transport}`;
  }, [dispatch]);

  const applyDraft = (row) => {
    const n = Math.max(0, Math.floor(Number(String(amount).replace(/\D/g, "")) || 0));
    if (!n) {
      Toast.error("Enter how many plants to add or reduce");
      return;
    }
    const delta = mode === "sub" ? -n : n;
    const next = row.dispatchQty + (deltas[row.orderId] || 0) + delta;
    if (next < row.shedLoaded) {
      Toast.error(`Cannot go below ${row.shedLoaded} plants already loaded`);
      return;
    }
    if (next < 1) {
      Toast.error("Dispatch quantity must stay at least 1");
      return;
    }
    setDeltas((prev) => ({ ...prev, [row.orderId]: (prev[row.orderId] || 0) + delta }));
    setAmount("");
    setEditingId("");
  };

  const save = async () => {
    const changed = rows.filter((row) => (deltas[row.orderId] || 0) !== 0);
    if (!changed.length) {
      Toast.error("Change at least one order");
      return;
    }
    const orderDispatchDetails = rows.map((row) => ({
      orderId: row.orderId,
      dispatchQuantity: row.dispatchQty + (deltas[row.orderId] || 0),
      driverName: row.driverName,
      driverMobile: row.driverMobile,
      vehicleName: row.vehicleName,
    }));
    setSaving(true);
    try {
      const res = await NetworkManager(API.DISPATCHED.UPDATE_DISPATCH).request(
        {
          orderIds: orderDispatchDetails.map((row) => row.orderId),
          orderDispatchDetails,
        },
        [dispatchId]
      );
      if (isApiErrorResponse(res) || res?.success === false) return;
      Toast.success("Dispatch plants updated");
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("dispatchCreated"));
      onSaved?.();
      onClose?.();
    } catch (error) {
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: "flex", alignItems: "flex-start", gap: 1, pr: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 800, fontSize: "1.05rem" }}>रोपे वाढवा / कमी करा</Typography>
          <Typography sx={{ fontSize: "0.78rem", color: "#64748b" }} noWrap>
            {title}
          </Typography>
          {rows.length > 0 ? (
            <Typography sx={{ fontSize: "0.75rem", fontWeight: 800, color: "#166534", mt: 0.25 }}>
              {rows.length} {rows.length === 1 ? "order" : "orders"} · order total {orderTotalSum.toLocaleString()} · on vehicle {vehicleQtySum.toLocaleString()}
            </Typography>
          ) : null}
        </Box>
        {typeof onQuickOrder === "function" ? (
          <Button
            size="small"
            variant="outlined"
            startIcon={<FlashOn sx={{ fontSize: 16 }} />}
            onClick={() => onQuickOrder(dispatch)}
            sx={{ textTransform: "none", fontWeight: 800, borderRadius: 2, flexShrink: 0 }}
          >
            Quick order
          </Button>
        ) : null}
        <IconButton size="small" onClick={onClose} disabled={saving} aria-label="Close">
          <Close fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 1, bgcolor: "#f8fafc" }}>
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress size={22} />
          </Box>
        ) : rows.length === 0 ? (
          <Typography sx={{ fontSize: "0.85rem", color: "#64748b", py: 2 }}>No orders on this vehicle.</Typography>
        ) : (
          rows.map((row) => {
            const delta = deltas[row.orderId] || 0;
            const nextQty = row.dispatchQty + delta;
            const editing = editingId === row.orderId;
            return (
              <Box
                key={row.orderId}
                sx={{ bgcolor: "#fff", border: "1px solid #e2e8f0", borderRadius: 2, p: 1.1 }}
              >
                <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 800, fontSize: "0.88rem" }} noWrap>
                      {row.farmerName}
                      {row.orderNo ? ` · #${row.orderNo}` : ""}
                    </Typography>
                    <Typography sx={{ fontSize: "0.75rem", color: "#475569" }} noWrap>
                      {row.plant}
                    </Typography>
                    <Typography sx={{ fontSize: "0.78rem", fontWeight: 800, color: "#9a3412", mt: 0.45 }}>
                      Order total: {row.totalQty.toLocaleString()}
                    </Typography>
                    <Typography sx={{ fontSize: "0.75rem", color: "#0f766e", fontWeight: 700 }}>
                      On this vehicle: {row.dispatchQty.toLocaleString()}
                      {delta !== 0 ? ` → ${nextQty.toLocaleString()}` : ""}
                      {row.shedLoaded > 0 ? ` · loaded ${row.shedLoaded.toLocaleString()}` : ""}
                    </Typography>
                  </Box>
                  <IconButton
                    size="small"
                    aria-label="Change plants"
                    onClick={() => {
                      setEditingId(editing ? "" : row.orderId);
                      setMode(delta < 0 ? "sub" : "add");
                      setAmount("");
                    }}
                    sx={{ color: "#4f46e5" }}
                  >
                    <Edit fontSize="small" />
                  </IconButton>
                </Box>
                {editing ? (
                  <Box sx={{ mt: 1, display: "flex", flexDirection: "column", gap: 0.8 }}>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={mode}
                      onChange={(_, value) => {
                        if (value) setMode(value);
                      }}
                    >
                      <ToggleButton value="add" sx={{ textTransform: "none", fontWeight: 800 }}>
                        वाढवा
                      </ToggleButton>
                      <ToggleButton value="sub" sx={{ textTransform: "none", fontWeight: 800 }}>
                        कमी
                      </ToggleButton>
                    </ToggleButtonGroup>
                    {mode === "sub" ? (
                      <Typography sx={{ fontSize: "0.8rem", fontWeight: 800, color: "#9a3412" }}>
                        कमी करताना ऑर्डर एकूण {row.totalQty.toLocaleString()} रोपे
                      </Typography>
                    ) : null}
                    <Box sx={{ display: "flex", gap: 0.8, alignItems: "center" }}>
                      <TextField
                        size="small"
                        value={amount}
                        placeholder="किती रोपे"
                        inputMode="numeric"
                        onChange={(event) => setAmount(event.target.value.replace(/\D/g, ""))}
                        sx={{ width: 140 }}
                      />
                      <Button
                        variant="contained"
                        size="small"
                        onClick={() => applyDraft(row)}
                        sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#16a34a", "&:hover": { bgcolor: "#15803d" } }}
                      >
                        Set
                      </Button>
                    </Box>
                  </Box>
                ) : null}
              </Box>
            );
          })
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.25 }}>
        <Button onClick={onClose} disabled={saving} sx={{ textTransform: "none", fontWeight: 700 }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={saving || loading || rows.length === 0}
          onClick={save}
          sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#16a34a", "&:hover": { bgcolor: "#15803d" } }}
        >
          {saving ? "Saving…" : "Save dispatch"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
