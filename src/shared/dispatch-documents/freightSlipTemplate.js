/**
 * 80mm thermal driver slip (tentative / final).
 * Layout follows the handwritten pad: slip no, date, crop qty, driver,
 * vehicle, delivery count, km × rate lines, bhatta, total km, signatures.
 * Black rules only — no fills — so a thermal head prints every line.
 * Shared by backend PDF (htmlToPdf) and web print — keep the copy in
 * nursery-mgmt/src/shared/dispatch-documents/ identical.
 */

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const money = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const qty = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
};

const FIELD_LABELS = {
  km: "KM",
  extraKm: "Extra 5km",
  billedKm: "Billable KM",
  localMarket: "Local rate",
  rateCardId: "Vehicle rate",
  loadType: "Load type",
  crop: "Crop",
  crates: "Crates",
  ratePerKm: "Rate/KM",
  freightAmount: "Freight",
  bhatta: "Bhatta",
  bhattas: "Bhatta",
  otherAmount: "Other",
  remarks: "Remarks",
  villages: "Villages",
};

export const freightFieldLabel = (f) => FIELD_LABELS[f] || f;

const displaySlipNumber = (slip) => String(slip?.slipNumber || "").replace(/^FS-/i, "") || "—";

const fmtSlipDate = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(dt);
};

const cell = "border:1px solid #000;padding:0.9mm 1.3mm;vertical-align:middle";

function kv(label, value, { html = false } = {}) {
  const v = html ? value : esc(value || "—");
  return `<tr>
    <td style="${cell};width:32mm;font-weight:700;font-size:7.5pt">${esc(label)}</td>
    <td style="${cell};text-align:right;font-weight:800;font-size:8.4pt">${v}</td>
  </tr>`;
}

function lineRow(n, label, amount) {
  const amt = amount == null ? "" : money(amount);
  return `<tr>
    <td style="${cell};width:7mm;text-align:center;font-weight:800">${n}</td>
    <td style="${cell};font-weight:700;overflow-wrap:anywhere">${esc(label)}</td>
    <td style="${cell};width:24mm;text-align:right;font-weight:800;white-space:nowrap">${amt}</td>
  </tr>`;
}

function spanRow(label, value, { grand = false } = {}) {
  const size = grand ? "11pt" : "8.2pt";
  return `<tr>
    <td colspan="2" style="${cell};font-weight:800;font-size:${size}">${esc(label)}</td>
    <td style="${cell};text-align:right;font-weight:900;font-size:${size};white-space:nowrap">${value}</td>
  </tr>`;
}

function noteRow(text) {
  return `<tr><td colspan="3" style="${cell};font-size:7pt;font-weight:600">${esc(text)}</td></tr>`;
}

function bhattaLines(entry) {
  const rows = Array.isArray(entry?.bhattas) ? entry.bhattas : [];
  const clean = rows
    .map((b) => ({ label: String(b?.name || "").trim() || "Bhatta", amount: Number(b?.amount) || 0 }))
    .filter((b) => b.label !== "Bhatta" || b.amount > 0);
  if (clean.length) return clean;
  if (Number(entry?.bhatta) > 0) return [{ label: "Bhatta", amount: Number(entry.bhatta) }];
  return [];
}

/** Working lines in the pad style: `82 × 12.75` then extra km, bhatta, other. */
function freightRows(entry) {
  const rows = [];
  if (!entry) return rows;
  if (entry.localMarket) {
    const plants = Number(entry.plants) || 0;
    const rate = Number(entry.ratePerPlant) || 0;
    rows.push({
      label: rate > 0 ? `${qty(plants)} × ${qty(rate)}` : "Freight",
      amount: Number(entry.freightAmount) || 0,
    });
  } else {
    const km = Number(entry.km) || 0;
    const extra = Number(entry.extraKm) || 0;
    const rate = Number(entry.ratePerKm) || 0;
    const billed = Number(entry.billedKm) > 0 ? Number(entry.billedKm) : round2(km + extra);
    const freight = round2(Number(entry.freightAmount) || 0);
    const mainAmt = round2(km * rate);
    const extraAmt = round2(extra * rate);
    const splitOk = rate > 0 && extra > 0 && Math.abs(round2(mainAmt + extraAmt) - freight) < 0.06;
    if (splitOk) {
      rows.push({ label: `${qty(km)} × ${qty(rate)}`, amount: mainAmt });
      const orders = Number(entry.orderCount) || 0;
      const per = Number(entry.extraKmPerOrder) || 5;
      const counted = orders > 1 && Math.abs(round2(orders * per) - extra) < 0.06;
      const hint = counted ? ` (${qty(orders)} × ${qty(per)} km)` : "";
      rows.push({ label: `${qty(extra)} × ${qty(rate)}${hint}`, amount: extraAmt });
    } else if (rate > 0 && (billed > 0 || km > 0)) {
      rows.push({ label: `${qty(billed || km)} × ${qty(rate)}`, amount: freight });
    } else {
      rows.push({ label: "Freight", amount: freight });
    }
  }
  for (const b of bhattaLines(entry)) rows.push(b);
  if (Number(entry.otherAmount) > 0) rows.push({ label: "Other", amount: Number(entry.otherAmount) });
  return rows;
}

function rateCaption(entry) {
  if (!entry) return "";
  const card = String(entry.rateCardName || "").trim();
  const load = entry.localMarket ? "Local" : String(entry.loadType || "").trim();
  const bits = [card, load].filter(Boolean);
  if (entry.localMarket && Number(entry.ratePerPlant) > 0) bits.push(`₹${qty(entry.ratePerPlant)}/plant`);
  else if (Number(entry.ratePerKm) > 0) bits.push(`₹${qty(entry.ratePerKm)}/km`);
  return bits.join(" · ");
}

function cropValue(line) {
  const plants = qty(line?.plants);
  const crates = Number(line?.crates) || 0;
  return crates > 0 ? `${plants} · ${qty(crates)} crt` : plants;
}

/**
 * @param {object} slip — FreightSlip (lean / JSON)
 * @param {{ stage?: "tentative"|"final" }} [opts]
 * @returns {string} inner HTML for an 80mm-wide receipt
 */
export function renderFreightSlipBody(slip, { stage } = {}) {
  const isFinal = (stage || (slip?.status === "FINAL" ? "final" : "tentative")) === "final" && slip?.final;
  const entry = isFinal ? slip.final : slip?.tentative;
  const stamp = isFinal ? "FINAL" : "TENTATIVE";
  const loads = (Array.isArray(slip?.loadSummary) ? slip.loadSummary : []).filter(
    (l) => (Number(l?.plants) || 0) > 0 || (Number(l?.crates) || 0) > 0
  );
  const villages = (slip?.villages || [])
    .slice()
    .sort((a, b) => (Number(a?.seq) || 0) - (Number(b?.seq) || 0))
    .filter((v) => String(v?.name || "").trim());

  const deliveries = String(
    Math.max(0, Number(entry?.orderCount) || villages.length || 0)
  ).padStart(2, "0");

  const driverName = String(slip?.driverName || "").trim();
  const driverMobile = String(slip?.driverMobile || "").trim();
  const driverHtml = driverMobile
    ? `${esc(driverName || "—")}<br/><span style="font-weight:600;font-size:7.2pt">${esc(driverMobile)}</span>`
    : "";

  const km = Number(entry?.km) || 0;
  const extra = Number(entry?.extraKm) || 0;
  const billed = Number(entry?.billedKm) > 0 ? Number(entry.billedKm) : round2(km + extra);
  const totalKm = entry?.localMarket ? (km > 0 ? qty(km) : "—") : qty(billed);

  let n = 1;
  const lines = [];
  for (const v of villages) {
    const plants = Number(v.plants) || 0;
    const label = plants > 0 ? `${v.name} (${qty(plants)})` : String(v.name);
    lines.push(lineRow(n++, label, null));
  }
  for (const row of freightRows(entry)) lines.push(lineRow(n++, row.label, row.amount));

  const notes = [];
  if (isFinal && slip?.finalUnchanged) notes.push(noteRow("Same as tentative"));
  else if (isFinal && slip?.tentative) {
    const diff = round2((Number(entry?.totalAmount) || 0) - (Number(slip.tentative.totalAmount) || 0));
    const sign = diff > 0 ? "+" : "";
    notes.push(noteRow(`Tentative ${money(slip.tentative.totalAmount)} · Diff ${sign}${money(diff)}`));
  }
  if (entry?.remarks) notes.push(noteRow(entry.remarks));

  const caption = rateCaption(entry);
  const transport = String(slip?.transportId || "").trim();

  return `
  <div style="width:72mm;margin:0 auto;font-family:RamPdf,'Noto Sans Devanagari','Nirmala UI','Noto Sans Gujarati',Arial,sans-serif;color:#000;font-size:8pt;line-height:1.25">
    <div style="text-align:center;border:1px solid #000;border-bottom:none;padding:1.5mm 1.4mm 1.2mm">
      <div style="font-size:8pt;font-weight:800;letter-spacing:1px">DRIVER SLIP</div>
      <div style="font-size:7pt">भाडे पावती</div>
      <div style="font-size:11pt;font-weight:800;line-height:1.05;margin-top:0.4mm">${esc(displaySlipNumber(slip))}</div>
      <div style="display:inline-block;margin-top:0.6mm;border:1.5px solid #000;padding:0.2mm 2.2mm;font-size:8pt;font-weight:900;letter-spacing:0.8px">${stamp}</div>
      ${caption ? `<div style="font-size:7pt;font-weight:700;margin-top:0.8mm">${esc(caption)}</div>` : ""}
      ${transport ? `<div style="font-size:6.6pt;margin-top:0.3mm">Transport ${esc(transport)}</div>` : ""}
    </div>
    <table style="width:100%;border-collapse:collapse">
      ${kv("Date", fmtSlipDate(entry?.at || slip?.createdAt || slip?.slipDate))}
      ${
        loads.length
          ? loads.map((l) => kv(l?.crop || "Plants", cropValue(l))).join("")
          : kv("Plants", "—")
      }
      ${kv("Driver Name", driverHtml || driverName || "—", { html: Boolean(driverHtml) })}
      ${kv("Vehicle Type", slip?.vehicleName || "—")}
      ${kv("Vehicle No", slip?.vehicleNumber || "—")}
      ${kv("No of Delivery", deliveries)}
    </table>
    <table style="width:100%;border-collapse:collapse;margin-top:-1px">
      <tr>
        <td style="${cell};width:7mm;text-align:center;font-size:6.6pt;font-weight:800">#</td>
        <td style="${cell};font-size:6.6pt;font-weight:800">Particulars</td>
        <td style="${cell};width:24mm;text-align:right;font-size:6.6pt;font-weight:800">Amount</td>
      </tr>
      ${lines.join("")}
      ${spanRow("Total K.M.", totalKm)}
      ${spanRow("Total", money(entry?.totalAmount), { grand: true })}
      ${notes.join("")}
    </table>
    <table style="width:100%;border-collapse:collapse;margin-top:-1px">
      <tr>
        <td style="${cell};width:50%;height:14mm;vertical-align:top;font-size:7pt;font-weight:700">
          Prepared By
          <div style="margin-top:7mm;font-size:8pt;font-weight:800">${esc(entry?.byName || "")}</div>
        </td>
        <td style="${cell};width:50%;height:14mm;vertical-align:top;font-size:7pt;font-weight:700">Approved By</td>
      </tr>
    </table>
  </div>`;
}

/** Full HTML document sized for an 80mm roll. */
export function renderFreightSlipDocument(slip, opts = {}) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
  <title>${esc(displaySlipNumber(slip) === "—" ? "Driver Slip" : displaySlipNumber(slip))}</title>
  <style>
    @page { size: 80mm auto; margin: 2mm; }
    html, body { margin: 0; padding: 0; background: #fff; color: #000; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    table { border-collapse: collapse; }
  </style></head><body>${renderFreightSlipBody(slip, opts)}</body></html>`;
}
