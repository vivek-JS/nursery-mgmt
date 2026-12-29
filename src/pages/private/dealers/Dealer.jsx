import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  InputAdornment,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import { Refresh as RefreshIcon, Search as SearchIcon } from "@mui/icons-material"
import moment from "moment"
import { useNavigate } from "react-router-dom"
import { API, NetworkManager } from "network/core"
import { useHasPaymentAccess, useIsSuperAdmin, useIsOfficeAdmin } from "utils/roleUtils"
import { resetUserPasswordToDefault } from "utils/resetUserPasswordToDefault"
import DealerWalletCreditDialog from "components/Modals/DealerWalletCreditDialog"

const num = (n) => (Number(n) || 0).toLocaleString("en-IN")
const rupees = (n) => `₹${num(n)}`
const fmtUpdated = (value) => (value ? moment(value).utcOffset(330).format("DD MMM YYYY") : "—")

const COLUMNS = [
  { key: "name", label: "Dealer" },
  { key: "phoneNumber", label: "Phone" },
  { key: "village", label: "Village" },
  { key: "totalOrders", label: "Orders", align: "right", numeric: true },
  { key: "deliveredOrders", label: "Delivered", align: "right", numeric: true },
  { key: "availableAmount", label: "Wallet", align: "right", numeric: true },
  { key: "varieties", label: "Variety", sortable: false },
  { key: "totalQuantity", label: "Total qty", align: "right", numeric: true },
  { key: "updatedAt", label: "Updated", numeric: true },
  { key: "actions", label: "", sortable: false, align: "right" },
]

const headSx = {
  fontWeight: 700,
  fontSize: 12,
  letterSpacing: 0.3,
  color: "#4B5563",
  bgcolor: "#F8F7F4",
  borderBottom: "1px solid #E7E2D8",
  whiteSpace: "nowrap",
  py: 1.25,
}

function sortValue(dealer, key) {
  if (key === "village") return dealer.location?.village || ""
  if (key === "updatedAt") return dealer.updatedAt ? new Date(dealer.updatedAt).getTime() : 0
  if (["availableAmount", "totalQuantity", "totalOrders", "deliveredOrders"].includes(key)) {
    return Number(dealer[key]) || 0
  }
  return String(dealer[key] ?? "").toLowerCase()
}

function VarietyList({ varieties }) {
  if (!varieties?.length) {
    return (
      <Typography variant="body2" color="text.secondary">
        No quota
      </Typography>
    )
  }
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.4 }}>
      {varieties.map((v) => (
        <Box
          key={`${v.plantId}_${v.subtypeId}`}
          sx={{ display: "flex", alignItems: "baseline", gap: 1, minWidth: 220 }}
        >
          <Typography variant="body2" sx={{ flex: 1, color: "#1F2937" }}>
            {v.variety}
          </Typography>
          <Typography variant="body2" fontWeight={700} sx={{ minWidth: 56, textAlign: "right" }}>
            {num(v.quantity)}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ minWidth: 64, textAlign: "right" }}>
            {num(v.remaining)} left
          </Typography>
        </Box>
      ))}
    </Box>
  )
}

export default function Dealers() {
  const navigate = useNavigate()
  const hasPaymentAccess = useHasPaymentAccess()
  const isSuperAdmin = useIsSuperAdmin()
  const isOfficeAdmin = useIsOfficeAdmin()
  const canResetPassword = isSuperAdmin || isOfficeAdmin

  const [dealers, setDealers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState({ key: "updatedAt", dir: "desc" })
  const [creditDealer, setCreditDealer] = useState(null)

  const loadDealers = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const res = await NetworkManager(API.USER.GET_DEALER_LIST).request()
      const list = res?.data?.data
      if (Array.isArray(list)) setDealers(list)
      else setError("Could not load dealers.")
    } catch (e) {
      setError(e?.response?.data?.message || "Could not load dealers.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDealers()
  }, [loadDealers])

  const toggleSort = (column) => {
    if (column.sortable === false) return
    setSort((prev) => {
      if (prev.key === column.key) {
        return { key: column.key, dir: prev.dir === "asc" ? "desc" : "asc" }
      }
      return { key: column.key, dir: column.numeric ? "desc" : "asc" }
    })
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = !q
      ? dealers
      : dealers.filter((d) =>
          [d.name, d.phoneNumber, d.location?.village, d.location?.taluka, d.location?.district]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
        )
    const dir = sort.dir === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
      const av = sortValue(a, sort.key)
      const bv = sortValue(b, sort.key)
      if (av < bv) return -1 * dir
      if (av > bv) return 1 * dir
      return String(a.name || "").localeCompare(String(b.name || ""))
    })
  }, [dealers, search, sort])

  const handleResetPassword = async (dealer) => {
    await resetUserPasswordToDefault({ id: dealer._id, name: dealer.name || "this dealer" })
  }

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Box sx={{ display: "flex", alignItems: "flex-end", gap: 2, mb: 2, flexWrap: "wrap" }}>
        <Box sx={{ flex: 1, minWidth: 180 }}>
          <Typography variant="h5" fontWeight={800} sx={{ color: "#1F2933" }}>
            Dealers
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Latest updated first. Click a column to sort.
          </Typography>
        </Box>
        <TextField
          size="small"
          placeholder="Search name, phone or village"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
          sx={{ width: { xs: "100%", sm: 300 }, bgcolor: "white" }}
        />
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={loadDealers} disabled={loading}>
          Refresh
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {loading ? (
        <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
          <CircularProgress />
        </Box>
      ) : (
        <TableContainer
          component={Paper}
          elevation={0}
          sx={{ border: "1px solid #E7E2D8", borderRadius: 2, maxHeight: "calc(100vh - 180px)" }}
        >
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                {COLUMNS.map((column) => (
                  <TableCell
                    key={column.key}
                    align={column.align || "left"}
                    sortDirection={sort.key === column.key ? sort.dir : false}
                    sx={headSx}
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
                  <TableCell colSpan={COLUMNS.length} align="center" sx={{ py: 5, color: "text.secondary" }}>
                    {dealers.length ? "No dealer matches this search." : "No dealers found."}
                  </TableCell>
                </TableRow>
              ) : (
                visible.map((dealer) => (
                  <TableRow
                    key={dealer._id}
                    hover
                    sx={{
                      verticalAlign: "top",
                      "& td": { borderBottom: "1px solid #F0EBE3", py: 1.25 },
                      "&:hover": { bgcolor: "#FBF8F3" },
                    }}
                  >
                    <TableCell>
                      <Typography
                        variant="body2"
                        fontWeight={700}
                        sx={{ cursor: "pointer", color: "#1F2933", "&:hover": { textDecoration: "underline" } }}
                        onClick={() => navigate(`/u/dealers/${dealer._id}`)}
                      >
                        {dealer.name || "—"}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap", color: "#374151" }}>
                      {dealer.phoneNumber || "—"}
                    </TableCell>
                    <TableCell sx={{ color: "#374151" }}>
                      {[dealer.location?.village, dealer.location?.taluka].filter(Boolean).join(", ") || "—"}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      {num(dealer.totalOrders)}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, color: "#166534" }}>
                      {num(dealer.deliveredOrders)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        whiteSpace: "nowrap",
                        fontWeight: dealer.availableAmount ? 700 : 500,
                        color: dealer.availableAmount ? "#166534" : "#6B7280",
                      }}
                    >
                      {rupees(dealer.availableAmount)}
                    </TableCell>
                    <TableCell>
                      <VarietyList varieties={dealer.varieties} />
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 800, color: "#1F2933" }}>
                      {num(dealer.totalQuantity)}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap", color: "#4B5563" }}>
                      {fmtUpdated(dealer.updatedAt)}
                    </TableCell>
                    <TableCell align="right">
                      <Box sx={{ display: "flex", gap: 0.25, justifyContent: "flex-end", flexWrap: "wrap" }}>
                        <Button size="small" sx={{ textTransform: "none", minWidth: 0 }} onClick={() => navigate(`/u/dealers/${dealer._id}`)}>
                          View
                        </Button>
                        {hasPaymentAccess && (
                          <Button
                            size="small"
                            variant="outlined"
                            sx={{ textTransform: "none", minWidth: 0, py: 0 }}
                            onClick={() => setCreditDealer(dealer)}
                          >
                            Credit wallet
                          </Button>
                        )}
                        <Button
                          size="small"
                          sx={{ textTransform: "none", minWidth: 0 }}
                          onClick={() => navigate(`/u/dealers/${dealer._id}?tab=ledger`)}
                        >
                          Wallet ledger
                        </Button>
                        <Button
                          size="small"
                          sx={{ textTransform: "none", minWidth: 0 }}
                          onClick={() => navigate(`/u/dealers/${dealer._id}?tab=plants`)}
                        >
                          Plant ledger
                        </Button>
                        {canResetPassword && (
                          <Tooltip title="Reset login password to 1234">
                            <Button
                              size="small"
                              color="warning"
                              sx={{ textTransform: "none", minWidth: 0 }}
                              onClick={() => handleResetPassword(dealer)}
                            >
                              Reset
                            </Button>
                          </Tooltip>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <Box sx={{ px: 2, py: 1, borderTop: "1px solid #E7E2D8", bgcolor: "#F8F7F4" }}>
            <Typography variant="caption" color="text.secondary">
              {visible.length} of {dealers.length} dealers
            </Typography>
          </Box>
        </TableContainer>
      )}

      <DealerWalletCreditDialog
        open={Boolean(creditDealer)}
        onClose={() => setCreditDealer(null)}
        initialDealer={creditDealer}
        onSuccess={loadDealers}
      />
    </Container>
  )
}
