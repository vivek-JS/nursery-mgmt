import React, { useEffect, useState } from "react"
import { Box, Chip, TextField, Typography } from "@mui/material"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"

const mapsLink = (lat, lng) => `https://www.google.com/maps?q=${lat},${lng}`
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
const timeLabel = (value) =>
  value ? new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—"

const placeLabel = (place) =>
  [place?.villageName, place?.talukaName, place?.districtName].filter(Boolean).join(", ")

const FieldLeadsBoard = () => {
  const [date, setDate] = useState(today)
  const [people, setPeople] = useState([])
  const [visits, setVisits] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const instance = NetworkManager(API.FIELD_LEADS.BOARD)
        const response = await instance.request({}, { date })
        setPeople(response?.data?.data?.people || [])
        setVisits(response?.data?.data?.visits || [])
      } catch (e) {
        console.error(e)
        Toast.error("Could not load field leads")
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
          <Typography sx={{ fontSize: 22, fontWeight: 800, color: "#163027" }}>Field leads</Typography>
          <Typography sx={{ fontSize: 13, color: "#5B6B63" }}>Follow-ups saved today, with the location punched on each visit.</Typography>
        </Box>
        <TextField size="small" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 2 }}>
        {people.map((row) => (
          <Chip
            key={row.user?._id || row.user?.name}
            label={`${row.user?.name || "User"}  ${row.count} / ${row.target}`}
            sx={{ backgroundColor: "#fff", border: "1px solid #D7E3DB", fontWeight: 700 }}
          />
        ))}
        {!loading && people.length === 0 && (
          <Typography sx={{ fontSize: 13, color: "#5B6B63" }}>No follow-ups on this day.</Typography>
        )}
      </Box>
      <Box sx={{ backgroundColor: "#fff", borderRadius: 3, border: "1px solid #D7E3DB" }}>
        {visits.map((visit) => (
          <Box key={visit._id} sx={{ px: 2, py: 1.5, borderBottom: "1px solid #D7E3DB" }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
              <Typography sx={{ fontWeight: 800 }}>{visit.lead?.name || "Farmer"} · {visit.lead?.mobile}</Typography>
              <Typography sx={{ fontSize: 13, color: "#5B6B63" }}>{timeLabel(visit.createdAt)} · {visit.user?.name || ""}</Typography>
            </Box>
            <Typography sx={{ fontSize: 13, mt: 0.4 }}>{visit.note || "No note"}</Typography>
            {visit.lead?.linkName ? (
              <Typography sx={{ fontSize: 12, color: "#1E40AF", fontWeight: 700 }}>{visit.lead.linkName}</Typography>
            ) : null}
            <Typography sx={{ fontSize: 12, color: "#5B6B63" }}>{placeLabel(visit.place || visit.lead?.place)}</Typography>
            {visit.gps?.lat != null && (
              <Typography
                component="a"
                href={mapsLink(visit.gps.lat, visit.gps.lng)}
                target="_blank"
                rel="noreferrer"
                sx={{ fontSize: 13, color: "#1B7A4E", fontWeight: 700 }}>
                {visit.gps.area ? `${visit.gps.area} · ` : ""}
                {Number(visit.gps.lat).toFixed(5)}, {Number(visit.gps.lng).toFixed(5)}
              </Typography>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  )
}

export default FieldLeadsBoard
