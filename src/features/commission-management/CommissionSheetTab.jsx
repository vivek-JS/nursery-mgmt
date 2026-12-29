import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material"
import { Print as PrintIcon } from "@mui/icons-material"
import moment from "moment"
import { fetchDealerCommissionSheet, formatInr } from "./commissionApi"
import { buildCommissionSheetHtml } from "./commissionSheetHtml"

const SHEET_START = "2026-10-01"
const num = (n) => (Number(n) || 0).toLocaleString("en-IN")
const day = (value) => (value ? moment(value).utcOffset(330).format("DD-MM-YY") : "—")

const headSx = {
  fontWeight: 700,
  fontSize: 12,
  color: "#fff",
  bgcolor: "#3f4c5a",
  whiteSpace: "nowrap",
  py: 1,
}

function SummaryCard({ label, value, tone }) {
  return (
    <Paper elevation={0} sx={{ px: 2, py: 1.25, border: "1px solid #E7E2D8", borderRadius: 2, minWidth: 140 }}>
      <Typography variant="caption" color="text.secondary" fontWeight={700}>
        {label}
      </Typography>
      <Typography variant="h6" fontWeight={800} sx={{ color: tone || "#1F2933" }}>
        {value}
      </Typography>
    </Paper>
  )
}

function OrderDialog({ row, onClose }) {
  if (!row) return null
  const lines = [
    ["Order", row.orderId],
    ["DC", row.dcNumber || "—"],
    ["Date", day(row.date)],
    ["Farmer", row.farmerName],
    ["Village", row.village],
    ["Variety", row.variety],
    ["Quantity", num(row.quantity)],
    ["Rate", num(row.rate)],
    ["Invoice", num(row.invoiceAmount)],
    ["Paid", num(row.paidAmount)],
    ["Balance", num(row.balanceAmount)],
    ["Expected", num(row.expectedCommission)],
    ["Actual", num(row.actualCommission)],
    ["Incentive", num(row.incentive)],
  ]
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Order {row.orderId}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: "grid", gridTemplateColumns: "140px 1fr", rowGap: 0.75, columnGap: 1 }}>
          {lines.map(([label, value]) => (
            <React.Fragment key={label}>
              <Typography variant="body2" color="text.secondary">
                {label}
              </Typography>
              <Typography variant="body2" fontWeight={700}>
                {value}
              </Typography>
            </React.Fragment>
          ))}
        </Box>
        <Typography variant="subtitle2" sx={{ mt: 2, mb: 0.5 }}>
          Payments
        </Typography>
        {(row.payments || []).length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No collected payment.
          </Typography>
        ) : (
          row.payments.map((p, i) => (
            <Typography key={i} variant="body2">
              {num(p.amount)} {p.mode} {day(p.date)}
            </Typography>
          ))
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}

export default function CommissionSheetTab({ dealers, dealer, onDealerChange, refreshKey }) {
  const [startDate, setStartDate] = useState(SHEET_START)
  const [endDate, setEndDate] = useState(() => moment().format("YYYY-MM-DD"))
  const [accountNumber, setAccountNumber] = useState("")
  const [ifsc, setIfsc] = useState("")
  const [sheet, setSheet] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [openRow, setOpenRow] = useState(null)
  const frameRef = useRef(null)
  const dealerId = dealer?._id

  useEffect(() => {
    setAccountNumber("")
    setIfsc("")
  }, [dealerId])

  useEffect(() => {
    setSheet(null)
    setError("")
    setOpenRow(null)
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

  const totals = sheet?.totals || {}

  return (
    <Box>
      <Paper elevation={0} sx={{ p: 2, mb: 2, border: "1px solid #E7E2D8", borderRadius: 2 }}>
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
            <TextField fullWidth size="small" label="Dispatched from" type="date" InputLabelProps={{ shrink: true }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Grid>
          <Grid item xs={6} md={2}>
            <TextField fullWidth size="small" label="Dispatched to" type="date" InputLabelProps={{ shrink: true }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Grid>
          <Grid item xs={6} md={2}>
            <TextField fullWidth size="small" label="A/c No." value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
          </Grid>
          <Grid item xs={6} md={1.5}>
            <TextField fullWidth size="small" label="IFSC" value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} />
          </Grid>
          <Grid item xs={12} md={1.5}>
            <Button fullWidth variant="contained" startIcon={<PrintIcon />} disabled={!sheet?.rows?.length} onClick={handlePrint}>
              Print / PDF
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {sheet?.alreadySettled > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {formatInr(sheet.alreadySettled)} commission was already settled with this dealer. It is not subtracted on this sheet.
        </Alert>
      )}

      {loading ? (
        <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
          <CircularProgress />
        </Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : sheet ? (
        <>
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", mb: 2 }}>
            <SummaryCard label="Expected" value={formatInr(totals.expectedCommission)} />
            <SummaryCard
              label="Actual"
              value={formatInr(totals.actualCommission)}
              tone={totals.actualCommission < 0 ? "#b91c1c" : "#166534"}
            />
            <SummaryCard label="Incentive" value={formatInr(totals.totalIncentive)} />
            <SummaryCard label="Payable" value={formatInr(totals.payableIncentive)} tone="#166534" />
          </Box>

          <TableContainer component={Paper} elevation={0} sx={{ border: "1px solid #E7E2D8", borderRadius: 2, maxHeight: "70vh" }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  {["Date", "Order", "DC", "Farmer", "Village", "Variety", "Qty", "Rate", "Invoice", "Paid", "Payment", "Balance", "Expected", "Actual", "Incentive"].map((label) => (
                    <TableCell key={label} sx={headSx} align={["Qty", "Rate", "Invoice", "Paid", "Balance", "Expected", "Actual", "Incentive"].includes(label) ? "right" : "left"}>
                      {label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {(sheet.rows || []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={15} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      No delivered orders in this period.
                    </TableCell>
                  </TableRow>
                ) : (
                  sheet.rows.map((row) => (
                    <TableRow key={String(row.orderMongoId || row.orderId)} hover sx={{ "& td": { py: 1, borderBottom: "1px solid #F0EBE3" } }}>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{day(row.date)}</TableCell>
                      <TableCell>
                        <Button size="small" sx={{ textTransform: "none", minWidth: 0, fontWeight: 800, px: 0 }} onClick={() => setOpenRow(row)}>
                          {row.orderId}
                        </Button>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{row.dcNumber || "—"}</TableCell>
                      <TableCell>{row.farmerName}</TableCell>
                      <TableCell>{row.village}</TableCell>
                      <TableCell>{row.variety}</TableCell>
                      <TableCell align="right">{num(row.quantity)}</TableCell>
                      <TableCell align="right">{num(row.rate)}</TableCell>
                      <TableCell align="right">{num(row.invoiceAmount)}</TableCell>
                      <TableCell align="right">{num(row.paidAmount)}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        {(row.payments || []).map((p, i) => (
                          <div key={i}>
                            {num(p.amount)} {p.mode} {day(p.date)}
                          </div>
                        ))}
                      </TableCell>
                      <TableCell align="right" sx={{ color: row.balanceAmount > 0 ? "#b91c1c" : undefined, fontWeight: row.balanceAmount > 0 ? 700 : 400 }}>
                        {num(row.balanceAmount)}
                      </TableCell>
                      <TableCell align="right">{num(row.expectedCommission)}</TableCell>
                      <TableCell align="right" sx={{ color: row.actualCommission < 0 ? "#b91c1c" : "#166534", fontWeight: 700 }}>
                        {num(row.actualCommission)}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 800 }}>
                        {num(row.incentive)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <iframe ref={frameRef} title="Commission sheet print" srcDoc={html} style={{ position: "absolute", width: 0, height: 0, border: 0 }} />
        </>
      ) : (
        <Alert severity="info">Select a dealer to generate the commission sheet.</Alert>
      )}

      <OrderDialog row={openRow} onClose={() => setOpenRow(null)} />
    </Box>
  )
}
