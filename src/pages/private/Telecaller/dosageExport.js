import { dayKey } from "./telecallerUtils"

export function buildDosageSheets(farmers, { dose = "all", status = "all", dateType = "dispatch", from, to } = {}) {
  const selectedDose = (d) => dose === "all" || String(d.doseNo) === String(dose)
  const matchesStatus = (d) => {
    if (status === "true" && !d.sent) return false
    if (status === "false" && d.sent) return false
    return true
  }
  const inRange = (d) => {
    if (dateType !== "doseDue") return true
    const key = dayKey(d.dueDate)
    return key >= from && key <= to
  }

  const relevant = (f) => (f.doses || []).filter((d) => selectedDose(d) && inRange(d))
  const rows = farmers.filter((f) => {
    if (status === "all" && dose === "all") return true
    return relevant(f).some(matchesStatus)
  })

  let maxDose = 0
  rows.forEach((f) => (f.doses || []).forEach((d) => {
    if (selectedDose(d) && Number(d.doseNo) > maxDose) maxDose = Number(d.doseNo)
  }))
  const doseNumbers = dose === "all"
    ? Array.from({ length: maxDose }, (_, i) => i + 1)
    : [Number(dose)]

  const baseHeaders = [
    "Order No", "Farmer Name", "Mobile", "Village", "Variety", "Quantity",
    "Dispatch Date", "Lagwad Date", "Farmer Status", "Last Call Outcome",
    "Last Call Date", "Follow-up Date", "Call Attempts", "Lagwad Remark",
  ]
  const base = (f) => [
    f.orderNo, f.farmerName, f.mobile, f.village, f.varietyLabel, f.quantity,
    dayKey(f.dispatchDate), dayKey(f.lagwadDate), f.status, f.lastOutcome,
    dayKey(f.lastOutcomeAt), dayKey(f.nextFollowUpDate), f.attemptNo || 0, f.remark,
  ]

  const summary = rows.map((f) => {
    const doses = f.doses || []
    const map = new Map(doses.map((d) => [Number(d.doseNo), d]))
    const selected = doses.filter(selectedDose)
    const sent = selected.filter((d) => d.sent).length
    return [
      ...base(f),
      ...doseNumbers.map((n) => (map.has(n) ? Boolean(map.get(n).sent) : "")),
      sent,
      selected.length,
      selected.length - sent,
      selected.length > 0 && sent === selected.length,
    ]
  })

  const details = []
  rows.forEach((f) => {
    relevant(f).filter(matchesStatus).forEach((d) => {
      details.push([
        f.orderNo, f.farmerName, f.mobile, f.village, f.varietyLabel,
        dayKey(f.dispatchDate), dayKey(f.lagwadDate),
        `D${d.doseNo}`, d.titleEn || d.titleMr || "", d.inputSummary || "",
        dayKey(d.dueDate), Boolean(d.sent), d.chip || d.status || "",
        dayKey(d.sentAt), d.notes || "",
      ])
    })
  })

  const statusSheet = rows.map((f) => {
    const map = new Map((f.doses || []).map((d) => [Number(d.doseNo), d]))
    return [
      f.orderNo, f.farmerName, f.mobile, f.village, f.varietyLabel,
      ...doseNumbers.map((n) => {
        const d = map.get(n)
        return d ? d.chip || d.status || "" : ""
      }),
    ]
  })

  return {
    count: rows.length,
    sheets: [
      {
        title: "Farmer Dosages",
        headers: [
          ...baseHeaders,
          ...doseNumbers.map((n) => `D${n}`),
          "Sent Doses", "Total Doses", "Not Sent Doses", "All Doses Sent",
        ],
        rows: summary,
      },
      {
        title: "Dose Status",
        headers: [
          "Order No", "Farmer Name", "Mobile", "Village", "Variety",
          ...doseNumbers.map((n) => `D${n}`),
        ],
        rows: statusSheet,
      },
      {
        title: "Dose Details",
        headers: [
          "Order No", "Farmer Name", "Mobile", "Village", "Variety",
          "Dispatch Date", "Lagwad Date", "Dose", "Dose Title", "Inputs",
          "Due Date", "Sent", "Status", "Sent Date", "Notes",
        ],
        rows: details,
      },
    ],
  }
}
