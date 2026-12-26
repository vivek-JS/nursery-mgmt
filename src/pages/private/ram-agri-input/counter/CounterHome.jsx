import React from "react";
import { Button, Stack, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { COUNTER } from "./counterTheme";

export default function CounterHome() {
  const navigate = useNavigate();
  return (
    <Stack spacing={2} maxWidth={480}>
      <Typography variant="body1" color="text.secondary">
        Master phase 1: parties, items, opening stock dry-run. Sell / PO screens come in later phases.
      </Typography>
      <Button
        variant="contained"
        sx={{ bgcolor: COUNTER.primary, alignSelf: "flex-start" }}
        onClick={() => navigate("/u/ram-agri-input/counter/merchants/new")}
      >
        New merchant
      </Button>
      <Button variant="outlined" sx={{ alignSelf: "flex-start" }} onClick={() => navigate("/u/ram-agri-input/counter/merchants")}>
        Merchants list
      </Button>
      <Button variant="outlined" sx={{ alignSelf: "flex-start" }} onClick={() => navigate("/u/ram-agri-input/counter/items")}>
        Items
      </Button>
    </Stack>
  );
}