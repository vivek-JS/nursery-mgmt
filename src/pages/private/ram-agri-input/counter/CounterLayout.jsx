import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import SearchIcon from "@mui/icons-material/Search";
import { NavLink, Outlet, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER, counterSx } from "./counterTheme";
import { HORIZONTAL_TABS, MERCHANT_SUB_TABS } from "./counterNav";
import { canApproveRamAgriParty, canOpeningStockDryRun } from "./counterPermissions";
import { useUserData } from "utils/roleUtils";
import { fieldSx, pillTabSx, primaryBtnSx, SHADOW } from "./counterUi";

function tabTo(tab) {
  return tab.search ? `${tab.to}${tab.search}` : tab.to;
}

function merchantSubActive(tab, pathname, search) {
  const target = tabTo(tab);
  const [, qs] = target.split("?");
  if (!pathname.startsWith("/u/ram-agri-input/counter/merchants")) return false;
  if (pathname.includes("/merchants/new") || pathname.match(/\/merchants\/[^/]+$/)) return false;
  if (qs) return search === `?${qs}`;
  return !search.includes("status=");
}

export default function CounterLayout() {
  const user = useUserData();
  const location = useLocation();
  const navigate = useNavigate();
  const [pendingCount, setPendingCount] = useState(0);
  const [globalQ, setGlobalQ] = useState("");

  const loadPending = useCallback(async () => {
    try {
      const res = await axiosInstance.get("/ram-agri-input/parties", {
        params: { status: "PENDING", limit: 1, page: 1 },
      });
      if (res.data?.success) setPendingCount(res.data.data.total || 0);
    } catch {
      setPendingCount(0);
    }
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending, location.pathname]);

  const pageTitle = useMemo(() => {
    const p = location.pathname;
    if (p.includes("/merchants/new")) return "New merchant";
    if (p.match(/\/merchants\/[^/]+$/)) return "Merchant detail";
    if (p.includes("/merchants")) return "Merchants";
    if (p.includes("/items/new")) return "New product";
    if (p.includes("/items")) return "Items & prices";
    if (p.includes("/opening-stock")) return "Opening stock";
    if (p.includes("/purchase-orders/new")) return "New purchase order";
    if (p.match(/\/purchase-orders\/[^/]+$/)) return "Purchase order";
    if (p.includes("/purchase-orders")) return "Purchase orders";
    if (p.includes("/payments")) return "Payments";
    if (p.includes("/stock")) return "Stock";
    return "Counter workspace";
  }, [location.pathname]);

  const onGlobalSearch = (e) => {
    e.preventDefault();
    const q = globalQ.trim();
    navigate(q ? `/u/ram-agri-input/counter/merchants?q=${encodeURIComponent(q)}` : "/u/ram-agri-input/counter/merchants");
  };

  const outletCtx = useMemo(() => ({ reloadPending: loadPending }), [loadPending]);
  const onPurchase = location.pathname.includes("/purchase-orders");
  const onItems = location.pathname.includes("/items");
  const hideTopCta =
    location.pathname.includes("/merchants/new") ||
    location.pathname.includes("/purchase-orders/new") ||
    location.pathname.includes("/items/new") ||
    (onItems && !canApproveRamAgriParty(user));
  const showMerchantSub =
    location.pathname.startsWith("/u/ram-agri-input/counter/merchants") &&
    !location.pathname.includes("/merchants/new") &&
    !location.pathname.match(/\/merchants\/[^/]+$/);

  const visibleTabs = HORIZONTAL_TABS.filter((tab) => {
    if (tab.roleGate === "openingStock") return canOpeningStockDryRun(user);
    return true;
  });

  return (
    <Box
      sx={{
        ...counterSx,
        ...fieldSx,
        bgcolor: COUNTER.pageBg,
        minHeight: "calc(100vh - 48px)",
        mx: { xs: -1, sm: -2 },
        mt: -1,
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", minHeight: "inherit" }}>
        <Box
          component="header"
          sx={{
            position: "sticky",
            top: 0,
            zIndex: 10,
            bgcolor: COUNTER.surface,
            borderBottom: `1px solid ${COUNTER.line}`,
            boxShadow: SHADOW.header,
          }}
        >
          <Stack
            direction={{ xs: "column", md: "row" }}
            alignItems={{ md: "center" }}
            justifyContent="space-between"
            spacing={1.5}
            sx={{ px: { xs: 2, lg: 3 }, py: 2 }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 12, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
                Agri Input / {pageTitle}
              </Typography>
              <Typography sx={{ fontSize: { xs: 22, md: 26 }, fontWeight: 700, letterSpacing: "-0.4px" }}>
                {pageTitle}
              </Typography>
            </Box>
            <Stack direction="row" flexWrap="wrap" alignItems="center" spacing={1.25} component="form" onSubmit={onGlobalSearch}>
              <TextField
                size="small"
                placeholder="Search merchant or mobile…"
                value={globalQ}
                onChange={(e) => setGlobalQ(e.target.value)}
                sx={{ width: { xs: "100%", sm: 280 }, ...fieldSx }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" sx={{ color: COUNTER.onSurfaceVariant }} />
                    </InputAdornment>
                  ),
                  sx: { bgcolor: COUNTER.surfaceLow, borderRadius: "10px", fontWeight: 600 },
                }}
              />
              <Button
                size="small"
                onClick={() => navigate("/u/ram-agri-input")}
                sx={{ fontWeight: 700, color: COUNTER.onSurfaceVariant }}
              >
                Legacy hub
              </Button>
              {!hideTopCta && (
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() =>
                    navigate(
                      onPurchase
                        ? "/u/ram-agri-input/counter/purchase-orders/new"
                        : onItems
                          ? "/u/ram-agri-input/counter/items/new"
                          : "/u/ram-agri-input/counter/merchants/new"
                    )
                  }
                  sx={primaryBtnSx}
                >
                  {onPurchase ? "New purchase order" : onItems ? "New product" : "New merchant"}
                </Button>
              )}
            </Stack>
          </Stack>

          <Box
            sx={{
              display: "flex",
              gap: 0.25,
              overflowX: "auto",
              px: { xs: 1.5, lg: 2.5 },
              bgcolor: COUNTER.surfaceLow,
              borderTop: `1px solid ${COUNTER.lineVariant}`,
            }}
          >
            {visibleTabs.map((tab) => {
              const disabled = Boolean(tab.phase);
              if (disabled) {
                return (
                  <Typography
                    key={tab.label}
                    sx={{
                      px: 2,
                      py: 1.35,
                      fontSize: 13,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                      color: COUNTER.onSurfaceVariant,
                      opacity: 0.45,
                    }}
                    title={`Phase ${tab.phase}`}
                  >
                    {tab.label} (Ph {tab.phase})
                  </Typography>
                );
              }
              return (
                <Button
                  key={tab.to}
                  component={NavLink}
                  to={tab.to}
                  end={tab.end}
                  sx={{
                    px: 2,
                    py: 1.35,
                    fontSize: 14,
                    fontWeight: 700,
                    borderRadius: 0,
                    minWidth: "auto",
                    color: COUNTER.onSurfaceVariant,
                    borderBottom: "3px solid transparent",
                    "&.active": {
                      color: COUNTER.primary,
                      borderBottomColor: COUNTER.primary,
                      bgcolor: "transparent",
                    },
                  }}
                >
                  {tab.label}
                </Button>
              );
            })}
          </Box>

          {showMerchantSub && (
            <Stack
              direction="row"
              flexWrap="wrap"
              gap={1}
              sx={{ px: { xs: 2, lg: 3 }, py: 1.25, bgcolor: COUNTER.surface, borderTop: `1px solid ${COUNTER.lineVariant}` }}
            >
              {MERCHANT_SUB_TABS.map((tab) => {
                const active = merchantSubActive(tab, location.pathname, location.search);
                const badge = tab.badgeKey === "pending" && pendingCount > 0 ? pendingCount : null;
                return (
                  <Button
                    key={tab.label}
                    component={NavLink}
                    to={tabTo(tab)}
                    sx={{
                      ...pillTabSx(active),
                      minHeight: 36,
                      ...(active ? {} : { bgcolor: COUNTER.surfaceLow, color: COUNTER.ink, border: `1px solid ${COUNTER.line}` }),
                    }}
                  >
                    {tab.label}
                    {badge != null ? ` (${badge})` : ""}
                  </Button>
                );
              })}
            </Stack>
          )}
        </Box>

        <Box component="main" sx={{ flex: 1, p: { xs: 2, lg: 3 }, width: "100%", maxWidth: 1360, mx: "auto" }}>
          <Outlet context={outletCtx} />
        </Box>
      </Box>
    </Box>
  );
}

export function useCounterLayout() {
  return useOutletContext();
}