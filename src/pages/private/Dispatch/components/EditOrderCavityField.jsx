import React, { useEffect, useState } from "react";
import { CircularProgress, MenuItem, TextField } from "@mui/material";
import { API, NetworkManager } from "network/core";
import { getCavityIdString } from "utils/cavityDisplay";
import { getTrayOptionId, getTrayOptionLabel } from "utils/dispatchOrderCavityUtils";

function trayRows(response) {
  const raw = response?.data?.data?.data ?? response?.data?.data;
  return Array.isArray(raw) ? raw : [];
}

export default function EditOrderCavityField({
  value,
  onChange,
  current,
  size = "small",
  sx,
  hideLabel = false,
  label = "Crate",
}) {
  const [trays, setTrays] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await NetworkManager(API.TRAY.GET_TRAYS).request(
          {},
          { page: 1, limit: 100, status: "true" }
        );
        if (!active) return;
        const list = trayRows(response)
          .filter((tray) => tray?.isActive !== false && getTrayOptionId(tray))
          .sort((a, b) => getTrayOptionLabel(a).localeCompare(getTrayOptionLabel(b)));
        setTrays(list);
      } catch {
        if (active) setTrays([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const currentId = getCavityIdString(current);
  const known = trays.some((tray) => getTrayOptionId(tray) === String(value || ""));
  const extra =
    value && !known
      ? { _id: value, name: getTrayOptionLabel(current) || "Current tray" }
      : currentId && currentId !== String(value || "") && !trays.some((tray) => getTrayOptionId(tray) === currentId)
        ? current
        : null;

  return (
    <TextField
      select
      label={hideLabel ? undefined : label}
      fullWidth
      size={size}
      value={value || ""}
      disabled={loading}
      onChange={(event) => onChange(event.target.value)}
      InputProps={{
        endAdornment: loading ? <CircularProgress size={16} sx={{ mr: 2 }} /> : null,
      }}
      sx={sx}
    >
      <MenuItem value="">Not set</MenuItem>
      {extra && getTrayOptionId(extra) ? (
        <MenuItem value={getTrayOptionId(extra)}>{getTrayOptionLabel(extra)}</MenuItem>
      ) : null}
      {trays.map((tray) => (
        <MenuItem key={getTrayOptionId(tray)} value={getTrayOptionId(tray)}>
          {getTrayOptionLabel(tray)}
        </MenuItem>
      ))}
    </TextField>
  );
}
