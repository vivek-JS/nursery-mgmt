import React from "react"
import { Box, Typography, Stack, Chip, IconButton, Drawer, Button } from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import PrintIcon from "@mui/icons-material/Print"
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline"
import AccessTimeIcon from "@mui/icons-material/AccessTime"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import DrawerExportButton from "components/DrawerExportButton"
import { clock12, durationLabel } from "./MachineTimeField"
import SowBatchIrrelevantButton, { IrrelevantChip } from "./SowBatchIrrelevantButton"
import SowBatchMortalityButton from "./SowBatchMortalityButton"
import SowingEntryEventHistory from "./SowingEntryEventHistory"
import MixInflowNote from "./MixInflowNote"
import { requestOrderSowLine } from "./requestOrderSowLine"
import { OrderCoverCard } from "./SowEntryCoverOrders"
import {
  addedByOf,
  coverOf,
  excessOf,
  fmtAdded,
  fmtDate,
  fmtDay,
  readyDateLabel,
  sowDateLabel,
  fmtNum,
  fmtPkt,
  fmtTime,
  mortalityOf,
  reserveOf,
  sowBatchOf,
  traysOf,
} from "./sowingEntryMeta"

function Stat({ label, value, tone }) {
  return (
    <Box sx={{ px: 1, py: 0.85, borderRadius: 2, bgcolor: tone.bg, border: `1px solid ${tone.border}` }}>
      <Typography sx={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: tone.muted }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: 18, fontWeight: 900, lineHeight: 1.15, color: tone.fg, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </Typography>
    </Box>
  )
}

function coverChip(off) {
  if (off == null || off === 0) return null
  if (off > 0) return { label: `+${off}d`, bg: "#fef3c7", fg: "#92400e" }
  return { label: `${off}d`, bg: "#fef3c7", fg: "#92400e" }
}

function factLine(parts) {
  return parts.filter(Boolean).join(" · ")
}

export default function SowingEntryDetailDrawer({
  detail,
  onClose,
  onPrint,
  onOpenSlot,
  onDestroy,
  onEdit,
  onMortalityDone,
  onOpenLog,
  readOnly = false,
}) {
  if (!detail) return null

  const sowedN = Number(detail.sowedQuantity) || 0
  const coverN = coverOf(detail)
  const excessN = excessOf(detail)
  const mortality = mortalityOf(detail)
  const ladies = Number(detail.laboursLadies) || 0
  const gents = Number(detail.laboursGents) || 0
  const issued = Number(detail.packetsIssued ?? detail.packetsRequested) || 0
  const used = Number(detail.packetsUsed) || 0
  const returned = Number(detail.packetsReturned) || 0
  const notes = String(detail.completionNotes || "").trim()
  const orders = detail.linkedOrders || []
  const events = [...(detail.completionEvents || [])].reverse()
  const photos = detail.completionPhotos || []
  const slotLabel = String(detail.affectedSlot?.label || "").trim()
  const batch = sowBatchOf(detail)
  const destroyed = Number(detail.affectedSlot?.batchDestroyedPlants) || 0
  const added = addedByOf(detail)
  const facts = factLine([
    traysOf(detail) ? `${fmtNum(traysOf(detail))} trays` : null,
    ladies + gents > 0 ? `L${ladies} G${gents}` : null,
    detail.machineStartTime && detail.machineEndTime
      ? `${clock12(detail.machineStartTime)}–${clock12(detail.machineEndTime)}${
          detail.machineMinutes ? ` ${durationLabel(detail.machineMinutes)}` : ""
        }`
      : null,
    used || returned || issued ? `${fmtPkt(used)} used${returned ? ` · ${fmtPkt(returned)} back` : ""}` : null,
    detail.batchNumber || null,
  ])

  return (
    <Drawer
      anchor="right"
      open
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", sm: 400 },
          bgcolor: "#f7f4ef",
        },
      }}
    >
      <Box sx={{ px: 2, pt: 1.75, pb: 1, position: "sticky", top: 0, zIndex: 2, bgcolor: "#f7f4ef" }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 22, fontWeight: 900, color: "#0f291e", letterSpacing: "-0.03em", lineHeight: 1.1 }}>
              {detail.plantName}
            </Typography>
            <Typography sx={{ mt: 0.25, fontSize: 13, fontWeight: 800, color: "#44403c" }}>
              {factLine([detail.subtypeName, detail.shedName])}
            </Typography>
            {detail.requestNumber ? (
              <Chip
                size="small"
                label={detail.requestNumber}
                sx={{
                  mt: 0.65,
                  height: 24,
                  fontWeight: 800,
                  fontSize: 12,
                  fontFamily: "ui-monospace, Menlo, monospace",
                  bgcolor: "#ecfdf5",
                  color: "#047857",
                  border: "1px solid #a7f3d0",
                }}
              />
            ) : null}
            {detail.isMixBatch ? <MixInflowNote inflows={detail.mixInflows} /> : null}
            {detail.entryCount > 1 ? (
              <Typography sx={{ mt: 0.45, fontSize: 12, fontWeight: 700, color: "#78716c" }}>
                Entry {detail.entryNo}/{detail.entryCount}
              </Typography>
            ) : null}
          </Box>
          <Stack direction="row" spacing={0.15}>
            {readOnly ? null : (
              <IconButton onClick={() => onEdit?.(detail)} sx={{ color: "#0f766e" }} aria-label="Edit entry" size="small">
                <EditOutlinedIcon />
              </IconButton>
            )}
            {readOnly ? null : (
              <IconButton onClick={() => onOpenLog?.(detail)} sx={{ color: "#0f766e" }} aria-label="Change log" size="small">
                <AccessTimeIcon />
              </IconButton>
            )}
            <DrawerExportButton
              fileName={`sowing-entry-${detail.requestNumber || ""}`}
              getSheets={() => [
                {
                  title: "Sowing entry",
                  headers: ["Request", "Plant", "Subtype", "Shed", "Batch", "Sow date", "Ready date", "Sowed", "Cover", "Excess", "Mortality", "Trays", "Packets used", "Packets returned", "Added by", "Notes"],
                  rows: [[
                    detail.requestNumber,
                    detail.plantName,
                    detail.subtypeName,
                    detail.shedName,
                    detail.batchNumber,
                    sowDateLabel(detail),
                    readyDateLabel(detail),
                    sowedN,
                    coverN,
                    excessN,
                    mortality ?? "",
                    traysOf(detail),
                    Number(fmtPkt(used)),
                    Number(fmtPkt(returned)),
                    added,
                    detail.completionNotes,
                  ]],
                },
                {
                  title: "Orders covered",
                  headers: ["Order", "Farmer", "Plants", "Delivery", "Offset"],
                  rows: orders.map((o) => [o.orderNumber, o.farmerName, requestOrderSowLine(o), o.deliveryDate ? fmtDay(o.deliveryDate) : "", o.coverOffsetDays]),
                },
                {
                  title: "Event history",
                  headers: ["Event", "Quantity", "Unit", "Message", "At"],
                  rows: (detail.completionEvents || []).map((ev) => [ev.type, ev.quantity, ev.unit, ev.message, fmtDate(ev.at)]),
                },
              ]}
            />
            <IconButton onClick={onClose} sx={{ color: "#44403c" }} size="small">
              <CloseIcon />
            </IconButton>
          </Stack>
        </Stack>
      </Box>

      <Box sx={{ px: 2, pb: 2.5 }}>
        <Typography sx={{ mb: 1, fontSize: 15, fontWeight: 900, color: "#0f291e" }}>
          {String(detail.sowingName || "").trim() ? (
            sowDateLabel(detail)
          ) : (
            <>
              {sowDateLabel(detail)}
              <Box component="span" sx={{ color: "#a8a29e", mx: 0.6 }}>→</Box>
              {readyDateLabel(detail)}
            </>
          )}
        </Typography>

        <Box
          sx={{
            mb: 1.25,
            px: 1.15,
            py: 0.9,
            borderRadius: 2,
            bgcolor: "#fff",
            border: "1px solid #e7e5e4",
          }}
        >
          <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap" useFlexGap>
            <Box>
              <Typography sx={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "#a8a29e" }}>
                Added by
              </Typography>
              <Typography sx={{ fontSize: 14, fontWeight: 900, color: "#5b21b6" }}>
                {added || "—"}
              </Typography>
            </Box>
            <Box sx={{ textAlign: "right" }}>
              <Typography sx={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "#a8a29e" }}>
                Date added
              </Typography>
              <Typography sx={{ fontSize: 13.5, fontWeight: 800, color: "#1d4ed8" }}>
                {fmtAdded(detail.createdAt)}
              </Typography>
              {fmtTime(detail.createdAt) ? (
                <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: "#78716c" }}>
                  {fmtTime(detail.createdAt)}
                </Typography>
              ) : null}
            </Box>
          </Stack>
        </Box>

        <Box sx={{ display: "grid", gridTemplateColumns: excessN > 0 ? "1fr 1fr 1fr" : "1fr 1fr", gap: 0.75, mb: 1 }}>
          <Stat label="Sowed" value={fmtNum(sowedN)} tone={{ bg: "#fffbeb", border: "#fde68a", fg: "#b45309", muted: "#d97706" }} />
          <Stat label="Cover" value={fmtNum(coverN)} tone={{ bg: "#ecfdf5", border: "#a7f3d0", fg: "#047857", muted: "#059669" }} />
          {excessN > 0 ? (
            <Stat label="Excess" value={fmtNum(excessN)} tone={{ bg: "#fff7ed", border: "#fed7aa", fg: "#c2410c", muted: "#ea580c" }} />
          ) : null}
        </Box>
        {mortality != null ? (
          <Typography sx={{ mb: 1, fontSize: 12.5, fontWeight: 700, color: "#be123c" }}>
            Exp. mortality {fmtNum(mortality)}
            {destroyed > 0 ? ` · destroyed ${fmtNum(destroyed)}` : ""}
          </Typography>
        ) : null}
        {facts ? (
          <Typography sx={{ mb: 1.25, fontSize: 12.5, fontWeight: 700, color: "#57534e", lineHeight: 1.4 }}>{facts}</Typography>
        ) : null}

        {!readOnly && detail.affectedSlot ? (
          <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap mb={1.5}>
            {slotLabel ? (
              <Chip
                size="small"
                clickable
                label={slotLabel}
                onClick={(e) => onOpenSlot?.(e, detail)}
                sx={{ height: 22, fontWeight: 800, bgcolor: "#ecfdf5", color: "#065f46" }}
              />
            ) : null}
            <IrrelevantChip irrelevant={detail.isIrrelevant || detail.affectedSlot?.isIrrelevant} />
            <SowBatchMortalityButton
              slotId={detail.affectedSlot?.slotId}
              batchId={detail.affectedSlot?.batchId}
              mortality={reserveOf(detail)}
              released={Boolean(detail.affectedSlot?.noMortalityReserve)}
              irrelevant={Boolean(detail.isIrrelevant || detail.affectedSlot?.isIrrelevant)}
              onDone={onMortalityDone}
            />
            <SowBatchIrrelevantButton
              slotId={detail.affectedSlot?.slotId}
              batchId={detail.affectedSlot?.batchId}
              isIrrelevant={Boolean(detail.isIrrelevant || detail.affectedSlot?.isIrrelevant)}
              onDone={onMortalityDone}
            />
            <Button
              size="small"
              onClick={() => onEdit?.(detail)}
              startIcon={<EditOutlinedIcon sx={{ fontSize: 16 }} />}
              sx={{ textTransform: "none", fontWeight: 800, minWidth: 0, color: "#0f766e" }}
            >
              Edit
            </Button>
            {batch.plantsLeft > 0 ? (
              <Button
                size="small"
                color="error"
                onClick={() => onDestroy?.(batch)}
                startIcon={<DeleteOutlineIcon sx={{ fontSize: 16 }} />}
                sx={{ textTransform: "none", fontWeight: 800, minWidth: 0 }}
              >
                Destroy
              </Button>
            ) : null}
          </Stack>
        ) : null}

        {notes ? (
          <Typography sx={{ mb: 1.5, fontSize: 12.5, fontWeight: 600, color: "#57534e" }}>{notes}</Typography>
        ) : null}

        {detail.isExcess && !orders.length ? (
          <Typography sx={{ mb: 1.25, fontSize: 13, fontWeight: 700, color: "#92400e" }}>Excess sowing — no orders in window.</Typography>
        ) : null}

        {detail.ordersLoading && !orders.length ? (
          <Typography sx={{ mb: 1.25, fontSize: 13, fontWeight: 700, color: "#78716c" }}>
            Loading linked orders…
          </Typography>
        ) : null}

        {orders.length ? (
          <Box mb={1.75}>
            <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "#78716c", mb: 0.75 }}>
              Orders · {orders.length}
            </Typography>
            <Stack spacing={1}>
              {orders.map((o) => {
                const chip = coverChip(o.coverOffsetDays)
                return (
                  <Box key={String(o.orderId)}>
                    <OrderCoverCard
                      order={o}
                      sowLabel={detail.requestNumber}
                      sowDate={detail.sowingDate || detail.sowingCompletedDate}
                      compact
                    />
                    {chip ? (
                      <Typography sx={{ mt: 0.35, px: 0.25, fontSize: 11, fontWeight: 700, color: "#92400e" }}>
                        Ready vs delivery {chip.label}
                      </Typography>
                    ) : null}
                  </Box>
                )
              })}
            </Stack>
          </Box>
        ) : null}

        <SowingEntryEventHistory events={events} />

        {photos.length ? (
          <Stack direction="row" flexWrap="wrap" gap={1} mb={1.5}>
            {photos.map((p, i) => (
              <Box
                key={p.url || i}
                component="a"
                href={p.url}
                target="_blank"
                rel="noreferrer"
                sx={{ width: 72, height: 72, borderRadius: 1.5, overflow: "hidden", border: "1px solid #e7e5e4", display: "block" }}
              >
                <Box component="img" src={p.url} alt="" sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </Box>
            ))}
          </Stack>
        ) : null}

        <Button
          fullWidth
          variant="contained"
          startIcon={<PrintIcon />}
          onClick={() => onPrint?.(detail)}
          sx={{ textTransform: "none", fontWeight: 800, borderRadius: 2, bgcolor: "#0f766e", "&:hover": { bgcolor: "#115e59" } }}
        >
          Print PDF
        </Button>
      </Box>
    </Drawer>
  )
}
