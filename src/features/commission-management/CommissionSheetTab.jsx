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
  TableSortLabel,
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
  py: 1,
  px: 1,
  borderBottom: "1px solid #E7E2D8",
}

const COLUMNS = [
  { key: "date", label: "Date" },
  { key: "orderId", label: "Order", numeric: true },
  { key: "status", label: "Status" },
  { key: "dcNumber", label: "DC #" },
  { key: "farmerName", label: "Farmer" },
  { key: "village", label: "Village" },
  { key: "variety", label: "Variety" },
  { key: "quantity", label: "Qty", align: "right", numeric: true },
  { key: "rate", label: "Rate", align: "right", numeric: true },
  { key: "invoiceAmount", label: "Invoice", align: "right", numeric: true },
  { key: "paidAmount", label: "Paid", align: "right", numeric: true },
  { key: "payment", label: "Payment", sortable: false },
  { key: "balanceAmount", label: "Balance", align: "right", numeric: true },
  { key: "expectedCommission", label: "Expected", align: "right", numeric: true },
  { key: "actualCommission", label: "Actual", align: "right", numeric: true },
  { key: "incentive", label: "Incentive", align: "right", numeric: true },
]

function sortValue(row, key) {
  if (key === "date") return row.date ? new Date(row.date).getTime() : 0
  if (["orderId", "quantity", "rate", "invoiceAmount", "paidAmount", "balanceAmount", "expectedCommission", "actualCommission", "incentive"].includes(key)) {
    return Number(row[key]) || 0
  }
  return String(row[key] ?? "").toLowerCase()
}

function statusLabel(status) {
  return String(status || "—").replaceAll("_", " ")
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
  const [sort, setSort] = useState({ key: "date", dir: "asc" })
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
  const toggleSort = (column) => {
    if (column.sortable === false) return
    setSort((prev) => {
      if (prev.key === column.key) return { key: column.key, dir: prev.dir === "asc" ? "desc" : "asc" }
      return { key: column.key, dir: column.numeric ? "desc" : "asc" }
    })
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = !q
      ? rows
      : rows.filter((row) =>
          [row.orderId, row.status, row.dcNumber, row.farmerName, row.village, row.variety, row.plantName]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(q))
        )
    const dir = sort.dir === "asc" ? 1 : -1
    return [...filtered].sort((a, b) => {
      const av = sortValue(a, sort.key)
      const bv = sortValue(b, sort.key)
      if (av < bv) return -1 * dir
      if (av > bv) return 1 * dir
      return Number(a.orderId || 0) - Number(b.orderId || 0)
    })
  }, [rows, search, sort])

  const visibleTotals = useMemo(
    () => ({
      quantity: visible.reduce((sum, row) => sum + (Number(row.quantity) || 0), 0),
      invoiceAmount: visible.reduce((sum, row) => sum + (Number(row.invoiceAmount) || 0), 0),
      paidAmount: visible.reduce((sum, row) => sum + (Number(row.paidAmount) || 0), 0),
      balanceAmount: visible.reduce((sum, row) => sum + (Number(row.balanceAmount) || 0), 0),
      expectedCommission: visible.reduce((sum, row) => sum + (Number(row.expectedCommission) || 0), 0),
      actualCommission: visible.reduce((sum, row) => sum + (Number(row.actualCommission) || 0), 0),
      incentive: visible.reduce((sum, row) => sum + (Number(row.incentive) || 0), 0),
    }),
    [visible]
  )

  return (
    <Box sx={{ width: "100%", minWidth: 0 }}>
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
              tone="#166534"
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
            {sheet.dealerName || dealer?.name || "Dealer"} · {visible.length} of {rows.length} orders · dispatched and completed · click a column to sort
          </Typography>

          <TableContainer
            component={Paper}
            elevation={0}
            sx={{
              width: "100%",
              maxWidth: "100%",
              border: "1px solid #E7E2D8",
              borderRadius: 2,
              overflowX: "auto",
              overflowY: "hidden",
            }}
          >
            <Table size="small" sx={{ minWidth: 1280, "& td, & th": { px: 1 } }}>
              <TableHead>
                <TableRow>
                  {COLUMNS.map((column) => (
                    <TableCell
                      key={column.key}
                      sx={headSx}
                      align={column.align || "left"}
                      sortDirection={sort.key === column.key ? sort.dir : false}
                    >
                      {column.sortable === false ? (
                        column.label
                      ) : (
                        <TableSortLabel
                          active={sort.key === column.key}
                          direction={sort.key === column.key ? sort.dir : "asc"}
                          onClick={() => toggleSort(column)}
                        >
                          {column.label}
                        </TableSortLabel>
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={16} align="center" sx={{ py: 4, color: "text.secondary" }}>
                      {rows.length ? "No order matches this search." : "No dispatched orders in this period."}
                    </TableCell>
                  </TableRow>
                ) : (
                  visible.map((row) => (
                    <TableRow
                      key={String(row.orderMongoId || row.orderId)}
                      hover
                      sx={{ "& td": { py: 0.9, borderBottom: "1px solid #F0EBE3" }, "&:hover": { bgcolor: "#FBF8F3" } }}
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
                      <TableCell sx={{ whiteSpace: "nowrap", fontWeight: 700, color: row.status === "DISPATCHED" ? "#9a3412" : "#166534" }}>
                        {statusLabel(row.status)}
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
                      <TableCell sx={{ color: "#4B5563", minWidth: 132 }}>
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
                      <TableCell align="right" sx={{ color: row.actualCommission > 0 ? "#166534" : "#6B7280", fontWeight: 700 }}>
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
                    <TableCell colSpan={7}>Total</TableCell>
                    <TableCell align="right">{num(visibleTotals.quantity)}</TableCell>
                    <TableCell />
                    <TableCell align="right">{num(visibleTotals.invoiceAmount)}</TableCell>
                    <TableCell align="right">{num(visibleTotals.paidAmount)}</TableCell>
                    <TableCell />
                    <TableCell align="right">{num(visibleTotals.balanceAmount)}</TableCell>
                    <TableCell align="right">{num(visibleTotals.expectedCommission)}</TableCell>
                    <TableCell align="right">{num(visibleTotals.actualCommission)}</TableCell>
                    <TableCell align="right">{num(visibleTotals.incentive)}</TableCell>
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
