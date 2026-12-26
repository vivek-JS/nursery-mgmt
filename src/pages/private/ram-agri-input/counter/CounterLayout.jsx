import React from "react";
import { Box, Stack, Typography, Button } from "@mui/material";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { COUNTER } from "./counterTheme";

const links = [
  { to: "/u/ram-agri-input/counter", label: "Home", end: true },
  { to: "/u/ram-agri-input/counter/merchants", label: "Merchants" },
  { to: "/u/ram-agri-input/counter/items", label: "Items" },
];

export default function CounterLayout() {
  const navigate = useNavigate();
  return (
    <Box sx={{ bgcolor: COUNTER.surface, minHeight: "100vh", color: COUNTER.ink, fontFamily: "'Mukta', sans-serif" }}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        alignItems={{ sm: "center" }}
        justifyContent="space-between"
        sx={{ px: 2, py: 1.5, borderBottom: `1px solid ${COUNTER.line}` }}
      >
        <Typography variant="h6" fontWeight={800}>
          Ram Agri Counter
        </Typography>
        <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center">
          {links.map((l) => (
            <Button
              key={l.to}
              component={NavLink}
              to={l.to}
              end={l.end}
              sx={{
                textTransform: "none",
                fontWeight: 700,
                color: COUNTER.ink,
                "&.active": { color: COUNTER.primary, borderBottom: `2px solid ${COUNTER.primary}`, borderRadius: 0 },
              }}
            >
              {l.label}
            </Button>
          ))}
          <Button size="small" onClick={() => navigate("/u/ram-agri-input")} sx={{ color: "text.secondary" }}>
            Legacy hub
          </Button>
        </Stack>
      </Stack>
      <Box sx={{ p: { xs: 1.5, md: 2 } }}>
        <Outlet />
      </Box>
    </Box>
  );
}