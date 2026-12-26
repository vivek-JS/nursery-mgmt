import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { useNavigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import LocationSelector from "components/LocationSelector";
import { useUserData } from "utils/roleUtils";
import { isSuperAdminUser } from "workspace/agriAccess";
import { canApproveRamAgriParty } from "./counterPermissions";
import { partyStatusOf } from "./counterFormat";
import { COUNTER } from "./counterTheme";
import { cardSx, fieldSx, pageCanvasSx, primaryBtnSx, stickyFooterSx } from "./counterUi";

const STEPS = ["Basic details", "Credit & bank", "Licences & review"];

const BUSINESS_TYPES = [
  { value: "MERCHANT", label: "Retailer (Krishi Seva Kendra)" },
  { value: "MERCHANT", label: "Wholesaler / Distributor" },
  { value: "COMPANY", label: "Company / FPO" },
  { value: "FARMER", label: "Farmer" },
];

function buildDraft(form, roles) {
  const roleToken =
    roles.buyer && roles.supplier ? "both" : roles.supplier ? "SUPPLIER" : "BUYER";
  return {
    type: "onboard",
    fields: {
      role: roleToken,
      type: form.partyType,
      name: form.shopName,
      firm: form.contactPerson,
      village: form.village,
      taluka: form.taluka,
      district: form.district,
      mobile: form.mobile,
      "credit limit": form.creditLimit,
      "credit days": form.creditDays,
      "account no": form.accountNo,
      ifsc: form.ifsc,
      gstin: form.gstin,
    },
  };
}

function StepTab({ index, label, active, done }) {
  return (
    <Stack
      direction="row"
      alignItems="center"
      spacing={1.25}
      sx={{
        px: 2,
        py: 1.35,
        borderRadius: "12px",
        border: `1px solid ${active ? COUNTER.primary : COUNTER.line}`,
        bgcolor: active ? COUNTER.primaryContainer : COUNTER.surface,
        boxShadow: active ? "0 4px 14px rgba(47,107,60,0.12)" : "none",
        flex: 1,
        minWidth: 0,
      }}
    >
      <Box
        sx={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 700,
          fontSize: 14,
          bgcolor: active || done ? COUNTER.primary : COUNTER.surfaceHigh,
          color: active || done ? COUNTER.onPrimary : COUNTER.onSurfaceVariant,
        }}
      >
        {index + 1}
      </Box>
      <Typography sx={{ fontWeight: 700, fontSize: 14, color: active ? COUNTER.primary : COUNTER.ink }} noWrap>
        {label}
      </Typography>
    </Stack>
  );
}

function RoleChip({ label, checked, onChange }) {
  return (
    <Button
      onClick={() => onChange(!checked)}
      sx={{
        flex: 1,
        justifyContent: "flex-start",
        gap: 1,
        py: 1.25,
        px: 1.5,
        borderRadius: "8px",
        border: `1px solid ${checked ? COUNTER.primary : COUNTER.line}`,
        bgcolor: checked ? COUNTER.primaryContainer : COUNTER.surface,
        color: COUNTER.ink,
        fontWeight: 700,
        textTransform: "none",
      }}
    >
      <Checkbox
        checked={checked}
        icon={<Box sx={{ width: 20, height: 20, border: `2px solid ${COUNTER.line}`, borderRadius: 1 }} />}
        checkedIcon={<CheckCircleIcon sx={{ color: COUNTER.primary }} />}
        sx={{ p: 0 }}
        readOnly
      />
      {label}
    </Button>
  );
}

export default function CounterMerchantNew() {
  const navigate = useNavigate();
  const user = useUserData();
  const [step, setStep] = useState(0);
  const [roles, setRoles] = useState({ buyer: true, supplier: false });
  const [businessLabel, setBusinessLabel] = useState(BUSINESS_TYPES[0].label);
  const [form, setForm] = useState({
    partyType: "MERCHANT",
    shopName: "",
    contactPerson: "",
    state: "Maharashtra",
    district: "",
    taluka: "",
    village: "",
    mobile: "",
    creditLimit: "",
    creditDays: "30",
    accountNo: "",
    ifsc: "",
    gstin: "",
    licenceSeed: "",
    licenceFert: "",
  });
  const [dup, setDup] = useState(null);
  const [warn, setWarn] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmedSame, setConfirmedSame] = useState(false);

  useEffect(() => {
    if (!user) return;
    const { defaultState, defaultDistrict, defaultTaluka, defaultVillage } = user;
    setForm((f) => ({
      ...f,
      state: defaultState || f.state || "Maharashtra",
      district: defaultDistrict || f.district,
      taluka: defaultTaluka || f.taluka,
      village: defaultVillage || f.village,
    }));
  }, [user]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const partyType = useMemo(() => {
    const hit = BUSINESS_TYPES.find((b) => b.label === businessLabel);
    return hit?.value || "MERCHANT";
  }, [businessLabel]);

  useEffect(() => {
    set("partyType", partyType);
  }, [partyType]);

  const checkMobile = async () => {
    if (form.mobile.length !== 10) return;
    try {
      const res = await axiosInstance.get("/ram-agri-input/parties/check-mobile", { params: { mobile: form.mobile } });
      setDup(res.data?.data || null);
    } catch {
      setDup(null);
    }
  };

  const missingBasic =
    !form.shopName.trim() ||
    !form.contactPerson.trim() ||
    !form.village ||
    !form.district ||
    !form.taluka ||
    form.mobile.length !== 10;

  const missingCredit =
    roles.buyer && partyType !== "FARMER" && (!form.creditLimit.trim() || !form.creditDays.trim());
  const missingBank = roles.supplier && (!form.accountNo.trim() || !form.ifsc.trim());

  const submit = async () => {
    setError("");
    setSaving(true);
    try {
      const payload = { ...form, partyType };
      const idempotencyKey = crypto.randomUUID();
      const res = await axiosInstance.post(
        "/ram-agri-input/parties/draft",
        { draft: buildDraft(payload, roles), confirmedSameParty: confirmedSame },
        { headers: { "Idempotency-Key": idempotencyKey } }
      );
      if (res.data?.warn === "O03" && !confirmedSame) {
        setWarn("Similar shop name in same village. Confirm Create anyway on review.");
        setStep(2);
        return;
      }
      if (res.data?.duplicate === "O01") {
        setDup(res.data.data?.party || res.data.data);
        setError("Mobile exists — use Add role on existing record (admin).");
        return;
      }
      const saved = res.data?.data?.party;
      const savedStatus = partyStatusOf(saved) || res.data?.data?.partyStatus;
      if (saved?._id && savedStatus === "ACTIVE") {
        navigate(`/u/ram-agri-input/counter/merchants/${saved._id}`);
      } else {
        navigate("/u/ram-agri-input/counter/merchants?status=PENDING");
      }
    } catch (e) {
      setError(e.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const superDirectActivate = canApproveRamAgriParty(user) && isSuperAdminUser(user);
  const nextLabel =
    step === 0
      ? "Next: Credit & bank"
      : step === 1
        ? "Next: Licences & review"
        : superDirectActivate
          ? "Create & activate"
          : "Send for approval";

  return (
    <Box sx={{ ...pageCanvasSx, maxWidth: 980, mx: "auto", pb: 12 }}>
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1.25}>
        {STEPS.map((label, i) => (
          <StepTab key={label} index={i} label={label} active={step === i} done={step > i} />
        ))}
      </Stack>

      {dup && (
        <Alert severity="warning" sx={{ fontWeight: 600 }}>
          Existing: {dup.name} ({dup.code}). Same mobile — add role via admin if needed.
        </Alert>
      )}
      {warn && <Alert severity="warning">{warn}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}

      <Box sx={{ ...cardSx, p: { xs: 2.5, md: 3.5 } }}>
        {step === 0 && (
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Typography sx={{ fontWeight: 700, mb: 1 }}>Merchant role</Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <RoleChip label="Buyer" checked={roles.buyer} onChange={(v) => setRoles((r) => ({ ...r, buyer: v }))} />
                <RoleChip
                  label="Supplier"
                  checked={roles.supplier}
                  onChange={(v) => setRoles((r) => ({ ...r, supplier: v }))}
                />
              </Stack>
              {!roles.buyer && !roles.supplier && (
                <Typography sx={{ color: COUNTER.block, fontSize: 13, fontWeight: 600, mt: 1 }}>
                  Select at least one role
                </Typography>
              )}
            </Grid>

            <Grid item xs={12} md={6}>
              <FormControl fullWidth size="small" sx={fieldSx}>
                <InputLabel>Business type</InputLabel>
                <Select
                  label="Business type"
                  value={businessLabel}
                  onChange={(e) => setBusinessLabel(e.target.value)}
                  sx={{ fontWeight: 600 }}
                >
                  {BUSINESS_TYPES.map((b) => (
                    <MenuItem key={b.label} value={b.label} sx={{ fontWeight: 600 }}>
                      {b.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} md={6} />

            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                size="small"
                required
                label="Firm / Shop name"
                placeholder="e.g. Patil Krishi Seva Kendra"
                value={form.shopName}
                onChange={(e) => set("shopName", e.target.value)}
                InputLabelProps={{ sx: { fontWeight: 600 } }}
                sx={fieldSx}
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                size="small"
                required
                label="Contact person"
                sx={fieldSx}
                placeholder="e.g. Rajesh Patil"
                value={form.contactPerson}
                onChange={(e) => set("contactPerson", e.target.value)}
                inputProps={{ sx: { fontWeight: 600 } }}
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                size="small"
                required
                label="Mobile number"
                placeholder="10-digit mobile (e.g. 9823045612)"
                value={form.mobile}
                onChange={(e) => set("mobile", e.target.value.replace(/\D/g, "").slice(0, 10))}
                onBlur={checkMobile}
                inputProps={{ inputMode: "numeric", sx: { fontWeight: 600 } }}
                helperText="Checked for duplicates when you leave this field"
                sx={fieldSx}
              />
            </Grid>

            <Grid item xs={12}>
              <Typography sx={{ fontWeight: 700, mb: 0.5 }}>Location (state → village) *</Typography>
              <LocationSelector
                selectedState={form.state}
                selectedDistrict={form.district}
                selectedTaluka={form.taluka}
                selectedVillage={form.village}
                onStateChange={(value) =>
                  setForm((f) => ({ ...f, state: value, district: "", taluka: "", village: "" }))
                }
                onDistrictChange={(value) => setForm((f) => ({ ...f, district: value, taluka: "", village: "" }))}
                onTalukaChange={(value) => setForm((f) => ({ ...f, taluka: value, village: "" }))}
                onVillageChange={(value) => set("village", value)}
                required
                showLabels={false}
                compact
                autoFill
                className=""
              />
              <Typography sx={{ fontSize: 12, fontWeight: 600, color: COUNTER.onSurfaceVariant, mt: 1 }}>
                {user?.defaultState
                  ? "Using your saved defaults where available. Change if needed."
                  : "Maharashtra pre-selected. Select district, taluka and village."}
              </Typography>
            </Grid>
          </Grid>
        )}

        {step === 1 && (
          <Grid container spacing={2}>
            {roles.buyer && partyType !== "FARMER" && (
              <>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Credit limit (₹)"
                    value={form.creditLimit}
                    onChange={(e) => set("creditLimit", e.target.value)}
                    inputProps={{ sx: { fontWeight: 600 } }}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Credit days"
                    value={form.creditDays}
                    onChange={(e) => set("creditDays", e.target.value)}
                    inputProps={{ sx: { fontWeight: 600 } }}
                  />
                </Grid>
              </>
            )}
            {roles.supplier && (
              <>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    size="small"
                    type="password"
                    label="Account number"
                    value={form.accountNo}
                    onChange={(e) => set("accountNo", e.target.value)}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    size="small"
                    label="IFSC"
                    value={form.ifsc}
                    onChange={(e) => set("ifsc", e.target.value.toUpperCase())}
                  />
                </Grid>
              </>
            )}
            {!roles.buyer && !roles.supplier && (
              <Grid item xs={12}>
                <Alert severity="info">Go back and select buyer and/or supplier.</Alert>
              </Grid>
            )}
          </Grid>
        )}

        {step === 2 && (
          <Stack spacing={2}>
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  size="small"
                  label="GSTIN (optional)"
                  value={form.gstin}
                  onChange={(e) => set("gstin", e.target.value)}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  size="small"
                  label="Seed licence no. (optional)"
                  value={form.licenceSeed}
                  onChange={(e) => set("licenceSeed", e.target.value)}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  size="small"
                  label="Fertilizer licence no. (optional)"
                  value={form.licenceFert}
                  onChange={(e) => set("licenceFert", e.target.value)}
                />
              </Grid>
            </Grid>
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: COUNTER.surfaceLow, border: `1px solid ${COUNTER.line}` }}>
              <Typography sx={{ fontWeight: 700, mb: 1 }}>Review</Typography>
              <Typography sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.6 }}>
                {form.shopName} · {form.contactPerson}
                <br />
                {form.village}, {form.taluka}, {form.district}, {form.state}
                <br />
                Mobile: {form.mobile} · Roles: {[roles.buyer && "Buyer", roles.supplier && "Supplier"].filter(Boolean).join(", ")}
              </Typography>
            </Box>
            {warn && (
              <FormControlLabel
                control={<Checkbox checked={confirmedSame} onChange={(e) => setConfirmedSame(e.target.checked)} />}
                label="Create anyway (same village / similar name)"
                sx={{ fontWeight: 600 }}
              />
            )}
          </Stack>
        )}
      </Box>

      <Box sx={{ ...stickyFooterSx, display: "flex", justifyContent: "center" }}>
        <Stack direction="row" spacing={1.25} sx={{ width: "100%", maxWidth: 980 }}>
          {step > 0 && (
            <Button onClick={() => setStep(step - 1)} sx={{ fontWeight: 700 }}>
              Back
            </Button>
          )}
          {step < 2 ? (
            <Button
              variant="contained"
              disabled={
                (step === 0 && (missingBasic || (!roles.buyer && !roles.supplier))) ||
                (step === 1 && missingCredit) ||
                (step === 1 && missingBank)
              }
              sx={{ ...primaryBtnSx, ml: "auto" }}
              onClick={() => setStep(step + 1)}
            >
              {nextLabel}
            </Button>
          ) : (
            <Button
              variant="contained"
              disabled={saving || missingBasic || (warn && !confirmedSame)}
              sx={{ ...primaryBtnSx, ml: "auto" }}
              onClick={submit}
            >
              {saving ? "Saving…" : nextLabel}
            </Button>
          )}
        </Stack>
      </Box>
    </Stack>
    </Box>
  );
}