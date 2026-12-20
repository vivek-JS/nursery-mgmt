import React, { useState } from "react"
import {
  Typography,
  Stack,
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  CircularProgress,
  IconButton,
  Tooltip,
} from "@mui/material"
import AccessTimeIcon from "@mui/icons-material/AccessTime"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import SowBatchMortalityButton from "./SowBatchMortalityButton"
import SowBatchIrrelevantButton, { IrrelevantChip } from "./SowBatchIrrelevantButton"
import { SowEntryCoverCell } from "./SowEntryCoverOrders"
import { VIRTUAL_COLS, VirtualOrdersDialog, VirtualSowingCells } from "./VirtualSowingCells"
import {
  coverOf,
  excessOf,
  expectedReadyOf,
  fmtNum,
  mortalityOf,
  readyDateLabel,
  remainingOutOf,
  sowDateLabel,
  reserveOf,
} from "./sowingEntryMeta"

export const COLUMNS = [
  { id: "plant", label: "Plant", align: "left" },
  { id: "sowingId", label: "Sowing ID", align: "left" },
  { id: "sowDate", label: "Sow date", align: "left" },
  { id: "readyDate", label: "Ready date", align: "left" },
  { id: "out", label: "Out", align: "right", title: "Already dispatched from this sowing" },
  { id: "remaining", label: "Rem", align: "right", title: "Still here = exp. ready − out" },
  { id: "plants", label: "Sowed", align: "right" },
  { id: "received", label: "Received", align: "right", title: "Plants that arrived on trucks. Sowed stays the order." },
  { id: "expectedReady", label: "Exp. ready", align: "right", title: "Sowed − mortality" },
  { id: "cover", label: "Cover", align: "right", title: "Covered / exp. ready" },
  { id: "excess", label: "Excess", align: "right", title: "Expected ready − cover − out covered elsewhere + cover that left from another sowing" },
  { id: "mortality", label: "Exp. mortality", align: "right" },
]

function varietyTag(name) {
  const key = String(name || "").toLowerCase().replace(/[\s_-]+/g, "")
  if (key === "pandurang") return { label: "Pandurang", bg: "#dbeafe", color: "#1d4ed8", border: "#93c5fd" }
  if (key === "gh15") return { label: "GH15", bg: "#fce7f3", color: "#9d174d", border: "#f9a8d4" }
  if (key === "taiwan") return { label: "Taiwan", bg: "#ecfdf5", color: "#047857", border: "#6ee7b7" }
  if (key === "ghtaiwan") return { label: "GH Taiwan", bg: "#fff7ed", color: "#c2410c", border: "#fdba74" }
  return null
}

function VarietyTag({ name }) {
  const tag = varietyTag(name)
  if (!tag) return null
  return (
    <span
      style={{
        marginLeft: 6,
        display: "inline-flex",
        verticalAlign: "middle",
        background: tag.bg,
        color: tag.color,
        border: `1px solid ${tag.border}`,
        borderRadius: 999,
        padding: "1px 7px",
        fontSize: 10,
        fontWeight: 800,
        letterSpacing: 0.2,
      }}
    >
      {tag.label}
    </span>
  )
}

const gridCell = {
  borderRight: "1px solid #d1fae5",
  borderBottom: "1px solid #e2e8f0",
  fontSize: 12.5,
  py: 0.85,
  px: 1.15,
  whiteSpace: "nowrap",
  color: "#134e4a",
}

const COL_TINT = {
  sowDate: "#ecfdf5",
  readyDate: "#eef2ff",
  sowingId: "#eff6ff",
  out: "#fdf4ff",
  remaining: "#f0fdfa",
  plants: "#fffbeb",
  received: "#fff7ed",
  expectedReady: "#eef2ff",
  cover: "#ecfdf5",
  excess: "#fff7ed",
  mortality: "#fff1f2",
}

const FORMULA_COLS = [
  {
    id: "coveredOutFromThis",
    label: "Out · this",
    title: "Dispatched from this sowing, and the cover is on this sowing. Already inside Cover.",
  },
  {
    id: "otherOrderOut",
    label: "Out · other",
    title: "Dispatched from this sowing. The cover is on another sowing. Taken off Excess.",
  },
  {
    id: "coveredOutFromOther",
    label: "Cover · other",
    title: "Covered on this sowing, dispatched from another sowing. Added back to Excess.",
  },
]

const headCell = {
  ...gridCell,
  fontWeight: 800,
  letterSpacing: 0.2,
  color: "#ecfeff",
  bgcolor: "#0f766e",
  borderBottom: "2px solid #115e59",
  borderRight: "1px solid rgba(255,255,255,0.12)",
  position: "sticky",
  top: 0,
  zIndex: 2,
  "& .MuiTableSortLabel-root": { color: "#ecfeff" },
  "& .MuiTableSortLabel-root.Mui-active": { color: "#fff" },
  "& .MuiTableSortLabel-icon": { color: "#99f6e4 !important" },
}

function receivedOf(row) {
  const pending = row?.readyPlantsPending === true || row?.readyPlantsReceived === false
  const n = Math.max(0, Math.floor(Number(row?.plantsReceived) || 0))
  if (pending || (row?.readyPlants === true && n > 0)) return n
  return null
}

function formulaQty(row, key) {
  const n = Math.max(0, Math.floor(Number(row?.[key]) || 0))
  return n > 0 ? fmtNum(n) : "—"
}

function excessTipLine(label, value, hint) {
  return (
    <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ fontSize: 12, lineHeight: 1.55 }}>
      <span>
        {label}
        {hint ? <span style={{ opacity: 0.65 }}> · {hint}</span> : null}
      </span>
      <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 800 }}>{value}</span>
    </Stack>
  )
}

function ExcessTip({ row, ready }) {
  const sowed = Number(row?.sowedQuantity) || Number(row?.affectedSlot?.batchPlantsSowed) || 0
  const mort = mortalityOf(row)
  const cover = coverOf(row)
  const outThis = Math.max(0, Math.floor(Number(row?.coveredOutFromThis) || 0))
  const outOther = Math.max(0, Math.floor(Number(row?.otherOrderOut) || 0))
  const coverOther = Math.max(0, Math.floor(Number(row?.coveredOutFromOther) || 0))
  const excess =
    row?.formulaExcess == null
      ? ready == null
        ? null
        : ready - cover - outOther + coverOther
      : Math.trunc(Number(row.formulaExcess) || 0)
  return (
    <Box sx={{ minWidth: 220 }}>
      {excessTipLine("Sowed", fmtNum(sowed))}
      {excessTipLine("Mortality", mort == null ? "—" : `− ${fmtNum(mort)}`)}
      {excessTipLine("Expected ready", ready == null ? "—" : fmtNum(ready))}
      {excessTipLine("Cover", `− ${fmtNum(cover)}`)}
      {excessTipLine("Out · this", fmtNum(outThis), "already in cover")}
      {excessTipLine("Out · other", `− ${fmtNum(outOther)}`)}
      {excessTipLine("Cover · other", `+ ${fmtNum(coverOther)}`)}
      <Stack
        direction="row"
        justifyContent="space-between"
        sx={{ mt: 0.6, pt: 0.6, borderTop: "1px solid rgba(255,255,255,0.22)", fontWeight: 900 }}
      >
        <span>Excess</span>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{excess == null ? "—" : fmtNum(excess)}</span>
      </Stack>
    </Box>
  )
}

function FormulaCells({ row, cellSx }) {
  const cells = [
    { key: "coveredOutFromThis", color: "#7e22ce" },
    { key: "otherOrderOut", color: "#9a3412" },
    { key: "coveredOutFromOther", color: "#047857" },
  ]
  return (
    <>
      {cells.map((cell) => {
        const text = formulaQty(row, cell.key)
        return (
          <TableCell
            key={cell.key}
            sx={{
              ...cellSx,
              fontWeight: 900,
              bgcolor: "#f0fdfa",
              color: text === "—" ? "#94a3b8" : cell.color,
              fontVariantNumeric: "tabular-nums",
            }}
            align="right"
          >
            {text}
          </TableCell>
        )
      })}
    </>
  )
}

export default function CompletedSowingEntriesGrid({
  scrollRef,
  sentinelRef,
  rows,
  itemsLength,
  total,
  hasMore,
  loadingMore,
  sortKey,
  sortDir,
  onToggleSort,
  onOpenDetail,
  onOpenCover,
  onOpenOut,
  onOpenLog,
  onEdit,
  onMortalityDone,
  onIrrelevantDone,
  bedExcess = false,
}) {
  const [virtualOrders, setVirtualOrders] = useState(null)
  const extraCols = bedExcess ? FORMULA_COLS : VIRTUAL_COLS
  const colSpan = COLUMNS.length + extraCols.length + 1

  return (
    <>
    <TableContainer
      ref={scrollRef}
      sx={{
        maxHeight: "68vh",
        borderRadius: 2,
        border: "1px solid #99f6e4",
        boxShadow: "inset 0 0 0 1px rgba(15,118,110,0.06)",
        background: "linear-gradient(180deg, #f0fdfa 0%, #ffffff 80px)",
      }}
    >
      <Table size="small" stickyHeader sx={{ borderCollapse: "separate", borderSpacing: 0 }}>
        <TableHead>
          <TableRow>
            {COLUMNS.map((col) => (
              <TableCell
                key={col.id}
                align={col.align}
                title={col.title || undefined}
                sortDirection={sortKey === col.id ? sortDir : false}
                sx={headCell}
              >
                <TableSortLabel
                  active={sortKey === col.id}
                  direction={sortKey === col.id ? sortDir : "asc"}
                  onClick={() => onToggleSort(col.id)}
                >
                  {col.label}
                </TableSortLabel>
              </TableCell>
            ))}
            {extraCols.map((col) => (
              <TableCell key={col.id} align="right" title={col.title || undefined} sx={{ ...headCell, bgcolor: "#115e59" }}>
                {col.label}
              </TableCell>
            ))}
            <TableCell align="center" sx={{ ...headCell, width: 96 }} />
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, idx) => {
            const readyQty = expectedReadyOf(row)
            const outQty = Math.max(0, Math.floor(Number(row?.dispatchedPlants) || 0))
            const remQty = remainingOutOf(row, readyQty)
            return (
            <TableRow
              key={row._id || row.requestNumber}
              hover
              sx={{
                cursor: "pointer",
                bgcolor: idx % 2 === 0 ? "#ffffff" : "#f0fdfa",
                transition: "background 0.15s ease",
                "&:hover": { bgcolor: "#ccfbf1" },
              }}
              onClick={() => onOpenDetail(row)}
            >
              <TableCell sx={{ ...gridCell, bgcolor: idx % 2 === 0 ? "#fff" : "#f7fee7", fontWeight: 800 }}>
                {row.subtypeName || row.plantName}
                {row.nurseryCode ? ` ${row.nurseryCode}` : ""}
                {bedExcess ? <VarietyTag name={row.subtypeName} /> : null}
                {row.subtypeName && row.plantName ? (
                  <Typography component="span" sx={{ color: "#64748b", fontWeight: 600 }}>
                    {" "}
                    · {row.plantName}
                  </Typography>
                ) : null}
                {row.isIrrelevant || row.affectedSlot?.isIrrelevant ? (
                  <span style={{ marginLeft: 6, display: "inline-flex", verticalAlign: "middle" }}>
                    <IrrelevantChip irrelevant />
                  </span>
                ) : null}
                {(row.readyPlantsPending || row.readyPlantsReceived === false) && (
                  <span
                    style={{
                      marginLeft: 6,
                      display: "inline-flex",
                      verticalAlign: "middle",
                      background: "#ffedd5",
                      color: "#c2410c",
                      border: "1px solid #fdba74",
                      borderRadius: 999,
                      padding: "1px 7px",
                      fontSize: 10,
                      fontWeight: 800,
                      letterSpacing: 0.2,
                    }}
                  >
                    Pending received
                  </span>
                )}
              </TableCell>
              <TableCell
                sx={{
                  ...gridCell,
                  bgcolor: COL_TINT.sowingId,
                  fontFamily: "ui-monospace, Menlo, monospace",
                  fontWeight: 800,
                  fontSize: 11.5,
                  color: "#1d4ed8",
                }}
              >
                {row.requestNumber || "—"}
              </TableCell>
              <TableCell sx={{ ...gridCell, bgcolor: COL_TINT.sowDate, fontWeight: 800, color: "#047857" }}>
                {sowDateLabel(row)}
              </TableCell>
              <TableCell sx={{ ...gridCell, bgcolor: COL_TINT.readyDate, fontWeight: 800, color: "#3730a3" }}>
                {readyDateLabel(row)}
              </TableCell>
              <TableCell
                sx={{
                  ...gridCell,
                  bgcolor: COL_TINT.out,
                  fontWeight: 900,
                  color: outQty > 0 ? "#7e22ce" : "#94a3b8",
                  fontVariantNumeric: "tabular-nums",
                  cursor: outQty > 0 ? "pointer" : "default",
                  textDecoration: outQty > 0 ? "underline" : "none",
                }}
                align="right"
                title="Orders that left this sowing"
                onClick={(e) => {
                  e.stopPropagation()
                  if (outQty < 1) return
                  onOpenOut?.({
                    row,
                    title: row.requestNumber || row.sowingName || "",
                    sowingId: row.requestNumber || "",
                    sowDate: row.sowingDate || row.sowingCompletedDate || null,
                  })
                }}
              >
                {outQty > 0 ? fmtNum(outQty) : "—"}
              </TableCell>
              <TableCell
                sx={{
                  ...gridCell,
                  bgcolor: COL_TINT.remaining,
                  fontWeight: 900,
                  color: remQty != null ? "#0f766e" : "#94a3b8",
                  fontVariantNumeric: "tabular-nums",
                }}
                align="right"
                title="Still here = exp. ready − out"
              >
                {remQty == null ? "—" : fmtNum(remQty)}
              </TableCell>
              <TableCell sx={{ ...gridCell, bgcolor: COL_TINT.plants, fontWeight: 900, color: "#b45309" }} align="right">
                {row.sowedQuantity ?? "—"}
              </TableCell>
              <TableCell
                sx={{
                  ...gridCell,
                  bgcolor: COL_TINT.received,
                  fontWeight: 900,
                  color: receivedOf(row) == null ? "#94a3b8" : "#c2410c",
                  fontVariantNumeric: "tabular-nums",
                }}
                align="right"
                title="Trucks received. The sowing stays pending until Received complete."
              >
                {receivedOf(row) == null ? "—" : fmtNum(receivedOf(row))}
              </TableCell>
              <TableCell
                sx={{
                  ...gridCell,
                  bgcolor: COL_TINT.expectedReady,
                  fontWeight: 900,
                  color: readyQty != null ? "#3730a3" : "#94a3b8",
                  fontVariantNumeric: "tabular-nums",
                }}
                align="right"
                title="Sowed − mortality"
              >
                {readyQty == null ? "—" : fmtNum(readyQty)}
              </TableCell>
              <TableCell
                sx={{
                  ...gridCell,
                  bgcolor: COL_TINT.cover,
                  whiteSpace: "normal",
                  cursor: coverOf(row) > 0 || (row.linkedOrders || []).length || (row.linkedOrderIds || []).length
                    ? "pointer"
                    : "default",
                }}
                align="right"
                onClick={(e) => {
                  e.stopPropagation()
                  if (!(coverOf(row) > 0 || (row.linkedOrders || []).length || (row.linkedOrderIds || []).length)) {
                    return
                  }
                  onOpenCover({
                    anchor: e.currentTarget,
                    orders: row.linkedOrders || [],
                    title: row.requestNumber || "",
                    sowingId: row.requestNumber || "",
                    sowDate: row.sowingDate || row.sowingCompletedDate || null,
                    row,
                  })
                }}
              >
                <SowEntryCoverCell
                  orders={row.linkedOrders || []}
                  coverPlants={coverOf(row)}
                  poolPlants={readyQty}
                />
              </TableCell>
              <TableCell
                sx={{
                  ...gridCell,
                  bgcolor: COL_TINT.excess,
                  fontWeight: 900,
                  color: bedExcess
                    ? Number(row.formulaExcess) > 0
                      ? "#c2410c"
                      : Number(row.formulaExcess) < 0
                        ? "#be123c"
                        : "#94a3b8"
                    : excessOf(row) > 0
                      ? "#c2410c"
                      : "#94a3b8",
                  cursor: bedExcess ? "help" : "default",
                }}
                align="right"
                onClick={(e) => {
                  if (bedExcess) e.stopPropagation()
                }}
              >
                {bedExcess ? (
                  <Tooltip
                    placement="left"
                    arrow
                    enterDelay={200}
                    title={<ExcessTip row={row} ready={readyQty} />}
                    slotProps={{
                      tooltip: {
                        sx: { bgcolor: "#0f172a", color: "#f8fafc", px: 1.25, py: 1, maxWidth: 320 },
                      },
                      arrow: { sx: { color: "#0f172a" } },
                    }}
                  >
                    <span>
                      {row.formulaExcess == null ? "—" : fmtNum(row.formulaExcess)}
                    </span>
                  </Tooltip>
                ) : excessOf(row) > 0 ? (
                  fmtNum(excessOf(row))
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell
                sx={{ ...gridCell, bgcolor: COL_TINT.mortality, fontWeight: 800, color: "#be123c", fontVariantNumeric: "tabular-nums" }}
                align="right"
              >
                {mortalityOf(row) == null ? "—" : fmtNum(mortalityOf(row))}
              </TableCell>
              {bedExcess ? (
                <FormulaCells row={row} cellSx={gridCell} />
              ) : (
                <VirtualSowingCells
                  row={row}
                  cellSx={gridCell}
                  onOpenVirtual={setVirtualOrders}
                />
              )}
              <TableCell sx={{ ...gridCell, px: 0.25 }} align="center" onClick={(e) => e.stopPropagation()}>
                <Stack direction="row" spacing={0} justifyContent="center" alignItems="center">
                  <Tooltip title="Edit entry">
                    <IconButton
                      size="small"
                      onClick={() => onEdit?.(row)}
                      sx={{ p: 0.25, color: "#0f766e" }}
                      aria-label="Edit entry"
                    >
                      <EditOutlinedIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Change log">
                    <IconButton
                      size="small"
                      onClick={() => onOpenLog(row)}
                      sx={{ p: 0.25, color: "#0f766e" }}
                      aria-label="Change log"
                    >
                      <AccessTimeIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Tooltip>
                  <SowBatchMortalityButton
                    slotId={row.affectedSlot?.slotId}
                    batchId={row.affectedSlot?.batchId}
                    mortality={reserveOf(row)}
                    released={Boolean(row.affectedSlot?.noMortalityReserve)}
                    irrelevant={Boolean(row.isIrrelevant || row.affectedSlot?.isIrrelevant)}
                    onDone={onMortalityDone}
                  />
                  <SowBatchIrrelevantButton
                    slotId={row.affectedSlot?.slotId}
                    batchId={row.affectedSlot?.batchId}
                    isIrrelevant={Boolean(row.isIrrelevant || row.affectedSlot?.isIrrelevant)}
                    onDone={onIrrelevantDone || onMortalityDone}
                  />
                </Stack>
              </TableCell>
            </TableRow>
            )
          })}
          <TableRow ref={sentinelRef}>
            <TableCell colSpan={colSpan} sx={{ border: 0, py: 1.5, textAlign: "center", bgcolor: "#f8fffc" }}>
              {loadingMore ? (
                <CircularProgress size={22} sx={{ color: "#0f766e" }} />
              ) : hasMore ? (
                <Typography variant="caption" color="text.secondary" fontWeight={700}>
                  Scroll for more · {itemsLength} of {total}
                </Typography>
              ) : (
                <Typography variant="caption" sx={{ color: "#0f766e", fontWeight: 800 }}>
                  {total} entries
                </Typography>
              )}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>
    {bedExcess ? null : <VirtualOrdersDialog state={virtualOrders} onClose={() => setVirtualOrders(null)} />}
    </>
  )
}
