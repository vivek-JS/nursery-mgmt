import React, { useEffect, useMemo, useState } from "react";
import { Box, Button, Checkbox, CircularProgress, IconButton, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from "@mui/material";
import { Edit, Search } from "@mui/icons-material";
import { DayChip, OrderMeta, PlaceVarietySummary, orderRowSx } from "./boardOrderBits";
import {
  DISPATCH_DAY_OPTIONS,
  dispatchDayTitle,
  orderDayBucket,
  orderDayLabel,
  orderFarmerName,
  orderMongoId,
  orderPhone,
  orderPlantCount,
  orderPublicId,
  orderTaluka,
  orderVariety,
  orderVillage,
  orderPaymentSummary,
  varietyTotals,
  canSplitBoardOrder,
  placeVarietyTotals,
} from "./orderBoardUtils";

const DOTS = ["#ef4444", "#22c55e", "#8b5cf6", "#f59e0b", "#0ea5e9", "#ec4899"];
const NAMED_DAYS = new Set(["TODAY", "TOMORROW", "DAY_AFTER"]);

function pickCalendarDay(ymd) {
  if (!ymd) return "";
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [year, month, date] = ymd.split("-").map(Number);
  const picked = new Date(year, month - 1, date);
  const diff = Math.round((picked.getTime() - start.getTime()) / 86400000);
  if (diff === 0) return "TODAY";
  if (diff === 1) return "TOMORROW";
  if (diff === 2) return "DAY_AFTER";
  return ymd;
}

export default function ReadyColumn({ orders, loading, stagedIds, selectedIds, onToggle, onToggleGroup, onEdit, onSplit, hasMore, loadingMore, onLoadMore }) {
  const [query, setQuery] = useState("");
  const [dayPick, setDayPick] = useState("");
  const [sortDir, setSortDir] = useState("asc");
  const [village, setVillage] = useState("all");
  const [talukaFilter, setTalukaFilter] = useState("");

  const available = useMemo(
    () => orders.filter((order) => !stagedIds.has(orderMongoId(order))),
    [orders, stagedIds]
  );

  const talukaSummary = useMemo(() => placeVarietyTotals(available, orderTaluka), [available]);

  const villageCounts = useMemo(() => {
    const counts = new Map();
    available.forEach((order) => {
      const name = orderVillage(order);
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [available]);

  const varietiesByVillage = useMemo(() => {
    const grouped = new Map();
    available.forEach((order) => {
      const name = orderVillage(order);
      if (!grouped.has(name)) grouped.set(name, []);
      grouped.get(name).push(order);
    });
    const totals = new Map();
    grouped.forEach((list, name) => totals.set(name, varietyTotals(list)));
    return totals;
  }, [available]);

  const allVarieties = useMemo(() => varietyTotals(available), [available]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return available.filter((order) => {
      if (talukaFilter && orderTaluka(order) !== talukaFilter) return false;
      if (village !== "all" && orderVillage(order) !== village) return false;
      if (dayPick && orderDayBucket(order) !== dayPick) return false;
      if (!q) return true;
      const hay = `${orderFarmerName(order)} ${orderPublicId(order)} ${orderVariety(order)} ${orderTaluka(order)} ${orderVillage(order)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [available, query, village, dayPick, talukaFilter]);

  const groups = useMemo(() => {
    const rank = { TODAY: 0, TOMORROW: 1, DAY_AFTER: 2 };
    const map = new Map();
    filtered.forEach((order) => {
      const bucket = orderDayBucket(order) || "other";
      const label = orderDayLabel(order) || "Date";
      if (!map.has(bucket)) map.set(bucket, { key: bucket, name: label, orders: [] });
      map.get(bucket).orders.push(order);
    });
    const dir = sortDir === "asc" ? 1 : -1;
    return [...map.values()]
      .sort((a, b) => {
        const ar = rank[a.key] ?? 10;
        const br = rank[b.key] ?? 10;
        if (ar !== br) return ar - br;
        return a.key.localeCompare(b.key);
      })
      .map((group) => ({
        ...group,
        orders: [...group.orders].sort(
          (a, b) =>
            orderVillage(a).localeCompare(orderVillage(b)) * dir ||
            orderFarmerName(a).localeCompare(orderFarmerName(b)) * dir
        ),
      }));
  }, [filtered, sortDir]);

  useEffect(() => {
    if (village !== "all" && !villageCounts.some(([name]) => name === village)) setVillage("all");
  }, [village, villageCounts]);

  const namedDay = NAMED_DAYS.has(dayPick);
  const customDate = dayPick && !namedDay ? dayPick : "";

  return (
    <Box
      sx={{
        bgcolor: "#fff",
        borderRadius: 3,
        height: "100%",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        boxShadow: "0 10px 28px rgba(15, 23, 42, 0.06)",
        borderTop: "4px solid #2563eb",
      }}
    >
      <Box sx={{ px: 1.15, pt: 1, pb: 0.75, flexShrink: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.7 }}>
          <Typography sx={{ fontWeight: 800, fontSize: "0.92rem", color: "#0f172a" }}>2. Ready for dispatch</Typography>
          <Box
            sx={{
              minWidth: 20,
              height: 20,
              px: 0.65,
              borderRadius: 99,
              bgcolor: "#dbeafe",
              color: "#1d4ed8",
              fontSize: "0.7rem",
              fontWeight: 800,
              display: "grid",
              placeItems: "center",
            }}
          >
            {available.length}
          </Box>
        </Box>
        <PlaceVarietySummary
          rows={talukaSummary}
          activePlace={talukaFilter}
          allCount={available.length}
          onPlaceClick={(place) => setTalukaFilter(place || "")}
        />
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignContent: "flex-start",
            gap: 0.6,
            maxHeight: 132,
            overflowY: "auto",
            overflowX: "hidden",
            mb: 0.75,
            pr: 0.25,
            "&::-webkit-scrollbar": { width: 6 },
            "&::-webkit-scrollbar-thumb": { bgcolor: "#94a3b8", borderRadius: 99 },
          }}
        >
          <VillageChip
            name="All"
            count={available.length}
            active={village === "all"}
            varieties={allVarieties}
            onClick={() => setVillage("all")}
          />
          {villageCounts.map(([name, count]) => (
            <VillageChip
              key={name}
              name={name}
              count={count}
              active={village === name}
              varieties={varietiesByVillage.get(name) || []}
              onClick={() => setVillage(name)}
            />
          ))}
        </Box>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 0.55,
            flexWrap: "nowrap",
            minWidth: 0,
            overflowX: "auto",
            pb: 0.15,
            "&::-webkit-scrollbar": { height: 5 },
            "&::-webkit-scrollbar-thumb": { bgcolor: "#94a3b8", borderRadius: 99 },
          }}
        >
          <ToggleButtonGroup
            exclusive
            size="small"
            value={dayPick ? (namedDay ? dayPick : "CUSTOM") : "ALL"}
            onChange={(_, value) => {
              if (!value || value === "ALL") setDayPick("");
              else if (value !== "CUSTOM") setDayPick(value);
            }}
            sx={{
              flexShrink: 0,
              "& .MuiToggleButton-root": {
                textTransform: "none",
                fontWeight: 900,
                fontSize: "0.88rem",
                px: 1.05,
                py: 0.45,
                lineHeight: 1.2,
                color: "#334155",
                "&.Mui-selected": { color: "#0f172a", bgcolor: "#e2e8f0" },
              },
            }}
          >
            <ToggleButton value="ALL" title="All days">
              All
            </ToggleButton>
            {DISPATCH_DAY_OPTIONS.map((option) => (
              <ToggleButton key={option.value} value={option.value} title={dispatchDayTitle(option.value)}>
                {option.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <TextField
            size="small"
            type="date"
            value={customDate}
            title="Other date"
            onChange={(event) => setDayPick(pickCalendarDay(event.target.value))}
            sx={{
              width: 128,
              flexShrink: 0,
              "& .MuiOutlinedInput-root": { borderRadius: 2, fontSize: "0.78rem" },
              "& .MuiOutlinedInput-input": { py: 0.55 },
            }}
          />
          <TextField
            size="small"
            placeholder="Search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            InputProps={{ startAdornment: <Search sx={{ fontSize: 15, color: "#94a3b8", mr: 0.35 }} /> }}
            sx={{
              flex: "1 1 120px",
              minWidth: 100,
              "& .MuiOutlinedInput-root": { borderRadius: 2, fontSize: "0.8rem" },
              "& .MuiOutlinedInput-input": { py: 0.55 },
            }}
          />
          <Button
            size="small"
            variant="outlined"
            onClick={() => setSortDir((dir) => (dir === "asc" ? "desc" : "asc"))}
            sx={{
              textTransform: "none",
              fontWeight: 800,
              borderRadius: 2,
              minWidth: 48,
              px: 0.8,
              flexShrink: 0,
              color: "#334155",
            }}
          >
            {sortDir === "asc" ? "A–Z" : "Z–A"}
          </Button>
        </Box>
      </Box>
      <Box
        onScroll={(event) => {
          if (!hasMore || loadingMore) return;
          const el = event.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 96) onLoadMore?.();
        }}
        sx={{ flex: { xs: "1 1 auto", lg: "1 1 0" }, minHeight: { xs: 220, lg: 0 }, overflowY: "auto", px: 1, pb: 1 }}
      >
        {loading && !orders.length ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress size={22} />
          </Box>
        ) : groups.length === 0 ? (
          <Typography sx={{ color: "#64748b", fontSize: "0.8rem", px: 0.5, py: 2 }}>
            {orders.length > 0 && available.length === 0
              ? "Every ready order is on a vehicle."
              : available.length > 0
                ? "No orders match these filters."
                : "No orders are ready for dispatch."}
          </Typography>
        ) : (
          groups.map((group, index) => {
            const ids = group.orders.map(orderMongoId).filter(Boolean);
            const allSelected = ids.length > 0 && ids.every((id) => selectedIds.has(id));
            const plants = group.orders.reduce((sum, order) => sum + orderPlantCount(order), 0);
            return (
              <Box key={group.key} sx={{ mb: 0.9 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.6, mb: 0.25, px: 0.15 }}>
                  <Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: DOTS[index % DOTS.length], flexShrink: 0 }} />
                  <Typography sx={{ fontWeight: 800, fontSize: "0.78rem", color: "#0f172a", flex: 1 }} noWrap>
                    {group.name}
                  </Typography>
                  <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 700, whiteSpace: "nowrap" }}>
                    {group.orders.length} · {plants.toLocaleString()}
                  </Typography>
                  <Button
                    size="small"
                    disabled={!ids.length}
                    onClick={() => onToggleGroup(ids, !allSelected)}
                    sx={{ textTransform: "none", fontWeight: 800, fontSize: "0.7rem", minWidth: 0, py: 0.1, color: "#2563eb" }}
                  >
                    {allSelected ? "Clear" : "Select all"}
                  </Button>
                </Box>
                {group.orders.map((order) => {
                  const id = orderMongoId(order);
                  return (
                    <Box
                      key={id}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", id);
                        event.dataTransfer.effectAllowed = "move";
                      }}
                      sx={{ ...orderRowSx, cursor: "grab", bgcolor: selectedIds.has(id) ? "#eff6ff" : "#fff" }}
                    >
                      <Checkbox
                        size="small"
                        checked={selectedIds.has(id)}
                        title="Select order"
                        onMouseDown={(event) => event.stopPropagation()}
                        onChange={() => onToggle(id)}
                        sx={{ p: 0.3 }}
                      />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 800, fontSize: "0.78rem", lineHeight: 1.25 }} noWrap>
                          {orderFarmerName(order)}
                          <Box component="span" sx={{ ml: 0.55, fontWeight: 600, color: "#94a3b8", fontSize: "0.66rem" }}>
                            {orderPublicId(order)}
                          </Box>
                        </Typography>
                        <OrderMeta
                          variety={orderVariety(order)}
                          count={orderPlantCount(order)}
                          taluka={orderTaluka(order)}
                          village={orderVillage(order)}
                          phone={orderPhone(order)}
                          payment={orderPaymentSummary(order)}
                        />
                      </Box>
                      <DayChip
                        label={orderDayLabel(order)}
                        title="Change delivery date"
                        onClick={(event) => {
                          event.stopPropagation();
                          onEdit(order, true);
                        }}
                      />
                      <IconButton
                        size="small"
                        title="Edit quantity and delivery date"
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          onEdit(order, false);
                        }}
                        sx={{ p: 0.35 }}
                      >
                        <Edit sx={{ fontSize: 14, color: "#64748b" }} />
                      </IconButton>
                      {canSplitBoardOrder(order) ? (
                        <Button
                          size="small"
                          variant="outlined"
                          onMouseDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            onSplit?.(order);
                          }}
                          sx={{ textTransform: "none", fontWeight: 800, fontSize: "0.68rem", minWidth: 44, px: 0.7, py: 0.15 }}
                        >
                          Split
                        </Button>
                      ) : null}
                    </Box>
                  );
                })}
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

function VillageChip({ name, count, active, varieties, onClick }) {
  const chip = (
    <Button
      size="small"
      onClick={onClick}
      sx={{
        flex: "0 0 auto",
        textTransform: "none",
        fontWeight: 700,
        fontSize: "0.72rem",
        lineHeight: 1.2,
        borderRadius: 99,
        whiteSpace: "nowrap",
        minWidth: "auto",
        px: 1,
        py: 0.35,
        gap: 0.55,
        color: active ? "#1d4ed8" : "#334155",
        bgcolor: active ? "#dbeafe" : "#fff",
        border: "1px solid",
        borderColor: active ? "#93c5fd" : "#e2e8f0",
        "&:hover": { bgcolor: active ? "#dbeafe" : "#f8fafc", borderColor: "#93c5fd" },
      }}
    >
      {name}
      <Box
        component="span"
        sx={{
          minWidth: 18,
          height: 18,
          px: 0.45,
          borderRadius: 99,
          bgcolor: active ? "#2563eb" : "#f1f5f9",
          color: active ? "#fff" : "#475569",
          fontSize: "0.62rem",
          fontWeight: 800,
          display: "inline-grid",
          placeItems: "center",
        }}
      >
        {count}
      </Box>
    </Button>
  );
  if (!varieties?.length) return chip;
  return (
    <Tooltip
      placement="bottom-start"
      enterDelay={0}
      enterNextDelay={0}
      TransitionProps={{ timeout: 0 }}
      componentsProps={{
        tooltip: {
          sx: {
            bgcolor: "#0f172a",
            maxWidth: 280,
            px: 1.1,
            py: 0.9,
          },
        },
      }}
      title={<VarietyHover name={name} varieties={varieties} />}
    >
      {chip}
    </Tooltip>
  );
}

function VarietyHover({ name, varieties }) {
  const plants = varieties.reduce((sum, row) => sum + row.plants, 0);
  const orders = varieties.reduce((sum, row) => sum + row.orders, 0);
  return (
    <Box>
      <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color: "#e2e8f0", mb: 0.45 }}>{name}</Typography>
      {varieties.map((row) => (
        <Box key={row.name} sx={{ display: "flex", alignItems: "baseline", gap: 1, py: 0.15 }}>
          <Typography sx={{ flex: 1, fontSize: "0.72rem", fontWeight: 700, color: "#fff" }} noWrap>
            {row.name}
          </Typography>
          <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color: "#a5b4fc", whiteSpace: "nowrap" }}>
            {row.plants.toLocaleString()}
          </Typography>
          <Typography sx={{ fontSize: "0.64rem", fontWeight: 700, color: "#94a3b8", whiteSpace: "nowrap" }}>
            {row.orders} {row.orders === 1 ? "order" : "orders"}
          </Typography>
        </Box>
      ))}
      <Typography sx={{ mt: 0.45, pt: 0.4, borderTop: "1px solid #334155", fontSize: "0.66rem", fontWeight: 800, color: "#cbd5e1" }}>
        {plants.toLocaleString()} plants · {orders} {orders === 1 ? "order" : "orders"}
      </Typography>
    </Box>
  );
}
