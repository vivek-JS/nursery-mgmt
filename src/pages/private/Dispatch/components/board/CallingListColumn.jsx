import React, { useMemo, useState } from "react";
import { Box, Button, CircularProgress, IconButton, Typography } from "@mui/material";
import { Edit } from "@mui/icons-material";
import CallingListFilters from "./CallingListFilters";
import { DayChip, OrderMeta, PlaceVarietySummary, orderRowSx } from "./boardOrderBits";
import { boardRem, useBoardUi } from "./BoardUiContext";
import {
  orderDeliveryDayLabel,
  orderFarmerName,
  orderMongoId,
  orderPhone,
  orderPlantCount,
  orderPublicId,
  orderTaluka,
  orderVariety,
  orderVillage,
  orderPaymentSummary,
  canSplitBoardOrder,
  placeVarietyTotals,
} from "./orderBoardUtils";

const columnShell = {
  bgcolor: "#fff",
  borderRadius: 3,
  height: "100%",
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  boxShadow: "0 10px 28px rgba(15, 23, 42, 0.06)",
};

export default function CallingListColumn({
  orders,
  loading,
  filters,
  onFiltersChange,
  dayKey,
  onDayKey,
  onReady,
  onReadyAll,
  markingIds,
  onEdit,
  onSplit,
  hasMore,
  loadingMore,
  onLoadMore,
}) {
  const { fontScale } = useBoardUi();
  const [talukaFilter, setTalukaFilter] = useState("");
  const busyAll = orders.some((order) => markingIds.has(orderMongoId(order)));
  const talukaSummary = useMemo(() => placeVarietyTotals(orders, orderTaluka), [orders]);
  const visibleOrders = useMemo(() => {
    if (!talukaFilter) return orders;
    return orders.filter((order) => orderTaluka(order) === talukaFilter);
  }, [orders, talukaFilter]);

  return (
    <Box sx={{ ...columnShell, borderTop: "4px solid #f97316" }}>
      <Box
        sx={{
          flex: "0 0 auto",
          maxHeight: "42%",
          minHeight: 0,
          overflowY: "auto",
          px: 1.15,
          pt: 1,
          pb: 0.75,
          borderBottom: "1px solid #e2e8f0",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.7 }}>
          <Typography sx={{ fontWeight: 800, fontSize: "0.92rem", color: "#0f172a" }}>1. Calling list</Typography>
          <CountBadge value={orders.length} />
        </Box>
        <PlaceVarietySummary
          rows={talukaSummary}
          activePlace={talukaFilter}
          allCount={orders.length}
          onPlaceClick={(place) => setTalukaFilter(place || "")}
        />
        <CallingListFilters
          filters={filters}
          onFiltersChange={onFiltersChange}
          dayKey={dayKey}
          onDayKey={onDayKey}
          onReadyAll={onReadyAll}
          busyAll={busyAll}
          canMarkAll={orders.length > 0}
        />
      </Box>
      <Box
        onScroll={(event) => {
          if (!hasMore || loadingMore) return;
          const el = event.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 96) onLoadMore?.();
        }}
        sx={{
          flex: "1 1 0",
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
          WebkitOverflowScrolling: "touch",
          px: 1,
          pb: 1,
        }}
      >
        {loading && !orders.length ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress size={22} />
          </Box>
        ) : visibleOrders.length === 0 ? (
          <Typography sx={{ color: "#64748b", fontSize: "0.8rem", px: 0.5, py: 2 }}>
            No orders match these filters.
          </Typography>
        ) : (
          visibleOrders.map((order) => {
            const id = orderMongoId(order);
            const phone = orderPhone(order);
            const marking = markingIds.has(id);
            return (
              <Box key={id || orderPublicId(order)} sx={orderRowSx}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    sx={{
                      fontWeight: 900,
                      fontSize: boardRem("1.05rem", fontScale),
                      color: "#0f172a",
                      lineHeight: 1.25,
                    }}
                    noWrap
                  >
                    {orderFarmerName(order)}
                    <Box
                      component="span"
                      sx={{
                        ml: 0.6,
                        fontWeight: 700,
                        color: "#94a3b8",
                        fontSize: boardRem("0.74rem", fontScale),
                      }}
                    >
                      {orderPublicId(order)}
                    </Box>
                  </Typography>
                  <OrderMeta
                    variety={orderVariety(order)}
                    count={orderPlantCount(order)}
                    taluka={orderTaluka(order)}
                    village={orderVillage(order)}
                    phone={phone}
                    showMissingPhone
                    emphasize
                    payment={orderPaymentSummary(order)}
                  />
                </Box>
                <DayChip
                  label={orderDeliveryDayLabel(order)}
                  title="Change delivery date"
                  onClick={() => onEdit?.(order, true)}
                />
                <IconButton
                  size="small"
                  title="Edit quantity and delivery date"
                  onClick={() => onEdit?.(order, false)}
                  sx={{ p: 0.35 }}
                >
                  <Edit sx={{ fontSize: 14, color: "#64748b" }} />
                </IconButton>
                {canSplitBoardOrder(order) ? (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => onSplit?.(order)}
                    sx={{ textTransform: "none", fontWeight: 800, fontSize: "0.68rem", minWidth: 44, px: 0.7, py: 0.2 }}
                  >
                    Split
                  </Button>
                ) : null}
                <Button
                  size="small"
                  variant="contained"
                  disabled={marking}
                  onClick={() => onReady(order)}
                  sx={{
                    textTransform: "none",
                    fontWeight: 800,
                    fontSize: "0.7rem",
                    borderRadius: 1.5,
                    minWidth: 52,
                    px: 0.8,
                    py: 0.25,
                    bgcolor: "#2563eb",
                    boxShadow: "none",
                    "&:hover": { bgcolor: "#1d4ed8", boxShadow: "none" },
                  }}
                >
                  {marking ? "…" : "Ready"}
                </Button>
              </Box>
            );
          })
        )}
        {loadingMore ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 1 }}>
            <CircularProgress size={16} />
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}

function CountBadge({ value }) {
  return (
    <Box
      sx={{
        minWidth: 20,
        height: 20,
        px: 0.65,
        borderRadius: 99,
        bgcolor: "#e2e8f0",
        color: "#334155",
        fontSize: "0.7rem",
        fontWeight: 800,
        display: "grid",
        placeItems: "center",
      }}
    >
      {value}
    </Box>
  );
}
