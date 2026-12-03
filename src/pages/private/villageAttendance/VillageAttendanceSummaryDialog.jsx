import React, { useEffect, useState } from "react";
import {
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Box,
  Button,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import GroupsIcon from "@mui/icons-material/Groups";
import { API, NetworkManager } from "network/core";

export default function VillageAttendanceSummaryDialog({ open, onClose, refreshToken = 0, embedded = false }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [section, setSection] = useState("all");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    const params = {};
    if (from) params.from = from;
    if (to) params.to = to;
    if (section !== "all") params.section = section;
    NetworkManager(API.PLANT_OUTWARD.GET_VILLAGE_ATTENDANCE_SUMMARY)
      .request({}, params)
      .then((res) => {
        if (active) setData(res?.data || res || null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, from, to, section, refreshToken]);

  const body = (
    <>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
            <TextField size="small" type="date" label="From" InputLabelProps={{ shrink: true }} value={from} onChange={(e) => setFrom(e.target.value)} />
            <TextField size="small" type="date" label="To" InputLabelProps={{ shrink: true }} value={to} onChange={(e) => setTo(e.target.value)} />
            <TextField select size="small" label="Section" value={section} onChange={(e) => setSection(e.target.value)} sx={{ minWidth: 180 }}>
              <MenuItem value="all">All</MenuItem>
              <MenuItem value="primary">Primary (प्रायमरी)</MenuItem>
              <MenuItem value="secondary">Secondary (गड)</MenuItem>
              <MenuItem value="machine">मशीन (Machine)</MenuItem>
            </TextField>
          </Stack>

          {loading ? (
            <Stack alignItems="center" py={4}><CircularProgress size={28} /></Stack>
          ) : (
            <>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Chip color="primary" label={`Records: ${data?.count || 0}`} />
                <Chip color="success" label={`Ladies: ${data?.totalLadies || 0}`} />
                <Chip color="info" label={`Gents: ${data?.totalGents || 0}`} />
                <Chip label={`Total Workers: ${data?.totalWorkers || 0}`} />
              </Stack>

              <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <Typography variant="subtitle2" fontWeight={700} mb={1}>
                  Village-wise Totals
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {(data?.villageTotals || []).length === 0 ? (
                    <Typography variant="body2" color="text.secondary">No approved attendance records yet.</Typography>
                  ) : (
                    data.villageTotals.map((v) => (
                      <Chip key={v.villageName} variant="outlined" label={`${v.villageName}: ${v.count}`} />
                    ))
                  )}
                </Stack>
              </Paper>

              <Stack spacing={1}>
                {(data?.records || []).map((r) => (
                  <Paper key={r._id} variant="outlined" sx={{ p: 1.25, borderRadius: 1.5 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                      <Typography fontWeight={700}>
                        {r.date} ·{" "}
                        {r.section === "primary"
                          ? "Primary (प्रायमरी)"
                          : r.section === "machine" || r.category === "mothi_mule_machine"
                            ? "मशीन"
                            : "Secondary (गड)"}
                        {r.gadName ? ` · ${r.gadName}` : ""}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {r.category === "mothi_mule_machine"
                          ? `एकूण मुले: ${r.totalMule ?? r.totalGents} · मशीन लेडीज: ${r.machineLadies ?? r.totalLadies} · Total: ${r.totalWorkers}`
                          : `Ladies: ${r.totalLadies} · Gents: ${r.totalGents} · Total: ${r.totalWorkers}`}
                      </Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {(r.villages || []).map((v) => `${v.villageName} (${v.count})`).join(", ")}
                    </Typography>
                  </Paper>
                ))}
              </Stack>
            </>
          )}
        </Stack>
    </>
  );

  if (embedded) {
    return <Box>{body}</Box>;
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Stack direction="row" alignItems="center" spacing={1}>
          <GroupsIcon sx={{ color: "#2563eb" }} />
          <Typography fontWeight={800}>Village Attendance Summary</Typography>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>{body}</DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
