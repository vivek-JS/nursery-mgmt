import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  CircularProgress,
  useTheme,
  useMediaQuery,
  MenuItem,
} from "@mui/material";
import { LocalizationProvider } from "lib/muiLocalizationProvider";
import { AdapterMoment } from "@mui/x-date-pickers/AdapterMoment";
import moment from "moment";
import {
  formatDateForDisplay,
  parseOrderDate,
  toDeliveryDateISOString,
} from "../utils/dateUtils";
import { NetworkManager, API } from "network/core";
import { Toast } from "helpers/toasts/toastHelper";
import DeliveryDateModal from "./DeliveryDateModal";
import { useUserData } from "utils/roleUtils";
import CollectionExcessPopup from "../../order/CollectionExcessPopup";
import OwnSowingDateChoice from "../../order/OwnSowingDateChoice";
import { orderEditQty, orderSlotId, plantIds, resolveSowingChange } from "./dispatchEditSowing";
import EditOrderCavityField from "./EditOrderCavityField";
import { getCavityIdString } from "utils/cavityDisplay";

const canSelectFarmReadyStatus = (user) => {
  const jt = user?.jobTitle || user?.role;
  return (
    jt === "DEALER" ||
    jt === "SALES" ||
    jt === "RAM_AGRI_SALES" ||
    jt === "DISPATCH_MANAGER"
  );
};

const isDispatchManagerUser = (user) => {
  const jt = user?.jobTitle || user?.role;
  return jt === "DISPATCH_MANAGER";
};

const EditOrderModal = ({ open, onClose, order, onSuccess, openDatePicker = false, dispatchManager = false }) => {
  const user = useUserData();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    rate: "",
    quantity: "",
    deliveryDate: null,
    bookingSlot: null,
    orderStatus: "",
    cavity: "",
  });
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [showDeliveryDateModal, setShowDeliveryDateModal] = useState(false);
  const [sowChoice, setSowChoice] = useState(null);
  const [coverAsk, setCoverAsk] = useState(null);
  const sowFlags = useRef(null);
  const datePickerOpened = useRef(false);

  // Load slots for plant/subtype
  const loadSlots = useCallback(async (plantId, subtypeId) => {
    setSlotsLoading(true);
    try {
      const years = [new Date().getFullYear(), new Date().getFullYear() + 1];
      const responses = await Promise.all(
        years.map((year) =>
          NetworkManager(API.slots.GET_SIMPLE_SLOTS, false, { abortScope: `y${year}` }).request(
            {},
            { plantId, subtypeId, year }
          )
        )
      );

      // Combine slots from both years
      let allSlotsData = [];

      responses.forEach((response) => {
        const rawSlots =
          response?.data?.data?.slots ||
          response?.data?.slots ||
          response?.data?.data ||
          [];

        const slotsData = Array.isArray(rawSlots)
          ? rawSlots
          : Array.isArray(rawSlots?.slots)
          ? rawSlots.slots
          : [];

        allSlotsData = [...allSlotsData, ...slotsData];
      });

      if (allSlotsData.length > 0) {
        const processedSlots = allSlotsData
          .map((slot) => {
            const {
              startDay,
              endDay,
              month,
              totalBookedPlants,
              totalPlants,
              status,
              _id,
              availablePlants,
            } = slot || {};

            if (!startDay || !endDay) return null;

            // Validate date format
            const startDateValid = moment(startDay, "DD-MM-YYYY", true).isValid();
            const endDateValid = moment(endDay, "DD-MM-YYYY", true).isValid();

            if (!startDateValid || !endDateValid) return null;

            const start = moment(startDay, "DD-MM-YYYY").format("D");
            const end = moment(endDay, "DD-MM-YYYY").format("D");
            const monthYear = moment(startDay, "DD-MM-YYYY").format("MMMM, YYYY");

            // Calculate available plants
            const available =
              availablePlants !== undefined
                ? availablePlants
                : totalPlants - (totalBookedPlants || 0);

            return {
              label: `${start} - ${end} ${monthYear} (${available} available)`,
              value: _id,
              available: available,
              availableQuantity: available,
              totalPlants: totalPlants,
              totalBookedPlants: totalBookedPlants || 0,
              startDay: startDay,
              endDay: endDay,
            };
          })
          .filter((slot) => slot !== null && slot.available > 0);

        setSlots(processedSlots);
      } else {
        setSlots([]);
      }
    } catch (error) {
      console.error("Error loading slots:", error);
      Toast.error("Failed to load available slots");
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, []);

  // Load slots when order changes
  useEffect(() => {
    if (order && open) {
      const ids = plantIds(order);
      const plantId = ids.plantId;
      const subtypeId = ids.subtypeId;

      sowFlags.current = null;
      setSowChoice(null);
      setCoverAsk(null);
      if (plantId && subtypeId) {
        loadSlots(plantId, subtypeId);
      }

      // Keep the real status. Dispatch board must not force READY_FOR_DISPATCH here —
      // that transition needs dispatchDayKey (use Mark ready on the board instead).
      setFormData({
        rate: order.rate || "",
        quantity: String(orderEditQty(order) || ""),
        deliveryDate: (() => {
          const raw = order.deliveryDate || order.farmReadyDate;
          if (!raw) return null;
          const m = parseOrderDate(raw);
          return m?.isValid() ? m.toDate() : null;
        })(),
        bookingSlot: orderSlotId(order) || null,
        orderStatus: order.orderStatus || "",
        cavity: getCavityIdString(order.cavity),
      });
    }
  }, [order, open, loadSlots]);

  useEffect(() => {
    if (!open) {
      datePickerOpened.current = false;
      return;
    }
    if (!openDatePicker || datePickerOpened.current || slotsLoading || !slots.length) return;
    datePickerOpened.current = true;
    setShowDeliveryDateModal(true);
  }, [open, openDatePicker, slotsLoading, slots.length]);

  const bumpQuantity = (delta) => {
    setFormData((prev) => {
      const current = Number(prev.quantity) || 0;
      return { ...prev, quantity: String(Math.max(1, current + delta)) };
    });
  };

  // Handle delivery date selection from modal
  const handleDeliveryDateSelect = (date, slotId) => {
    setFormData({
      ...formData,
      deliveryDate: date,
      bookingSlot: slotId,
    });
  };

  const handleSave = async (extra) => {
    if (!order) return;

    if (!formData.rate || parseFloat(formData.rate) <= 0) {
      Toast.error("Please enter a valid rate");
      return;
    }

    if (!formData.quantity || parseInt(formData.quantity, 10) <= 0) {
      Toast.error("Please enter a valid quantity");
      return;
    }

    const flags = { ...(sowFlags.current || {}), ...(extra || {}) };
    sowFlags.current = flags;
    setLoading(true);
    try {
      const decided = await resolveSowingChange(order, formData, flags);
      if (decided.error) {
        Toast.error(decided.error);
        return;
      }
      if (decided.pause) {
        pauseForSowing(decided.pause);
        return;
      }
      sowFlags.current = decided.held;

      const apiFlags = { ...decided.held };
      delete apiFlags.dateChosen;
      delete apiFlags.qtyChosen;
      // Form quantity is booked + additional. Keep additionalPlants; only change booked.
      const nextTotal = parseInt(formData.quantity, 10);
      const extra = Math.max(0, Number(order.additionalPlants) || 0);
      const nextBooked = Math.max(1, nextTotal - extra);
      const updateData = {
        id: order._id || order.id,
        rate: parseFloat(formData.rate),
        numberOfPlants: nextBooked,
        ...apiFlags,
      };
      if (formData.deliveryDate) {
        const iso = toDeliveryDateISOString(formData.deliveryDate);
        if (iso) updateData.deliveryDate = iso;
      }
      if (formData.bookingSlot) updateData.bookingSlot = formData.bookingSlot;
      // Dispatch board edit must not change status (READY_FOR_DISPATCH needs dispatchDayKey).
      if (!dispatchManager && formData.orderStatus && formData.orderStatus !== order.orderStatus) {
        updateData.orderStatus = formData.orderStatus;
      }
      const nextCavity = String(formData.cavity || "");
      if (nextCavity !== getCavityIdString(order.cavity)) {
        updateData.cavity = nextCavity || null;
      }

      const response = await NetworkManager(API.ORDER.UPDATE_ORDER).request(updateData);
      if (response?.data?.status === "Success") {
        const cover = response?.data?.data?.excessCover;
        const mortCover = response?.data?.data?.mortalityCover;
        if (cover && cover.success === false) {
          Toast.error(cover.message || "Order saved, but the new sowing was not reduced");
        } else if (mortCover && mortCover.success === false) {
          Toast.error(mortCover.message || "Order saved, but mortality cover failed");
        } else if (apiFlags.excessCoverPicks && apiFlags.releaseOwnSowing) {
          Toast.success("Order updated. Old sowing restored, new sowing reduced.");
        } else if (apiFlags.excessCoverPicks) {
          Toast.success("Order updated. Plants taken from the selected sowing.");
        } else if (apiFlags.mortalityCoverPlants) {
          Toast.success("Order updated. Extra plants taken from sowing mortality.");
        } else if (apiFlags.releaseOwnSowing) {
          Toast.success("Order updated. Plants put back on the old sowing.");
        } else {
          Toast.success("Order updated successfully");
        }
        sowFlags.current = null;
        onSuccess?.();
        onClose();
      } else {
        Toast.error(response?.data?.message || "Failed to update order");
      }
    } catch (error) {
      console.error("Error updating order:", error);
      Toast.error(error?.response?.data?.message || "Failed to update order");
    } finally {
      setLoading(false);
    }
  };

  const pauseForSowing = (ask) => {
    if (ask.kind === "keep") setSowChoice({ offsetDays: ask.offsetDays || 0 });
    else setCoverAsk(ask);
  };

  return (
    <LocalizationProvider dateAdapter={AdapterMoment}>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="sm"
        fullWidth
        fullScreen={isMobile}
        PaperProps={{
          sx: {
            borderRadius: isMobile ? 0 : 2,
          },
        }}
      >
        <DialogTitle
          sx={{
            fontWeight: 600,
            fontSize: isMobile ? "1rem" : "1.125rem",
            pb: 1,
          }}
        >
          Edit Order #{order?.orderId || order?.orderNumber || "N/A"}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
            <TextField
              label="Rate (₹)"
              type="number"
              fullWidth
              value={formData.rate}
              onChange={(e) =>
                setFormData({ ...formData, rate: e.target.value })
              }
              size={isMobile ? "medium" : "small"}
              inputProps={{
                min: 0,
                step: 0.01,
              }}
              required
            />

            <TextField
              label="Quantity (Plants)"
              type="number"
              fullWidth
              value={formData.quantity}
              onChange={(e) =>
                setFormData({ ...formData, quantity: e.target.value })
              }
              size={isMobile ? "medium" : "small"}
              inputProps={{
                min: 1,
                step: 1,
              }}
              required
            />
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: -1 }}>
              {[
                { delta: -500, color: "error" },
                { delta: -100, color: "error" },
                { delta: -1, color: "error" },
                { delta: 1, color: "success" },
                { delta: 100, color: "success" },
                { delta: 500, color: "success" },
                { delta: 1000, color: "success" },
              ].map(({ delta, color }) => (
                <Button
                  key={delta}
                  size="small"
                  variant="outlined"
                  color={color}
                  onClick={() => bumpQuantity(delta)}
                  sx={{ minWidth: 44, fontSize: "0.7rem", py: 0.2, px: 0.6, textTransform: "none", fontWeight: 800 }}
                >
                  {delta > 0 ? `+${delta}` : delta}
                </Button>
              ))}
            </Box>

            <Box>
              <Typography
                variant="body2"
                sx={{
                  mb: 1,
                  fontWeight: 600,
                  color: "#666",
                  fontSize: isMobile ? "0.8rem" : "0.875rem",
                }}
              >
                Delivery Date *
              </Typography>
              {slotsLoading ? (
                <Box
                  sx={{
                    p: 2,
                    border: "1px solid #e0e0e0",
                    borderRadius: 1,
                    bgcolor: "#f5f5f5",
                    textAlign: "center",
                  }}
                >
                  <Typography variant="body2" color="textSecondary">
                    Loading available slots...
                  </Typography>
                </Box>
              ) : (
                <Button
                  fullWidth
                  variant="outlined"
                  onClick={() => {
                    if (slots.length > 0) {
                      setShowDeliveryDateModal(true);
                    } else {
                      Toast.info(
                        "No available slots found. Please select a different plant/subtype."
                      );
                    }
                  }}
                  disabled={slots.length === 0}
                  sx={{
                    py: isMobile ? 1.5 : 1.25,
                    borderColor: formData.deliveryDate ? "#1976d2" : "#e0e0e0",
                    color: formData.deliveryDate ? "#1976d2" : "#999",
                    textTransform: "none",
                    justifyContent: "flex-start",
                    "&:hover": {
                      borderColor: "#1976d2",
                      bgcolor: "#e3f2fd",
                    },
                  }}
                >
                  {formData.deliveryDate
                    ? formatDateForDisplay(formData.deliveryDate)
                    : "Click to select delivery date"}
                </Button>
              )}
              {slots.length === 0 && !slotsLoading && (
                <Typography
                  variant="caption"
                  sx={{ color: "#f44336", mt: 0.5, display: "block" }}
                >
                  No available slots found for this plant/subtype combination
                </Typography>
              )}
              {!slotsLoading && slots.length > 0 && (
                <Typography
                  variant="caption"
                  sx={{ color: "#666", mt: 0.5, display: "block" }}
                >
                  Click to select a delivery date from available slots
                </Typography>
              )}
            </Box>

            <EditOrderCavityField
              value={formData.cavity}
              current={order?.cavity}
              size={isMobile ? "medium" : "small"}
              onChange={(cavity) => setFormData({ ...formData, cavity })}
            />

            {dispatchManager ? (
              <TextField
                label="Order Status"
                fullWidth
                value={String(order?.orderStatus || formData.orderStatus || "—").replace(/_/g, " ")}
                helperText="Use Mark ready on the board to move to Ready for dispatch"
                InputProps={{ readOnly: true }}
                size={isMobile ? "medium" : "small"}
              />
            ) : (
              <TextField
                label="Order Status"
                select
                fullWidth
                value={formData.orderStatus}
                onChange={(e) =>
                  setFormData({ ...formData, orderStatus: e.target.value })
                }
                size={isMobile ? "medium" : "small"}
              >
                <MenuItem value="ACCEPTED">ACCEPTED</MenuItem>
                {canSelectFarmReadyStatus(user) ? (
                  <MenuItem value="FARM_READY">FARM_READY</MenuItem>
                ) : null}
                {isDispatchManagerUser(user) ? (
                  <MenuItem value="READY_FOR_DISPATCH">READY_FOR_DISPATCH</MenuItem>
                ) : null}
                {isDispatchManagerUser(user) ? (
                  <MenuItem value="DISPATCH_PROCESS">DISPATCH_PROCESS</MenuItem>
                ) : null}
                <MenuItem value="DISPATCHED">DISPATCHED</MenuItem>
                <MenuItem value="DELIVERED">DELIVERED</MenuItem>
                <MenuItem value="CANCELLED">CANCELLED</MenuItem>
              </TextField>
            )}

            {/* Display current order info */}
            <Box
              sx={{
                p: 1.5,
                bgcolor: "#f5f5f5",
                borderRadius: 1,
                mt: 1,
              }}
            >
              <Typography
                variant="caption"
                sx={{ color: "#666", fontSize: isMobile ? "0.75rem" : "0.8rem", display: "block", mb: 0.5 }}
              >
                Customer: {order?.farmer?.name || "N/A"}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: "#666", fontSize: isMobile ? "0.75rem" : "0.8rem", display: "block", mb: 0.5 }}
              >
                Plant: {order?.plantType?.name || order?.plantName?.name || "N/A"} -{" "}
                {order?.plantSubtype?.name || "N/A"}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: "#666", fontSize: isMobile ? "0.75rem" : "0.8rem", display: "block" }}
              >
                Current Delivery Date:{" "}
                {order?.deliveryDate || order?.farmReadyDate
                  ? formatDateForDisplay(order.deliveryDate || order.farmReadyDate)
                  : "N/A"}
              </Typography>
            </Box>
          </Box>
        </DialogContent>
        <DialogActions
          sx={{
            px: isMobile ? 2 : 3,
            pb: isMobile ? 2 : 2,
            gap: 1,
          }}
        >
          <Button
            onClick={onClose}
            disabled={loading}
            size={isMobile ? "medium" : "medium"}
            sx={{
              fontSize: isMobile ? "0.95rem" : "0.95rem",
              minHeight: 44,
              px: 2,
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            variant="contained"
            disabled={loading}
            startIcon={loading ? <CircularProgress size={16} /> : null}
            sx={{
              bgcolor: "#2e7d32",
              "&:hover": { bgcolor: "#1b5e20" },
              fontSize: isMobile ? "0.875rem" : "0.9rem",
            }}
          >
            {loading ? "Saving..." : "Save Changes"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delivery Date Selection Modal */}
      <DeliveryDateModal
        open={showDeliveryDateModal}
        onClose={() => setShowDeliveryDateModal(false)}
        slots={slots}
        selectedDate={formData.deliveryDate}
        onDateSelect={handleDeliveryDateSelect}
        loading={slotsLoading}
      />
      <OwnSowingDateChoice
        open={Boolean(sowChoice)}
        offsetDays={sowChoice?.offsetDays || 0}
        onClose={() => {
          setSowChoice(null);
          sowFlags.current = null;
        }}
        onKeep={() => {
          setSowChoice(null);
          handleSave({ keepOwnSowing: true, dateChosen: true });
        }}
        onRelease={() => {
          setSowChoice(null);
          handleSave({ releaseOwnSowing: true, dateChosen: true, qtyChosen: true });
        }}
      />
      <CollectionExcessPopup
        open={Boolean(coverAsk)}
        onClose={() => {
          if (loading) return;
          setCoverAsk(null);
          sowFlags.current = null;
        }}
        saving={loading}
        need={coverAsk?.need || 0}
        excludeEntryIds={coverAsk?.excludeEntryIds || []}
        requireFullCover={
          coverAsk?.mode === "date" && Boolean(coverAsk?.result?.preview?.ownSow?.sowed)
        }
        blockWhenNoSowing={coverAsk?.mode === "date"}
        title={
          coverAsk?.mode === "qty"
            ? `Quantity increase +${Number(coverAsk?.need || 0).toLocaleString("en-IN")} — pick sowing`
            : undefined
        }
        titleMr={
          coverAsk?.mode === "qty"
            ? `प्रमाण वाढ +${Number(coverAsk?.need || 0).toLocaleString("en-IN")} — पेरणी निवडा`
            : undefined
        }
        coverLabel={coverAsk?.mode === "qty" ? "Cover increase from excess" : "Cover and change date"}
        sowLabel={coverAsk?.mode === "qty" ? "Save increase" : undefined}
        query={{
          plantId: plantIds(order || {}).plantId,
          subtypeId: plantIds(order || {}).subtypeId,
          deliveryDate: toDeliveryDateISOString(formData.deliveryDate) || "",
          releaseOrderId: coverAsk?.mode === "date" ? order?._id || order?.id || "" : "",
          plantName: plantIds(order || {}).plantName,
        }}
        onCover={(picks, _picksMap, windowDays, pastDays) => {
          const mode = coverAsk?.mode;
          const need = coverAsk?.need || 0;
          const mortEntry = coverAsk?.mortalityCoverEntryId;
          const mortPlants = coverAsk?.mortalityCoverPlants || 0;
          setCoverAsk(null);
          handleSave({
            excessCoverPicks: (picks || []).map((p) => ({
              entryId: p.entryId,
              plants: p.plants,
            })),
            excessCoverWindowDays: windowDays || coverAsk?.result?.windowDays || 3,
            excessCoverPastWindowDays: pastDays || coverAsk?.result?.pastWindowDays || 12,
            dateChosen: true,
            qtyChosen: true,
            ...(mode === "qty" ? { excessCoverNeed: need } : {}),
            ...(mode === "qty" && mortPlants > 0 && mortEntry
              ? { mortalityCoverEntryId: mortEntry, mortalityCoverPlants: mortPlants }
              : {}),
            ...(mode === "date" && coverAsk?.result?.preview?.ownSow?.sowed
              ? { releaseOwnSowing: true }
              : {}),
          });
        }}
        onSow={() => {
          const mode = coverAsk?.mode;
          const mortEntry = coverAsk?.mortalityCoverEntryId;
          const mortPlants = coverAsk?.mortalityCoverPlants || 0;
          setCoverAsk(null);
          handleSave(
            mode === "qty"
              ? {
                  dateChosen: true,
                  qtyChosen: true,
                  ...(mortPlants > 0 && mortEntry
                    ? { mortalityCoverEntryId: mortEntry, mortalityCoverPlants: mortPlants }
                    : {}),
                }
              : { releaseOwnSowing: true, dateChosen: true, qtyChosen: true }
          );
        }}
      />
    </LocalizationProvider>
  );
};

export default EditOrderModal;






