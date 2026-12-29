import React, { useContext, useRef, useState } from "react"
import axiosInstance from "services/axiosConfig"
import { Download } from "lucide-react"
import { Modal, TeleContext } from "./TelecallerDetails"
import { buildDosageSheets } from "./dosageExport"
import { errorText, todayKey } from "./telecallerUtils"

export default function DosageExportDialog({ initialCrop, doseNumbers = [], onClose }) {
  const { t, notify } = useContext(TeleContext)
  const today = todayKey()
  const [from, setFrom] = useState(today < "2026-11-22" ? today : "2026-11-22")
  const [to, setTo] = useState(today)
  const [dateType, setDateType] = useState("dispatch")
  const [crop, setCrop] = useState(initialCrop)
  const [dose, setDose] = useState("all")
  const [status, setStatus] = useState("all")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const lock = useRef(false)

  const invalid = !from || !to || from > to
  const maxDose = Math.max(14, ...doseNumbers)

  const download = async (e) => {
    e.preventDefault()
    if (lock.current) return
    if (invalid) {
      setError(t("योग्य तारीख निवडा", "Select a valid date range. From date must be on or before to date."))
      return
    }
    lock.current = true
    setBusy(true)
    setError("")
    try {
      const res = await axiosInstance.get("/api/v1/telecaller/export", {
        params: { from, to, dateType, crop },
      })
      const data = res?.data?.data
      if (!data || !Array.isArray(data.farmers)) throw new Error("Could not load dosage export data")
      const result = buildDosageSheets(data.farmers, { dose, status, dateType, from, to })
      if (!result.count) {
        setError(t("निवडलेल्या तारखांमध्ये शेतकरी नाहीत", "No farmers found for the selected date range and filters"))
        return
      }
      const { downloadSheetsXlsx } = await import("utils/exportExcel")
      downloadSheetsXlsx(`telecaller-dosages-${crop}-${from}-to-${to}`, result.sheets, { stamp: false })
      notify(t(`${result.count} शेतकऱ्यांची Excel डाउनलोड झाली`, `Excel downloaded for ${result.count} farmers`))
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Modal title={t("डोस Excel एक्सपोर्ट", "Export dosages to Excel")} onClose={onClose} busy={busy} small>
      <form className="tc-stack tc-export" onSubmit={download}>
        <label>
          {t("तारीख प्रकार", "Filter by")}
          <select value={dateType} disabled={busy} onChange={(e) => setDateType(e.target.value)}>
            <option value="dispatch">{t("डिस्पॅच तारीख", "Dispatch date")}</option>
            <option value="lagwad">{t("लागवड तारीख", "Lagwad date")}</option>
            <option value="doseDue">{t("डोस देण्याची तारीख", "Dose due date")}</option>
          </select>
        </label>
        <div className="tc-export-dates">
          <label>
            {t("पासून", "From date")}
            <input type="date" required value={from} max={to || undefined} disabled={busy} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            {t("पर्यंत", "To date")}
            <input type="date" required value={to} min={from || undefined} disabled={busy} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <label>
          {t("पीक", "Crop")}
          <select value={crop} disabled={busy} onChange={(e) => setCrop(e.target.value)}>
            <option value="all">{t("सर्व पिके", "All crops")}</option>
            <option value="banana">{t("केळी", "Banana")}</option>
            <option value="papaya">{t("पपई", "Papaya")}</option>
          </select>
        </label>
        <label>
          {t("डोस", "Doses")}
          <select value={dose} disabled={busy} onChange={(e) => setDose(e.target.value)}>
            <option value="all">{t("सर्व डोस", "All doses")}</option>
            {Array.from({ length: maxDose }, (_, i) => (
              <option key={i + 1} value={String(i + 1)}>D{i + 1}</option>
            ))}
          </select>
        </label>
        <label>
          {t("डोस स्थिती", "Dose status")}
          <select value={status} disabled={busy} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">{t("सर्व", "All")}</option>
            <option value="true">{t("TRUE — पाठवलेला डोस", "TRUE — sent doses")}</option>
            <option value="false">{t("FALSE — न पाठवलेला डोस", "FALSE — not sent doses")}</option>
          </select>
        </label>
        <p className="tc-muted">
          {t(
            "Excel मध्ये TRUE म्हणजे डोस पाठवला आणि FALSE म्हणजे पाठवला नाही. निवडलेल्या तारखा दोन्ही समाविष्ट आहेत.",
            "In Excel, TRUE means the dose was sent and FALSE means it was not sent. Both selected dates are included."
          )}
        </p>
        {error && <div className="tc-alert tc-error" role="alert">{error}</div>}
        <div className="tc-actions tc-end">
          <button type="button" onClick={onClose} disabled={busy}>{t("रद्द", "Cancel")}</button>
          <button type="submit" className="tc-primary" disabled={busy || invalid}>
            <Download size={16} />
            {busy ? t("डाउनलोड होत आहे…", "Downloading…") : t("Excel डाउनलोड", "Download Excel")}
          </button>
        </div>
      </form>
    </Modal>
  )
}
