import React, { createContext, useContext, useEffect, useRef, useState } from "react"
import { Dialog } from "@mui/material"
import {
  CheckCircle2, Copy, MessageCircle, Mic, Phone, Smartphone, Square, Undo2, X,
} from "lucide-react"
import {
  addDays, copyText, dayKey, doseHeadline, doseStatus, doseTag, doseTitle, errorText,
  formatDate, isHot, isMissed, lastCallNote, messageHref, openMessage,
  outcomeLabel, relativeDate, telHref, teleApi, todayKey,
} from "./telecallerUtils"

export const TeleContext = createContext(null)
const useTele = () => useContext(TeleContext)

export function Modal({ title, onClose, busy, children, small, header }) {
  const { t } = useTele()
  return (
    <Dialog
      open
      onClose={() => { if (!busy) onClose() }}
      fullWidth
      maxWidth={small ? "xs" : "lg"}
      aria-label={title}
      PaperProps={{ className: "tc tc-modal" }}
    >
      <div className="tc-modal-head">
        <div className="tc-grow">{header || <h2>{title}</h2>}</div>
        <button type="button" className="tc-icon" onClick={onClose} disabled={busy} aria-label={t("बंद", "Close")}>
          <X size={20} />
        </button>
      </div>
      <div className="tc-modal-body">{children}</div>
    </Dialog>
  )
}

export function ConfirmShare({ request, onClose }) {
  const { t, notify } = useTele()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const lock = useRef(false)
  const { card, dose, mode, reason } = request
  const sharing = mode === "whatsapp" || mode === "sms"
  const href = sharing ? messageHref(mode, card.mobile, dose.message) : null
  const title =
    mode === "whatsapp" ? t("WhatsApp पाठवला का?", "Did you send WhatsApp?") :
    mode === "sms" ? t("SMS पाठवला का?", "Did you send SMS?") :
    t("डोस दिला / मार्क करायचा?", "Mark this dose as done?")

  const launch = () => {
    if (sharing && !openMessage(mode, card.mobile, dose.message)) {
      setError(t("वैध मोबाइल नंबर नाही", "Farmer mobile number is missing or invalid"))
      return false
    }
    return true
  }

  const confirm = async () => {
    if (lock.current) return
    if (!dose.id) {
      setError("Dose id missing")
      return
    }
    if (!launch()) return
    lock.current = true
    setBusy(true)
    setError("")
    try {
      await teleApi.markDose(dose.id, reason)
      onClose()
      request.onDone?.()
      notify(t(`D${dose.doseNo} मार्क झाला`, `D${dose.doseNo} marked sent`))
    } catch (err) {
      setError(errorText(err))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose} busy={busy} small>
      <p>
        {card.farmerName} · {t(
          `D${dose.doseNo} फक्त तुम्ही होय म्हटल्यावर मार्क होईल.`,
          `D${dose.doseNo} is marked only if you choose Yes.`
        )}
      </p>
      {sharing && <div className="tc-message">{dose.message || t("मेसेज नाही", "No message")}</div>}
      {sharing && !href && (
        <div className="tc-alert tc-error">{t("वैध मोबाइल नंबर नाही", "Farmer mobile number is missing or invalid")}</div>
      )}
      {error && <div className="tc-alert tc-error" role="alert">{error}</div>}
      <div className="tc-actions tc-end">
        <button type="button" onClick={onClose} disabled={busy}>{t("रद्द", "Cancel")}</button>
        {sharing && (
          <button type="button" disabled={busy || !href} onClick={() => { if (launch()) onClose() }}>
            {t("फक्त उघडा", "Open only")}
          </button>
        )}
        <button type="button" className="tc-primary" disabled={busy || (sharing && !href)} onClick={confirm}>
          {busy ? t("सेव्ह होत आहे…", "Saving…") :
            sharing ? t("उघडा आणि मार्क करा", "Open and mark sent") : t("होय, मार्क करा", "Yes, mark")}
        </button>
      </div>
    </Modal>
  )
}

function useShare() {
  const { t, confirmShare, notifyError } = useTele()
  return (card, mode, dose = null, reason = "From card", onDone) => {
    if (!dose) {
      const text = card.d0Message
      if (!openMessage(mode, card.mobile, text)) {
        notifyError(t("वैध मोबाइल नंबर नाही", "Farmer mobile number is missing or invalid"))
      }
      return
    }
    if (dose.chip === "LOCKED") {
      notifyError(t("हा डोस अजून लॉक आहे", "This dose is still locked"))
      return
    }
    confirmShare({ card, dose, mode, reason, onDone })
  }
}

export function TalkScript({ card, focus, onShare, onSms, compact = false }) {
  const { t, marathi, notify, notifyError } = useTele()
  const copy = async (text) => {
    try {
      await copyText(text)
      notify(t("डोस कॉपी झाला", "Dose copied"))
    } catch {
      notifyError(t("कॉपी करता आले नाही", "Could not copy message"))
    }
  }

  if (!card.lagwadDate) {
    return (
      <div className="tc-script tc-amber">
        <small>{t("कॉल स्क्रिप्ट · लागवड", "Call script · Lagwad")}</small>
        <h3>{t("शेतकऱ्याला हे विचारा", "Ask the farmer")}</h3>
        <ul>
          <li>{t("नमस्कार सर, राम बायोटेक — केळी/पपई रोप डिस्पॅच झाले होते.", "Hello sir, Ram Biotech — your plants were dispatched.")}</li>
          <li>{t("लागवड झाली का? कोणत्या दिवशी केली?", "Have you planted? On which date?")}</li>
          <li>{t("रोपे व्यवस्थित आहेत का? काही अडचण?", "Are the plants healthy? Any problem?")}</li>
          <li>{t("लागवड तारीख नोंदवा — नंतर डोस वेळापत्रक सुरू होईल.", "Save lagwad date — dose schedule starts after that.")}</li>
        </ul>
        <strong>{marathi ? card.d0Mr : card.d0En}</strong>
        <div className="tc-message">{card.d0Message}</div>
        <div className="tc-actions">
          <button type="button" onClick={() => copy(card.d0Message)}><Copy size={15} />{t("कॉपी", "Copy")}</button>
          {onShare && <button type="button" className="tc-primary" onClick={onShare}><MessageCircle size={15} />D0 WhatsApp</button>}
          {onSms && <button type="button" className="tc-blue" onClick={onSms}><Smartphone size={15} />SMS</button>}
        </div>
      </div>
    )
  }

  const dose = focus || card.actions[0]
  if (!dose) {
    return (
      <div className="tc-script tc-green">
        <small>{t("कॉल स्क्रिप्ट", "Call script")}</small>
        <h3>{t("आज कोणता डोस बाकी नाही", "No dose pending today")}</h3>
        <ul>
          <li>{t("शेतकऱ्याला फॉलो-अप विचारा — रोपे / बाग कशी आहे.", "Do a wellness follow-up on the crop.")}</li>
          <li>{t("पुढील डोस तारखेची आठवण करून द्या.", "Remind them of the next dose date if known.")}</li>
        </ul>
      </div>
    )
  }

  const late = isMissed(dose) || card.actions[0]?.chip === "OVERDUE" || !!card.overdue
  const missed = card.actions.filter(isMissed)
  const message = dose.message.trim()
  return (
    <div className={`tc-script ${late ? "tc-red" : "tc-green"}`}>
      <small>{t("कॉल स्क्रिप्ट · सक्रिय डोस", "Call script · Active dose")}</small>
      <h3>{doseTitle(dose, marathi)}</h3>
      {missed.length > 0 && (
        <div className="tc-alert tc-error">
          {t("मागील बाकी", "Previous missed")}: {missed.map((d) => `D${d.doseNo}`).join(", ")} — {t("आधी पाठवा / मार्क करा", "send/mark those first")}
        </div>
      )}
      <div className="tc-actions">
        <span className={`tc-pill ${late ? "tc-red" : "tc-green"}`}>
          {late ? t("बाकी / OVERDUE", "OVERDUE") : t("आज द्यायचा डोस", "Due today")}
        </span>
        {dose.dueDate && <span className="tc-pill">{formatDate(dose.dueDate)}</span>}
        {dose.offsetDays != null && <span className="tc-pill">{t("लागवड", "Lagwad")} +{dose.offsetDays}d</span>}
        {card.next && <span className="tc-pill">{t("पुढे", "Next")} D{card.next.doseNo}</span>}
      </div>
      <ul>
        <li>{t("नमस्कार सर — खताचा डोस आला आहे / बाकी आहे.", "Hello sir — fertilizer dose is due / missed.")}</li>
        <li>{t("खालील डोस WhatsApp ने पाठवा, नंतर मार्क सेन्ट — मग पुढचा सुचेल.", "WhatsApp the dose, mark sent — next dose is suggested after that.")}</li>
      </ul>
      <div className={`tc-message ${compact ? "tc-compact" : ""}`}>{message || t("मेसेज नाही", "No message")}</div>
      <div className="tc-actions">
        <button type="button" disabled={!message} onClick={() => copy(message)}><Copy size={15} />{t("कॉपी", "Copy")}</button>
        {onShare && <button type="button" className="tc-primary" onClick={onShare}><MessageCircle size={15} />WhatsApp</button>}
        {onSms && <button type="button" className="tc-blue" onClick={onSms}><Smartphone size={15} />SMS</button>}
      </div>
    </div>
  )
}

export function FarmerCard({ card }) {
  const { t, marathi, openCall } = useTele()
  const share = useShare()
  const [open, setOpen] = useState(false)
  const missing = !card.lagwadDate
  const action = card.actions[0]
  const canShare = missing || isHot(action)
  const send = (mode) => {
    if (missing) share(card, mode)
    else if (isHot(action)) {
      share(card, mode, action, mode === "sms" ? "SMS from card" : "WhatsApp from card")
    }
  }
  const sendDose = (dose) => share(card, "whatsapp", dose, `D${dose.doseNo} from strip`)
  const timeline = card.doses.length
    ? card.doses
    : Array.from({ length: 14 }, (_, i) => ({ id: "", doseNo: i + 1, chip: "LOCKED", message: "" }))
  const outcome = outcomeLabel(card.lastOutcome, t)

  return (
    <article className={`tc-card tc-farmer ${card.overdue ? "tc-late" : ""}`}>
      <div className="tc-row">
        <div className={`tc-avatar ${missing ? "tc-amber" : "tc-green"}`}>
          {card.farmerName.trim()[0]?.toUpperCase() || "?"}
        </div>
        <div className="tc-grow">
          <h3>{card.farmerName}</h3>
          <div className="tc-muted">
            {[card.village, card.mobile, card.orderNo != null && card.orderNo !== "" ? `#${card.orderNo}` : ""].filter(Boolean).join(" · ")}
          </div>
        </div>
        {(missing || action) && (
          <span className={`tc-pill ${card.overdue ? "tc-red" : missing ? "tc-amber" : "tc-green"}`}>
            {missing ? t("लागवड", "Lagwad") : `D${action.doseNo}${card.overdue ? ` ${t("बाकी", "due")}` : ""}`}
          </span>
        )}
      </div>
      <div className="tc-row tc-between">
        <strong className="tc-green-text">
          {card.varietyLabel}
          {Number(card.quantity) > 0 ? ` · ${card.quantity} ${t("रोपे", "plants")}` : ""}
        </strong>
        {action && <span className="tc-muted">{doseTag(action, marathi)}</span>}
      </div>
      <div className="tc-dates">
        <div><small>{t("डिस्पॅच तारीख", "Dispatch Date")}</small><strong>{formatDate(card.dispatchDate) || "—"}</strong></div>
        <div className={missing ? "tc-amber" : "tc-green"}>
          <small>{t("लागवड", "Lagwad")}</small>
          <strong>{missing ? t("नोंद नाही", "Missing") : formatDate(card.lagwadDate)}</strong>
        </div>
      </div>
      {card.overdue && <div className="tc-red-text tc-bold">{String(card.overdue.text || doseHeadline(card, t))}</div>}
      {(card.lastOutcome || card.nextFollowUpDate) && (
        <div className="tc-actions">
          {card.lastOutcome && <span className="tc-pill tc-amber">{outcome || card.lastOutcome}</span>}
          {lastCallNote(card, t) && <span className="tc-muted">{lastCallNote(card, t)}</span>}
          {card.nextFollowUpDate && (
            <span className="tc-muted">
              {card.parkedUntilTomorrow
                ? `${t("पुढील फॉलो-अप", "Follow-up")} · ${formatDate(card.nextFollowUpDate)}`
                : `${t("फॉलो-अप", "Follow-up")}: ${relativeDate(card.nextFollowUpDate, t)}`}
            </span>
          )}
        </div>
      )}
      {missing ? (
        <div>
          <div className="tc-row tc-between">
            <strong>{marathi ? card.d0Mr : card.d0En}</strong>
            <button type="button" className="tc-dose tc-amber" onClick={() => share(card, "whatsapp")}>
              <strong>D0</strong><span>{t("लागवड", "Plant")}</span>
            </button>
          </div>
          <div className="tc-message tc-compact">{card.d0Message}</div>
        </div>
      ) : (
        <>
          <TalkScript
            card={card}
            compact
            onShare={canShare ? () => send("whatsapp") : undefined}
            onSms={canShare ? () => send("sms") : undefined}
          />
          <div>
            <div className="tc-row tc-between">
              <strong>{t(`डोस वेळ (D1–D${timeline.length})`, `Dose Timeline (D1–D${timeline.length})`)}</strong>
              <span className={card.overdue ? "tc-red-text" : "tc-green-text"}>{doseHeadline(card, t)}</span>
            </div>
            <div className="tc-strip">
              {timeline.map((d, i) => {
                const clickable = isHot(d) && !!d.message.trim()
                return (
                  <button
                    type="button"
                    key={`${d.doseNo}-${i}`}
                    className={`tc-dose tc-chip-${d.chip.toLowerCase()}`}
                    disabled={!clickable}
                    title={`${doseTitle(d, marathi)} · ${formatDate(d.dueDate) || doseStatus(d, t)}`}
                    onClick={() => sendDose(d)}
                  >
                    <strong>D{d.doseNo}</strong>
                    <span>{doseStatus(d, t)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
      <div className="tc-actions tc-card-actions">
        <button type="button" className="tc-primary" onClick={() => openCall(card, true)}>
          <Phone size={15} />{t("कॉल", "Call")}
        </button>
        <button type="button" disabled={!canShare} onClick={() => send("whatsapp")}>
          <MessageCircle size={15} />{missing ? "D0 WhatsApp" : "WhatsApp"}
        </button>
        <button type="button" disabled={!canShare} onClick={() => send("sms")}>
          <Smartphone size={15} />SMS
        </button>
        <button type="button" onClick={() => openCall(card, false)}>
          {t("नोंद / तपशील", "Log / details")}
        </button>
      </div>
      {!missing && (
        <div className="tc-schedule">
          <button type="button" className="tc-expand" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span>{t("डोस वेळापत्रक", "Dose Schedule")}</span>
            <span>{open ? "▴" : "▾"}</span>
          </button>
          {open && (
            card.doses.length ? card.doses.map((d, i) => {
              const title = (marathi ? d.titleMr : d.titleEn).trim()
              const name = title || d.inputSummary || `Dose ${d.doseNo}`
              return (
                <div className="tc-schedule-row" key={`${d.doseNo}-${i}`}>
                  <div className="tc-grow">
                    <strong>Dose {d.doseNo}: {name}</strong>
                    <div className="tc-muted">{formatDate(d.dueDate) || t("तारीख प्रलंबित", "Date pending")}</div>
                    {d.inputSummary && d.inputSummary !== name && <div className="tc-muted">{d.inputSummary}</div>}
                  </div>
                  <span className={`tc-pill tc-chip-${d.chip.toLowerCase()}`}>{doseStatus(d, t)}</span>
                  {isHot(d) && d.message.trim() && (
                    <button type="button" onClick={() => sendDose(d)}>WhatsApp</button>
                  )}
                </div>
              )
            }) : <p className="tc-muted">{t("डोस वेळापत्रक अजून उपलब्ध नाही.", "No dose schedule is available yet.")}</p>
          )}
        </div>
      )}
    </article>
  )
}

function RemarkField({ value, onChange, disabled }) {
  const { t, marathi } = useTele()
  const [listening, setListening] = useState(false)
  const [hint, setHint] = useState("")
  const recognition = useRef(null)
  const Speech = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition)

  useEffect(() => () => {
    if (recognition.current) {
      recognition.current.onresult = null
      recognition.current.abort()
    }
  }, [])

  useEffect(() => {
    if (disabled && recognition.current) recognition.current.stop()
  }, [disabled])

  const toggle = () => {
    if (listening) {
      recognition.current?.stop()
      return
    }
    try {
      const r = new Speech()
      const seed = value.trim()
      r.lang = marathi ? "mr-IN" : "en-IN"
      r.interimResults = true
      r.continuous = false
      r.onresult = (e) => {
        const spoken = Array.from(e.results).map((result) => result[0].transcript).join(" ").trim()
        if (spoken) onChange(seed ? `${seed} ${spoken}` : spoken)
      }
      r.onerror = (e) => {
        setHint(e.error === "not-allowed" ? t("मायक परवानगी द्या", "Allow mic permission") : e.error)
        setListening(false)
      }
      r.onend = () => setListening(false)
      recognition.current = r
      setHint("")
      r.start()
      setListening(true)
    } catch (err) {
      setHint(err.message)
      setListening(false)
    }
  }

  return (
    <div className="tc-remark">
      <label htmlFor="tc-remark"><strong>{t("रिमार्क / नोट", "Remark / note")}</strong></label>
      <textarea
        id="tc-remark"
        rows={3}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t("उदा. शेतकरी उद्या लागवड करेल…", "e.g. Farmer will plant tomorrow…")}
      />
      {Speech && (
        <button type="button" disabled={disabled} onClick={toggle} className={listening ? "tc-amber" : ""}>
          {listening ? <Square size={15} /> : <Mic size={15} />}
          {listening ? t("थांबवा", "Stop listening") : t("आवाजाने लिहा", "Speak remark")}
        </button>
      )}
      {hint && <div className="tc-red-text" role="alert">{hint}</div>}
    </div>
  )
}

export function CallDialog({ card, dialed, onClose }) {
  const { t, marathi, notify, refresh } = useTele()
  const share = useShare()
  const first = !card.lagwadDate
  const today = todayKey()
  const [planted, setPlanted] = useState(false)
  const [lagwad, setLagwad] = useState(today)
  const [remark, setRemark] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [status, setStatus] = useState("")
  const [queue, setQueue] = useState(card.actions)
  const [marked, setMarked] = useState(card.marked)
  const [focusId, setFocusId] = useState(card.actions[0]?.id || null)
  const [callStart, setCallStart] = useState(dialed && card.mobile ? Date.now() : null)
  const [ended, setEnded] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const lock = useRef(false)
  const focus = queue.find((d) => d.id === focusId) || queue[0] || null

  useEffect(() => {
    if (!callStart || ended) return undefined
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - callStart) / 1000)))
    update()
    const id = setInterval(update, 1000)
    return () => clearInterval(id)
  }, [callStart, ended])

  const run = async (fn) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError("")
    setStatus("")
    try {
      await fn()
    } catch (err) {
      setError(errorText(err))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const note = remark.trim()
  const duration = callStart ? elapsed : 0

  const outcome = (kind, extra = "") => run(async () => {
    await teleApi.outcome(card.id, kind, [extra, note].filter(Boolean).join(" · "), duration)
    refresh()
    notify(
      kind === "NOT_YET" ? t("लागवड नाही · उद्या यादीत", "Not planted · back tomorrow") :
      kind === "CALL_LATER" ? t("नंतर कॉल · उद्या यादीत", "Call later · back tomorrow") :
      t("कॉल लागला नाही · नोंद झाली", "Call didn’t connect · saved")
    )
    onClose()
  })

  const dispatch = dayKey(card.dispatchDate)
  const minDate = dispatch ? (dispatch > today ? today : dispatch) : addDays(today, -90)

  const saveLagwad = () => run(async () => {
    if (!lagwad || lagwad < minDate || lagwad > today) {
      throw new Error(t(
        `लागवड तारीख ${formatDate(lagwadDate(minDate))} ते आज दरम्यान निवडा`,
        `Choose a lagwad date between ${formatDate(lagwadDate(minDate))} and today`
      ))
    }
    const saved = await teleApi.saveLagwad(card.id, lagwad, note)
    refresh()
    notify(
      saved?.scheduleMissing
        ? t("लागवड सेव्ह · डोस वेळापत्रक अजून publish नाही (Dosage Configure)", "Lagwad saved · dose schedule not published yet (Dosage Configure)")
        : t("लागवड सेव्ह झाली", "Lagwad saved"),
      saved?.scheduleMissing ? "warning" : "success"
    )
    onClose()
  })

  const doseAction = (dose, mode) => {
    if (busy) return
    const base = mode === "whatsapp" ? "WhatsApp from telecaller" : mode === "sms" ? "SMS from telecaller" : "Marked sent on call"
    share(card, mode, dose, note ? `${base} · ${note}` : base, () => {
      const remaining = queue.filter((d) => d.id !== dose.id)
      setQueue(remaining)
      setMarked((prev) => [{ ...dose, chip: "SENT" }, ...prev.filter((d) => d.id !== dose.id)])
      setFocusId(remaining[0]?.id || null)
      setStatus(remaining[0]
        ? t(`D${dose.doseNo} मार्क · आता D${remaining[0].doseNo}`, `D${dose.doseNo} marked · now D${remaining[0].doseNo}`)
        : t(`D${dose.doseNo} मार्क झाला`, `D${dose.doseNo} marked sent`))
    })
  }

  const unmark = (dose) => run(async () => {
    const result = await teleApi.unmarkDose(dose.id, note || "Unmarked from telecaller")
    refresh()
    const due = dayKey(dose.dueDate)
    const chip = result?.chip || (due && due < today ? "OVERDUE" : due && due > today ? "LOCKED" : "DUE")
    const restored = { ...dose, chip }
    const nextQueue = [...queue.filter((d) => d.id !== dose.id), ...(chip === "LOCKED" ? [] : [restored])]
      .sort((a, b) => a.doseNo - b.doseNo)
    setMarked((prev) => prev.filter((d) => d.id !== dose.id))
    setQueue(nextQueue)
    setFocusId(nextQueue[0]?.id || null)
    setStatus(t(`D${dose.doseNo} मार्क काढला`, `D${dose.doseNo} unmarked`))
  })

  const startCall = () => {
    setCallStart(Date.now())
    setEnded(false)
    setElapsed(0)
  }

  const timer = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`
  const presets = [
    [t("आज", "Today"), today],
    [t("काल", "Yesterday"), addDays(today, -1)],
    ...(dispatch ? [[t("डिस्पॅच दिवस", "Dispatch day"), dispatch]] : []),
  ]

  const renderDose = (dose) => (
    <div key={dose.id || dose.doseNo} className={`tc-dose-action ${focus?.id === dose.id ? "selected" : ""}`}>
      <button type="button" className="tc-dose-select" disabled={busy} onClick={() => setFocusId(dose.id)}>
        <strong>{doseTitle(dose, marathi)}</strong>
        <span className={isMissed(dose) ? "tc-red-text" : "tc-green-text"}>
          {formatDate(dose.dueDate)} · {isMissed(dose) ? t("बाकी", "Missed") : t("आज", "Due")}
        </span>
      </button>
      {dose.message.trim() && <div className="tc-pre tc-muted">{dose.message}</div>}
      <div className="tc-actions">
        <button type="button" className="tc-primary" disabled={busy} onClick={() => doseAction(dose, "whatsapp")}><MessageCircle size={15} />WhatsApp</button>
        <button type="button" className="tc-blue" disabled={busy} onClick={() => doseAction(dose, "sms")}><Smartphone size={15} />SMS</button>
        <button type="button" disabled={busy} onClick={() => doseAction(dose, "mark")}><CheckCircle2 size={15} />{t("मार्क", "Mark")}</button>
      </div>
    </div>
  )

  const missed = queue.filter(isMissed)
  const due = queue.filter((d) => !isMissed(d))

  return (
    <Modal
      title={card.farmerName}
      onClose={onClose}
      busy={busy}
      header={
        <>
          <h2>{card.farmerName}</h2>
          <div className="tc-muted">{[card.village, card.mobile, card.varietyLabel].filter(Boolean).join(" · ")}</div>
        </>
      }
    >
      <div className="tc-row tc-between tc-wrap">
        <div className="tc-actions">
          <span className={`tc-pill ${first ? "tc-amber" : "tc-green"}`}>{first ? t("लागवड कॉल", "Lagwad call") : t("डोस कॉल", "Dose call")}</span>
          <span className="tc-pill">{t("डिस्पॅच", "Dispatch")}: {formatDate(card.dispatchDate) || "—"}</span>
          {!first && <span className="tc-pill">{t("लागवड", "Lagwad")}: {formatDate(card.lagwadDate)}</span>}
        </div>
        <div className="tc-actions">
          {card.mobile ? (
            <a className="tc-button tc-primary" href={telHref(card.mobile)} onClick={startCall}>
              <Phone size={16} />{callStart ? t("पुन्हा कॉल", "Call again") : t("कॉल करा", "Call")} {card.mobile}
            </a>
          ) : <span className="tc-red-text">{t("मोबाइल नाही", "Mobile missing")}</span>}
          {callStart && !ended && (
            <button type="button" onClick={() => { setElapsed(Math.floor((Date.now() - callStart) / 1000)); setEnded(true) }}>
              {t("कॉल संपला", "Call ended")} · {timer}
            </button>
          )}
          {ended && <span className="tc-pill tc-amber">{t("कॉल संपला · आता नोंद करा", "Call ended · record outcome now")}</span>}
        </div>
      </div>

      <div className="tc-call-grid">
        <div className="tc-stack">
          <TalkScript
            card={{ ...card, actions: first ? card.actions : queue }}
            focus={focus}
            onShare={first ? () => share(card, "whatsapp") : focus ? () => doseAction(focus, "whatsapp") : undefined}
            onSms={first ? () => share(card, "sms") : focus ? () => doseAction(focus, "sms") : undefined}
          />
          {!first && (
            <>
              <div>
                <h3>{t("डोस रांग · जुने बाकी + आज", "Dose queue · missed + today")}</h3>
                <p className="tc-muted">{t("आधीचे बाकी डोस पाठवा / मार्क करा — मग पुढचा सुचवेल", "Send/mark older missed doses first — then next is suggested")}</p>
              </div>
              {!queue.length && (
                <div className="tc-alert tc-green">
                  {card.next
                    ? `${t("पुढचा डोस", "Next dose")}: D${card.next.doseNo} · ${formatDate(card.next.dueDate)}`
                    : t("आज बाकी डोस नाही", "No open doses left today")}
                </div>
              )}
              {missed.length > 0 && <><h4 className="tc-red-text">{t("मागील बाकी", "Previous missed")}</h4>{missed.map(renderDose)}</>}
              {due.length > 0 && <><h4 className="tc-green-text">{t("आजचा / सध्याचा", "Due now")}</h4>{due.map(renderDose)}</>}
              {queue.length > 0 && card.next && (
                <p className="tc-muted">{t("पुढचा डोस", "Next dose")}: D{card.next.doseNo} · {formatDate(card.next.dueDate)}</p>
              )}
              {marked.length > 0 && (
                <>
                  <h3>{t("मार्क झालेले · चुकीचे असल्यास काढा", "Marked · unmark if wrong")}</h3>
                  {marked.map((d) => (
                    <div className="tc-dose-action tc-green tc-row" key={d.id}>
                      <div className="tc-grow">
                        <strong>{doseTitle(d, marathi)}</strong>
                        <div className="tc-muted">{formatDate(d.dueDate)} · {t("मार्क झाले", "Marked sent")}</div>
                      </div>
                      <button type="button" disabled={busy} onClick={() => unmark(d)}><Undo2 size={15} />{t("मार्क काढा", "Unmark")}</button>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </div>

        <div className="tc-stack">
          <RemarkField value={remark} onChange={setRemark} disabled={busy} />
          <div>
            <h3>{t("स्टेटस टॅग", "Call outcome")}</h3>
            <p className="tc-muted">{t("स्टेटस निवडल्यावर शेतकरी उद्या पुन्हा यादीत येईल", "Saving an outcome schedules a follow-up for tomorrow")}</p>
          </div>
          <div className="tc-outcomes">
            <button type="button" disabled={busy} onClick={() => outcome("NO_ANSWER")}>{t("कॉल लागला नाही", "Call didn’t connect")}</button>
            {first ? (
              <>
                <button type="button" disabled={busy} onClick={() => outcome("NOT_YET")}>{t("लागवड झाली नाही", "Not planted yet")}</button>
                <button type="button" disabled={busy} onClick={() => outcome("CALL_LATER")}>{t("नंतर कॉल करा", "Call later")}</button>
                <button type="button" className="tc-primary" disabled={busy} onClick={() => setPlanted(true)}>{t("होय, लागवड झाली", "Yes, planted")}</button>
              </>
            ) : (
              <>
                {focus && (
                  <>
                    <button type="button" className="tc-primary" disabled={busy} onClick={() => doseAction(focus, "whatsapp")}>D{focus.doseNo} WhatsApp</button>
                    <button type="button" disabled={busy} onClick={() => doseAction(focus, "sms")}>D{focus.doseNo} SMS</button>
                    <button type="button" disabled={busy} onClick={() => doseAction(focus, "mark")}>D{focus.doseNo} {t("मार्क करा", "Mark (confirm)")}</button>
                  </>
                )}
                <button type="button" disabled={busy} onClick={() => outcome("CALL_LATER", "dose not given")}>{t("दिला नाही / नंतर", "Not sent / later")}</button>
              </>
            )}
          </div>
          {first && planted && (
            <div className="tc-planting tc-stack">
              <strong>{t("लागवड दिवस निवडा", "Pick lagwad day")}</strong>
              <div className="tc-actions">
                {presets.map(([label, date]) => (
                  <button
                    type="button"
                    key={label}
                    className={`tc-filter ${lagwad === date ? "selected" : ""}`}
                    disabled={busy || date < minDate || date > today}
                    onClick={() => setLagwad(date)}
                  >{label}</button>
                ))}
              </div>
              <input
                type="date"
                aria-label={t("लागवड तारीख", "Lagwad date")}
                value={lagwad}
                min={minDate}
                max={today}
                disabled={busy}
                onChange={(e) => setLagwad(e.target.value)}
              />
              {dispatch && <small className="tc-muted">{t("डिस्पॅच", "Dispatch")}: {formatDate(card.dispatchDate)}</small>}
              <button type="button" className="tc-primary" disabled={busy || !lagwad} onClick={saveLagwad}>
                {t("लागवड सेव्ह करा", "Save lagwad")}{lagwad ? ` · ${formatDate(lagwadDate(lagwad))}` : ""}
              </button>
            </div>
          )}
          {status && <div className="tc-alert tc-green" role="status">{status}</div>}
          {error && <div className="tc-alert tc-error" role="alert">{error}</div>}
          <button type="button" disabled={busy} onClick={onClose}>{t("पूर्ण · बंद करा", "Done · close")}</button>
        </div>
      </div>
    </Modal>
  )
}

function lagwadDate(key) {
  return `${key}T00:00:00+05:30`
}
