import React, { useState } from "react";
import {
  Alert,
  Button,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from "@mui/material";
import { useNavigate } from "react-router-dom";
import axiosInstance from "services/axiosConfig";
import { COUNTER } from "./counterTheme";

const steps = ["Basic details", "Credit & bank", "Review"];

function buildDraft(form) {
  return {
    type: "onboard",
    fields: {
      role: form.role,
      type: form.partyType,
      name: form.name,
      firm: form.firm,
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

export default function CounterMerchantNew() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    role: "BUYER",
    partyType: "MERCHANT",
    name: "",
    firm: "",
    village: "",
    taluka: "",
    district: "",
    mobile: "",
    creditLimit: "",
    creditDays: "30",
    accountNo: "",
    ifsc: "",
    gstin: "",
  });
  const [dup, setDup] = useState(null);
  const [warn, setWarn] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmedSame, setConfirmedSame] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const checkMobile = async () => {
    if (form.mobile.length !== 10) return;
    try {
      const res = await axiosInstance.get("/ram-agri-input/parties/check-mobile", { params: { mobile: form.mobile } });
      setDup(res.data?.data || null);
    } catch {
      setDup(null);
    }
  };

  const missingBasic = !form.name || !form.village || form.mobile.length !== 10;

  const submit = async () => {
    setError("");
    setSaving(true);
    try {
      const idempotencyKey = crypto.randomUUID();
      const res = await axiosInstance.post(
        "/ram-agri-input/parties/draft",
        { draft: buildDraft(form), confirmedSameParty: confirmedSame },
        { headers: { "Idempotency-Key": idempotencyKey } }
      );
      if (res.data?.warn === "O03" && !confirmedSame) {
        setWarn("Similar name in same village. Confirm Create anyway on review.");
        setStep(2);
        return;
      }
      if (res.data?.duplicate === "O01") {
        setDup(res.data.data.party);
        setError("Mobile exists — use Add role on existing record (admin).");
        return;
      }
      navigate("/u/ram-agri-input/counter/merchants");
    } catch (e) {
      setError(e.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2} maxWidth={560}>
      <Typography variant="h6" fontWeight={800}>
        New merchant
      </Typography>
      <Stepper activeStep={step} alternativeLabel>
        {steps.map((s) => (
          <Step key={s}>
            <StepLabel>{s}</StepLabel>
          </Step>
        ))}
      </Stepper>
      {dup && (
        <Alert severity="warning">
          Existing: {dup.name} ({dup.code}). Same mobile — add role via admin if needed.
        </Alert>
      )}
      {warn && <Alert severity="warning">{warn}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}

      {step === 0 && (
        <Stack spacing={1.5}>
          <TextField select SelectProps={{ native: true }} label="Role" value={form.role} onChange={(e) => set("role", e.target.value)}>
            <option value="BUYER">Buyer</option>
            <option value="SUPPLIER">Supplier</option>
            <option value="both">Both</option>
          </TextField>
          <TextField label="Name *" value={form.name} onChange={(e) => set("name", e.target.value)} />
          <TextField label="Village *" value={form.village} onChange={(e) => set("village", e.target.value)} />
          <TextField
            label="Mobile *"
            value={form.mobile}
            onChange={(e) => set("mobile", e.target.value.replace(/\D/g, "").slice(0, 10))}
            onBlur={checkMobile}
            inputProps={{ inputMode: "numeric" }}
          />
          <TextField label="Firm" value={form.firm} onChange={(e) => set("firm", e.target.value)} />
          <TextField label="Taluka" value={form.taluka} onChange={(e) => set("taluka", e.target.value)} />
          <TextField label="District" value={form.district} onChange={(e) => set("district", e.target.value)} />
          <Button disabled={missingBasic} variant="contained" sx={{ bgcolor: COUNTER.primary }} onClick={() => setStep(1)}>
            Next
          </Button>
        </Stack>
      )}

      {step === 1 && (
        <Stack spacing={1.5}>
          {form.role.includes("BUYER") && (
            <>
              <TextField label="Credit limit" value={form.creditLimit} onChange={(e) => set("creditLimit", e.target.value)} />
              <TextField label="Credit days" value={form.creditDays} onChange={(e) => set("creditDays", e.target.value)} />
            </>
          )}
          {form.role.includes("SUPPLIER") && (
            <>
              <TextField label="Account no" type="password" value={form.accountNo} onChange={(e) => set("accountNo", e.target.value)} />
              <TextField label="IFSC" value={form.ifsc} onChange={(e) => set("ifsc", e.target.value.toUpperCase())} />
            </>
          )}
          <TextField label="GSTIN" value={form.gstin} onChange={(e) => set("gstin", e.target.value)} />
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setStep(0)}>Back</Button>
            <Button variant="contained" sx={{ bgcolor: COUNTER.primary }} onClick={() => setStep(2)}>
              Review
            </Button>
          </Stack>
        </Stack>
      )}

      {step === 2 && (
        <Stack spacing={1.5}>
          <Typography variant="body2" component="pre" sx={{ whiteSpace: "pre-wrap", bgcolor: "#f5f5f5", p: 1, borderRadius: 1 }}>
            {JSON.stringify(buildDraft(form).fields, null, 2)}
          </Typography>
          {warn && (
            <Button variant="outlined" color="warning" onClick={() => setConfirmedSame(true)}>
              Create anyway (same village)
            </Button>
          )}
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setStep(1)}>Back</Button>
            <Button
              variant="contained"
              disabled={saving || missingBasic}
              sx={{ bgcolor: COUNTER.primary }}
              onClick={submit}
            >
              {saving ? "Saving…" : "Send for approval"}
            </Button>
          </Stack>
          {missingBasic && (
            <Typography variant="caption" color="error">
              Mobile, name and village required
            </Typography>
          )}
        </Stack>
      )}
    </Stack>
  );
}