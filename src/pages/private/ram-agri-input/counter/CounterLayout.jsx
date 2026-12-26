import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Drawer,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import StorefrontIcon from "@mui/icons-material/Storefront";
import SearchIcon from "@mui/icons-material/Search";
import { NavLink, Outlet, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER, counterSx } from "./counterTheme";
import { HORIZONTAL_TABS, SIDE_NAV_GROUPS } from "./counterNav";
import { canOpeningStockDryRun } from "./counterPermissions";
import { useUserData } from "utils/roleUtils";

function navTarget(item) {
  return item.search ? `${item.to}${item.search}` : item.to;
}

function isNavActive(item, pathname, search) {
  const target = navTarget(item);
  const [path, qs] = target.split("?");
  if (!pathname.startsWith(path) && pathname !== path) {
    if (path === "/u/ram-agri-input/counter" && pathname === path && item.end) return !qs;
    if (path !== "/u/ram-agri-input/counter" && !pathname.startsWith(path)) return false;
  }
  if (item.end) return pathname === path || (path === "/u/ram-agri-input/counter" && pathname === path);
  if (qs) return search === `?${qs}` || search.includes(qs);
  if (path === "/u/ram-agri-input/counter/merchants" && pathname.startsWith(path)) {
    return !search.includes("status=") || item.search == null;
  }
  return pathname.startsWith(path);
}

export default function CounterLayout() {
  const user = useUserData();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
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
    if (p.includes("/items")) return "Items";
    if (p.includes("/opening-stock")) return "Opening stock";
    if (p.includes("/payments")) return "Payments";
    if (p.includes("/stock")) return "Stock";
    return "Counter workspace";
  }, [location.pathname]);

  const breadcrumb = `Agri Input / ${pageTitle}`;

  const onGlobalSearch = (e) => {
    e.preventDefault();
    const q = globalQ.trim();
    navigate(q ? `/u/ram-agri-input/counter/merchants?q=${encodeURIComponent(q)}` : "/u/ram-agri-input/counter/merchants");
  };

  const outletCtx = useMemo(() => ({ reloadPending: loadPending }), [loadPending]);

  const renderSideItem = (item) => {
    if (item.roleGate === "openingStock" && !canOpeningStockDryRun(user)) return null;
    const disabled = Boolean(item.phase);
    const active = !disabled && isNavActive(item, location.pathname, location.search);
    const to = item.external ? item.to : navTarget(item);
    const badge = item.badgeKey === "pending" && pendingCount > 0 ? pendingCount : null;

    const sx = {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 1,
      px: 1.5,
      py: 1.1,
      borderRadius: "6px",
      fontWeight: active ? 700 : 600,
      fontSize: 14,
      color: disabled ? COUNTER.onSurfaceVariant : active ? COUNTER.primary : COUNTER.ink,
      bgcolor: active ? COUNTER.primaryContainer : "transparent",
      borderLeft: active ? `3px solid ${COUNTER.primary}` : "3px solid transparent",
      opacity: disabled ? 0.55 : 1,
      cursor: disabled ? "not-allowed" : "pointer",
      textDecoration: "none",
      "&:hover": disabled ? {} : { bgcolor: active ? COUNTER.primaryContainer : COUNTER.surfaceContainer },
    };

    const inner = (
      <>
        <span>{item.label}</span>
        {badge != null && (
          <Box
            component="span"
            sx={{
              minWidth: 20,
              height: 20,
              px: 0.5,
              borderRadius: 999,
              bgcolor: COUNTER.primary,
              color: COUNTER.onPrimary,
              fontSize: 11,
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {badge}
          </Box>
        )}
        {item.phase && (
          <Typography component="span" sx={{ fontSize: 11, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
            Ph {item.phase}
          </Typography>
        )}
      </>
    );

    if (disabled) {
      return (
        <Box key={item.label} sx={sx} title={`Coming in Phase ${item.phase}`}>
          {inner}
        </Box>
      );
    }
    if (item.external) {
      return (
        <Box key={item.label} component="a" href={to} sx={sx}>
          {inner}
        </Box>
      );
    }
    return (
      <Box
        key={item.label}
        component={NavLink}
        to={to}
        end={item.end}
        onClick={() => setMobileOpen(false)}
        sx={sx}
      >
        {inner}
      </Box>
    );
  };

  const sidePanel = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", bgcolor: COUNTER.surfaceLow }}>
      <Box sx={{ p: 2, borderBottom: `1px solid ${COUNTER.line}` }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Stack direction="row" alignItems="center" spacing={1.25}>
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: "8px",
                bgcolor: COUNTER.primary,
                color: COUNTER.onPrimary,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <StorefrontIcon fontSize="small" />
            </Box>
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: 16, lineHeight: 1.2 }}>Ram Agri Input</Typography>
              <Typography sx={{ fontSize: 12, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>Counter module</Typography>
            </Box>
          </Stack>
          <IconButton className="lg:hidden" sx={{ display: { lg: "none" } }} onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <CloseIcon />
          </IconButton>
        </Stack>
      </Box>
      <Box sx={{ flex: 1, overflowY: "auto", p: 1.5 }}>
        {SIDE_NAV_GROUPS.map((group) => (
          <Box key={group.id} sx={{ mb: 2 }}>
            <Typography
              sx={{
                px: 1,
                py: 0.5,
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: 0.6,
                textTransform: "uppercase",
                color: COUNTER.onSurfaceVariant,
              }}
            >
              {group.label}
            </Typography>
            <Stack spacing={0.25}>{group.items.map(renderSideItem)}</Stack>
          </Box>
        ))}
      </Box>
    </Box>
  );

  return (
    <Box
      sx={{
        ...counterSx,
        bgcolor: COUNTER.surface,
        minHeight: "calc(100vh - 48px)",
        mx: { xs: -1, sm: -2 },
        mt: -1,
      }}
    >
      <Box sx={{ display: "flex", minHeight: "inherit" }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: "block", lg: "none" },
            "& .MuiDrawer-paper": { width: COUNTER.sidebarWidth, borderRight: `1px solid ${COUNTER.line}` },
          }}
        >
          {sidePanel}
        </Drawer>

        <Box
          component="aside"
          sx={{
            display: { xs: "none", lg: "block" },
            width: COUNTER.sidebarWidth,
            flexShrink: 0,
            borderRight: `1px solid ${COUNTER.line}`,
            position: "sticky",
            top: 0,
            alignSelf: "flex-start",
            minHeight: "calc(100vh - 48px)",
          }}
        >
          {sidePanel}
        </Box>

        <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <Box
            component="header"
            sx={{
              position: "sticky",
              top: 0,
              zIndex: 10,
              bgcolor: COUNTER.surface,
              borderBottom: `1px solid ${COUNTER.line}`,
            }}
          >
            <Stack
              direction={{ xs: "column", md: "row" }}
              alignItems={{ md: "center" }}
              justifyContent="space-between"
              spacing={1.5}
              sx={{ px: { xs: 2, lg: 3 }, py: 1.5 }}
            >
              <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
                <IconButton
                  sx={{ display: { lg: "none" } }}
                  onClick={() => setMobileOpen(true)}
                  aria-label="Open menu"
                  size="small"
                >
                  <MenuIcon />
                </IconButton>
                <Box>
                  <Typography sx={{ fontSize: 12, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>{breadcrumb}</Typography>
                  <Typography sx={{ fontSize: { xs: 18, md: 20 }, fontWeight: 700 }}>{pageTitle}</Typography>
                </Box>
              </Stack>
              <Stack direction="row" flexWrap="wrap" alignItems="center" spacing={1} component="form" onSubmit={onGlobalSearch}>
                <TextField
                  size="small"
                  placeholder="Search merchant or mobile…"
                  value={globalQ}
                  onChange={(e) => setGlobalQ(e.target.value)}
                  sx={{ width: { xs: "100%", sm: 220, md: 260 } }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                    sx: { bgcolor: COUNTER.surfaceLow, fontWeight: 500 },
                  }}
                />
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => navigate("/u/ram-agri-input/counter/merchants/new")}
                  sx={{ bgcolor: COUNTER.primary, fontWeight: 700, "&:hover": { bgcolor: "#285d34" } }}
                >
                  New merchant
                </Button>
              </Stack>
            </Stack>

            <Box
              sx={{
                display: "flex",
                gap: 0.5,
                overflowX: "auto",
                px: { xs: 1, lg: 2 },
                py: 0,
                bgcolor: COUNTER.surfaceLow,
                borderTop: `1px solid ${COUNTER.lineVariant}`,
              }}
            >
              {HORIZONTAL_TABS.map((tab) => {
                const disabled = Boolean(tab.phase);
                const common = {
                  px: 2,
                  py: 1.25,
                  fontSize: 14,
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                  textDecoration: "none",
                  borderBottom: "2px solid transparent",
                };
                if (disabled) {
                  return (
                    <Typography key={tab.label} sx={{ ...common, color: COUNTER.onSurfaceVariant, opacity: 0.5 }} title={tab.phase}>
                      {tab.label} ({tab.phase})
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
                      ...common,
                      borderRadius: 0,
                      minWidth: "auto",
                      color: COUNTER.onSurfaceVariant,
                      "&.active": { color: COUNTER.primary, borderBottomColor: COUNTER.primary },
                    }}
                  >
                    {tab.label}
                  </Button>
                );
              })}
            </Box>
          </Box>

          <Box component="main" sx={{ flex: 1, p: { xs: 2, lg: 3 }, maxWidth: 1280, width: "100%", mx: "auto" }}>
            <Outlet context={outletCtx} />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

export function useCounterLayout() {
  return useOutletContext();
}