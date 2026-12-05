import React, { useCallback, useEffect, useMemo, useState } from "react"
import { Box, Chip, CircularProgress, Collapse, TextField, Typography } from "@mui/material"
import axiosInstance from "services/axiosConfig"
import { doseColors, ease } from "./dosageRules"

function dayLabel(value) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
}

function outcomeMr(key) {
  return (
    {
      NOT_YET: "लागवड नाही",
      CALL_LATER: "नंतर कॉल",
      NO_ANSWER: "कॉल लागला नाही",
    }[key] || key
  )
}

function statusTone(farmer) {
  if (farmer.scheduleReady) return { bg: "#e8f6ee", fg: doseColors.greenDark, label: "Dose schedule live" }
  if (farmer.scheduleStatus === "DRAFT") return { bg: "#fff6e5", fg: doseColors.amber, label: "Lagwad saved · schedule Draft" }
  if (farmer.scheduleStatus === "PUBLISHED") return { bg: "#fff6e5", fg: doseColors.amber, label: "Published · doses pending apply" }
  return { bg: "#f4f4f4", fg: doseColors.muted, label: "No crop schedule" }
}

function PlantedFarmersBoard() {
  const [rows, setRows] = useState([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState("")
  const [q, setQ] = useState("")
  const [openId, setOpenId] = useState("")

  const load = useCallback(async (query = "") => {
    setBusy(true)
    try {
      const res = await axiosInstance.get("/api/v1/telecaller/crop-plans/planted", {
        params: { limit: 100, q: query || undefined },
      })
      const data = res?.data?.data || res?.data || {}
      setRows(Array.isArray(data.farmers) ? data.farmers : [])
      setError("")
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load planted farmers")
      setRows([])
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    load("")
  }, [load])

  useEffect(() => {
    const handle = setTimeout(() => load(q.trim()), 280)
    return () => clearTimeout(handle)
  }, [q, load])

  const readyCount = useMemo(() => rows.filter((row) => row.scheduleReady).length, [rows])

  return (
    <Box sx={{ mt: 5 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2, alignItems: "flex-end", flexWrap: "wrap", mb: 1.5 }}>
        <Box>
          <Typography sx={{ fontWeight: 800, fontSize: 20, color: doseColors.ink }}>
            Planted farmers · lagwad board
          </Typography>
          <Typography sx={{ color: doseColors.muted, fontSize: 13 }}>
            Who saved लागवड, remarks, and whether dose days were created
          </Typography>
        </Box>
        <TextField
          size="small"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search order / farmer / village"
          sx={{
            minWidth: 240,
            "& .MuiOutlinedInput-root": { borderRadius: "12px", bgcolor: "#fff" },
          }}
        />
      </Box>

      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2 }}>
        <Chip
          label={`${rows.length} planted`}
          sx={{ fontWeight: 700, bgcolor: doseColors.soft, color: doseColors.ink }}
        />
        <Chip
          label={`${readyCount} with dose schedule`}
          sx={{ fontWeight: 700, bgcolor: "#e8f6ee", color: doseColors.greenDark }}
        />
        <Chip
          label={`${Math.max(rows.length - readyCount, 0)} waiting publish`}
          sx={{ fontWeight: 700, bgcolor: "#fff6e5", color: doseColors.amber }}
        />
      </Box>

      {busy && (
        <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
          <CircularProgress size={26} />
        </Box>
      )}
      {error && (
        <Typography sx={{ color: "#b42318", fontWeight: 700, mb: 1 }}>{error}</Typography>
      )}
      {!busy && !error && rows.length === 0 && (
        <Typography sx={{ color: doseColors.muted }}>No planted farmers yet this season.</Typography>
      )}

      <Box sx={{ display: "grid", gap: 1.2 }}>
        {rows.map((farmer) => {
          const tone = statusTone(farmer)
          const open = openId === String(farmer.id)
          return (
            <Box
              key={farmer.id}
              onClick={() => setOpenId(open ? "" : String(farmer.id))}
              sx={{
                border: `1px solid ${doseColors.line}`,
                borderRadius: "18px",
                bgcolor: "#fff",
                px: { xs: 1.5, md: 2 },
                py: 1.5,
                cursor: "pointer",
                transition: `box-shadow ${ease}, border-color ${ease}`,
                "&:hover": {
                  borderColor: doseColors.green,
                  boxShadow: "0 10px 28px rgba(20, 34, 27, 0.06)",
                },
              }}
            >
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", md: "1.4fr 0.9fr 1fr 1.1fr" },
                  gap: 1.2,
                  alignItems: "center",
                }}
              >
                <Box>
                  <Typography sx={{ fontWeight: 800, color: doseColors.ink, fontSize: 15 }}>
                    #{farmer.orderNo} · {farmer.farmerName || "Farmer"}
                  </Typography>
                  <Typography sx={{ color: doseColors.muted, fontSize: 12.5, fontWeight: 600 }}>
                    {farmer.village || "—"}
                    {farmer.mobile ? ` · ${farmer.mobile}` : ""}
                  </Typography>
                  <Typography sx={{ color: doseColors.greenDark, fontSize: 12.5, fontWeight: 700, mt: 0.3 }}>
                    {farmer.varietyLabel}
                  </Typography>
                </Box>

                <Box>
                  <Typography sx={{ fontSize: 11, fontWeight: 800, color: doseColors.muted, letterSpacing: 0.4 }}>
                    LAGWAD
                  </Typography>
                  <Typography sx={{ fontWeight: 800, color: doseColors.ink }}>{dayLabel(farmer.lagwadDate)}</Typography>
                  <Typography sx={{ fontSize: 12, color: doseColors.muted }}>
                    Dispatch {dayLabel(farmer.dispatchDate)}
                  </Typography>
                </Box>

                <Box>
                  <Box
                    sx={{
                      display: "inline-flex",
                      px: 1.1,
                      py: 0.45,
                      borderRadius: "999px",
                      bgcolor: tone.bg,
                      color: tone.fg,
                      fontWeight: 800,
                      fontSize: 12,
                    }}
                  >
                    {tone.label}
                  </Box>
                  <Typography sx={{ mt: 0.6, fontSize: 12, color: doseColors.muted, fontWeight: 600 }}>
                    {farmer.doseTasks > 0
                      ? `${farmer.doseTasks} dose days · ${farmer.dosesPending} open`
                      : farmer.scheduleStatus === "DRAFT"
                        ? "Publish Banana/Papaya schedule to create doses"
                        : "No dose tasks yet"}
                  </Typography>
                </Box>

                <Box>
                  <Typography sx={{ fontSize: 11, fontWeight: 800, color: doseColors.muted, letterSpacing: 0.4 }}>
                    SAVED BY
                  </Typography>
                  <Typography sx={{ fontWeight: 800, color: doseColors.ink }}>
                    {farmer.savedBy || "—"}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 12.5,
                      color: farmer.remark ? doseColors.ink : doseColors.muted,
                      fontWeight: farmer.remark ? 700 : 600,
                      mt: 0.25,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {farmer.remark || "No remark"}
                  </Typography>
                </Box>
              </Box>

              <Collapse in={open} timeout={180}>
                <Box
                  sx={{
                    mt: 1.5,
                    pt: 1.4,
                    borderTop: `1px solid ${doseColors.line}`,
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                    gap: 1.5,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Box sx={{ bgcolor: doseColors.soft, borderRadius: "14px", p: 1.4 }}>
                    <Typography sx={{ fontWeight: 800, fontSize: 13, mb: 0.8, color: doseColors.ink }}>
                      Lagwad history
                    </Typography>
                    {(farmer.lagwadHistory || []).length === 0 && (
                      <Typography sx={{ color: doseColors.muted, fontSize: 12.5 }}>No history</Typography>
                    )}
                    {(farmer.lagwadHistory || []).map((row, index) => (
                      <Box key={`${farmer.id}-h-${index}`} sx={{ mb: 1 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: 12.5, color: doseColors.ink }}>
                          {dayLabel(row.date)} · {row.by || "—"}
                        </Typography>
                        <Typography sx={{ fontSize: 12.5, color: doseColors.muted }}>
                          {row.reason || "—"} · {dayLabel(row.at)}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                  <Box sx={{ bgcolor: "#fffaf0", borderRadius: "14px", p: 1.4 }}>
                    <Typography sx={{ fontWeight: 800, fontSize: 13, mb: 0.8, color: doseColors.ink }}>
                      Call notes
                    </Typography>
                    {(farmer.recentCalls || []).length === 0 && (
                      <Typography sx={{ color: doseColors.muted, fontSize: 12.5 }}>No call outcomes yet</Typography>
                    )}
                    {(farmer.recentCalls || []).map((call, index) => (
                      <Box key={`${farmer.id}-c-${index}`} sx={{ mb: 1 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: 12.5, color: doseColors.ink }}>
                          {outcomeMr(call.outcome)} · {call.by || "—"}
                        </Typography>
                        <Typography sx={{ fontSize: 12.5, color: doseColors.muted }}>
                          {call.notes?.trim() || "No note"} · {dayLabel(call.at)}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Collapse>
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}

export default PlantedFarmersBoard
