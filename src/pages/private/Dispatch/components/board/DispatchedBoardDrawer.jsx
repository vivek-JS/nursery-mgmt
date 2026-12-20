import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Button, CircularProgress, Drawer, IconButton, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { Close, FlashOn, Search } from "@mui/icons-material";
import { API, NetworkManager } from "network/core";
import DispatchForm from "../../../dashboard/DispatchedForm";
import DispatchPlantAdjustDialog from "./DispatchPlantAdjustDialog";
import { useDispatchVehicleDialogs } from "../../../DispatchedVehicles/useDispatchVehicleDialogs";
import {
  LOAD_STATE_LABEL,
  dispatchPageContinuesSameDay,
  keepDispatchesCreatedOn,
  matchesLoadFilter,
  resolveDatePresetRange,
  summarizeDispatchRow,
  toYmd,
} from "../../../DispatchedVehicles/dispatchVehiclesUtils";
import { extractList } from "./orderBoardUtils";

const PAGE_SIZE = 40;

const PILL_TOGGLE_SX = {
  "& .MuiToggleButtonGroup-grouped": { borderRadius: "8px !important", mx: 0.15, border: "1px solid #e2e8f0 !important" },
  "& .MuiToggleButton-root": {
    textTransform: "none",
    fontWeight: 800,
    fontSize: "0.72rem",
    px: 1.05,
    py: 0.2,
    color: "#475569",
    lineHeight: 1.4,
    "&.Mui-selected": {
      bgcolor: "#4f46e5",
      color: "#fff",
      borderColor: "#4f46e5 !important",
      "&:hover": { bgcolor: "#4338ca" },
    },
  },
};

function vehicleHeading(label) {
  const parts = String(label || "")
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean);
  const unique = [];
  const seen = new Set();
  parts.forEach((part) => {
    const key = part.replace(/\s+/g, "").toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    unique.push(part);
  });
  return unique.join(" · ") || "Vehicle";
}

function orderCountLabel(count) {
  const n = Number(count) || 0;
  return `${n} ${n === 1 ? "order" : "orders"}`;
}

function ymdForPreset(preset) {
  return resolveDatePresetRange(preset).startDate;
}

function presetForYmd(ymd) {
  if (ymd === ymdForPreset("today")) return "today";
  if (ymd === ymdForPreset("yesterday")) return "yesterday";
  return "custom";
}

async function fetchDispatchPage(page, ymd, search) {
  const query = { paged: "1", page, limit: PAGE_SIZE, ledger: "new" };
  const term = String(search || "").trim();
  if (term) query.search = term;
  if (ymd) {
    query.startDate = ymd;
    query.endDate = ymd;
  }
  const instance = NetworkManager(API.DISPATCHED.GET_TRAYS);
  const response = await instance.request({}, query);
  const rows = extractList(response);
  const pages = Number(response?.data?.pagination?.pages);
  const apiMore = Number.isFinite(pages) && pages > 0 ? page < pages : rows.length === PAGE_SIZE;
  return {
    rows: keepDispatchesCreatedOn(rows, ymd),
    more: dispatchPageContinuesSameDay(rows, ymd, apiMore),
  };
}

export default function DispatchedBoardDrawer({ open, onClose, embedded = false, onQuickOrder = null }) {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [dayYmd, setDayYmd] = useState(() => toYmd(new Date()));
  const [loadTab, setLoadTab] = useState("ALL");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const loadGen = useRef(0);
  const dayPreset = presetForYmd(dayYmd);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    const seq = loadGen.current + 1;
    loadGen.current = seq;
    setLoading(true);
    try {
      const first = await fetchDispatchPage(1, dayYmd, debouncedSearch);
      if (loadGen.current !== seq) return;
      setRows(first.rows);
      setPage(1);
      setHasMore(first.more);
    } finally {
      if (loadGen.current === seq) setLoading(false);
    }
  }, [dayYmd, debouncedSearch]);

  const dialogs = useDispatchVehicleDialogs({ onRefresh: load });
  const [plantDispatch, setPlantDispatch] = useState(null);

  useEffect(() => {
    if (!open) return;
    load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return undefined;
    const onDispatchChanged = () => load();
    window.addEventListener("dispatchCreated", onDispatchChanged);
    return () => window.removeEventListener("dispatchCreated", onDispatchChanged);
  }, [open, load]);

  const loadMore = async () => {
    if (!hasMore || loadingMore) return;
    const seq = loadGen.current;
    const ymd = dayYmd;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const batch = await fetchDispatchPage(next, ymd, debouncedSearch);
      if (loadGen.current !== seq) return;
      setRows((prev) => [...prev, ...batch.rows]);
      setPage(next);
      setHasMore(batch.more);
    } finally {
      if (loadGen.current === seq) setLoadingMore(false);
    }
  };

  const summarized = useMemo(
    () => rows.map((dispatch) => ({ dispatch, row: summarizeDispatchRow(dispatch) })),
    [rows]
  );
  const loadedCount = summarized.filter(({ row }) => row.loadState === "loaded").length;
  const visible = summarized.filter(({ row }) => matchesLoadFilter(row.loadState, loadTab));

  const filters = (
    <Box sx={{ px: embedded ? 1.1 : 1.5, pt: 0.75, pb: 0.35, flexShrink: 0, display: "flex", flexDirection: "column", gap: 0.6 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={dayPreset === "custom" ? null : dayPreset}
          onChange={(_, value) => {
            if (value) setDayYmd(ymdForPreset(value));
          }}
          sx={PILL_TOGGLE_SX}
        >
          <ToggleButton value="today">Today</ToggleButton>
          <ToggleButton value="yesterday">Yesterday</ToggleButton>
        </ToggleButtonGroup>
        <TextField
          size="small"
          type="date"
          value={dayYmd}
          title="Dispatch date"
          onChange={(event) => {
            if (event.target.value) setDayYmd(event.target.value);
          }}
          sx={{ width: 132, flexShrink: 0, "& .MuiOutlinedInput-root": { borderRadius: 2, fontSize: "0.75rem" }, "& .MuiOutlinedInput-input": { py: 0.55 } }}
        />
      </Box>
      <TextField
        size="small"
        fullWidth
        value={search}
        placeholder="Name or order"
        onChange={(event) => setSearch(event.target.value)}
        InputProps={{ startAdornment: <Search sx={{ fontSize: 15, color: "#94a3b8", mr: 0.4 }} /> }}
        sx={{ "& .MuiOutlinedInput-root": { borderRadius: 2, fontSize: "0.78rem" }, "& .MuiOutlinedInput-input": { py: 0.55 } }}
      />
      <ToggleButtonGroup
        exclusive
        size="small"
        value={loadTab}
        onChange={(_, value) => {
          if (value) setLoadTab(value);
        }}
        sx={{
          alignSelf: "flex-start",
          ...PILL_TOGGLE_SX,
          "& .MuiToggleButton-root[value='loaded'].Mui-selected": {
            bgcolor: "#16a34a",
            color: "#fff",
            borderColor: "#16a34a !important",
            "&:hover": { bgcolor: "#15803d" },
          },
        }}
      >
        <ToggleButton value="ALL">All {rows.length ? `(${rows.length})` : ""}</ToggleButton>
        <ToggleButton value="loaded">Loaded {rows.length ? `(${loadedCount})` : ""}</ToggleButton>
      </ToggleButtonGroup>
    </Box>
  );

  const list = (
        <Box
          onScroll={(event) => {
            const el = event.currentTarget;
            if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) loadMore();
          }}
          sx={{ flex: 1, minHeight: 0, overflow: "auto", px: embedded ? 1.1 : 1.5, py: 1.1 }}
        >
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress size={22} />
            </Box>
          ) : visible.length === 0 ? (
            <Typography sx={{ color: "#64748b", fontSize: "0.85rem", py: 2 }}>
              {debouncedSearch
                ? "No vehicle for that name or order on this date."
                : rows.length === 0
                  ? "No dispatches on this date."
                  : "No loaded vehicles on this date."}
            </Typography>
          ) : (
            visible.map(({ dispatch, row }) => {
              const loaded = row.loadState === "loaded";
              const partial = row.loadState === "partial";
              const plants = (row.plantSummary || []).slice(0, 3);
              return (
                <Box
                  key={dispatch._id}
                  sx={{
                    border: "1px solid #e2e8f0",
                    borderLeft: `3px solid ${loaded ? "#16a34a" : partial ? "#f59e0b" : "#cbd5e1"}`,
                    borderRadius: 2,
                    p: 1,
                    mb: 0.8,
                    bgcolor: "#fff",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.6, minWidth: 0 }}>
                    <Typography sx={{ flex: 1, minWidth: 0, fontWeight: 800, fontSize: "0.86rem", color: "#0f172a" }} noWrap>
                      {vehicleHeading(row.vehicleLabel)}
                    </Typography>
                    <Typography sx={{ flexShrink: 0, fontSize: "0.72rem", fontWeight: 800, color: "#64748b" }}>
                      #{row.transportId}
                    </Typography>
                  </Box>
                  <Typography sx={{ fontSize: "0.7rem", color: "#475569", fontWeight: 700 }} noWrap>
                    {row.driverName || "No driver"}
                    {row.dispatchTimeLabel ? ` · ${row.dispatchTimeLabel}` : ""}
                  </Typography>
                  {debouncedSearch && row.farmersLabel && row.farmersLabel !== "—" ? (
                    <Typography sx={{ fontSize: "0.68rem", fontWeight: 700, color: "#0f172a" }} noWrap>
                      {row.farmersLabel}
                      {row.orderRows?.length
                        ? ` · #${row.orderRows.map((order) => order.orderId).filter((id) => id && id !== "—").slice(0, 3).join(", #")}`
                        : ""}
                    </Typography>
                  ) : null}
                  {plants.length > 0 ? (
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.45, mt: 0.55 }}>
                      {plants.map((name) => (
                        <Box
                          key={name}
                          sx={{ px: 0.7, py: 0.2, borderRadius: 1.5, border: "1px solid #a7f3d0", bgcolor: "#ecfdf5", maxWidth: "100%" }}
                        >
                          <Typography sx={{ fontSize: "0.66rem", fontWeight: 800, color: "#064e3b" }} noWrap>
                            {name}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  ) : null}
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mt: 0.85, flexWrap: "wrap" }}>
                    <Typography sx={{ flex: "1 1 120px", minWidth: 0, fontSize: "0.72rem", fontWeight: 700, color: "#64748b" }} noWrap>
                      {orderCountLabel(row.orderCount)} · {Number(row.plantTotal || 0).toLocaleString()} plants
                    </Typography>
                    <Box
                      component="span"
                      sx={{
                        flexShrink: 0,
                        px: 0.85,
                        py: 0.35,
                        borderRadius: 99,
                        fontSize: "0.7rem",
                        fontWeight: 800,
                        bgcolor: loaded ? "#dcfce7" : partial ? "#fef3c7" : "#f1f5f9",
                        color: loaded ? "#166534" : partial ? "#92400e" : "#64748b",
                      }}
                    >
                      {LOAD_STATE_LABEL[row.loadState] || "Not loaded"}
                    </Box>
                    <Button
                      variant="outlined"
                      onClick={() => setPlantDispatch(dispatch)}
                      sx={{
                        textTransform: "none",
                        fontWeight: 800,
                        borderRadius: 2,
                        fontSize: "0.86rem",
                        minHeight: 36,
                        minWidth: 0,
                        px: 1.2,
                        py: 0.55,
                        color: "#166534",
                        borderColor: "#86efac",
                        borderWidth: 1.5,
                        bgcolor: "#f0fdf4",
                        "&:hover": { borderColor: "#16a34a", bgcolor: "#dcfce7", borderWidth: 1.5 },
                      }}
                    >
                      रोपे
                    </Button>
                    {typeof onQuickOrder === "function" ? (
                      <Button
                        variant="outlined"
                        startIcon={<FlashOn sx={{ fontSize: 18 }} />}
                        onClick={() => onQuickOrder(dispatch)}
                        sx={{
                          textTransform: "none",
                          fontWeight: 800,
                          borderRadius: 2,
                          fontSize: "0.86rem",
                          minHeight: 36,
                          minWidth: 84,
                          px: 1.4,
                          py: 0.55,
                          color: "#4f46e5",
                          borderColor: "#818cf8",
                          borderWidth: 1.5,
                          bgcolor: "#eef2ff",
                          "&:hover": { borderColor: "#4f46e5", bgcolor: "#e0e7ff", borderWidth: 1.5 },
                        }}
                      >
                        Quick
                      </Button>
                    ) : null}
                    <Button
                      variant="contained"
                      onClick={() => dialogs.openForm(dispatch)}
                      sx={{
                        textTransform: "none",
                        fontWeight: 800,
                        borderRadius: 2,
                        fontSize: "0.86rem",
                        minHeight: 36,
                        minWidth: 72,
                        px: 1.6,
                        py: 0.55,
                        bgcolor: "#4f46e5",
                        boxShadow: "none",
                        "&:hover": { bgcolor: "#4338ca", boxShadow: "none" },
                      }}
                    >
                      Edit
                    </Button>
                  </Box>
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
  );

  return (
    <>
      {embedded ? (
        <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          {filters}
          {list}
        </Box>
      ) : (
      <Drawer
        anchor="right"
        open={open}
        onClose={onClose}
        PaperProps={{ sx: { width: { xs: "100%", sm: 420 }, display: "flex", flexDirection: "column" } }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, py: 1.25, borderBottom: "1px solid #e2e8f0" }}>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontWeight: 800, fontSize: "1rem" }}>Dispatched</Typography>
            <Typography sx={{ fontSize: "0.72rem", color: "#64748b" }}>One date at a time. Edit opens the dispatch form.</Typography>
          </Box>
          <IconButton size="small" onClick={onClose} title="Close">
            <Close fontSize="small" />
          </IconButton>
        </Box>
        {filters}
        {list}
      </Drawer>
      )}
      <DispatchPlantAdjustDialog
        open={Boolean(plantDispatch)}
        dispatch={plantDispatch}
        onClose={() => setPlantDispatch(null)}
        onSaved={load}
        onQuickOrder={onQuickOrder}
      />
      {dialogs.isFormOpen && dialogs.selectedDispatch ? (
        <DispatchForm
          open
          mode="view"
          startInEdit
          dispatchData={dialogs.selectedDispatch}
          selectedOrders={dialogs.selectedOrders}
          onClose={() => {
            dialogs.setIsFormOpen(false);
            dialogs.setSelectedDispatch(null);
            load();
          }}
        />
      ) : null}
    </>
  );
}
