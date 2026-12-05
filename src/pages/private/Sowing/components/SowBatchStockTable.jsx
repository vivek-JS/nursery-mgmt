import React, { useMemo, useState } from "react"
import { Box, Chip, Stack, Typography } from "@mui/material"
import SowBatchStockChangePanel from "./SowBatchStockChangePanel"
import SowBatchIrrelevantButton, { IrrelevantChip } from "./SowBatchIrrelevantButton"
import { plantLetter } from "./plantLetter"
import { coverBalance, groupStockBatches, shortReadyLabel } from "./sowBatchStockGroups"

const C = {
  ink: "#0f172a",
  muted: "#64748b",
  line: "#cfe7e3",
  head: "#0f766e",
  excess: "#15803d",
  red: "#991b1b",
  redBg: "#fca5a5",
}

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN")

export default function SowBatchStockTable({ rows, gaps = null, onOpenOrder, onIrrelevantChange }) {
  const groups = useMemo(() => groupStockBatches(rows, gaps), [rows, gaps])
  const [openDate, setOpenDate] = useState("")
  const [openBatch, setOpenBatch] = useState("")
  const totals = groups.reduce(
    (sum, plant) => {
      for (const variety of plant.varieties) {
        const cover = coverBalance(variety.dates, plant.plantName)
        sum.excess += variety.excess
        sum.short += cover.gapShort
        sum.progress += variety.dates.reduce((inner, date) => inner + (Number(date.inProgressPlants) || 0), 0)
      }
      return sum
    },
    { excess: 0, short: 0, progress: 0 }
  )

  return (
    <Box
      sx={{
        maxHeight: "68vh",
        overflow: "auto",
        border: `1px solid ${C.line}`,
        borderRadius: 2.5,
        bgcolor: "#fff",
        boxShadow: "0 8px 24px rgba(15,118,110,0.08)",
      }}
    >
      {!groups.length ? (
        <Typography sx={{ textAlign: "center", py: 4, color: C.muted, fontWeight: 700 }}>
          No sowing batches match this filter.
        </Typography>
      ) : null}
      {groups.map((plant) => {
        const letter = plantLetter(plant.plantName)
        return (
          <Box key={plant.plantId}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ px: 1.25, py: 0.85, bgcolor: C.head, color: "#ecfeff" }}>
              <Box
                sx={{
                  width: 26,
                  height: 26,
                  borderRadius: "7px",
                  display: "grid",
                  placeItems: "center",
                  fontWeight: 900,
                  fontSize: 12,
                  bgcolor: "rgba(255,255,255,0.16)",
                  border: "1px solid rgba(255,255,255,0.35)",
                }}
              >
                {letter}
              </Box>
              <Typography fontWeight={900} fontSize={15}>
                {plant.plantName}
              </Typography>
            </Stack>
            {plant.varieties.map((variety) => {
              const cover = coverBalance(variety.dates, plant.plantName)
              return (
                <Box key={variety.subtypeId} sx={{ px: 1.5, py: 1.1, borderBottom: `1px solid ${C.line}` }}>
                  <Stack direction="row" spacing={0.75} alignItems="center" mb={0.85}>
                    <Typography fontWeight={800} fontSize={14}>
                      {variety.subtypeName}
                    </Typography>
                    {cover.gapShort > 0 ? (
                      <Typography fontSize={12} fontWeight={900} color={C.red}>
                        unsown short {fmt(cover.gapShort)}
                      </Typography>
                    ) : null}
                  </Stack>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    {variety.dates.map((date) => {
                      const dateId = `${plant.plantId}|${variety.subtypeId}|${date.key}`
                      const balance = cover.byKey.get(date.key)
                      return (
                        <DateStack
                          key={dateId}
                          date={date}
                          balance={balance}
                          open={openDate === dateId}
                          onOpen={() => {
                            setOpenDate(openDate === dateId ? "" : dateId)
                            setOpenBatch("")
                          }}
                        />
                      )
                    })}
                  </Box>
                  {variety.dates.map((date) => {
                    const dateId = `${plant.plantId}|${variety.subtypeId}|${date.key}`
                    if (openDate !== dateId) return null
                    return (
                      <Box key={`${dateId}-detail`} sx={{ mt: 1, border: `1px solid ${C.line}`, borderRadius: 1.5, overflow: "hidden" }}>
                        {date.batches.map((batch) => {
                          const batchOpen = openBatch === batch.batchId
                          return (
                            <Box key={batch.batchId}>
                              <Stack
                                direction="row"
                                spacing={1}
                                alignItems="center"
                                flexWrap="wrap"
                                useFlexGap
                                onClick={() => setOpenBatch(batchOpen ? "" : batch.batchId)}
                                sx={{ px: 1.25, py: 0.7, cursor: "pointer", bgcolor: batchOpen ? "#ecfdf5" : "#f8fafc" }}
                              >
                                <Typography fontWeight={800} fontSize={12.5}>
                                  {batch.requestNumber || "—"}
                                </Typography>
                                <Typography variant="caption" color={C.muted} fontWeight={700}>
                                  {batch.shedName || "—"} · sow {shortReadyLabel(batch.sowingDate)} · {fmt(batch.excess)}
                                </Typography>
                                {batch.readyNow ? (
                                  <Chip size="small" label="Ready" sx={{ height: 18, fontWeight: 800, fontSize: 10, bgcolor: "#dcfce7", color: "#166534" }} />
                                ) : null}
                                <IrrelevantChip irrelevant={batch.isIrrelevant} />
                                <Box onClick={(e) => e.stopPropagation()}>
                                  <SowBatchIrrelevantButton
                                    slotId={batch.slotId}
                                    batchId={batch.batchId}
                                    isIrrelevant={batch.isIrrelevant}
                                    onDone={() => onIrrelevantChange?.()}
                                  />
                                </Box>
                              </Stack>
                              {batchOpen ? (
                                <SowBatchStockChangePanel batchId={batch.batchId} onOpenOrder={(order) => onOpenOrder?.(order, batch)} />
                              ) : null}
                            </Box>
                          )
                        })}
                      </Box>
                    )
                  })}
                </Box>
              )
            })}
          </Box>
        )
      })}
      {groups.length ? (
        <Box sx={{ position: "sticky", bottom: 0, px: 1.5, py: 1, bgcolor: "#f8fafc", borderTop: `1px solid ${C.line}` }}>
          <Stack direction="row" spacing={2}>
            <Typography fontWeight={900} color={C.excess} sx={{ fontVariantNumeric: "tabular-nums" }}>
              Excess {fmt(totals.excess)}
            </Typography>
            {totals.short ? (
              <Typography fontWeight={900} color={C.red} sx={{ fontVariantNumeric: "tabular-nums" }}>
                Unsown short {fmt(totals.short)}
              </Typography>
            ) : null}
            {totals.progress ? (
              <Typography fontWeight={900} color="#a16207" sx={{ fontVariantNumeric: "tabular-nums" }}>
                In progress {fmt(totals.progress)}
              </Typography>
            ) : null}
          </Stack>
        </Box>
      ) : null}
    </Box>
  )
}

function DateStack({ date, balance, open, onOpen }) {
  const short = balance?.short || 0
  return (
    <Box
      onClick={date.batches.length ? onOpen : undefined}
      sx={{
        minWidth: 96,
        px: 0.9,
        py: 0.65,
        borderRadius: 1.25,
        cursor: date.batches.length ? "pointer" : "default",
        bgcolor: short > 0 ? C.redBg : open ? "#f0fdfa" : "#fff",
        outline: open ? `1px solid ${C.head}` : `1px solid ${short > 0 ? "#f87171" : C.line}`,
      }}
    >
      <Typography fontWeight={800} fontSize={13} lineHeight={1.2}>
        {date.label}
      </Typography>
      <Typography
        fontWeight={900}
        fontSize={15}
        lineHeight={1.35}
        color={date.excess ? C.excess : "#94a3b8"}
        sx={{ fontVariantNumeric: "tabular-nums" }}
      >
        {date.excess ? fmt(date.excess) : "—"}
      </Typography>
      {short > 0 ? (
        <Typography fontSize={12} fontWeight={900} color={C.red} lineHeight={1.25} sx={{ fontVariantNumeric: "tabular-nums" }}>
          unsown {fmt(short)} · {Math.abs(date.lateDays)}d late
        </Typography>
      ) : null}
      {date.inProgressPlants > 0 ? (
        <Typography fontSize={12} fontWeight={900} color="#a16207" lineHeight={1.25} sx={{ fontVariantNumeric: "tabular-nums" }}>
          in progress {fmt(date.inProgressPlants)}
        </Typography>
      ) : null}
    </Box>
  )
}
