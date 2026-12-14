import React, { useCallback, useEffect, useState } from "react"
import { Alert, Box, Button, Chip, CircularProgress, Typography } from "@mui/material"
import RefreshIcon from "@mui/icons-material/Refresh"
import OpenInNewIcon from "@mui/icons-material/OpenInNew"
import CloseIcon from "@mui/icons-material/Close"
import { API, NetworkManager } from "network/core"
import { Toast } from "helpers/toasts/toastHelper"
import moment from "moment"

function fmtQty(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return "—"
  return n.toLocaleString("en-IN")
}

function attributionLabel(row) {
  if (row?.dealerId?.name || (row?.attributionMode === "dealer" && row?.employeeName)) {
    return `Dealer · ${row.dealerId?.name || row.employeeName}`
  }
  if (row?.salesId?.name || (row?.attributionMode === "sales" && row?.employeeName)) {
    return `Sales · ${row.salesId?.name || row.employeeName}`
  }
  if (row?.employeeName) return row.employeeName
  return "—"
}

/**
 * Inbox of booking-group WhatsApp orders waiting to be placed via AddOrderForm.
 */
export default function WhatsAppOrderPendingPanel({ onOpenPending }) {
  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState([])
  const [pendingCount, setPendingCount] = useState(0)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const instance = NetworkManager(API.WHATSAPP_ORDER_PENDING.LIST)
      const response = await instance.request(null, { status: "pending", limit: 100 })
      const data = response?.data?.data || response?.data || {}
      const list = Array.isArray(data.pending)
        ? data.pending
        : Array.isArray(response?.data?.pending)
          ? response.data.pending
          : []
      setRows(list)
      setPendingCount(Number(data.pendingCount ?? response?.data?.pendingCount) || list.length)
    } catch (err) {
      Toast.error(err?.message || "Failed to load WhatsApp orders")
      setRows([])
      setPendingCount(0)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, 20000)
    return () => clearInterval(timer)
  }, [load])

  const rejectRow = async (id) => {
    try {
      const instance = NetworkManager(API.WHATSAPP_ORDER_PENDING.REJECT)
      await instance.request({ reason: "Rejected from WhatsApp Order tab" }, [id])
      Toast.success("Rejected")
      load()
    } catch (err) {
      Toast.error(err?.message || "Reject failed")
    }
  }

  return (
    <div className="mx-2 mb-4 bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b bg-emerald-50/60">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">WhatsApp booking orders</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Auto-detected from Booking / Mission groups · open form to place · {pendingCount} pending
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="text-xs font-semibold px-3 py-1.5 rounded-md border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-50 inline-flex items-center gap-1"
        >
          <RefreshIcon sx={{ fontSize: 14 }} />
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {loading && rows.length === 0 ? (
        <Box py={6} display="flex" justifyContent="center">
          <CircularProgress size={28} />
        </Box>
      ) : rows.length === 0 ? (
        <div className="px-4 py-8 text-center text-gray-500 text-sm">
          No pending WhatsApp orders. Messages from Booking groups will show up here.
        </div>
      ) : (
        <div className="divide-y divide-gray-100 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-3 py-2 font-semibold">When</th>
                <th className="px-3 py-2 font-semibold">Group / Sender</th>
                <th className="px-3 py-2 font-semibold">Farmer</th>
                <th className="px-3 py-2 font-semibold">Plant / Qty</th>
                <th className="px-3 py-2 font-semibold">Sales / Dealer</th>
                <th className="px-3 py-2 font-semibold">Flags</th>
                <th className="px-3 py-2 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const parsed = row.parsed || {}
                const hints = Array.isArray(row.duplicateHints) ? row.duplicateHints : []
                const todayHint =
                  hints.find((h) => h.placedToday || h.kind === "today_order" || h.kind === "placed_pending") || null
                const alreadyToday = Boolean(row.alreadyOrderedToday || todayHint)
                const hasDup = hints.length > 0
                return (
                  <tr
                    key={row._id}
                    className={`align-top ${alreadyToday ? "bg-amber-50/80" : "hover:bg-gray-50/80"}`}
                  >
                    <td className="px-3 py-2 whitespace-nowrap text-gray-700">
                      {moment(row.createdAt).format("DD/MM HH:mm")}
                      <div className="text-[10px] text-gray-400 capitalize">{row.confidence || "low"}</div>
                    </td>
                    <td className="px-3 py-2 max-w-[12rem]">
                      <div className="font-medium text-gray-900 truncate" title={row.groupSubject}>
                        {row.groupSubject || "—"}
                      </div>
                      <div className="text-gray-500">
                        {row.senderName || "—"} · {row.senderPhone || "—"}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-gray-900">{parsed.name || "—"}</div>
                      <div className="text-gray-500">{parsed.phone || "—"}</div>
                      <div className="text-gray-400 truncate max-w-[10rem]">
                        {[parsed.villageRaw || parsed.villageQuery, parsed.talukaRaw || parsed.talukaQuery]
                          .filter(Boolean)
                          .join(" · ") || ""}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div>
                        {parsed.varietyRaw ||
                          [parsed.plantHint, parsed.subtypeHint].filter(Boolean).join(" / ") ||
                          "—"}
                      </div>
                      <div className="font-semibold text-gray-900">{fmtQty(parsed.quantity)}</div>
                      {parsed.rate ? <div className="text-gray-500">₹{parsed.rate}</div> : null}
                    </td>
                    <td className="px-3 py-2">{attributionLabel(row)}</td>
                    <td className="px-3 py-2">
                      <Box display="flex" flexDirection="column" gap={0.5}>
                        {alreadyToday ? (
                          <Chip
                            size="small"
                            color="warning"
                            label={
                              todayHint?.orderCode
                                ? `Already today · #${todayHint.orderCode}`
                                : "Already ordered today"
                            }
                          />
                        ) : hasDup ? (
                          <Chip size="small" color="warning" label="Possible duplicate" />
                        ) : null}
                        {todayHint?.reason ? (
                          <span className="text-[10px] text-amber-800 leading-snug max-w-[11rem]">
                            {todayHint.reason}
                            {todayHint.plantLabel ? ` · ${todayHint.plantLabel}` : ""}
                          </span>
                        ) : null}
                        {row.aiHint ? <Chip size="small" color="info" label="AI hint" /> : null}
                        {(row.rawMessages || []).length > 1 ? (
                          <Chip size="small" label={`${row.rawMessages.length} msgs`} />
                        ) : null}
                      </Box>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Box display="flex" gap={1}>
                        <Button
                          size="small"
                          variant="contained"
                          startIcon={<OpenInNewIcon />}
                          onClick={() => onOpenPending?.(row)}
                          sx={{ textTransform: "none", fontSize: 11 }}
                        >
                          Open form
                        </Button>
                        <Button
                          size="small"
                          color="inherit"
                          startIcon={<CloseIcon />}
                          onClick={() => rejectRow(row._id)}
                          sx={{ textTransform: "none", fontSize: 11 }}
                        >
                          Reject
                        </Button>
                      </Box>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {rows.some((r) => r.aiHint || (r.duplicateHints || []).length) ? (
            <Box px={2} py={1.5}>
              {rows
                .filter((r) => r.aiHint)
                .slice(0, 3)
                .map((r) => (
                  <Alert key={`hint-${r._id}`} severity="info" sx={{ mb: 1, py: 0.5 }}>
                    <Typography variant="caption">
                      <strong>{r.parsed?.name || r.senderPhone}:</strong> {r.aiHint}
                    </Typography>
                  </Alert>
                ))}
            </Box>
          ) : null}
        </div>
      )}
    </div>
  )
}
