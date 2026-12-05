import React, { useEffect, useState } from "react"
import { Box, Chip, TextField, Typography } from "@mui/material"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"

const mapsLink = (lat, lng) => `https://www.google.com/maps?q=${lat},${lng}`

const timeLabel = (value) => {
  if (!value) return "—"
  return new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })
}

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })

const FieldAttendanceBoard = () => {
  const [date, setDate] = useState(today)
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const instance = NetworkManager(API.FIELD_ATTENDANCE.BOARD)
        const response = await instance.request({}, { date })
        setSessions(response?.data?.data?.sessions || [])
      } catch (e) {
        console.error(e)
        Toast.error("Could not load field attendance")
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [date])

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, backgroundColor: "#F3F7F5", minHeight: "100%" }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2, gap: 2 }}>
        <Box>
          <Typography sx={{ fontSize: 22, fontWeight: 800, color: "#163027" }}>Field attendance</Typography>
          <Typography sx={{ fontSize: 13, color: "#5B6B63" }}>Clock-in, clock-out, and each location punch.</Typography>
        </Box>
        <TextField size="small" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Box>
      <Box sx={{ backgroundColor: "#fff", borderRadius: 3, border: "1px solid #D7E3DB", overflow: "hidden" }}>
        <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid #D7E3DB", backgroundColor: "#F7FBF8" }}>
          <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
            {loading ? "Loading..." : `${sessions.length} session${sessions.length === 1 ? "" : "s"}`}
          </Typography>
        </Box>
        {sessions.map((session) => {
          const last = (session.punches || [])[session.punches.length - 1] || session.clockIn
          return (
            <Box key={session._id} sx={{ px: 2, py: 1.5, borderBottom: "1px solid #D7E3DB" }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Typography sx={{ fontWeight: 800 }}>{session.user?.name || "User"}</Typography>
                <Chip
                  size="small"
                  label={session.clockOutAt ? (session.autoClockOut ? "Auto out 11 PM" : "Clocked out") : "Clocked in"}
                  sx={{ backgroundColor: session.clockOutAt ? "#E8F5EE" : "#FEF3C7", fontWeight: 700 }}
                />
              </Box>
              <Typography sx={{ fontSize: 13, color: "#5B6B63", mt: 0.5 }}>
                In {timeLabel(session.clockInAt)} · Out {timeLabel(session.clockOutAt)} · {session.punches?.length || 0} punches
              </Typography>
              {last?.lat != null && (
                <Typography
                  component="a"
                  href={mapsLink(last.lat, last.lng)}
                  target="_blank"
                  rel="noreferrer"
                  sx={{ fontSize: 13, color: "#1B7A4E", fontWeight: 700 }}>
                  {last.area ? `${last.area} · ` : ""}
                  {Number(last.lat).toFixed(5)}, {Number(last.lng).toFixed(5)}
                </Typography>
              )}
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
                {(session.punches || []).map((punch, index) => (
                  <Typography
                    key={`${session._id}-${index}`}
                    component="a"
                    href={mapsLink(punch.lat, punch.lng)}
                    target="_blank"
                    rel="noreferrer"
                    sx={{ fontSize: 12, color: "#1E40AF" }}>
                    {timeLabel(punch.at)}
                  </Typography>
                ))}
              </Box>
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}

export default FieldAttendanceBoard
