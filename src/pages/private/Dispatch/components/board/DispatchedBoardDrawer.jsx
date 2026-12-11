import React, { useCallback, useEffect, useState } from "react";
import { Box, Button, CircularProgress, Drawer, IconButton, Typography } from "@mui/material";
import { Close } from "@mui/icons-material";
import { API, NetworkManager } from "network/core";
import DispatchForm from "../../../dashboard/DispatchedForm";
import { useDispatchVehicleDialogs } from "../../../DispatchedVehicles/useDispatchVehicleDialogs";
import { formatDispatchDateLabel, summarizeDispatchRow } from "../../../DispatchedVehicles/dispatchVehiclesUtils";
import { extractList } from "./orderBoardUtils";

const PAGE_SIZE = 20;

async function fetchDispatchPage(page) {
  const instance = NetworkManager(API.DISPATCHED.GET_TRAYS);
  const response = await instance.request({}, { paged: "1", page, limit: PAGE_SIZE, ledger: "new" });
  const rows = extractList(response);
  const pages = Number(response?.data?.pagination?.pages);
  const more = Number.isFinite(pages) && pages > 0 ? page < pages : rows.length === PAGE_SIZE;
  return { rows, more };
}

export default function DispatchedBoardDrawer({ open, onClose, embedded = false }) {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const first = await fetchDispatchPage(1);
      setRows(first.rows);
      setPage(1);
      setHasMore(first.more);
    } finally {
      setLoading(false);
    }
  }, []);

  const dialogs = useDispatchVehicleDialogs({ onRefresh: load });

  useEffect(() => {
    if (!open) return;
    load();
  }, [open, load]);

  const loadMore = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const batch = await fetchDispatchPage(next);
      setRows((prev) => [...prev, ...batch.rows]);
      setPage(next);
      setHasMore(batch.more);
    } finally {
      setLoadingMore(false);
    }
  };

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
          ) : rows.length === 0 ? (
            <Typography sx={{ color: "#64748b", fontSize: "0.85rem", py: 2 }}>No dispatched loads.</Typography>
          ) : (
            rows.map((dispatch) => {
              const row = summarizeDispatchRow(dispatch);
              return (
                <Box key={dispatch._id} sx={{ border: "1px solid #e2e8f0", borderRadius: 2, p: 1.1, mb: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 800, fontSize: "0.84rem" }} noWrap>
                        {row.vehicleLabel}
                        <Box component="span" sx={{ ml: 0.6, fontWeight: 600, color: "#94a3b8" }}>
                          #{row.transportId}
                        </Box>
                      </Typography>
                      <Typography sx={{ fontSize: "0.72rem", color: "#475569" }} noWrap>
                        {formatDispatchDateLabel(row.dispatchDate)} · {row.driverName}
                      </Typography>
                      <Typography sx={{ fontSize: "0.72rem", color: "#64748b" }}>
                        {row.orderCount} orders · {Number(row.plantTotal || 0).toLocaleString()} plants
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() => dialogs.openForm(dispatch)}
                      sx={{ textTransform: "none", fontWeight: 800, boxShadow: "none", bgcolor: "#2563eb" }}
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
        <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>{list}</Box>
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
            <Typography sx={{ fontSize: "0.72rem", color: "#64748b" }}>All delivery dates. Edit opens the dispatch form.</Typography>
          </Box>
          <IconButton size="small" onClick={onClose} title="Close">
            <Close fontSize="small" />
          </IconButton>
        </Box>
        {list}
      </Drawer>
      )}
      {dialogs.isFormOpen && dialogs.selectedDispatch ? (
        <DispatchForm
          open
          mode="view"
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
