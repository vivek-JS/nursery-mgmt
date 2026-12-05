import React, { useEffect, useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import FleetAssignmentPanel from "components/fleet/FleetAssignmentPanel";
import {
  emptyFleetAssignment,
  formatFleetDriverLabel,
  getFleetDriverId,
  loadFleetForOwner,
  loadFleetOwners,
} from "components/fleet/fleetPickersUtils";
import { NetworkManager, API } from "network/core";
import { Toast } from "helpers/toasts/toastHelper";

function idOf(value) {
  if (!value) return "";
  if (typeof value === "object") return String(value._id || value.id || "");
  return String(value);
}

function driverMatches(driver, driverName) {
  const label = String(driverName || "").trim();
  if (!label) return false;
  const name = String(driver?.name || "").trim();
  if (!name) return false;
  return formatFleetDriverLabel(driver) === label || label.startsWith(name) || label.includes(name);
}

function vehicleMatches(vehicle, vehicleName, vehicleNumber) {
  const wantName = String(vehicleName || "").trim();
  const wantNumber = String(vehicleNumber || "").trim();
  const name = String(vehicle?.name || "").trim();
  const number = String(vehicle?.number || vehicle?.vehicleNumber || "").trim();
  if (wantNumber && number && wantNumber === number) return true;
  if (wantName && name && wantName === name) return true;
  return false;
}

async function resolveFleetSelection(dispatch) {
  const seeded = {
    ...emptyFleetAssignment(),
    ownerId: idOf(dispatch?.ownerId),
    driverId: idOf(dispatch?.driverId),
    vehicleId: idOf(dispatch?.vehicleId),
    routeNotes: dispatch?.routeNotes || "",
    driverRemark: dispatch?.driverRemark || "",
    vehicleRemark: dispatch?.vehicleRemark || "",
  };
  if (seeded.ownerId && seeded.driverId && seeded.vehicleId) return seeded;

  const owners = await loadFleetOwners();
  const pool = seeded.ownerId
    ? owners.filter((owner) => getFleetDriverId(owner) === seeded.ownerId)
    : owners;
  if (pool.length !== 1) return seeded;

  const ownerId = getFleetDriverId(pool[0]);
  const { drivers, vehicles } = await loadFleetForOwner(ownerId);
  const driver = seeded.driverId
    ? drivers.find((row) => getFleetDriverId(row) === seeded.driverId)
    : drivers.find((row) => driverMatches(row, dispatch?.driverName));
  const vehicle = seeded.vehicleId
    ? vehicles.find((row) => getFleetDriverId(row) === seeded.vehicleId)
    : vehicles.find((row) => vehicleMatches(row, dispatch?.vehicleName, dispatch?.vehicleNumber));
  return {
    ...seeded,
    ownerId,
    driverId: driver ? getFleetDriverId(driver) : seeded.driverId,
    vehicleId: vehicle ? getFleetDriverId(vehicle) : seeded.vehicleId,
  };
}

export default function ChangeFleetDialog({ open, dispatch, onClose, onSaved }) {
  const [fleet, setFleet] = useState(emptyFleetAssignment);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !dispatch) return undefined;
    let cancelled = false;
    const seeded = {
      ...emptyFleetAssignment(),
      ownerId: idOf(dispatch.ownerId),
      driverId: idOf(dispatch.driverId),
      vehicleId: idOf(dispatch.vehicleId),
      routeNotes: dispatch.routeNotes || "",
      driverRemark: dispatch.driverRemark || "",
      vehicleRemark: dispatch.vehicleRemark || "",
    };
    setFleet(seeded);
    if (seeded.ownerId && seeded.driverId && seeded.vehicleId) return undefined;
    resolveFleetSelection(dispatch)
      .then((next) => {
        if (!cancelled) setFleet(next);
      })
      .catch((err) => {
        console.error(err);
      });
    return () => {
      cancelled = true;
    };
  }, [open, dispatch]);

  const save = async () => {
    if (!dispatch?._id) return;
    if (!fleet.ownerId || !fleet.driverId || !fleet.vehicleId) {
      Toast.error("Select owner, driver, and vehicle");
      return;
    }
    setSaving(true);
    try {
      const { drivers, vehicles } = await loadFleetForOwner(fleet.ownerId);
      const driver = drivers.find((row) => getFleetDriverId(row) === fleet.driverId);
      const vehicle = vehicles.find((row) => getFleetDriverId(row) === fleet.vehicleId);
      if (!driver || !vehicle) {
        Toast.error("Select owner, driver, and vehicle");
        return;
      }
      const inst = NetworkManager(API.DISPATCHED.UPDATE_DISPATCH);
      await inst.request(
        {
          driverName: formatFleetDriverLabel(driver),
          driverMobile: driver?.mobile?.toString?.() || driver?.phoneNumber?.toString?.() || "",
          vehicleName:
            vehicle?.name || String(vehicle?.number ?? vehicle?.vehicleNumber ?? "").trim(),
          vehicleNumber: String(vehicle?.number ?? vehicle?.vehicleNumber ?? "").trim(),
          vehicleId: fleet.vehicleId || null,
          driverId: fleet.driverId || null,
          ownerId: fleet.ownerId || null,
          routeNotes: fleet.routeNotes || "",
          driverRemark: fleet.driverRemark || "",
          vehicleRemark: fleet.vehicleRemark || "",
        },
        { pathParams: [String(dispatch._id)] }
      );
      Toast.success("Fleet updated");
      onSaved?.();
      onClose?.();
    } catch (err) {
      Toast.error(err?.response?.data?.message || err?.message || "Could not update fleet");
    } finally {
      setSaving(false);
    }
  };

  const currentBits = [dispatch?.vehicleNumber || dispatch?.vehicleName, dispatch?.driverName]
    .map((part) => String(part || "").trim())
    .filter(Boolean);
  const transportId = dispatch?.transportId ? `T#${dispatch.transportId}` : "vehicle";

  return (
    <Dialog
      open={Boolean(open && dispatch)}
      onClose={() => !saving && onClose?.()}
      maxWidth="sm"
      fullWidth
    >
      <DialogTitle>Change fleet — {transportId}</DialogTitle>
      <DialogContent>
        {currentBits.length ? (
          <p className="text-xs text-slate-500 mb-3">Current: {currentBits.join(" · ")}</p>
        ) : null}
        <FleetAssignmentPanel
          value={fleet}
          onChange={setFleet}
          disabled={saving}
          showRemarks
          remarksExpandedDefault
          autoSelectSingle={false}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onClose?.()} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={() => void save()} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
