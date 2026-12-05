import {
  TRAY_SIZE,
  addedByOf,
  coverOf,
  excessOf,
  fmtDate,
  fmtDay,
  fmtNum,
  fmtPkt,
  readyDateLabel,
  traysOf,
} from "./sowingEntryMeta"

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/** Browser print → Save as PDF. Orders sowed that day + batch + date. */
export function printCompletionPdf(row) {
  if (!row) return
  const sowDate = fmtDay(row.sowingDate || row.sowingCompletedDate)
  const batch =
    row.batchNumber ||
    (Array.isArray(row.batchNumbers) ? row.batchNumbers.join(", ") : "") ||
    "—"
  const orders = row.linkedOrders || []
  const orderRows = orders.length
    ? orders
        .map((o, i) => {
          const off = o.coverOffsetDays
          const coverLbl =
            off == null ? "" : off === 0 ? "ready day" : off > 0 ? `+${off}d cover` : `${off}d cover`
          return `
      <tr>
        <td>${i + 1}</td>
        <td>${esc(o.orderNumber || o.orderId || "—")}</td>
        <td>${esc(o.farmerName || "—")}</td>
        <td style="text-align:right">${esc(o.plants ?? 0)}</td>
        <td>${esc(fmtDay(o.bookingDate || o.orderBookingDate || o.createdAt))}</td>
        <td>${esc(fmtDay(o.deliveryDate))}${coverLbl ? ` (${esc(coverLbl)})` : ""}</td>
        <td>${esc(fmtDay(o.sowingDoneAt || row.sowingCompletedDate))}</td>
        <td>${esc(batch)}</td>
      </tr>`
        })
        .join("")
    : `<tr><td colspan="8" style="text-align:center;padding:16px">
        ${row.isExcess ? "Excess sowing — no farmer orders covered in ±4d window." : "No orders covered."}
      </td></tr>`

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Sow completion ${esc(row.requestNumber)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 24px; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .sub { color: #555; font-size: 12px; margin-bottom: 16px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; font-size: 13px; margin-bottom: 18px; }
    .meta strong { display: inline-block; min-width: 110px; color: #333; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
    th { background: #f3f4f6; }
    .foot { margin-top: 18px; font-size: 11px; color: #666; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>Sowing completion — orders</h1>
  <div class="sub">Printed ${esc(fmtDate(new Date()))}</div>
  <div class="meta">
    <div><strong>Request</strong> ${esc(row.requestNumber)}${
      row.entryCount > 1 ? ` · entry ${esc(row.entryNo)}/${esc(row.entryCount)}` : ""
    }${row.entryCount && !row.requestCompleted ? " (open)" : ""}</div>
    <div><strong>Sow date</strong> ${esc(sowDate)}</div>
    <div><strong>Ready date</strong> ${esc(readyDateLabel(row))}</div>
    <div><strong>Plant</strong> ${esc(row.plantName)} · ${esc(row.subtypeName)}</div>
    <div><strong>Batch no.</strong> ${esc(batch)}</div>
    <div><strong>Plants sowed</strong> ${esc(row.sowedQuantity ?? 0)}</div>
    <div><strong>Cover</strong> ${esc(fmtNum(coverOf(row)))}</div>
    <div><strong>Excess</strong> ${esc(fmtNum(excessOf(row)))}</div>
    <div><strong>Trays</strong> ${esc(traysOf(row))} × ${esc(row.traySize || TRAY_SIZE)}</div>
    <div><strong>Packets used</strong> ${esc(fmtPkt(row.packetsUsed))}
      ${row.packetsReturned ? ` · returned ${esc(fmtPkt(row.packetsReturned))}` : ""}</div>
    <div><strong>Shed</strong> ${esc(row.shedName || "—")}</div>
    <div><strong>Outward</strong> ${esc(row.outwardNumber || "—")}</div>
    <div><strong>Added by</strong> ${esc(addedByOf(row) || "—")} · ${esc(fmtDate(row.createdAt))}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Order</th>
        <th>Farmer</th>
        <th>Plants</th>
        <th>Booked date</th>
        <th>Delivery date</th>
        <th>Sowed date</th>
        <th>Batch no.</th>
      </tr>
    </thead>
    <tbody>${orderRows}</tbody>
  </table>
  <div class="foot">Ram Biotech · Sow completion report</div>
  <script>window.onload = function () { window.focus(); window.print(); }</script>
</body>
</html>`

  const w = window.open("", "_blank")
  if (!w) return
  w.document.write(html)
  w.document.close()
}
