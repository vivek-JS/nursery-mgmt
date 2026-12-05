import React, { useCallback, useEffect, useRef, useState } from "react"
import { Box, Typography } from "@mui/material"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"

const PAGE_SIZE = 50

const formatLeadCreatedDate = (value) => {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "-"
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).formatToParts(date)
  const day = parts.find((part) => part.type === "day")?.value
  const month = parts.find((part) => part.type === "month")?.value
  const year = parts.find((part) => part.type === "year")?.value
  if (!day || !month || !year) return "-"
  return `${day}-${month}-${year}`
}

const leadLocation = (lead) =>
  [lead.villageName, lead.talukaName, lead.districtName, lead.stateName].filter(Boolean).join(", ")

const PublicLinkFarmersList = ({ linkId }) => {
  const [leads, setLeads] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const scrollRef = useRef(null)
  const sentinelRef = useRef(null)
  const pageRef = useRef(0)
  const hasNextRef = useRef(true)
  const loadingRef = useRef(false)

  const loadNext = useCallback(async () => {
    if (!linkId || loadingRef.current || !hasNextRef.current) return
    loadingRef.current = true
    const nextPage = pageRef.current + 1
    if (nextPage === 1) setLoading(true)
    else setLoadingMore(true)

    try {
      const instance = NetworkManager(API.PUBLIC_LINKS.GET_LEADS)
      const response = await instance.request(null, {
        pathParams: [linkId],
        page: nextPage,
        limit: PAGE_SIZE
      })
      const data = response?.data?.data || {}
      const batch = Array.isArray(data.leads) ? data.leads : []
      setLeads((prev) => {
        if (nextPage === 1) return batch
        const seen = new Set(prev.map((lead) => lead._id))
        return [...prev, ...batch.filter((lead) => !seen.has(lead._id))]
      })
      pageRef.current = data.page || nextPage
      const resolvedTotal = typeof data.total === "number" ? data.total : batch.length
      setTotal(resolvedTotal)
      const serverHasNext =
        typeof data.hasNextPage === "boolean" ? data.hasNextPage : batch.length === PAGE_SIZE
      hasNextRef.current = serverHasNext && batch.length > 0
    } catch (error) {
      console.error("Failed to load farmer leads for link", error)
      hasNextRef.current = false
      Toast.error("Failed to load farmers for this link")
    } finally {
      loadingRef.current = false
      setLoading(false)
      setLoadingMore(false)
    }
  }, [linkId])

  useEffect(() => {
    pageRef.current = 0
    hasNextRef.current = true
    setLeads([])
    setTotal(0)
    loadNext()
  }, [loadNext])

  useEffect(() => {
    const root = scrollRef.current
    const target = sentinelRef.current
    if (!root || !target) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadNext()
      },
      { root, rootMargin: "120px" }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [loadNext, leads.length, loading])

  return (
    <Box sx={{ pt: 1, borderTop: "1px solid #D7E3DB" }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", mb: 1 }}>
        <Typography sx={{ fontSize: 12, fontWeight: 800, color: "#163027" }}>
          Farmers from this link
        </Typography>
        <Typography sx={{ fontSize: 11, color: "#5B6B63" }}>
          {loading ? "Loading..." : `${leads.length} of ${total}`}
        </Typography>
      </Box>

      {!loading && leads.length === 0 ? (
        <Typography sx={{ fontSize: 12, color: "#5B6B63" }}>
          No farmers submitted from this link yet.
        </Typography>
      ) : (
        <Box
          ref={scrollRef}
          sx={{
            maxHeight: 360,
            overflowY: "auto",
            border: "1px solid #D7E3DB",
            borderRadius: 1.5,
            backgroundColor: "#fff"
          }}>
          <table className="min-w-full text-xs">
            <thead style={{ backgroundColor: "#F7FBF8", position: "sticky", top: 0, zIndex: 1 }}>
              <tr>
                <th className="px-2 py-1.5 text-left font-semibold">Name</th>
                <th className="px-2 py-1.5 text-left font-semibold">Mobile</th>
                <th className="px-2 py-1.5 text-left font-semibold">Location</th>
                <th className="px-2 py-1.5 text-left font-semibold">Created</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead._id} className="border-t border-gray-100">
                  <td className="px-2 py-1.5">{lead.name || "-"}</td>
                  <td className="px-2 py-1.5">{lead.mobileNumber || "-"}</td>
                  <td className="px-2 py-1.5">{leadLocation(lead) || "-"}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap">{formatLeadCreatedDate(lead.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div ref={sentinelRef} className="h-6 flex items-center justify-center text-[11px] text-gray-500">
            {loadingMore ? "Loading more farmers..." : null}
          </div>
        </Box>
      )}
    </Box>
  )
}

export default PublicLinkFarmersList
