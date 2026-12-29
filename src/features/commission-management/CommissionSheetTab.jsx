import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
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
import { Print as PrintIcon, Search as SearchIcon } from "@mui/icons-material"
import InputAdornment from "@mui/material/InputAdornment"
import moment from "moment"
import { openDispatchPdfUrl } from "utils/dispatchPdfHelpers"
import { fetchDealerCommissionSheet, formatInr } from "./commissionApi"
import { buildCommissionSheetHtml } from "./commissionSheetHtml"

const FarmerOrdersTable = lazy(() => import("pages/private/dashboard/FarmerOrdersTable"))

const SHEET_START = "2026-10-01"
const num = (n) => (Number(n) || 0).toLocaleString("en-IN")
const day = (value) => (value ? moment(value).utcOffset(330).format("DD-MM-YY") : "—")

const headSx = {
  fontWeight: 700,
  fontSize: 12,
  color: "#4B5563",
  bgcolor: "#F8F7F4",
  whiteSpace: "nowrap",
  py: 1.1,
  borderBottom: "1px solid #E7E2D8",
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

function DcCell({ row }) {
  const dc = String(row.dcNumber || "").trim()
  const pdf = String(row.dcPdfUrl || "").trim()
  if (!dc && !pdf) {
    return (
      <Typography variant="body2" color="text.secondary">
        —
      </Typography>
    )
  }
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, whiteSpace: "nowrap" }}>
      <Typography variant="body2" fontWeight={700}>
        {dc || "DC"}
      </Typography>
      {pdf ? (
        <Button
          size="small"
          sx={{ textTransform: "none", minWidth: 0, px: 0, fontWeight: 700 }}
          onClick={(e) => {
            e.stopPropagation()
            openDispatchPdfUrl(pdf)
          }}
        >
          Open DC
        </Button>
      ) : null}
    </Box>
  )
}

export default function CommissionSheetTab({ dealers, dealer, onDealerChange, refreshKey }) {
  const [startDate, setStartDate] = useState(SHEET_START)
  const [endDate, setEndDate] = useState(() => moment().format("YYYY-MM-DD"))
  const [accountNumber, setAccountNumber] = useState("")
  const [ifsc, setIfsc] = useState("")
  const [search, setSearch] = useState("")
  const [sheet, setSheet] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [openOrderId, setOpenOrderId] = useState("")
  const frameRef = useRef(null)
  const dealerId = dealer?._id

  useEffect(() => {
    setAccountNumber("")
    setIfsc("")
    setSearch("")
  }, [dealerId])

  useEffect(() => {
    setSheet(null)
    setError("")
    setOpenOrderId("")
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

  const closeOrderModal = useCallback(() => setOpenOrderId(""), [])

  const totals = sheet?.totals || {}
  const rows = sheet?.rows || []
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((row) =>
      [row.orderId, row.dcNumber, row.farmerName, row.village, row.variety, row.plantName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q))
    )
  }, [rows, search])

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
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center", mb: 2 }}>
            <SummaryCard label="Commission expected" value={formatInr(totals.expectedCommission)} />
            <SummaryCard
              label="Commission actual"
              value={formatInr(totals.actualCommission)}
              tone={totals.actualCommission < 0 ? "#b91c1c" : "#166534"}
            />
            <SummaryCard label="Incentive" value={formatInr(totals.totalIncentive)} />
            <SummaryCard label="Payable" value={formatInr(totals.payableIncentive)} tone="#166534" />
            <Box sx={{ flex: 1 }} />
            <TextField
              size="small"
              placeholder="Search order, DC, farmer, village"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
              sx={{ width: { xs: "100%", sm: 280 }, bgcolor: "#fff" }}
            />
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {sheet.dealerName || dealer?.name || "Dealer"} · {visible.length} of {rows.length} orders · click an order to open it
          </Typography>

          <TableContainer component={Paper} elevation={0} sx={{ border: "1px solid #E7E2D8", borderRadius: 2, maxHeight: "70vh" }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  {["Date", "Order", "DC #", "Farmer", "Village", "Variety", "Qty", "Rate", "Invoice", "Paid", "Payment", "Balance", "Expected", "Actual", "Incentive"].map((label) => (
                    <TableCell
                      key={label}
                      sx={headSx}
                      align={["Qty", "Rate", "Invoice", "Paid", "Balance", "Expected", "Actual", "Incentive"].includes(label) ? "right" : "left"}
                    >
                      {label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={15} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      {rows.length ? "No order matches this search." : "No delivered orders in this period."}
                    </TableCell>
                  </TableRow>
                ) : (
                  visible.map((row) => (
                    <TableRow
                      key={String(row.orderMongoId || row.orderId)}
                      hover
                      sx={{ "& td": { py: 1.1, borderBottom: "1px solid #F0EBE3" }, "&:hover": { bgcolor: "#FBF8F3" } }}
                    >
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{day(row.date)}</TableCell>
                      <TableCell>
                        <Button
                          size="small"
                          sx={{ textTransform: "none", minWidth: 0, fontWeight: 800, px: 0 }}
                          onClick={() => setOpenOrderId(String(row.orderMongoId || ""))}
                        >
                          {row.orderId}
                        </Button>
                      </TableCell>
                      <TableCell>
                        <DcCell row={row} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={700}>
                          {row.farmerName}
                        </Typography>
                        {row.farmerMobile ? (
                          <Typography variant="caption" color="text.secondary">
                            {row.farmerMobile}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell>{row.village}</TableCell>
                      <TableCell>
                        <Typography variant="body2">{row.variety}</Typography>
                        {row.plantName ? (
                          <Typography variant="caption" color="text.secondary">
                            {row.plantName}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>
                        {num(row.quantity)}
                      </TableCell>
                      <TableCell align="right">{num(row.rate)}</TableCell>
                      <TableCell align="right">{num(row.invoiceAmount)}</TableCell>
                      <TableCell align="right">{num(row.paidAmount)}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap", color: "#4B5563" }}>
                        {(row.payments || []).length === 0
                          ? "—"
                          : (row.payments || []).map((p, i) => (
                              <div key={i}>
                                {num(p.amount)} {p.mode} {day(p.date)}
                              </div>
                            ))}
                      </TableCell>
                      <TableCell align="right" sx={{ color: row.balanceAmount > 0 ? "#b91c1c" : "#166534", fontWeight: 700 }}>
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
              {visible.length > 0 && (
                <TableFooter>
                  <TableRow sx={{ "& td": { fontWeight: 800, bgcolor: "#F8F7F4", borderTop: "1px solid #E7E2D8", color: "#1F2933" } }}>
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

      {openOrderId ? (
        <Suspense
          fallback={
            <Box sx={{ position: "fixed", inset: 0, zIndex: 1400, display: "flex", alignItems: "center", justifyContent: "center", bgcolor: "rgba(0,0,0,0.25)" }}>
              <CircularProgress />
            </Box>
          }
        >
          <FarmerOrdersTable
            key={openOrderId}
            orderIdsFilter={[openOrderId]}
            autoOpenOrderId={openOrderId}
            modalOnly
            onOrderModalClose={closeOrderModal}
          />
        </Suspense>
      ) : null}
    </Box>
  )
}
