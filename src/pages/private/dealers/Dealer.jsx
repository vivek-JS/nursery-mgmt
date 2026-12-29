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
  TextField,
  Typography,
} from "@mui/material"
import { Refresh as RefreshIcon, Search as SearchIcon } from "@mui/icons-material"
import { useNavigate } from "react-router-dom"
import { API, NetworkManager } from "network/core"
import { useHasPaymentAccess, useIsSuperAdmin, useIsOfficeAdmin } from "utils/roleUtils"
import { resetUserPasswordToDefault } from "utils/resetUserPasswordToDefault"
import DealerWalletCreditDialog from "components/Modals/DealerWalletCreditDialog"

const num = (n) => (Number(n) || 0).toLocaleString("en-IN")
const rupees = (n) => `₹${num(n)}`

const headCell = { fontWeight: 700, bgcolor: "#F3F4F6", whiteSpace: "nowrap" }
const actionBtn = { textTransform: "none", minWidth: 0, px: 1 }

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

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return dealers
    return dealers.filter((d) =>
      [d.name, d.phoneNumber, d.location?.village, d.location?.taluka, d.location?.district]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [dealers, search])

  const handleResetPassword = async (dealer) => {
    await resetUserPasswordToDefault({ id: dealer._id, name: dealer.name || "this dealer" })
  }

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 2, flexWrap: "wrap" }}>
        <Typography variant="h5" fontWeight={700} sx={{ flex: 1 }}>
          Dealers
        </Typography>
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
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={headCell}>Dealer</TableCell>
                <TableCell sx={headCell}>Phone</TableCell>
                <TableCell sx={headCell}>Village</TableCell>
                <TableCell sx={headCell} align="right">
                  Wallet
                </TableCell>
                <TableCell sx={headCell}>Quantity by variety</TableCell>
                <TableCell sx={headCell} align="right">
                  Total qty
                </TableCell>
                <TableCell sx={headCell} align="right">
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>
                    {dealers.length ? "No dealer matches this search." : "No dealers found."}
                  </TableCell>
                </TableRow>
              ) : (
                visible.map((dealer) => (
                  <TableRow key={dealer._id} hover sx={{ verticalAlign: "top" }}>
                    <TableCell>
                      <Typography
                        variant="body2"
                        fontWeight={600}
                        sx={{ cursor: "pointer", "&:hover": { textDecoration: "underline" } }}
                        onClick={() => navigate(`/u/dealers/${dealer._id}`)}
                      >
                        {dealer.name || "—"}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{dealer.phoneNumber || "—"}</TableCell>
                    <TableCell>
                      {[dealer.location?.village, dealer.location?.taluka].filter(Boolean).join(", ") || "—"}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      {rupees(dealer.availableAmount)}
                    </TableCell>
                    <TableCell>
                      {(dealer.varieties || []).length === 0 ? (
                        <Typography variant="body2" color="text.secondary">
                          —
                        </Typography>
                      ) : (
                        <Table size="small" sx={{ "& td": { border: 0, py: 0.25, px: 0.5 } }}>
                          <TableBody>
                            {dealer.varieties.map((v) => (
                              <TableRow key={`${v.plantId}_${v.subtypeId}`}>
                                <TableCell sx={{ whiteSpace: "nowrap" }}>
                                  {v.plantName} · {v.variety}
                                </TableCell>
                                <TableCell align="right" sx={{ fontWeight: 600 }}>
                                  {num(v.quantity)}
                                </TableCell>
                                <TableCell align="right" sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
                                  {num(v.remaining)} left
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      {num(dealer.totalQuantity)}
                    </TableCell>
                    <TableCell align="right">
                      <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end", flexWrap: "wrap" }}>
                        <Button size="small" sx={actionBtn} onClick={() => navigate(`/u/dealers/${dealer._id}`)}>
                          View
                        </Button>
                        <Button
                          size="small"
                          sx={actionBtn}
                          onClick={() => navigate(`/u/dealers/${dealer._id}?tab=ledger`)}
                        >
                          Ledger
                        </Button>
                        {hasPaymentAccess && (
                          <Button size="small" sx={actionBtn} onClick={() => setCreditDealer(dealer)}>
                            Credit
                          </Button>
                        )}
                        {canResetPassword && (
                          <Button
                            size="small"
                            color="warning"
                            sx={actionBtn}
                            onClick={() => handleResetPassword(dealer)}
                          >
                            Reset password
                          </Button>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <Box sx={{ px: 2, py: 1, borderTop: "1px solid", borderColor: "divider" }}>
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
