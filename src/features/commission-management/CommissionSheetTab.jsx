import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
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
  TableFooter,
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
  fontSize: 11,
  letterSpacing: 0.2,
  color: "#fff",
  whiteSpace: "nowrap",
  py: 1,
  borderBottom: "none",
}

const COLUMNS = [
  { key: "date", label: "Date", group: "order" },
  { key: "order", label: "Order", group: "order" },
  { key: "dc", label: "DC", group: "order" },
  { key: "farmer", label: "Farmer", group: "order" },
  { key: "village", label: "Village", group: "order" },
  { key: "variety", label: "Variety", group: "order" },
  { key: "qty", label: "Qty", group: "amount", align: "right" },
  { key: "rate", label: "Rate", group: "amount", align: "right" },
  { key: "invoice", label: "Invoice", group: "amount", align: "right" },
  { key: "paid", label: "Paid", group: "amount", align: "right" },
  { key: "payment", label: "Payment", group: "amount" },
  { key: "balance", label: "Balance", group: "amount", align: "right" },
  { key: "expected", label: "Expected", group: "commission", align: "right" },
  { key: "actual", label: "Actual", group: "commission", align: "right" },
  { key: "incentive", label: "Incentive", group: "commission", align: "right" },
]

const GROUP_COLOR = {
  order: "#2f6f86",
  amount: "#5c4d78",
  commission: "#3f5d3a",
}

function SummaryCard({ label, value, tone }) {
  return (
    <Paper elevation={0} sx={{ px: 2, py: 1.25, border: "1px solid #E7E2D8", borderRadius: 2, minWidth: 148, bgcolor: "#fff" }}>
      <Typography variant="caption" color="text.secondary" fontWeight={700}>
        {label}
      </Typography>
      <Typography variant="h6" fontWeight={800} sx={{ color: tone || "#1F2933" }}>
        {value}
      </Typography>
    </Paper>
  )
}

function Detail({ label, value }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" fontWeight={700}>
        {label}
      </Typography>
      <Typography variant="body2" fontWeight={700} sx={{ color: "#1F2933" }}>
        {value || "—"}
      </Typography>
    </Box>
  )
}

function OrderDialog({ row, onClose }) {
  if (!row) return null
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Typography variant="h6" fontWeight={800}>
            Order {row.orderId}
          </Typography>
          {row.status && <Chip size="small" label={String(row.status).replaceAll("_", " ")} />}
          {row.dcNumber ? <Chip size="small" variant="outlined" label={`DC ${row.dcNumber}`} /> : null}
        </Box>
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, 1fr)" }, gap: 1.5, mb: 2 }}>
          <Detail label="Date" value={day(row.date)} />
          <Detail label="Farmer" value={row.farmerName} />
          <Detail label="Mobile" value={row.farmerMobile} />
          <Detail label="Village" value={row.village} />
          <Detail label="Plant" value={row.plantName} />
          <Detail label="Variety" value={row.variety} />
          <Detail label="Delivered qty" value={num(row.quantity)} />
          <Detail label="Rate" value={`₹${num(row.rate)}`} />
          <Detail label="Invoice" value={formatInr(row.invoiceAmount)} />
          <Detail label="Paid" value={formatInr(row.paidAmount)} />
          <Detail label="Balance" value={formatInr(row.balanceAmount)} />
          <Detail label="DC" value={row.dcNumber || "—"} />
        </Box>

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" }, gap: 1.5, mb: 2 }}>
          <SummaryCard label="Commission expected" value={formatInr(row.expectedCommission)} />
          <SummaryCard
            label="Commission actual"
            value={formatInr(row.actualCommission)}
            tone={row.actualCommission < 0 ? "#b91c1c" : "#166534"}
          />
          <SummaryCard label="Incentive" value={formatInr(row.incentive)} tone="#166534" />
        </Box>

        <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 0.75 }}>
          Payments
        </Typography>
        {(row.payments || []).length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No collected payment.
          </Typography>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Amount</TableCell>
                <TableCell>Mode</TableCell>
                <TableCell>Date</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {row.payments.map((p, i) => (
                <TableRow key={i}>
                  <TableCell>{num(p.amount)}</TableCell>
                  <TableCell>{p.mode || "—"}</TableCell>
                  <TableCell>{day(p.date)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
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
  const rows = sheet?.rows || []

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
            <Button fullWidth variant="contained" startIcon={<PrintIcon />} disabled={!rows.length} onClick={handlePrint}>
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
          <Paper elevation={0} sx={{ mb: 2, border: "1px solid #E7E2D8", borderRadius: 2, overflow: "hidden" }}>
            <Box sx={{ px: 2, py: 1.25, bgcolor: "#3f4c3a", color: "#fff" }}>
              <Typography fontWeight={800}>{sheet.dealerName || dealer?.name || "Dealer"}</Typography>
              <Typography variant="caption" sx={{ opacity: 0.85 }}>
                Dispatched {day(startDate)} to {day(endDate)} · {rows.length} orders · {num(totals.quantity)} plants
              </Typography>
            </Box>
            <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", p: 1.5, bgcolor: "#FBF8F3" }}>
              <SummaryCard label="Commission expected" value={formatInr(totals.expectedCommission)} />
              <SummaryCard
                label="Commission actual"
                value={formatInr(totals.actualCommission)}
                tone={totals.actualCommission < 0 ? "#b91c1c" : "#166534"}
              />
              <SummaryCard label="Incentive" value={formatInr(totals.totalIncentive)} />
              <SummaryCard label="Payable" value={formatInr(totals.payableIncentive)} tone="#166534" />
            </Box>
          </Paper>

          <TableContainer component={Paper} elevation={0} sx={{ border: "1px solid #E7E2D8", borderRadius: 2, maxHeight: "70vh" }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell colSpan={6} sx={{ ...headSx, bgcolor: GROUP_COLOR.order }}>
                    Order
                  </TableCell>
                  <TableCell colSpan={6} sx={{ ...headSx, bgcolor: GROUP_COLOR.amount }}>
                    Amount
                  </TableCell>
                  <TableCell colSpan={3} align="right" sx={{ ...headSx, bgcolor: GROUP_COLOR.commission }}>
                    Commission
                  </TableCell>
                </TableRow>
                <TableRow>
                  {COLUMNS.map((column) => (
                    <TableCell key={column.key} align={column.align || "left"} sx={{ ...headSx, bgcolor: GROUP_COLOR[column.group], top: 33 }}>
                      {column.label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={15} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      No delivered orders in this period.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row, index) => (
                    <TableRow
                      key={String(row.orderMongoId || row.orderId)}
                      hover
                      sx={{
                        bgcolor: index % 2 ? "#FBF8F3" : "#fff",
                        "& td": { py: 1, borderBottom: "1px solid #F0EBE3" },
                      }}
                    >
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{day(row.date)}</TableCell>
                      <TableCell>
                        <Button
                          size="small"
                          sx={{ textTransform: "none", minWidth: 0, fontWeight: 800, px: 0, color: "#2f6f86" }}
                          onClick={() => setOpenRow(row)}
                        >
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
                        {(row.payments || []).length === 0
                          ? "—"
                          : (row.payments || []).map((p, i) => (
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
              {rows.length > 0 && (
                <TableFooter>
                  <TableRow sx={{ "& td": { fontWeight: 800, bgcolor: "#F4F1EA", borderTop: "1px solid #E7E2D8" } }}>
                    <TableCell colSpan={6}>Total</TableCell>
                    <TableCell align="right">{num(totals.quantity)}</TableCell>
                    <TableCell />
                    <TableCell align="right">{num(totals.invoiceAmount)}</TableCell>
                    <TableCell align="right">{num(totals.paidAmount)}</TableCell>
                    <TableCell />
                    <TableCell align="right">{num(totals.balanceAmount)}</TableCell>
                    <TableCell align="right">{num(totals.expectedCommission)}</TableCell>
                    <TableCell align="right">{num(totals.actualCommission)}</TableCell>
                    <TableCell align="right">{num(totals.totalIncentive)}</TableCell>
                  </TableRow>
                </TableFooter>
              )}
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
