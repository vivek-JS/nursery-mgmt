import { escapeHtml, formatInr, formatQty, cleanPlantLabel, lowestDcLabel } from "./challanUtils.js";

const BORDER = "#000000";

const NORMAL_TONE = {
  font: "7.5pt",
  pad: "1.8mm 2.5mm",
  title: "13pt",
  sub: "6.5pt",
  section: "7.5pt",
  crate: "8.5pt",
  crateHead: "8pt",
  gap: "3mm",
  bodyPad: "3.5mm 4.5mm",
  headPad: "3.5mm 5mm 3mm",
  compact: false,
};
const COMPACT_TONE = {
  font: "6.5pt",
  pad: "1mm 1.6mm",
  title: "11.5pt",
  sub: "6pt",
  section: "6.5pt",
  crate: "7.5pt",
  crateHead: "7pt",
  gap: "1.5mm",
  bodyPad: "2.2mm 3mm",
  headPad: "2.2mm 3.5mm 2mm",
  compact: true,
};
let activeTone = NORMAL_TONE;

/** Smaller type only when one farmer has exactly two varieties on this challan. */
function toneFor(page) {
  const orders = Array.isArray(page?.orders) ? page.orders : [];
  const varieties = orders.reduce(
    (sum, order) => sum + Math.max(1, (order.plantLines || []).length),
    0
  );
  return varieties === 2 ? COMPACT_TONE : NORMAL_TONE;
}

function cellStyle(extra = {}) {
  const parts = [
    "border:1px solid #000",
    `padding:${extra.pad || activeTone.pad}`,
    `font-size:${extra.fontSize || activeTone.font}`,
    "line-height:1.25",
  ];
  if (extra.fontWeight) parts.push(`font-weight:${extra.fontWeight}`);
  if (extra.textAlign) parts.push(`text-align:${extra.textAlign}`);
  if (extra.color) parts.push(`color:${extra.color}`);
  if (extra.border === "none") parts.push("border:none");
  return parts.join(";");
}

function renderCrateSection(orderCrates) {
  if (!orderCrates?.length) return "";
  const blocks = orderCrates
    .map((crate) => {
      const hasDetails = Array.isArray(crate.crateDetails) && crate.crateDetails.length > 0;
      const totalCrates = hasDetails
        ? crate.crateDetails.reduce((s, cd) => s + (cd.crateCount || 0), 0)
        : crate.crateCount || 0;
      const totalPlants = hasDetails
        ? crate.crateDetails.reduce((s, cd) => s + (cd.plantCount || 0), 0)
        : crate.plantCount || 0;
      const detailRows = hasDetails
        ? crate.crateDetails
            .map(
              (cd, di) =>
                `<div style="display:flex;justify-content:space-between;padding:0.8mm 2mm;font-size:${activeTone.crate};font-weight:700;background:#fff;border-bottom:${
                  di < crate.crateDetails.length - 1 ? "1px dotted #000" : "none"
                }"><span>${formatQty(cd.crateCount || 0)} क्रेट</span><span>${formatQty(cd.plantCount || 0)} रोपे</span></div>`
            )
            .join("")
        : "";
      const orderTag = crate.orderRef
        ? `${String(crate.orderRef).replace(/^Order\s*#?\s*/i, "#")} `
        : "";
      return `<div style="border:1px solid #000;border-radius:1mm;overflow:hidden">
        <div style="background:#fff;color:#000;font-size:${activeTone.crateHead};font-weight:700;text-align:center;padding:1mm 2mm;border-bottom:1px solid #000">${escapeHtml(orderTag)}${escapeHtml(cleanPlantLabel(crate.cavityName))}</div>
        ${detailRows}
        <div style="display:flex;justify-content:space-between;padding:1mm 2mm;background:#fff;color:#000;font-size:${activeTone.crate};font-weight:700;border-top:1px solid #000">
          <span>${formatQty(totalCrates)} क्रेट</span><span>${formatQty(totalPlants)} रोपे</span>
        </div>
      </div>`;
    })
    .join("");
  return `<div style="border-radius:1.5mm;overflow:hidden;border:1px solid #000">
    <div style="background:#fff;color:#000;padding:${activeTone.pad};font-size:${activeTone.section};font-weight:700;border-bottom:1px solid #000">कॅव्हिटी व क्रेट तपशील</div>
    <div style="padding:2mm;display:flex;flex-direction:column;gap:2mm;background:#fff">${blocks}</div>
  </div>`;
}

function withFreePlantRows(rows, page) {
  const free = Math.max(0, Number(page.freePlants) || 0);
  if (free < 1) return rows;
  const paid = Math.max(0, Number(page.dispatchQty) || 0);
  const out = [];
  for (const row of rows) {
    out.push(row);
    if (row[0] === "संख्या" || row[0] === "एकूण संख्या") {
      out.push(["मोफत रोपे", formatQty(free)]);
      out.push(["एकूण रोपे", formatQty(paid + free)]);
    }
  }
  return out;
}

function linePrintsRate(line) {
  return Number(line?.rate) > 0;
}

/** Print qty × rate = amount only when a rate is stored. Missing rate stays quantity-only. */
function pricedLineValue(qty, rate, amount) {
  const n = Number(rate);
  if (!Number.isFinite(n) || n <= 0) return formatQty(qty);
  const ans = Number.isFinite(Number(amount)) ? Number(amount) : (Number(qty) || 0) * n;
  return `${formatQty(qty)} × ${formatInr(n)} = ${formatInr(ans)}`;
}

function renderOrderPlantRows(order) {
  const rows = [];
  for (const line of order.plantLines || []) {
    rows.push([line.label, pricedLineValue(line.qty, line.rate, line.amount)]);
  }
  const free = Math.max(0, Number(order.freePlants) || 0);
  if (free > 0) {
    rows.push(["मोफत रोपे", formatQty(free)]);
    rows.push(["एकूण रोपे", formatQty((Number(order.dispatchQty) || 0) + free)]);
  }
  if (order.freightCharges > 0) {
    rows.push(["शेतकऱ्याकडून घेणे", formatInr(order.freightCharges)]);
  }
  return rows;
}

function renderSummaryRows(page) {
  if (Array.isArray(page.orders) && page.orders.length > 1) {
    const rows = page.orders.flatMap(renderOrderPlantRows);
    rows.push(["एकूण रक्कम", formatInr(page.dispatchTotal)]);
    rows.push(["बाकी रक्कम", formatInr(page.remaining)]);
    return rows
      .map(
        ([label, value]) =>
          `<div style="${cellStyle({ fontWeight: "700" })};border:none;border-right:1px solid #000;border-bottom:1px solid #000;text-align:left">${escapeHtml(label)}</div>
         <div style="${cellStyle({ fontWeight: "700" })};border:none;border-bottom:1px solid #000;text-align:right">${escapeHtml(value)}</div>`
      )
      .join("");
  }
  const multi = Array.isArray(page.plantLines) && page.plantLines.length > 0;
  const rows = withFreePlantRows(multi
    ? [
        ...page.plantLines.map((line) => [
          cleanPlantLabel(line.label),
          pricedLineValue(
            line.qty,
            linePrintsRate(line, page) ? line.rate : null,
            line.amount
          ),
        ]),
        ["एकूण संख्या", formatQty(page.dispatchQty)],
        ["रोप रक्कम", formatInr(page.plantAmount)],
      ]
    : [
        ["रोप", cleanPlantLabel(page.plantName)],
        ["संख्या", formatQty(page.dispatchQty)],
        ["दर", formatInr(page.rate)],
        ["रोप रक्कम", formatInr(page.plantAmount)],
      ],
    page
  );
  if (page.freightCharges > 0) {
    rows.push(["शेतकऱ्याकडून घेणे", formatInr(page.freightCharges)]);
  }
  rows.push(["एकूण रक्कम", formatInr(page.dispatchTotal)]);
  rows.push(["बाकी रक्कम", formatInr(page.remaining)]);
  return rows
    .map(
      ([label, value]) =>
        `<div style="${cellStyle({ fontWeight: "700" })};border:none;border-right:1px solid #000;border-bottom:1px solid #000;text-align:left">${escapeHtml(label)}</div>
         <div style="${cellStyle({ fontWeight: "700" })};border:none;border-bottom:1px solid #000;text-align:right">${escapeHtml(value)}</div>`
    )
    .join("");
}

function paymentRow(cells) {
  return `<tr style="background:#fff">${cells
    .map(
      (cell, index) =>
        `<td style="${cellStyle(cell.bold ? { fontWeight: "700" } : {})};text-align:${cell.align};border:none;border-left:${
          index > 0 ? "1px solid #000" : "none"
        };border-bottom:1px solid #000"${
          cell.span ? ` colspan="${cell.span}"` : ""
        }>${escapeHtml(cell.v)}</td>`
    )
    .join("")}</tr>`;
}

function dcHeading(label) {
  return lowestDcLabel(label);
}

function paidEntries(entries) {
  return (entries || []).filter((row) => Number(row?.paidAmount) > 0);
}

function orderPayTitle(order) {
  return String(order?.orderRef || "").replace(/^Order\s*#?\s*/i, "#").trim() || "Order";
}

function paymentTableHead() {
  return ["तारीख", "पद्धत", "रक्कम"]
    .map(
      (label, index) =>
        `<th style="${cellStyle({ fontWeight: "700" })};border:none;border-left:${
          index > 0 ? "1px solid #000" : "none"
        };border-bottom:1px solid #000;text-align:${index === 2 ? "right" : "left"}">${label}</th>`
    )
    .join("");
}

function paymentEntryRows(entries) {
  return (entries || [])
    .map((payment) => {
      const date = payment?.paymentDate
        ? new Date(payment.paymentDate).toLocaleDateString("mr-IN")
        : "N/A";
      return paymentRow([
        { v: date, align: "left" },
        { v: payment?.modeOfPayment || "N/A", align: "left" },
        { v: formatInr(payment?.paidAmount), align: "right" },
      ]);
    })
    .join("");
}

function paymentTotalsFoot(page) {
  const paid = Number(page.totalPaid) || 0;
  const bill = Number(page.dispatchTotal) || 0;
  const excess = Math.max(0, Number(page.excessPaid) || paid - bill);
  const rows = [
    { label: "एकूण भरलेली रक्कम", value: paid, bold: false },
    { label: "एकूण रक्कम", value: bill, bold: false },
  ];
  if (excess > 0) rows.push({ label: "जास्त भरलेली रक्कम", value: excess, bold: false });
  rows.push({ label: "बाकी रक्कम", value: page.remaining, bold: true });
  return rows
    .map(
      ({ label, value, bold }) =>
        `<tr style="background:#fff">
          <td colspan="2" style="${cellStyle({ fontWeight: bold ? "700" : "600" })};border:none;border-top:1px solid #000">${escapeHtml(label)}</td>
          <td style="${cellStyle({ fontWeight: bold ? "700" : "600", textAlign: "right" })};border:none;border-top:1px solid #000;border-left:1px solid #000">${escapeHtml(formatInr(value))}</td>
        </tr>`
    )
    .join("");
}

function orderPaySummary(order) {
  const bill = Number(order.dispatchTotal) || 0;
  const paid = Number(order.totalPaid) || 0;
  return `बिल ${formatInr(bill)} · भरलेली ${formatInr(paid)}`;
}

function renderOrderWisePayments(page) {
  const orders = (page.orders || []).filter((order) => paidEntries(order.paymentEntries).length > 0);
  if (!orders.length) return "";
  const blocks = orders
    .map((order) => {
      const entries = paidEntries(order.paymentEntries);
      return `${paymentRow([{ v: orderPayTitle(order), align: "left", span: 3, bold: true }])}${paymentEntryRows(entries)}${paymentRow([
        { v: orderPaySummary(order), align: "left", span: 3 },
      ])}`;
    })
    .join("");
  return `<table style="width:100%;border-collapse:collapse"><thead><tr style="background:#fff">${paymentTableHead()}</tr></thead><tbody>${blocks}</tbody><tfoot>${paymentTotalsFoot(page)}</tfoot></table>`;
}

function renderPaymentTable(page) {
  if (Array.isArray(page.orders) && page.orders.length > 1) {
    return renderOrderWisePayments(page);
  }
  const entries = paidEntries(page.paymentEntries);
  if (!entries.length) return "";
  return `<table style="width:100%;border-collapse:collapse"><thead><tr style="background:#fff">${paymentTableHead()}</tr></thead><tbody>${paymentEntryRows(entries)}</tbody><tfoot>${paymentTotalsFoot(page)}</tfoot></table>`;
}

function renderPaymentSection(page) {
  const table = renderPaymentTable(page);
  if (!table) return "";
  return `<div style="border-radius:1.5mm;overflow:hidden;border:1px solid ${BORDER}">
        <div style="background:#fff;color:#000;padding:${activeTone.pad};font-size:${activeTone.section};font-weight:700;border-bottom:1px solid ${BORDER}">पेमेंट तपशील</div>
        ${table}
      </div>`;
}

function renderNotes(page) {
  const rows = [];
  if (Array.isArray(page.orders) && page.orders.length) {
    for (const order of page.orders) {
      const note = String(order.note || "").trim();
      if (!note) continue;
      rows.push([orderPayTitle(order), note]);
    }
  } else {
    const note = String(page.note || "").trim();
    if (note) rows.push(["नोट", note]);
  }
  if (!rows.length) return "";
  const body = rows
    .map(
      ([label, note], index) =>
        `<div style="display:grid;grid-template-columns:22mm 1fr;border-top:${
          index ? "1px solid #000" : "none"
        }"><div style="${cellStyle({ fontWeight: "700" })};border:none">${escapeHtml(label)}</div><div style="${cellStyle()};border:none;border-left:1px solid #000">${escapeHtml(note)}</div></div>`
    )
    .join("");
  return `<div style="border-radius:1.5mm;overflow:hidden;border:1px solid ${BORDER}"><div style="background:#fff;color:#000;padding:${activeTone.pad};font-size:${activeTone.section};font-weight:700;border-bottom:1px solid ${BORDER}">नोट</div>${body}</div>`;
}

function renderHoldSlip(page) {
  const lines = (page.plantLines || [])
    .map(
      (line) =>
        `<div style="display:flex;justify-content:space-between;gap:4mm;padding:1.2mm 0;font-weight:700;font-size:9pt;border-bottom:1px solid #000"><span>${escapeHtml(line.label)}</span><span>${pricedLineValue(line.qty, line.rate, line.amount)}</span></div>`
    )
    .join("");
  return `<div class="challan-page challan-slip" style="width:148mm;height:auto;min-height:0;box-sizing:border-box;background:#fff;font-family:system-ui,-apple-system,Arial,sans-serif;page-break-after:always;padding:4mm 5mm">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #000;padding-bottom:2mm">
      <div style="font-size:11pt;font-weight:800">डिलिव्हरी चलन</div>
      <div style="border:1px solid #000;border-radius:1.5mm;padding:1mm 2.5mm;font-weight:700;font-size:8pt">${escapeHtml(dcHeading(page.invoiceLabel))}</div>
    </div>
    <div style="margin-top:2mm;text-align:center;font-weight:800;font-size:11pt;border:1px solid #000;padding:1.6mm">${escapeHtml(page.driverNote || page.farmerNotice || "शेतकऱ्याला देणे नाही")}</div>
    <div style="margin-top:2mm;font-size:8pt;line-height:1.4">
      <div><b>शेतकरी:</b> ${escapeHtml(page.farmerName)} &nbsp; ${escapeHtml(page.farmerMobile || "")}</div>
      <div><b>गाव:</b> ${escapeHtml(page.village || "")}${page.taluka ? ` &nbsp; <b>तालुका:</b> ${escapeHtml(page.taluka)}` : ""}</div>
      ${page.orderRef ? `<div><b>ऑर्डर:</b> ${escapeHtml(page.orderRef)}</div>` : ""}
    </div>
    <div style="margin-top:2mm">${lines}</div>
  </div>`;
}

function renderChallanPage(page) {
  if (page?.slip) return renderHoldSlip(page);
  const previousTone = activeTone;
  activeTone = toneFor(page);
  const infoRows = [
    ["चालक", page.driverName, "वाहन", page.vehicleName],
    ["शेतकरी", page.farmerName, "मोबाईल", page.farmerMobile],
    ["गाव", page.village, "तालुका", page.taluka || "—"],
    ["प्रमाण", formatQty(page.dispatchQty), "रोप", cleanPlantLabel(page.plantName)],
  ];
  const infoGrid = infoRows
    .map(([l1, v1, l2, v2], i) => {
      const cells = [l1, v1, l2, v2]
        .map(
          (txt, j) =>
            `<div style="${cellStyle()};font-weight:${j % 2 === 0 ? "700" : "400"};color:${
              j % 2 === 0 ? "#000" : "#1f2937"
            };background:transparent;border:none;border-left:${j > 0 ? "1px solid #000" : "none"}">${escapeHtml(txt)}</div>`
        )
        .join("");
      return `<div style="display:grid;grid-template-columns:22mm 1fr 22mm 1fr;background:#fff;border-bottom:${
        i < infoRows.length - 1 ? "1px solid #000" : "none"
      }">${cells}</div>`;
    })
    .join("");

  const manualDcHtml = page.optionalManualDc
    ? `<div style="color:#000;font-size:6.5pt;margin-top:0.8mm;font-weight:600">मॅन्युअल DC: ${escapeHtml(page.optionalManualDc)}</div>`
    : "";

  const crateHtml = renderCrateSection(page.orderCrates);
  const gridCols = page.orderCrates?.length > 0 ? "1fr 1fr" : "1fr";
  const notesHtml = renderNotes(page);
  const pageBox = activeTone.compact
    ? "width:148mm;height:210mm;max-height:210mm;overflow:hidden;"
    : "width:148mm;min-height:210mm;";
  const farmerNotice = String(page.farmerNotice || "").trim()
    ? `<div style="background:#fff;color:#000;text-align:center;font-weight:800;font-size:${activeTone.section};padding:1.2mm 2mm;border-bottom:1px solid ${BORDER}">${escapeHtml(page.farmerNotice)}</div>`
    : "";
  const cancelledBanner = page.cancelled
    ? `<div style="background:#b91c1c;color:#fff;text-align:center;font-weight:800;letter-spacing:0.8px;font-size:9pt;padding:1.4mm 2mm">CANCELLED / रद्द</div><div style="background:#fff;color:#000;text-align:center;font-weight:800;font-size:9pt;padding:1.2mm 2mm;border-bottom:1px solid #000">शेतकऱ्याकडून पूर्ण पेमेंट घेणे</div>`
    : "";
  const html = `<div class="challan-page" style="${pageBox}box-sizing:border-box;background:#fff;font-family:system-ui,-apple-system,Arial,sans-serif;page-break-after:always;display:flex;flex-direction:column">
    ${cancelledBanner}
    <div style="background:#fff;padding:${activeTone.headPad};display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid ${BORDER}">
      <div>
        <div style="color:#000;font-size:${activeTone.title};font-weight:800;letter-spacing:0.5px">डिलिव्हरी चलन</div>
        <div style="color:#000;font-size:${activeTone.sub};margin-top:0.5mm">DELIVERY CHALLAN</div>
      </div>
      <div style="text-align:right">
        <div style="background:#fff;border:1px solid ${BORDER};border-radius:1.5mm;padding:1mm 2.5mm;color:#000;font-size:${activeTone.font};font-weight:700">${escapeHtml(dcHeading(page.invoiceLabel))}</div>
        ${manualDcHtml}
        ${page.orderRef ? `<div style="color:#000;font-size:${activeTone.sub};margin-top:0.8mm;font-weight:600">${escapeHtml(page.orderRef)}</div>` : ""}
        <div style="color:#000;font-size:${activeTone.sub};margin-top:1mm">तारीख: ${escapeHtml(page.today)}</div>
      </div>
    </div>
    ${farmerNotice}
    <div style="padding:${activeTone.bodyPad};flex:1;display:flex;flex-direction:column;gap:${activeTone.gap}">
      <div style="border:1px solid ${BORDER};border-radius:1.5mm;overflow:hidden">${infoGrid}</div>
      <div style="display:grid;grid-template-columns:${gridCols};gap:2mm">
        ${crateHtml}
        <div style="border-radius:1.5mm;overflow:hidden;border:1px solid ${BORDER}">
          <div style="background:#fff;color:#000;padding:${activeTone.pad};font-size:${activeTone.section};font-weight:700;border-bottom:1px solid ${BORDER}">ऑर्डर सारांश</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;background:#fff">${renderSummaryRows(page)}</div>
        </div>
      </div>
      ${renderPaymentSection(page)}
      ${notesHtml}
      <div style="margin-top:auto"></div>
    </div>
  </div>`;
  activeTone = previousTone;
  return html;
}

export function renderDeliveryChallanBody(pages) {
  return (pages || []).map((p) => renderChallanPage(p)).join("");
}

export function renderDeliveryChallanDocument(pages, title = "Delivery Challans") {
  const body = renderDeliveryChallanBody(pages);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
@page { size: A5 portrait; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
html, body { margin: 0; padding: 0; background: white; }
.challan-page { width: 148mm; min-height: 210mm; page-break-after: always; }
.challan-page.challan-slip { min-height: 0; height: auto; }
.challan-page:last-child { page-break-after: auto; }
</style></head><body>${body}</body></html>`;
}

/** @param {import('./dispatchDocumentMappers.js').DispatchContext} dispatch */
export function renderDeliveryChallanPagesFromDispatch(dispatch, mapperFn) {
  const pages = mapperFn(dispatch);
  return renderDeliveryChallanDocument(pages, `Delivery Challans — ${dispatch?.transportId ?? ""}`);
}

export { renderChallanPage };
