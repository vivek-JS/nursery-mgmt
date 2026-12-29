import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  Grid,
  Paper,
  TextField,
} from "@mui/material"
import { Print as PrintIcon } from "@mui/icons-material"
import moment from "moment"
import { fetchDealerCommissionSheet, formatInr } from "./commissionApi"
import { buildCommissionSheetHtml } from "./commissionSheetHtml"

const SHEET_START = "2026-10-01"

export default function CommissionSheetTab({ dealers, dealer, onDealerChange, refreshKey }) {
  const [startDate, setStartDate] = useState(SHEET_START)
  const [endDate, setEndDate] = useState(() => moment().format("YYYY-MM-DD"))
  const [accountNumber, setAccountNumber] = useState("")
  const [ifsc, setIfsc] = useState("")
  const [sheet, setSheet] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const frameRef = useRef(null)
  const dealerId = dealer?._id

  // Bank details belong to one dealer. Never carry them to the next sheet.
  useEffect(() => {
    setAccountNumber("")
    setIfsc("")
  }, [dealerId])

  useEffect(() => {
    setSheet(null)
    setError("")
    if (!dealerId) {
      setLoading(false)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    fetchDealerCommissionSheet(dealerId, { startDate, endDate })
      .then((data) => {
        if (cancelled) return
        if (Array.isArray(data?.rows)) setSheet(data)
        else setError("Failed to load commission sheet")
      })
      .catch((e) => {
        if (!cancelled) setError(e?.response?.data?.message || "Failed to load commission sheet")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [dealerId, startDate, endDate, refreshKey])

  const html = useMemo(
    () => (sheet ? buildCommissionSheetHtml(sheet, { accountNumber, ifsc }) : ""),
    [sheet, accountNumber, ifsc]
  )

  const handlePrint = () => {
    const win = frameRef.current?.contentWindow
    if (!win) return
    win.focus()
    win.print()
  }

  return (
    <Box>
      <Paper sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={3}>
            <Autocomplete
              options={dealers}
              getOptionLabel={(o) => `${o.name || "Dealer"} (${o.phoneNumber || ""})`}
              isOptionEqualToValue={(o, v) => o._id === v._id}
              value={dealer}
              onChange={(_, v) => onDealerChange(v)}
              renderInput={(params) => <TextField {...params} label="Dealer" size="small" />}
            />
          </Grid>
          <Grid item xs={6} md={2}>
            <TextField
              fullWidth
              size="small"
              label="Dispatched from"
              type="date"
              InputLabelProps={{ shrink: true }}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Grid>
          <Grid item xs={6} md={2}>
            <TextField
              fullWidth
              size="small"
              label="Dispatched to"
              type="date"
              InputLabelProps={{ shrink: true }}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </Grid>
          <Grid item xs={6} md={2}>
            <TextField
              fullWidth
              size="small"
              label="A/c No."
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
            />
          </Grid>
          <Grid item xs={6} md={1.5}>
            <TextField
              fullWidth
              size="small"
              label="IFSC"
              value={ifsc}
              onChange={(e) => setIfsc(e.target.value.toUpperCase())}
            />
          </Grid>
          <Grid item xs={12} md={1.5}>
            <Button
              fullWidth
              variant="contained"
              startIcon={<PrintIcon />}
              disabled={!sheet?.rows?.length}
              onClick={handlePrint}
            >
              Print / PDF
            </Button>
          </Grid>
        </Grid>
      </Paper>

      <Alert severity="info" sx={{ mb: 2 }}>
        Banana ₹0.50 and watermelon ₹0.10 per plant for orders dispatched from 1 Oct 2026. Other
        crops use the order&apos;s own rate.
      </Alert>

      {sheet?.alreadySettled > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {formatInr(sheet.alreadySettled)} commission was already settled with this dealer (all
          dates). It is not subtracted on this sheet.
        </Alert>
      )}

      {loading ? (
        <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
          <CircularProgress />
        </Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : sheet ? (
        <Paper variant="outlined">
          <iframe
            ref={frameRef}
            title="Commission sheet"
            srcDoc={html}
            style={{ width: "100%", height: "75vh", border: 0, display: "block" }}
          />
        </Paper>
      ) : (
        <Alert severity="info">Select a dealer to generate the commission sheet.</Alert>
      )}
    </Box>
  )
}
