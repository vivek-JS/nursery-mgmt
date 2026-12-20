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
  Checkbox,
  FormControlLabel,
  TextField,
  Typography,
} from "@mui/material";
import { Close, FlashOn } from "@mui/icons-material";
import { API, NetworkManager } from "network/core";
import { isApiErrorResponse } from "network/core/responseParser";
import { Toast } from "helpers/toasts/toastHelper";
import EditOrderCavityField from "../EditOrderCavityField";
import { getCavityIdString } from "utils/cavityDisplay";
import { buildOrderCavityPatch } from "utils/dispatchOrderCavityUtils";
import { parseFreightAmount } from "./orderBoardUtils";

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

function freightOf(order) {
  const legacy = Math.max(0, Number(order?.freightCharges ?? order?.details?.freightCharges ?? 0) || 0);
  const structured = order?.freight ?? order?.details?.freight;
  if (structured && typeof structured === "object" && structured.farmerShareAmount != null && structured.farmerShareAmount !== "") {
    const share = Math.max(0, Number(structured.farmerShareAmount) || 0);
    return share > 0 || legacy === 0 ? share : legacy;
  }
  return legacy;
}

function paymentOf(order) {
  const rate = Number(order?.rate) || 0;
  const plants = orderTotalOf(order);
  const freight = freightOf(order);
  const total = Math.max(0, rate * plants + freight);
  const payments = Array.isArray(order?.payment) ? order.payment : [];
  const collected = payments.reduce((sum, row) => sum + (Number(row?.paidAmount) || 0), 0);
  const remaining = Math.max(0, total - collected);
  const payRemark = payments
    .map((row) => String(row?.remark || "").trim())
    .filter(Boolean)
    .join("; ");
  const orderRemark = Array.isArray(order?.orderRemarks)
    ? order.orderRemarks.map((r) => String(r || "").trim()).filter(Boolean).slice(-1)[0] || ""
    : String(order?.orderRemarks || order?.remark || "").trim();
  return {
    rate,
    collected,
    remaining,
    remark: payRemark || orderRemark || "",
  };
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
      const pay = paymentOf(order);
      return {
        orderId,
        orderNo: orderNumberOf(order),
        farmerName: farmerOf(order),
        plant: order?.plantName?.name ? plantLabel(order) : plantFromList || "Plant",
        totalQty: orderTotalOf(order),
        dispatchQty: Math.max(0, Number(row.dispatchQuantity) || 0),
        shedLoaded: Math.max(0, Number(row.shedLoadedQuantity) || 0),
        cavityId: getCavityIdString(order?.cavity),
        cavity: order?.cavity || null,
        rate: pay.rate,
        collected: pay.collected,
        remaining: pay.remaining,
        freightCharges: freightOf(order),
        remark: pay.remark,
        orderRef: order,
        driverName: row.driverName || doc.driverName || "",
        driverMobile: row.driverMobile || doc.driverMobile || "",
        vehicleName: row.vehicleName || doc.vehicleName || "",
      };
    })
    .filter(Boolean);
}

async function forceDispatchWhatsApp(orderId) {
  if (!orderId) return;
  try {
    await NetworkManager(API.ORDER.SEND_DISPATCH_WHATSAPP).request(
      {},
      { pathParams: [orderId], forceResend: "1" }
    );
  } catch (error) {
    console.error("[DispatchPlantAdjust] WhatsApp resend failed", error);
  }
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
  const [drafts, setDrafts] = useState({});
  const [freightDrafts, setFreightDrafts] = useState({});
  const [freightCollectDrafts, setFreightCollectDrafts] = useState({});
  const [cavityDrafts, setCavityDrafts] = useState({});
  const [defaultCavity, setDefaultCavity] = useState("");

  const dispatchId = idOf(dispatch);

  useEffect(() => {
    if (!open || !dispatchId) return undefined;
    let cancelled = false;
    setRows([]);
    setDrafts({});
    setFreightDrafts({});
    setFreightCollectDrafts({});
    setCavityDrafts({});
    setDefaultCavity("");
    setLoading(true);
    (async () => {
      try {
        const res = await NetworkManager(API.DISPATCHED.GET_BY_ID).request({}, [dispatchId]);
        if (cancelled || isApiErrorResponse(res)) return;
        const raw = res?.data?.data ?? res?.data;
        const doc = raw?._id ? raw : raw?.data;
        if (!cancelled) {
          const next = buildRows(doc || dispatch);
          setRows(next);
          const freight = {};
          const collect = {};
          next.forEach((row) => {
            freight[row.orderId] = row.freightCharges > 0 ? String(row.freightCharges) : "";
            collect[row.orderId] = row.freightCharges > 0;
          });
          setFreightDrafts(freight);
          setFreightCollectDrafts(collect);
          const cavities = {};
          const counts = new Map();
          next.forEach((row) => {
            const cavityId = row.cavityId || "";
            cavities[row.orderId] = cavityId;
            if (cavityId) counts.set(cavityId, (counts.get(cavityId) || 0) + 1);
          });
          setCavityDrafts(cavities);
          let best = "";
          let bestCount = 0;
          counts.forEach((count, id) => {
            if (count > bestCount) {
              best = id;
              bestCount = count;
            }
          });
          setDefaultCavity(best || next.find((row) => row.cavityId)?.cavityId || "");
        }
      } catch (error) {
        console.error(error);
        if (!cancelled) {
          const next = buildRows(dispatch || {});
          setRows(next);
          const freight = {};
          const collect = {};
          next.forEach((row) => {
            freight[row.orderId] = row.freightCharges > 0 ? String(row.freightCharges) : "";
            collect[row.orderId] = row.freightCharges > 0;
          });
          setFreightDrafts(freight);
          setFreightCollectDrafts(collect);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, dispatchId, dispatch, reloadKey]);

  const applyDefaultCavityToAll = (cavityId) => {
    const next = String(cavityId || "");
    setDefaultCavity(next);
    setCavityDrafts((prev) => {
      const out = { ...prev };
      rows.forEach((row) => {
        out[row.orderId] = next;
      });
      return out;
    });
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDispatchChanged = () => setReloadKey((key) => key + 1);
    window.addEventListener("dispatchCreated", onDispatchChanged);
    return () => window.removeEventListener("dispatchCreated", onDispatchChanged);
  }, [open]);

  const typedChange = (row) => {
    const raw = String(drafts[row.orderId] ?? "").trim();
    if (!raw || raw === "-" || raw === "+") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.trunc(n) : null;
  };

  // A positive number is added to the order total. A negative number is taken off it.
  const nextQty = (row) => {
    const change = typedChange(row);
    if (change == null) return row.dispatchQty;
    return row.totalQty + change;
  };

  const cavityChangedIds = useMemo(
    () =>
      rows
        .filter((row) => String(cavityDrafts[row.orderId] ?? "") !== String(row.cavityId || ""))
        .map((row) => row.orderId),
    [rows, cavityDrafts]
  );

  const freightChangedIds = useMemo(
    () =>
      rows
        .filter((row) => {
          const next = freightCollectDrafts[row.orderId]
            ? parseFreightAmount(freightDrafts[row.orderId])
            : 0;
          return next !== Number(row.freightCharges || 0);
        })
        .map((row) => row.orderId),
    [rows, freightDrafts, freightCollectDrafts]
  );

  const orderTotalSum = rows.reduce((sum, row) => sum + row.totalQty, 0);
  const vehicleQtySum = rows.reduce((sum, row) => sum + nextQty(row), 0);

  const title = useMemo(() => {
    const vehicle = String(dispatch?.vehicleName || dispatch?.vehicleNumber || "Vehicle").trim();
    const transport = dispatch?.transportId ? ` · #${dispatch.transportId}` : "";
    return `${vehicle}${transport}`;
  }, [dispatch]);

  const save = async () => {
    const planned = rows.map((row) => ({ ...row, next: nextQty(row) }));
    const empty = planned.find((row) => row.next < 1);
    if (empty) {
      Toast.error("Dispatch quantity must stay at least 1");
      return;
    }
    const typed = planned.filter((row) => {
      const change = typedChange(row);
      return change != null && change !== 0;
    });
    const cavityChanges = planned.filter((row) => cavityChangedIds.includes(row.orderId));
    const freightChanges = planned.filter((row) => freightChangedIds.includes(row.orderId));
    const missingFreight = freightChanges.find(
      (row) => freightCollectDrafts[row.orderId] && parseFreightAmount(freightDrafts[row.orderId]) <= 0
    );
    if (missingFreight) {
      Toast.error("शेतकऱ्याकडून घेणे ticked — enter freight amount");
      return;
    }
    if (!typed.length && !cavityChanges.length && !freightChanges.length) return;

    const orderDispatchDetails = planned.map((row) => ({
      orderId: row.orderId,
      dispatchQuantity: row.next,
      orderTotal: row.next,
      driverName: row.driverName,
      driverMobile: row.driverMobile,
      vehicleName: row.vehicleName,
    }));
    setSaving(true);
    try {
      const waOrderIds = new Set();
      for (const row of freightChanges) {
        const amount = freightCollectDrafts[row.orderId]
          ? parseFreightAmount(freightDrafts[row.orderId])
          : 0;
        const freightRes = await NetworkManager(API.ORDER.UPDATE_ORDER).request({
          id: row.orderId,
          freightCharges: amount,
          freight: amount,
        });
        if (isApiErrorResponse(freightRes) || freightRes?.success === false) {
          Toast.error(freightRes?.message || `Could not save freight for #${row.orderNo || row.orderId}`);
          return;
        }
      }

      // Crate/cavity first so UPDATE_DISPATCH rebuilds crates from the new tray.
      for (const row of cavityChanges) {
        const nextCavity = String(cavityDrafts[row.orderId] ?? "");
        const patch = buildOrderCavityPatch(
          {
            _id: row.orderId,
            numberOfPlants: row.next,
            details: { orderid: row.orderId, remainingPlants: row.next },
          },
          nextCavity || null
        );
        const cavityRes = await NetworkManager(API.ORDER.UPDATE_ORDER).request(patch);
        if (isApiErrorResponse(cavityRes) || cavityRes?.success === false) {
          Toast.error(cavityRes?.message || `Could not update crate for #${row.orderNo || row.orderId}`);
          return;
        }
        waOrderIds.add(row.orderId);
      }

      if (typed.length || cavityChanges.length) {
        // Rebuild vehicle crates when qty or crate changes.
        const res = await NetworkManager(API.DISPATCHED.UPDATE_DISPATCH).request(
          {
            orderIds: orderDispatchDetails.map((row) => row.orderId),
            orderDispatchDetails,
          },
          [dispatchId]
        );
        if (isApiErrorResponse(res) || res?.success === false) return;
      }

      typed.forEach((row) => waOrderIds.add(row.orderId));
      for (const orderId of waOrderIds) {
        await forceDispatchWhatsApp(orderId);
      }

      Toast.success(
        cavityChanges.length
          ? "Dispatch updated · crate saved · WhatsApp resent"
          : typed.length
            ? "Dispatch plants updated"
            : "Freight saved"
      );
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
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="md"
      PaperProps={{ sx: { maxHeight: "92vh", overflow: "hidden" } }}
    >
      <DialogTitle sx={{ display: "flex", alignItems: "flex-start", gap: 1, pr: 1, pb: 1 }}>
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
      <DialogContent
        dividers
        sx={{
          display: "flex",
          flexDirection: "column",
          gap: 1,
          bgcolor: "#f8fafc",
          overflowX: "hidden",
          overflowY: "auto",
          px: 1.5,
          py: 1.25,
        }}
      >
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress size={22} />
          </Box>
        ) : rows.length === 0 ? (
          <Typography sx={{ fontSize: "0.85rem", color: "#64748b", py: 2 }}>No orders on this vehicle.</Typography>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 1fr) auto" },
                gap: 0.75,
                alignItems: "end",
                bgcolor: "#fff",
                border: "1px solid #e2e8f0",
                borderRadius: 2,
                px: 1.25,
                py: 1,
              }}
            >
              <EditOrderCavityField
                label="Default crate"
                value={defaultCavity}
                current={rows.find((row) => row.cavityId === defaultCavity)?.cavity || rows[0]?.cavity}
                size="small"
                onChange={applyDefaultCavityToAll}
                sx={{
                  minWidth: 0,
                  "& .MuiOutlinedInput-root": { borderRadius: 1.5 },
                  "& .MuiSelect-select": { py: 0.7, fontSize: "0.8rem", fontWeight: 800 },
                  "& .MuiInputLabel-root": { fontSize: "0.72rem", fontWeight: 800 },
                }}
              />
              <Typography sx={{ fontSize: "0.72rem", color: "#64748b", pb: { sm: 0.9 } }}>
                Applies to all orders · change any row below
              </Typography>
            </Box>
            {rows.map((row, index) => {
              const raw = drafts[row.orderId] ?? "";
              const change = typedChange(row);
              const result = change == null ? null : row.totalQty + change;
              const reducing = change != null && (change < 0 || (result != null && result < row.shedLoaded));
              const gap = result == null ? 0 : result - row.shedLoaded;
              const status =
                change == null || change === 0 || result == null
                  ? ""
                  : result < row.shedLoaded
                    ? `कमी ${Math.abs(gap).toLocaleString()}`
                    : result > row.shedLoaded
                      ? `${reducing ? "कमी" : "वाढवणे"} ${gap.toLocaleString()}`
                      : reducing
                        ? "कमी"
                        : "loaded";
              const nextTotal = result == null || change === 0 ? row.totalQty : result;
              const nextFreight = freightCollectDrafts[row.orderId]
                ? parseFreightAmount(freightDrafts[row.orderId])
                : 0;
              const nextRemaining =
                row.rate > 0
                  ? Math.max(0, row.rate * nextTotal + nextFreight - row.collected)
                  : Math.max(0, row.remaining - Number(row.freightCharges || 0) + nextFreight);
              return (
                <Box
                  key={row.orderId}
                  sx={{
                    bgcolor: "#fff",
                    border: "1px solid #e2e8f0",
                    borderRadius: 2,
                    px: 1.25,
                    py: 1,
                    minWidth: 0,
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                    gap: 1,
                    alignItems: "start",
                  }}
                >
                  <Box sx={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 0.75 }}>
                    <Typography sx={{ fontWeight: 800, fontSize: "0.86rem", color: "#0f172a", lineHeight: 1.25 }} noWrap>
                      {row.farmerName}
                      {row.orderNo ? (
                        <Box component="span" sx={{ ml: 0.5, fontWeight: 700, color: "#94a3b8", fontSize: "0.72rem" }}>
                          #{row.orderNo}
                        </Box>
                      ) : null}
                    </Typography>
                    <Typography sx={{ fontSize: "0.74rem", color: "#64748b", lineHeight: 1.3 }} noWrap title={row.plant}>
                      {row.plant}
                    </Typography>
                    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 88px", gap: 0.75, alignItems: "end" }}>
                      <EditOrderCavityField
                        label="Crate"
                        value={cavityDrafts[row.orderId] ?? row.cavityId ?? ""}
                        current={row.cavity}
                        size="small"
                        onChange={(cavity) =>
                          setCavityDrafts((prev) => ({ ...prev, [row.orderId]: cavity }))
                        }
                        sx={{
                          minWidth: 0,
                          "& .MuiOutlinedInput-root": { borderRadius: 1.5 },
                          "& .MuiSelect-select": { py: 0.7, fontSize: "0.78rem", fontWeight: 700 },
                          "& .MuiInputLabel-root": { fontSize: "0.72rem", fontWeight: 800 },
                        }}
                      />
                      <TextField
                        size="small"
                        label="किती"
                        value={raw}
                        placeholder="+ / −"
                        inputMode="numeric"
                        autoFocus={rows.length === 1 && index === 0}
                        onChange={(event) => {
                          let text = event.target.value.replace(/[^\d+-]/g, "");
                          const negative = text.includes("-");
                          text = text.replace(/[+-]/g, "");
                          setDrafts((prev) => ({ ...prev, [row.orderId]: negative ? `-${text}` : text }));
                        }}
                        sx={{
                          "& .MuiOutlinedInput-root": { borderRadius: 1.5 },
                          "& input": { fontWeight: 800, py: 0.7, fontSize: "0.85rem" },
                          "& .MuiInputLabel-root": { fontSize: "0.72rem", fontWeight: 800 },
                        }}
                      />
                    </Box>
                    <FormControlLabel
                      sx={{ ml: 0, mr: 0 }}
                      control={
                        <Checkbox
                          size="small"
                          checked={Boolean(freightCollectDrafts[row.orderId])}
                          onChange={(event) =>
                            setFreightCollectDrafts((prev) => ({
                              ...prev,
                              [row.orderId]: event.target.checked,
                            }))
                          }
                          inputProps={{ "aria-label": `Collect freight from ${row.farmerName}` }}
                        />
                      }
                      label={
                        <Typography sx={{ fontSize: "0.74rem", fontWeight: 800 }}>
                          शेतकऱ्याकडून घेणे
                        </Typography>
                      }
                    />
                    {freightCollectDrafts[row.orderId] ? (
                      <TextField
                        size="small"
                        type="number"
                        label="शेतकऱ्याकडून घेणे ₹"
                        placeholder="0"
                        value={freightDrafts[row.orderId] ?? ""}
                        onChange={(event) =>
                          setFreightDrafts((prev) => ({ ...prev, [row.orderId]: event.target.value }))
                        }
                        inputProps={{ min: 0, step: "1", inputMode: "decimal", "aria-label": `Freight for ${row.farmerName}` }}
                        sx={{
                          "& .MuiOutlinedInput-root": { borderRadius: 1.5 },
                          "& input": { fontWeight: 800, py: 0.7, fontSize: "0.85rem" },
                          "& .MuiInputLabel-root": { fontSize: "0.72rem", fontWeight: 800 },
                        }}
                      />
                    ) : null}
                  </Box>

                  <Box sx={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 0.55 }}>
                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                        gap: 0.5,
                      }}
                    >
                      <Stat label="Total" value={row.totalQty.toLocaleString()} color="#9a3412" />
                      <Stat label="Loaded" value={row.shedLoaded.toLocaleString()} color="#0f766e" />
                      <Stat
                        label="New"
                        value={result == null || change === 0 ? "—" : result.toLocaleString()}
                        color="#0f172a"
                      />
                    </Box>
                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 0.5,
                      }}
                    >
                      <Stat label="Collected" value={`₹${row.collected.toLocaleString("en-IN")}`} color="#166534" />
                      <Stat label="Remaining" value={`₹${nextRemaining.toLocaleString("en-IN")}`} color="#9a3412" />
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.75, minWidth: 0 }}>
                      <Typography sx={{ fontSize: "0.68rem", fontWeight: 800, color: "#94a3b8", flexShrink: 0 }}>
                        Remark
                      </Typography>
                      <Typography
                        sx={{ fontSize: "0.72rem", color: "#64748b", minWidth: 0 }}
                        noWrap
                        title={row.remark || ""}
                      >
                        {row.remark || "—"}
                      </Typography>
                      {status ? (
                        <Typography
                          sx={{
                            ml: "auto",
                            flexShrink: 0,
                            fontWeight: 800,
                            fontSize: "0.72rem",
                            color: reducing ? "#9a3412" : "#166534",
                          }}
                        >
                          {status}
                        </Typography>
                      ) : null}
                    </Box>
                  </Box>
                </Box>
              );
            })}
          </Box>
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

function Stat({ label, value, color }) {
  return (
    <Box
      sx={{
        minWidth: 0,
        px: 0.7,
        py: 0.45,
        borderRadius: 1.25,
        bgcolor: "#f8fafc",
        border: "1px solid #e2e8f0",
      }}
    >
      <Typography sx={{ fontSize: "0.62rem", fontWeight: 800, color: "#94a3b8", lineHeight: 1.1 }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: "0.82rem", fontWeight: 800, color, lineHeight: 1.25 }} noWrap title={String(value)}>
        {value}
      </Typography>
    </Box>
  );
}
