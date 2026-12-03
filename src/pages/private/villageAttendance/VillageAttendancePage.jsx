import React, { useState } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import GroupsIcon from "@mui/icons-material/Groups";
import ContentPasteGoIcon from "@mui/icons-material/ContentPasteGo";
import PasteVillageAttendanceDialog from "./PasteVillageAttendanceDialog";
import WhatsAppPendingVillageAttendanceDialog from "./WhatsAppPendingVillageAttendanceDialog";
import VillageAttendanceSummaryDialog from "./VillageAttendanceSummaryDialog";

export default function VillageAttendancePage() {
  const [pasteOpen, setPasteOpen] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const bump = () => setRefreshToken((n) => n + 1);

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1100, mx: "auto" }}>
      <Stack direction="row" alignItems="center" spacing={1} mb={0.5}>
        <GroupsIcon sx={{ color: "#2563eb" }} />
        <Typography variant="h5" fontWeight={800}>
          Village Attendance
        </Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Primary (प्रायमरी) and Secondary Gad (गड) attendance from WhatsApp or a pasted message.
        Approve a pending slip, then it appears in the village-wise summary below.
      </Typography>
      <Button
        variant="contained"
        startIcon={<ContentPasteGoIcon />}
        onClick={() => setPasteOpen(true)}
        sx={{ textTransform: "none", fontWeight: 800, mb: 2 }}
      >
        Record from Message
      </Button>

      <VillageAttendanceSummaryDialog open refreshToken={refreshToken} embedded />

      <PasteVillageAttendanceDialog
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        onParsed={bump}
      />
      <WhatsAppPendingVillageAttendanceDialog refreshToken={refreshToken} onApproved={bump} />
    </Box>
  );
}
