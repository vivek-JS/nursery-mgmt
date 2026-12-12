import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Autocomplete,
  Box,
  CircularProgress,
  Collapse,
  IconButton,
  TextField,
  Typography,
} from "@mui/material";
import { ExpandLess, ExpandMore, LocalShipping } from "@mui/icons-material";
import {
  loadFleetOwners,
  loadFleetForOwner,
  formatFleetDriverLabel,
  getFleetDriverId,
  emptyFleetAssignment,
} from "./fleetPickersUtils";

const fieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: 2,
    bgcolor: "#fff",
    fontSize: "0.84rem",
    fontWeight: 700,
  },
  "& .MuiOutlinedInput-input": { py: 0.85 },
  "& .MuiInputLabel-root": { fontSize: "0.78rem", fontWeight: 800 },
};

const listboxSx = {
  maxHeight: 280,
  "& .MuiAutocomplete-option": {
    fontSize: "0.86rem",
    fontWeight: 700,
    py: 0.85,
    minHeight: 36,
  },
};

function optionId(row) {
  return getFleetDriverId(row);
}

/**
 * @param {{
 *   value?: object,
 *   onChange: (next: object) => void,
 *   disabled?: boolean,
 *   compact?: boolean,
 *   showRemarks?: boolean,
 *   autoSelectSingle?: boolean,
 *   mui?: boolean,
 *   remarksExpandedDefault?: boolean,
 * }} props
 */
export default function FleetAssignmentPanel({
  value,
  onChange,
  disabled = false,
  compact = false,
  showRemarks = true,
  autoSelectSingle = true,
  remarksExpandedDefault = false,
}) {
  const v = { ...emptyFleetAssignment(), ...(value || {}) };
  const [owners, setOwners] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loadingOwners, setLoadingOwners] = useState(false);
  const [loadingFleet, setLoadingFleet] = useState(false);
  const [remarksOpen, setRemarksOpen] = useState(remarksExpandedDefault);

  const patch = useCallback(
    (partial) => {
      onChange({ ...emptyFleetAssignment(), ...value, ...partial });
    },
    [onChange, value]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingOwners(true);
      const list = await loadFleetOwners();
      if (cancelled) return;
      setOwners(list);
      setLoadingOwners(false);
      if (autoSelectSingle && list.length === 1 && !v.ownerId) {
        patch({ ownerId: getFleetDriverId(list[0]) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [autoSelectSingle]);

  useEffect(() => {
    if (!v.ownerId) {
      setDrivers([]);
      setVehicles([]);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      setLoadingFleet(true);
      const { drivers: dr, vehicles: ve } = await loadFleetForOwner(v.ownerId);
      if (cancelled) return;
      setDrivers(dr);
      setVehicles(ve);
      setLoadingFleet(false);
      const next = {};
      if (autoSelectSingle && dr.length === 1 && !v.driverId) {
        next.driverId = getFleetDriverId(dr[0]);
      }
      if (autoSelectSingle && ve.length === 1 && !v.vehicleId) {
        next.vehicleId = getFleetDriverId(ve[0]);
      }
      if (Object.keys(next).length) patch(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [v.ownerId, autoSelectSingle]);

  const ownerOptions = useMemo(
    () =>
      owners.map((o) => ({
        id: optionId(o),
        label: String(o.name || optionId(o)).trim() || "Owner",
        raw: o,
      })),
    [owners]
  );
  const driverOptions = useMemo(
    () =>
      drivers.map((d) => ({
        id: optionId(d),
        label: formatFleetDriverLabel(d) || optionId(d) || "Driver",
        raw: d,
      })),
    [drivers]
  );
  const vehicleOptions = useMemo(
    () =>
      vehicles.map((veh) => ({
        id: optionId(veh),
        label:
          [veh.number, veh.name].filter(Boolean).join(" — ") || optionId(veh) || "Vehicle",
        raw: veh,
      })),
    [vehicles]
  );

  const selectedOwner = ownerOptions.find((o) => o.id === v.ownerId) || null;
  const selectedDriver = driverOptions.find((o) => o.id === v.driverId) || null;
  const selectedVehicle = vehicleOptions.find((o) => o.id === v.vehicleId) || null;

  const onOwnerChange = (ownerId) => {
    onChange({
      ...v,
      ownerId: ownerId || "",
      driverId: "",
      vehicleId: "",
    });
  };

  return (
    <Box
      sx={{
        borderRadius: 2.5,
        border: "1px solid #e2e8f0",
        bgcolor: "#f8fafc",
        p: compact ? 1.1 : 1.5,
        display: "flex",
        flexDirection: "column",
        gap: compact ? 1 : 1.25,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
        <LocalShipping sx={{ fontSize: 18, color: "#64748b" }} />
        <Typography sx={{ fontWeight: 800, fontSize: "0.82rem", color: "#0f172a", flex: 1 }}>
          Transport assignment
        </Typography>
        {loadingOwners || loadingFleet ? <CircularProgress size={14} /> : null}
      </Box>

      <Box
        sx={{
          display: "grid",
          gap: 1,
          gridTemplateColumns: compact ? "1fr" : { xs: "1fr", sm: "1fr 1fr 1fr" },
        }}
      >
        <Autocomplete
          size="small"
          options={ownerOptions}
          value={selectedOwner}
          loading={loadingOwners}
          disabled={disabled || loadingOwners}
          onChange={(_, option) => onOwnerChange(option?.id || "")}
          getOptionLabel={(option) => option?.label || ""}
          isOptionEqualToValue={(a, b) => a?.id === b?.id}
          filterOptions={(options, state) => {
            const q = String(state.inputValue || "")
              .trim()
              .toLowerCase();
            if (!q) return options;
            return options.filter((row) => row.label.toLowerCase().includes(q));
          }}
          ListboxProps={{ sx: listboxSx }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Owner"
              placeholder="Search owner…"
              required
              sx={fieldSx}
            />
          )}
        />

        <Autocomplete
          size="small"
          options={driverOptions}
          value={selectedDriver}
          loading={loadingFleet}
          disabled={disabled || !v.ownerId || loadingFleet}
          onChange={(_, option) => patch({ driverId: option?.id || "" })}
          getOptionLabel={(option) => option?.label || ""}
          isOptionEqualToValue={(a, b) => a?.id === b?.id}
          filterOptions={(options, state) => {
            const q = String(state.inputValue || "")
              .trim()
              .toLowerCase();
            if (!q) return options;
            return options.filter((row) => row.label.toLowerCase().includes(q));
          }}
          ListboxProps={{ sx: listboxSx }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Driver"
              placeholder={v.ownerId ? "Search driver…" : "Pick owner first"}
              required
              sx={fieldSx}
            />
          )}
        />

        <Autocomplete
          size="small"
          options={vehicleOptions}
          value={selectedVehicle}
          loading={loadingFleet}
          disabled={disabled || !v.ownerId || loadingFleet}
          onChange={(_, option) => patch({ vehicleId: option?.id || "" })}
          getOptionLabel={(option) => option?.label || ""}
          isOptionEqualToValue={(a, b) => a?.id === b?.id}
          filterOptions={(options, state) => {
            const q = String(state.inputValue || "")
              .trim()
              .toLowerCase();
            if (!q) return options;
            return options.filter((row) => row.label.toLowerCase().includes(q));
          }}
          ListboxProps={{ sx: listboxSx }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Vehicle"
              placeholder={v.ownerId ? "Search vehicle…" : "Pick owner first"}
              required
              sx={fieldSx}
            />
          )}
        />
      </Box>

      {showRemarks ? (
        <Box sx={{ borderTop: "1px solid #e2e8f0", pt: 0.75 }}>
          <Box
            component="button"
            type="button"
            onClick={() => setRemarksOpen((open) => !open)}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.35,
              border: 0,
              bgcolor: "transparent",
              cursor: "pointer",
              p: 0,
              fontFamily: "inherit",
              fontSize: "0.72rem",
              fontWeight: 800,
              color: "#475569",
            }}
          >
            {remarksOpen ? <ExpandLess sx={{ fontSize: 16 }} /> : <ExpandMore sx={{ fontSize: 16 }} />}
            Transport notes (optional)
          </Box>
          <Collapse in={remarksOpen}>
            <Box sx={{ mt: 1, display: "grid", gap: 1 }}>
              <TextField
                size="small"
                multiline
                minRows={2}
                label="Route notes"
                placeholder="Loading time, area, sequence…"
                value={v.routeNotes}
                onChange={(event) => patch({ routeNotes: event.target.value })}
                disabled={disabled}
                sx={fieldSx}
              />
              <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
                <TextField
                  size="small"
                  multiline
                  minRows={2}
                  label="Driver remark"
                  placeholder="Call before arrival, language…"
                  value={v.driverRemark}
                  onChange={(event) => patch({ driverRemark: event.target.value })}
                  disabled={disabled}
                  sx={fieldSx}
                />
                <TextField
                  size="small"
                  multiline
                  minRows={2}
                  label="Vehicle remark"
                  placeholder="Height limit, crate type…"
                  value={v.vehicleRemark}
                  onChange={(event) => patch({ vehicleRemark: event.target.value })}
                  disabled={disabled}
                  sx={fieldSx}
                />
              </Box>
            </Box>
          </Collapse>
        </Box>
      ) : null}
    </Box>
  );
}
