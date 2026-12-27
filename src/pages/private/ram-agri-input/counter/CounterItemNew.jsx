import React, { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Grid,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import GrassOutlinedIcon from "@mui/icons-material/GrassOutlined";
import ScienceOutlinedIcon from "@mui/icons-material/ScienceOutlined";
import { Navigate, useNavigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { useUserData } from "utils/roleUtils";
import { canApproveRamAgriParty } from "./counterPermissions";
import { COUNTER } from "./counterTheme";
import { cardSx, fieldSx, outlineBtnSx, pageCanvasSx, primaryBtnSx, stickyFooterSx } from "./counterUi";

const PACKS = ["BAG", "PKT", "KG", "LTR", "BOTTLE"];
const UOMS = ["KG", "LTR", "GM", "ML", "NOS"];

const TEMPLATES = [
  { label: "DAP", name: "DAP", code: "DAP001", category: "FERTILIZER", pack: "BAG", qty: "50", aliases: "डीएपी, dap" },
  { label: "Urea", name: "Urea", code: "UREA001", category: "FERTILIZER", pack: "BAG", qty: "45", aliases: "युरिया, urea" },
  { label: "10:26:26", name: "10:26:26", code: "NPK102626", category: "FERTILIZER", pack: "BAG", qty: "50", aliases: "१०:२६:२६" },
  { label: "Wheat seed", name: "Wheat seed", code: "WHEAT001", category: "SEED", pack: "BAG", qty: "40", aliases: "गहू बियाणे" },
];

const emptyPack = (category) =>
  category === "SEED" ? { name: "PKT", baseQty: "1" } : { name: "BAG", baseQty: "50" };

function suggestCode(name) {
  return String(name || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
}

export default function CounterItemNew() {
  const user = useUserData();
  const navigate = useNavigate();
  const canAdd = canApproveRamAgriParty(user);
  const [category, setCategory] = useState("FERTILIZER");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [baseUom, setBaseUom] = useState("KG");
  const [gstRate, setGstRate] = useState("5");
  const [aliases, setAliases] = useState("");
  const [packs, setPacks] = useState([emptyPack("FERTILIZER")]);
  const [sellRate, setSellRate] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const aliasList = useMemo(
    () =>
      aliases
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean),
    [aliases]
  );

  const missing = useMemo(() => {
    if (!name.trim()) return "Product name required";
    if (!code.trim()) return "Product code required";
    if (!packs.length) return "Add at least one pack";
    for (let i = 0; i < packs.length; i++) {
      if (!packs[i].name) return `Pack ${i + 1}: choose pack`;
      if (!(Number(packs[i].baseQty) > 0)) return `Pack ${i + 1}: qty in ${baseUom} required`;
    }
    if (sellRate && !(Number(sellRate) > 0)) return "Sell rate must be more than 0";
    return "";
  }, [name, code, packs, baseUom, sellRate]);

  if (!canAdd) return <Navigate to="/u/ram-agri-input/counter/items" replace />;

  const applyTemplate = (t) => {
    setName(t.name);
    setCode(t.code);
    setCodeTouched(true);
    setCategory(t.category);
    setBaseUom("KG");
    setPacks([{ name: t.pack, baseQty: t.qty }]);
    setAliases(t.aliases);
    setGstRate(t.category === "SEED" ? "0" : "5");
  };

  const onName = (v) => {
    setName(v);
    if (!codeTouched) setCode(suggestCode(v));
  };

  const onCategory = (next) => {
    setCategory(next);
    setPacks([emptyPack(next)]);
    setGstRate(next === "SEED" ? "0" : "5");
  };

  const submit = async () => {
    setError("");
    setSaving(true);
    try {
      await axiosInstance.post("/ram-agri-input/items", {
        code: code.trim(),
        name: name.trim(),
        category,
        baseUom,
        gstRate,
        aliases: aliasList,
        packs: packs.map((p) => ({ name: p.name, baseQty: p.baseQty })),
        sellRate: sellRate.trim() || undefined,
        sellPack: packs[0]?.name,
      });
      navigate("/u/ram-agri-input/counter/items");
    } catch (e) {
      setError(e.response?.data?.message || "Could not save product");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ ...pageCanvasSx, maxWidth: 1080, mx: "auto", pb: 12 }}>
      <Stack spacing={2.5}>
        <Box>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>New product</Typography>
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 0.5 }}>
            Add a catalog item once. Purchase, WhatsApp, opening stock, and sell all use this product. Saving does not add qty.
          </Typography>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}

        <Box sx={{ ...cardSx, p: 2 }}>
          <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary, letterSpacing: 0.4, mb: 1.25 }}>
            QUICK FILL
          </Typography>
          <Stack direction="row" flexWrap="wrap" gap={1}>
            {TEMPLATES.map((t) => (
              <Chip
                key={t.code}
                label={t.label}
                onClick={() => applyTemplate(t)}
                sx={{ fontWeight: 700, bgcolor: COUNTER.primaryContainer, color: COUNTER.onPrimaryContainer }}
              />
            ))}
          </Stack>
        </Box>

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1.55fr) minmax(260px, 0.75fr)" }, gap: 2 }}>
          <Stack spacing={2}>
            <Box sx={{ ...cardSx, p: { xs: 2, md: 2.5 } }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary, mb: 1.5 }}>1 · TYPE</Typography>
              <Grid container spacing={1.5}>
                {[
                  { id: "FERTILIZER", label: "Fertilizer", hint: "DAP, urea, NPK", Icon: ScienceOutlinedIcon },
                  { id: "SEED", label: "Seed", hint: "Crop seed packs", Icon: GrassOutlinedIcon },
                ].map((c) => {
                  const active = category === c.id;
                  return (
                    <Grid item xs={12} sm={6} key={c.id}>
                      <Box
                        component="button"
                        type="button"
                        onClick={() => onCategory(c.id)}
                        sx={{
                          width: "100%",
                          textAlign: "left",
                          p: 1.75,
                          borderRadius: "12px",
                          border: `1px solid ${active ? COUNTER.primary : COUNTER.line}`,
                          bgcolor: active ? COUNTER.primaryContainer : COUNTER.surface,
                          cursor: "pointer",
                        }}
                      >
                        <Stack direction="row" spacing={1.25} alignItems="center">
                          <c.Icon sx={{ color: COUNTER.primary }} />
                          <Box>
                            <Typography sx={{ fontWeight: 700 }}>{c.label}</Typography>
                            <Typography sx={{ fontSize: 12, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>{c.hint}</Typography>
                          </Box>
                        </Stack>
                      </Box>
                    </Grid>
                  );
                })}
              </Grid>
            </Box>

            <Box sx={{ ...cardSx, p: { xs: 2, md: 2.5 } }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary, mb: 1.5 }}>2 · PRODUCT</Typography>
              <Grid container spacing={1.5}>
                <Grid item xs={12} md={7}>
                  <TextField fullWidth size="small" label="Product name" value={name} onChange={(e) => onName(e.target.value)} sx={fieldSx} />
                </Grid>
                <Grid item xs={12} md={5}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Code"
                    value={code}
                    onChange={(e) => {
                      setCodeTouched(true);
                      setCode(e.target.value.toUpperCase());
                    }}
                    helperText="Unique. Auto from name."
                    sx={fieldSx}
                  />
                </Grid>
                <Grid item xs={6} md={4}>
                  <TextField select fullWidth size="small" label="Base unit" value={baseUom} onChange={(e) => setBaseUom(e.target.value)} sx={fieldSx}>
                    {UOMS.map((u) => (
                      <MenuItem key={u} value={u}>
                        {u}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid item xs={6} md={4}>
                  <TextField fullWidth size="small" label="GST %" value={gstRate} onChange={(e) => setGstRate(e.target.value)} sx={fieldSx} />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Sell rate (optional)"
                    value={sellRate}
                    onChange={(e) => setSellRate(e.target.value)}
                    helperText="For sell later. PO uses typed rate."
                    sx={fieldSx}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Other names / aliases"
                    placeholder="डीएपी, dap, डीएपी 50kg"
                    value={aliases}
                    onChange={(e) => setAliases(e.target.value)}
                    helperText="Comma separated. WhatsApp can match these names."
                    sx={fieldSx}
                  />
                </Grid>
              </Grid>
            </Box>

            <Box sx={{ ...cardSx, p: { xs: 2, md: 2.5 } }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary }}>3 · PACKS</Typography>
                <Button startIcon={<AddIcon />} onClick={() => setPacks((rows) => [...rows, emptyPack(category)])} sx={{ fontWeight: 700 }}>
                  Add pack
                </Button>
              </Stack>
              <Stack spacing={1.25}>
                {packs.map((pack, idx) => (
                  <Grid container spacing={1.25} key={idx} alignItems="center">
                    <Grid item xs={6} md={5}>
                      <TextField
                        select
                        fullWidth
                        size="small"
                        label="Pack"
                        value={pack.name}
                        onChange={(e) => setPacks((rows) => rows.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))}
                        sx={fieldSx}
                      >
                        {PACKS.map((p) => (
                          <MenuItem key={p} value={p}>
                            {p}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                    <Grid item xs={6} md={5}>
                      <TextField
                        fullWidth
                        size="small"
                        label={`Qty in ${baseUom}`}
                        value={pack.baseQty}
                        onChange={(e) => setPacks((rows) => rows.map((r, i) => (i === idx ? { ...r, baseQty: e.target.value } : r)))}
                        sx={fieldSx}
                      />
                    </Grid>
                    <Grid item xs={12} md={2}>
                      <IconButton
                        disabled={packs.length === 1}
                        onClick={() => setPacks((rows) => rows.filter((_, i) => i !== idx))}
                        aria-label="Remove pack"
                      >
                        <DeleteOutlineIcon />
                      </IconButton>
                    </Grid>
                  </Grid>
                ))}
              </Stack>
            </Box>
          </Stack>

          <Box sx={{ ...cardSx, p: 2.5, position: { lg: "sticky" }, top: 112 }}>
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: COUNTER.primary, mb: 1.5 }}>PREVIEW</Typography>
            <Typography sx={{ fontSize: 22, fontWeight: 700 }}>{name || "Product name"}</Typography>
            <Typography sx={{ fontWeight: 700, color: COUNTER.onSurfaceVariant, mt: 0.4 }}>{code || "CODE"}</Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 1.25 }} flexWrap="wrap">
              <Chip size="small" label={category} sx={{ fontWeight: 700 }} />
              <Chip size="small" label={baseUom} sx={{ fontWeight: 700 }} />
              <Chip size="small" label={`GST ${gstRate || 0}%`} sx={{ fontWeight: 700 }} />
            </Stack>
            <Box sx={{ mt: 2 }}>
              {packs.map((p, i) => (
                <Typography key={`${p.name}-${i}`} sx={{ fontWeight: 600, fontSize: 14 }}>
                  {p.name} = {p.baseQty || "—"} {baseUom}
                </Typography>
              ))}
            </Box>
            {aliasList.length > 0 && (
              <Typography sx={{ mt: 1.5, fontSize: 13, fontWeight: 600, color: COUNTER.onSurfaceVariant }}>
                Also: {aliasList.join(", ")}
              </Typography>
            )}
            {sellRate && (
              <Typography sx={{ mt: 1, fontWeight: 700 }}>Sell ₹{sellRate} / {packs[0]?.name}</Typography>
            )}
            <Alert severity="info" sx={{ mt: 2, fontWeight: 600 }}>
              After save, add qty with Opening stock or Purchase → Goods received.
            </Alert>
            {missing && (
              <Typography sx={{ mt: 1.25, fontSize: 13, fontWeight: 700, color: COUNTER.warn }}>{missing}</Typography>
            )}
          </Box>
        </Box>
      </Stack>

      <Box sx={{ ...stickyFooterSx, display: "flex", justifyContent: "center" }}>
        <Stack direction="row" spacing={1.25} sx={{ width: "100%", maxWidth: 1080 }}>
          <Button onClick={() => navigate("/u/ram-agri-input/counter/items")} sx={{ fontWeight: 700 }}>
            Back
          </Button>
          <Button variant="outlined" onClick={() => navigate("/u/ram-agri-input/counter/items")} sx={{ ...outlineBtnSx, minHeight: 44 }}>
            Cancel
          </Button>
          <Button variant="contained" disabled={saving || Boolean(missing)} title={missing} sx={{ ...primaryBtnSx, ml: "auto" }} onClick={submit}>
            {saving ? "Saving…" : "Save product"}
          </Button>
        </Stack>
      </Box>
    </Box>
  );
}
