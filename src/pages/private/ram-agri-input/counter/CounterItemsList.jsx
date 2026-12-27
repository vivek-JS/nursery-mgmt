import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  InputAdornment,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import SearchIcon from "@mui/icons-material/Search";
import { useNavigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { useUserData } from "utils/roleUtils";
import { canApproveRamAgriParty } from "./counterPermissions";
import { COUNTER } from "./counterTheme";
import { decToNumber } from "./counterFormat";
import CounterTableCard from "./components/CounterTableCard";
import { fieldSx, pageCanvasSx, primaryBtnSx, sectionTitleSx, tableBodyCellSx, tableHeadCellSx } from "./counterUi";

function packLabel(item) {
  const packs = item.packs || [];
  if (!packs.length) return "—";
  return packs.map((p) => `${p.name} ${decToNumber(p.baseQty)}${item.baseUom || ""}`).join(" · ");
}

export default function CounterItemsList() {
  const navigate = useNavigate();
  const user = useUserData();
  const canAdd = canApproveRamAgriParty(user);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await axiosInstance.get("/ram-agri-input/items", { params: { q, limit: 100 } });
        if (!cancel && res.data?.success) setRows(res.data.data.rows || []);
      } catch {
        if (!cancel) setRows([]);
      } finally {
        if (!cancel) setLoading(false);
      }
    }, 250);
    return () => {
      cancel = true;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <Box sx={pageCanvasSx}>
      <Stack spacing={2.5}>
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1.5} alignItems={{ sm: "flex-end" }}>
          <Box>
            <Typography sx={sectionTitleSx}>Items & prices</Typography>
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.5 }}>
              Catalog for purchase, WhatsApp, opening stock, and sell. New product does not add qty.
            </Typography>
          </Box>
          {canAdd && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate("/u/ram-agri-input/counter/items/new")} sx={primaryBtnSx}>
              New product
            </Button>
          )}
        </Stack>

        <TextField
          size="small"
          placeholder="Search item code, name, alias…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          sx={{ maxWidth: 420, ...fieldSx }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" sx={{ color: COUNTER.onSurfaceVariant }} />
              </InputAdornment>
            ),
          }}
        />

        {loading ? (
          <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
            <CircularProgress size={36} sx={{ color: COUNTER.primary }} />
          </Box>
        ) : (
          <CounterTableCard>
            <Table size="medium">
              <TableHead>
                <TableRow>
                  {["Code", "Name", "Category", "Packs", "Base UOM"].map((h) => (
                    <TableCell key={h} sx={tableHeadCellSx}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} sx={{ py: 7, textAlign: "center" }}>
                      <Typography sx={{ fontWeight: 700, fontSize: 16 }}>No products yet</Typography>
                      <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.75, mb: 2 }}>
                        Add DAP, urea, seed, or any agri input once. Then use it on purchase.
                      </Typography>
                      {canAdd ? (
                        <Button variant="contained" onClick={() => navigate("/u/ram-agri-input/counter/items/new")} sx={primaryBtnSx}>
                          New product
                        </Button>
                      ) : (
                        <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant }}>Ask admin to add products.</Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((it) => (
                    <TableRow key={it._id} hover sx={{ "&:last-child td": { borderBottom: 0 } }}>
                      <TableCell sx={{ ...tableBodyCellSx, fontWeight: 700 }}>{it.code}</TableCell>
                      <TableCell sx={{ ...tableBodyCellSx, fontWeight: 700 }}>{it.name}</TableCell>
                      <TableCell sx={{ ...tableBodyCellSx, color: COUNTER.onSurfaceVariant }}>{it.category}</TableCell>
                      <TableCell sx={tableBodyCellSx}>{packLabel(it)}</TableCell>
                      <TableCell sx={tableBodyCellSx}>{it.baseUom}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CounterTableCard>
        )}
        {!canAdd && rows.length > 0 && (
          <Typography sx={{ fontWeight: 600, color: COUNTER.onSurfaceVariant, fontSize: 13 }}>
            Only admin can add a new product.
          </Typography>
        )}
      </Stack>
    </Box>
  );
}
