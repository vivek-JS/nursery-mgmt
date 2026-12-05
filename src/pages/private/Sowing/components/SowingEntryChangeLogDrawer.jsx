import React from "react"
import { Box, Typography, Stack, Drawer, IconButton, Chip } from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import { fmtDate, fmtNum } from "./sowingEntryMeta"

const KIND = {
  DISPATCH_TAKE: { label: "Dispatch take", color: "#be123c", bg: "#fff1f2" },
  DISPATCH_RELEASE: { label: "Leftover to excess", color: "#047857", bg: "#ecfdf5" },
  COVER_REBOOK: { label: "Ready-day cover", color: "#1d4ed8", bg: "#eff6ff" },
  COVER_POOL: { label: "Cover / excess", color: "#0f766e", bg: "#ecfdf5" },
  DISPATCH: { label: "Dispatch", color: "#1d4ed8", bg: "#eff6ff" },
  COVER: { label: "Own cover", color: "#047857", bg: "#ecfdf5" },
  SWITCH: { label: "Switched batch", color: "#c2410c", bg: "#fff7ed" },
  FREE: { label: "From leftover", color: "#c2410c", bg: "#fff7ed" },
  RETURN: { label: "Return from order", color: "#047857", bg: "#ecfdf5" },
  UNLOAD: { label: "Vehicle unload", color: "#57534e", bg: "#f5f5f4" },
  ALLOC: { label: "Allocated", color: "#be123c", bg: "#fff1f2" },
  SLOT: { label: "Slot move", color: "#5b21b6", bg: "#f5f3ff" },
  DESTROY: { label: "Destroyed", color: "#9f1239", bg: "#fff1f2" },
  CHANGE: { label: "Change", color: "#44403c", bg: "#f5f5f4" },
}

function signed(n) {
  const v = Number(n) || 0
  if (v > 0) return `+${fmtNum(v)}`
  if (v < 0) return `−${fmtNum(Math.abs(v))}`
  return fmtNum(0)
}

export default function SowingEntryChangeLogDrawer({ row, onClose }) {
  const log = row?.affectedSlot?.changeLog || []
  return (
    <Drawer
      anchor="right"
      open={Boolean(row)}
      onClose={onClose}
      PaperProps={{ sx: { width: { xs: "100%", sm: 400 }, bgcolor: "#f7f4ef" } }}
    >
      {row ? (
        <Box sx={{ px: 2.25, py: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={1.5}>
            <Box>
              <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: "#0f766e" }}>
                Change log
              </Typography>
              <Typography sx={{ fontSize: 20, fontWeight: 900, color: "#0f291e", letterSpacing: "-0.02em" }}>
                {row.plantName}
              </Typography>
              <Typography sx={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, fontWeight: 800, color: "#57534e" }}>
                {row.requestNumber}
              </Typography>
            </Box>
            <IconButton onClick={onClose}>
              <CloseIcon />
            </IconButton>
          </Stack>

          {!log.length ? (
            <Box sx={{ px: 1.5, py: 2, borderRadius: 2.5, bgcolor: "#fff", border: "1px solid #e7e5e4", color: "#78716c", fontWeight: 700 }}>
              No cover or excess changes recorded yet.
            </Box>
          ) : (
            <Stack spacing={1}>
              {log.map((e, i) => {
                const tone = KIND[e.kind] || { label: e.kind || "Change", color: "#44403c", bg: "#fff" }
                const plus = Number(e.plants) > 0
                return (
                  <Box
                    key={`${e.at}-${i}`}
                    sx={{ p: 1.4, borderRadius: 2.5, bgcolor: "#fff", border: "1px solid #e7e5e4" }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                      <Chip size="small" label={tone.label} sx={{ height: 22, fontWeight: 800, bgcolor: tone.bg, color: tone.color }} />
                      <Typography sx={{ fontSize: 16, fontWeight: 900, color: plus ? "#047857" : "#be123c", fontVariantNumeric: "tabular-nums" }}>
                        {signed(e.plants)}
                      </Typography>
                    </Stack>
                    {e.reason ? (
                      <Typography sx={{ mt: 0.7, fontSize: 13, fontWeight: 700, color: "#1c1917" }}>{e.reason}</Typography>
                    ) : null}
                    {(e.coverBefore != null || e.excessBefore != null) && (
                      <Typography sx={{ mt: 0.4, fontSize: 12, fontWeight: 700, color: "#78716c" }}>
                        {[
                          e.coverBefore != null ? `Cover ${fmtNum(e.coverBefore)} → ${fmtNum(e.coverAfter)}` : null,
                          e.excessBefore != null ? `Excess ${fmtNum(e.excessBefore)} → ${fmtNum(e.excessAfter)}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Typography>
                    )}
                    {e.orderCode ? (
                      <Typography sx={{ mt: 0.25, fontSize: 12, fontWeight: 700, color: "#0f766e" }}>Order #{e.orderCode}</Typography>
                    ) : null}
                    <Typography sx={{ mt: 0.5, fontSize: 11, fontWeight: 700, color: "#a8a29e" }}>{fmtDate(e.at)}</Typography>
                  </Box>
                )
              })}
            </Stack>
          )}
        </Box>
      ) : null}
    </Drawer>
  )
}
