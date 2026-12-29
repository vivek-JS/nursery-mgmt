import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { useSelector } from "react-redux"
import { Alert, Snackbar } from "@mui/material"
import {
  Bell, CheckCircle2, Clock, Download, Home, Languages, Leaf, Phone, RefreshCw, Search, User,
} from "lucide-react"
import { useLogoutModel } from "layout/privateLayout/privateLayout.model"
import { CallDialog, ConfirmShare, FarmerCard, TeleContext } from "./TelecallerDetails"
import LocalRecordings from "./LocalRecordings"
import {
  ADMIN_ROLES, doseCounts, doseStatus, doseTitle, errorText, formatDate, isDue,
  hotDoseNos, lastCallNote, matchesDose, matchesSearch, needsCall, relativeDate,
  telHref, teleApi,
} from "./telecallerUtils"
import "./telecaller.css"

const PlantedFarmersBoard = lazy(() => import("../DosageConfigure/PlantedFarmersBoard"))
const DosageExportDialog = lazy(() => import("./DosageExportDialog"))

const PAGE_SIZE = 24
const TABS = ["home", "calls", "doses", "reminders", "planted", "profile"]

function useCalls(filter, crop, revision, enabled = true) {
  const key = `${filter}|${crop}`
  const [state, setState] = useState({ key: "", cards: [], loading: true, error: "" })

  useEffect(() => {
    if (!enabled) return undefined
    const controller = new AbortController()
    let live = true
    setState((prev) => ({
      key,
      cards: prev.key === key ? prev.cards : [],
      loading: true,
      error: "",
    }))
    teleApi.calls(filter, crop, controller.signal)
      .then((cards) => { if (live) setState({ key, cards, loading: false, error: "" }) })
      .catch((err) => {
        if (live) setState({ key, cards: [], loading: false, error: errorText(err) })
      })
    return () => {
      live = false
      controller.abort()
    }
  }, [filter, crop, revision, enabled, key])

  if (state.key !== key) return { cards: [], loading: enabled, error: "" }
  return state
}

function Chip({ selected, onClick, children }) {
  return (
    <button type="button" className={`tc-filter ${selected ? "selected" : ""}`} aria-pressed={selected} onClick={onClick}>
      {children}
    </button>
  )
}

function LoadState({ state, t, retry }) {
  return (
    <>
      {state.loading && <div className="tc-loading" role="status">{t("लोड होत आहे…", "Loading…")}</div>}
      {state.error && (
        <div className="tc-alert tc-error tc-row tc-between" role="alert">
          <span>{state.error}</span>
          <button type="button" onClick={retry}>{t("पुन्हा प्रयत्न करा", "Retry")}</button>
        </div>
      )}
    </>
  )
}

function Telecaller() {
  const user = useSelector((state) => state?.userData?.userData)
  const allowed = [user?.role, user?.jobTitle].some((r) => ADMIN_ROLES.includes(r))
  if (!allowed) {
    return (
      <div className="tc">
        <div className="tc-alert tc-error">You do not have access to the Telecaller dashboard.</div>
      </div>
    )
  }
  return <TelecallerDashboard user={user} />
}

function TelecallerDashboard({ user }) {
  const [params, setParams] = useSearchParams()
  const tab = TABS.includes(params.get("tab")) ? params.get("tab") : "home"
  const crop = ["banana", "papaya", "all"].includes(params.get("crop")) ? params.get("crop") : "banana"
  const filters = ["all", "notYet", "callLater", "noAnswer", "retry", "lagwadMissing", "due", "dispatchYesterday"]
  const filter = filters.includes(params.get("filter")) ? params.get("filter") : "all"
  const rawDose = params.get("dose")
  const doseFilter = rawDose !== null && /^\d+$/.test(rawDose) ? Number(rawDose) : null

  const [marathi, setMarathi] = useState(() => {
    try { return localStorage.getItem("ram-telecaller-language") === "mr" } catch { return false }
  })
  const t = useCallback((mr, en) => (marathi ? mr : en), [marathi])
  const [revision, setRevision] = useState(0)
  const [search, setSearch] = useState("")
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [call, setCall] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [toast, setToast] = useState(null)
  const [reminderView, setReminderView] = useState("sent")
  const [exportOpen, setExportOpen] = useState(false)
  const logoutModel = useLogoutModel()

  const refresh = useCallback(() => setRevision((r) => r + 1), [])
  const main = useCalls("all", crop, revision)
  const apiFilter = filter === "due" ? "all" : filter
  const separate = tab === "calls" && apiFilter !== "all"
  const filtered = useCalls(apiFilter, crop, revision, separate)
  const reminders = tab === "reminders"
  const later = useCalls("callLater", crop, revision, reminders)
  const notYet = useCalls("notYet", crop, revision, reminders)
  const noAnswer = useCalls("noAnswer", crop, revision, reminders)

  const listState = separate ? filtered : main
  const cards = main.cards

  const update = (changes) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => {
      if (v == null) next.delete(k)
      else next.set(k, String(v))
    })
    setParams(next)
    setLimit(PAGE_SIZE)
  }

  const go = (nextTab) => update({ tab: nextTab, filter: null, dose: null })
  const openCalls = (dose = null) => update({
    tab: "calls",
    dose,
    filter: dose === 0 ? "lagwadMissing" : null,
  })

  const notify = useCallback((message, severity = "success") => setToast({ message, severity }), [])
  const notifyError = useCallback((message) => setToast({ message, severity: "error" }), [])

  const openCall = useCallback((card, dial) => {
    const willDial = !!dial && !!card.mobile
    if (willDial) window.location.href = telHref(card.mobile)
    if (dial && !card.mobile) notifyError(t("मोबाइल नाही", "Mobile missing"))
    setCall({ card, dialed: willDial })
  }, [notifyError, t])

  const context = useMemo(() => ({
    t, marathi, notify, notifyError, openCall, refresh,
    confirmShare: (request) => setConfirmation({
      ...request,
      onDone: () => {
        request.onDone?.()
        refresh()
      },
    }),
  }), [t, marathi, notify, notifyError, openCall, refresh])

  const toggleLanguage = () => {
    const next = !marathi
    setMarathi(next)
    try { localStorage.setItem("ram-telecaller-language", next ? "mr" : "en") } catch { /* preference only */ }
  }

  const stats = useMemo(() => {
    const left = cards.filter(needsCall)
    const counts = doseCounts(cards)
    const varieties = {}
    cards.forEach((c) => {
      const key = c.varietyLabel || "Banana"
      varieties[key] = (varieties[key] || 0) + 1
    })
    return {
      left,
      done: cards.length - left.length,
      total: cards.length,
      counts,
      lagwad: cards.filter((c) => !c.lagwadDate).length,
      dueDoses: Object.values(counts).reduce((a, b) => a + b, 0),
      overdue: cards.filter((c) => c.overdue).length,
      sent: cards.reduce((n, c) => n + c.doses.filter((d) => d.chip === "SENT").length, 0),
      varieties: Object.entries(varieties).sort((a, b) => b[1] - a[1]),
    }
  }, [cards])

  const visible = useMemo(() => {
    return listState.cards.filter((c) =>
      (filter !== "due" || isDue(c)) &&
      matchesDose(c, doseFilter) &&
      matchesSearch(c, search)
    )
  }, [listState.cards, filter, doseFilter, search])

  const listCounts = useMemo(() => doseCounts(listState.cards), [listState.cards])
  const listDoseKeys = useMemo(() => {
    const keys = new Set(Object.keys(listCounts).map(Number))
    if (doseFilter > 0) keys.add(doseFilter)
    return Array.from(keys).sort((a, b) => a - b)
  }, [listCounts, doseFilter])

  const reminderRows = useMemo(() => {
    if (!reminders) return []
    if (reminderView === "sent") {
      return cards.flatMap((c) => c.doses.filter((d) => d.chip === "SENT").map((d) => ({ card: c, dose: d })))
    }
    const unique = new Map()
    ;[...later.cards, ...notYet.cards, ...noAnswer.cards, ...cards].forEach((c) => {
      if (c.nextFollowUpDate) unique.set(c.id, c)
    })
    return Array.from(unique.values())
      .sort((a, b) => new Date(a.nextFollowUpDate) - new Date(b.nextFollowUpDate))
      .map((c) => ({ card: c }))
  }, [reminders, reminderView, cards, later.cards, notYet.cards, noAnswer.cards])

  const name = user?.name || "Agent"
  const firstName = String(name).trim().split(/\s+/)[0] || "Agent"
  const pct = stats.total ? Math.round((stats.done / stats.total) * 100) : 0

  const filterLabels = {
    all: t("सर्व", "All"),
    notYet: t("लागवड नाही", "Not planted"),
    callLater: t("नंतर कॉल", "Call later"),
    noAnswer: t("कॉल लागला नाही", "Didn’t connect"),
    retry: t("आज पुन्हा", "Retry today"),
    lagwadMissing: t("नवीन लागवड", "New lagwad"),
    due: t("आज बाकी", "Due today"),
    dispatchYesterday: t("काल डिस्पॅच", "Dispatch Yesterday"),
  }

  const tabs = [
    ["home", t("होम", "Home"), Home],
    ["calls", t("कॉल", "Calls"), Phone],
    ["doses", t("डोस", "Doses"), Leaf],
    ["reminders", t("रिमाइंडर", "Reminders"), Bell],
    ["planted", t("लागवड शेतकरी", "Planted farmers"), CheckCircle2],
    ["profile", t("प्रोफाइल", "Profile"), User],
  ]

  const doseGrid = () => {
    const keys = Object.keys(stats.counts).map(Number).sort((a, b) => a - b)
    if (!keys.length && !stats.lagwad) {
      return main.loading || main.error ? null : <div className="tc-empty">{t("आज डोस कॉल नाही", "No dose calls today")}</div>
    }
    return (
      <>
        <p className="tc-muted">{t("एकूण डोस कॉल", "Total dose calls")}: <strong>{stats.dueDoses}</strong></p>
        <div className="tc-dose-grid">
          <button type="button" className="tc-dose-tile tc-amber" onClick={() => openCalls(0)}>
            <strong>{stats.lagwad}</strong><span>{t("लागवड", "Lagwad")}</span>
          </button>
          {keys.map((n) => (
            <button type="button" className="tc-dose-tile tc-green" key={n} onClick={() => openCalls(n)}>
              <strong>{stats.counts[n]}</strong><span>D{n}</span>
            </button>
          ))}
        </div>
      </>
    )
  }

  const searchBox = (
    <label className="tc-search">
      <Search size={17} />
      <input
        type="search"
        value={search}
        onChange={(e) => { setSearch(e.target.value); setLimit(PAGE_SIZE) }}
        placeholder={t("शेतकरी, गाव, मोबाइल, ऑर्डर शोधा", "Search farmer, village, mobile, order or variety")}
        aria-label={t("शेतकरी शोधा", "Search farmers")}
      />
    </label>
  )

  const more = (total) => total > limit && (
    <div className="tc-more">
      <button type="button" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
        {t("आणखी दाखवा", "Show more")} ({limit} / {total})
      </button>
    </div>
  )

  const doseFarmers = cards.filter((c) => c.lagwadDate && matchesSearch(c, search))
  const visibleReminders = reminderRows.filter((r) => matchesSearch(r.card, search))
  const reminderStates = [main, ...(reminderView === "followups" ? [later, notYet, noAnswer] : [])]
  const reminderState = {
    loading: reminderStates.some((s) => s.loading),
    error: reminderStates.map((s) => s.error).find(Boolean) || "",
  }

  return (
    <TeleContext.Provider value={context}>
      <div className="tc">
        <div className="tc-container">
          <header className="tc-header">
            <div className="tc-row">
              <div className="tc-logo"><Phone size={23} /></div>
              <div>
                <h1>{t("टेलिकॉलर डॅशबोर्ड", "Telecaller Dashboard")}</h1>
                <div className="tc-muted">Ram Telecaller · {name}</div>
              </div>
            </div>
            <div className="tc-actions">
              <button type="button" onClick={toggleLanguage} aria-label={t("Switch to English", "मराठीत बदला")}>
                <Languages size={16} />{marathi ? "English" : "मराठी"}
              </button>
              <button type="button" onClick={refresh} disabled={main.loading}>
                <RefreshCw size={16} />{t("रिफ्रेश", "Refresh")}
              </button>
              <button type="button" className="tc-primary" onClick={() => setExportOpen(true)}>
                <Download size={16} />{t("Excel एक्सपोर्ट", "Export Excel")}
              </button>
              <Link className="tc-button" to="/u/dosage-configure">{t("डोस सेटिंग", "Dosage Configure")}</Link>
            </div>
          </header>

          <div className="tc-toolbar">
            <nav className="tc-tabs" aria-label={t("टेलिकॉलर", "Telecaller")}>
              {tabs.map(([id, label, Icon]) => (
                <button type="button" key={id} className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}>
                  <Icon size={16} />{label}
                  {id === "calls" && stats.left.length > 0 && <span className="tc-badge">{stats.left.length}</span>}
                </button>
              ))}
            </nav>
            {tab !== "planted" && tab !== "profile" && (
              <div className="tc-actions" role="group" aria-label={t("पीक", "Crop")}>
                {[["banana", t("केळी", "Banana")], ["papaya", t("पपई", "Papaya")], ["all", t("सर्व", "All")]].map(([id, label]) => (
                  <Chip key={id} selected={crop === id} onClick={() => update({ crop: id, dose: null, filter: null })}>{label}</Chip>
                ))}
              </div>
            )}
          </div>

          {tab === "home" && (
            <div className="tc-stack">
              <div className="tc-row tc-between tc-wrap">
                <div>
                  <h2>{t(`नमस्कार, ${firstName}`, `Namaskar, ${firstName}`)}</h2>
                  <div className="tc-muted">Banana · Papaya · 22 Nov – {formatDate(new Date())}</div>
                </div>
                <button type="button" className="tc-primary tc-large" onClick={() => openCalls(null)}>
                  <Phone size={18} />{t("कॉल सुरू करा", "Start Calling")}
                </button>
              </div>
              <LoadState state={main} t={t} retry={refresh} />
              <div className="tc-overview">
                <section className="tc-hero">
                  <div className="tc-ring" style={{ background: `conic-gradient(#8be0ae ${pct}%, rgba(255,255,255,.18) 0)` }}>
                    <span>{pct}%</span>
                  </div>
                  <div>
                    <h2>{t("आजचे कॉलिंग लक्ष्य", "Daily calling target")}</h2>
                    <p>{stats.done} / {stats.total}</p>
                    <div className="tc-actions">
                      <span className="tc-hero-pill">{t("झाले", "Done")} {stats.done}</span>
                      <span className="tc-hero-pill">{t("शिल्लक", "Left")} {stats.left.length}</span>
                    </div>
                  </div>
                </section>
                <div className="tc-metrics">
                  <button type="button" className="tc-metric tc-red" onClick={() => openCalls(null)}>
                    <Phone size={20} /><strong>{stats.left.length}</strong><span>{t("कॉल शिल्लक", "Calls left")}</span>
                  </button>
                  <button type="button" className="tc-metric tc-green" onClick={() => go("doses")}>
                    <Leaf size={20} /><strong>{stats.dueDoses}</strong><span>{t("आजचे डोस", "Doses today")}</span>
                  </button>
                  <div className="tc-metric tc-amber"><Clock size={20} /><strong>{stats.overdue}</strong><span>{t("थकीत", "Overdue")}</span></div>
                  <button type="button" className="tc-metric tc-green" onClick={() => { setReminderView("sent"); go("reminders") }}>
                    <CheckCircle2 size={20} /><strong>{stats.sent}</strong><span>{t("पाठवले", "Sent")}</span>
                  </button>
                </div>
              </div>

              <section className="tc-card">
                <h2>{t("आज डोसनुसार कॉल", "Calls by dose")}</h2>
                {doseGrid()}
              </section>

              <div className="tc-home-grid">
                <section className="tc-stack">
                  <div className="tc-row tc-between">
                    <h2>{t("लगेच लक्ष द्या", "Needs attention")} <span className="tc-pill tc-red">{stats.left.length}</span></h2>
                    <button type="button" onClick={() => openCalls(null)}>{t("सर्व पहा", "View all")}</button>
                  </div>
                  {!stats.left.length && !main.loading && !main.error && (
                    <div className="tc-empty">{t("बाकी कॉल नाही", "No calls waiting")}</div>
                  )}
                  {stats.left.slice(0, 8).map((c) => {
                    const hot = Array.from(hotDoseNos(c)).sort((a, b) => a - b)
                    const reason = c.overdue?.text || (!c.lagwadDate
                      ? t("लागवड नोंद नाही", "Lagwad missing")
                      : hot.length ? hot.map((n) => `D${n}`).join(" · ") : t("डोस बाकी", "Dose due"))
                    return (
                      <article className="tc-card tc-attention" key={c.id}>
                        <div className={`tc-avatar ${!c.lagwadDate ? "tc-amber" : "tc-red"}`}>{c.farmerName.trim()[0]?.toUpperCase() || "?"}</div>
                        <div className="tc-grow">
                          <h3>{c.farmerName}</h3>
                          <div className="tc-muted">{[c.village, c.varietyLabel].filter(Boolean).join(" · ")}</div>
                          {c.dispatchDate && <div className="tc-muted">{t("डिस्पॅच", "Dispatch")}: {formatDate(c.dispatchDate)}</div>}
                          {c.lastOutcome ? (
                            lastCallNote(c, t) && <div className="tc-amber-text">{lastCallNote(c, t)}</div>
                          ) : c.nextFollowUpDate ? (
                            <div className="tc-amber-text">{t("नंतर कॉल", "Call later")}: {relativeDate(c.nextFollowUpDate, t)}</div>
                          ) : null}
                          <div className="tc-red-text tc-bold">{String(reason)}</div>
                        </div>
                        <div className="tc-actions">
                          <button type="button" onClick={() => openCall(c, false)}>{t("तपशील", "Details")}</button>
                          <button type="button" className="tc-primary" onClick={() => openCall(c, true)}><Phone size={15} />{t("कॉल करा", "Call")}</button>
                        </div>
                      </article>
                    )
                  })}
                </section>
                <aside className="tc-card">
                  <h2>{t("पिकानुसार", "By variety")}</h2>
                  {stats.varieties.map(([variety, count]) => (
                    <button
                      type="button"
                      className="tc-variety"
                      key={variety}
                      onClick={() => { setSearch(variety); openCalls(null) }}
                    >
                      <span><Leaf size={16} /> {variety}</span><strong>{count}</strong>
                    </button>
                  ))}
                  {!stats.varieties.length && !main.loading && <p className="tc-muted">{t("डेटा नाही", "No data")}</p>}
                </aside>
              </div>
            </div>
          )}

          {tab === "calls" && (
            <div className="tc-stack">
              <div className="tc-row tc-between tc-wrap">
                <div>
                  <h2>{t("कॉल यादी", "Calls")}</h2>
                  <div className="tc-muted">
                    {visible.length} {t("शेतकरी", "farmers")}
                    {doseFilter === 0 ? ` · ${t("लागवड कॉल", "lagwad calls")}` : doseFilter > 0 ? ` · D${doseFilter}` : ""}
                  </div>
                </div>
                {searchBox}
              </div>
              <div className="tc-card tc-stack">
                <div className="tc-actions" role="group" aria-label={t("कॉल स्टेटस", "Call status")}>
                  {filters.map((f) => (
                    <Chip
                      key={f}
                      selected={filter === f && (doseFilter == null || (doseFilter === 0 && f === "lagwadMissing"))}
                      onClick={() => update({ filter: f === "all" ? null : f, dose: null })}
                    >
                      {filterLabels[f]}
                      {filter === f && doseFilter == null && !listState.loading ? ` (${visible.length})` : ""}
                    </Chip>
                  ))}
                </div>
                <div className="tc-actions" role="group" aria-label={t("डोस फिल्टर", "Dose filter")}>
                  <Chip selected={doseFilter == null} onClick={() => openCalls(null)}>
                    {t("सर्व डोस", "All doses")} ({listState.cards.filter(isDue).length})
                  </Chip>
                  <Chip selected={doseFilter === 0} onClick={() => openCalls(0)}>
                    {t("लागवड", "Lagwad")} ({listState.cards.filter((c) => !c.lagwadDate).length})
                  </Chip>
                  {listDoseKeys.map((n) => (
                    <Chip key={n} selected={doseFilter === n} onClick={() => openCalls(n)}>D{n} ({listCounts[n] || 0})</Chip>
                  ))}
                </div>
              </div>
              <LoadState state={listState} t={t} retry={refresh} />
              {!listState.loading && !listState.error && !visible.length && (
                <div className="tc-empty">{t("या यादीत कोणी नाही", "No farmers in this list")}</div>
              )}
              <div className="tc-farmer-grid">
                {visible.slice(0, limit).map((c) => <FarmerCard key={c.id} card={c} />)}
              </div>
              {more(visible.length)}
            </div>
          )}

          {tab === "doses" && (
            <div className="tc-stack">
              <LoadState state={main} t={t} retry={refresh} />
              <section className="tc-card">
                <h2>{t("आजचे डोस कॉल", "Today’s dose calls")}</h2>
                <p className="tc-muted">{t("डोस निवडा → त्या डोसची कॉल यादी", "Select a dose → open that dose call list")}</p>
                {doseGrid()}
              </section>
              <div className="tc-row tc-between tc-wrap">
                <h2>{t("शेतकरी डोस वेळापत्रक", "Farmer dose schedules")}</h2>
                {searchBox}
              </div>
              {!main.loading && !main.error && !doseFarmers.length && (
                <div className="tc-empty">{t("या यादीत कोणी नाही", "No farmers in this list")}</div>
              )}
              <div className="tc-farmer-grid">
                {doseFarmers.slice(0, limit).map((c) => <FarmerCard key={c.id} card={c} />)}
              </div>
              {more(doseFarmers.length)}
            </div>
          )}

          {tab === "reminders" && (
            <div className="tc-stack">
              <div className="tc-row tc-between tc-wrap">
                <h2>{t("रिमाइंडर", "Reminders")}</h2>
                {searchBox}
              </div>
              <div className="tc-actions">
                <Chip selected={reminderView === "sent"} onClick={() => { setReminderView("sent"); setLimit(PAGE_SIZE) }}>{t("पाठवलेले डोस", "Sent doses")}</Chip>
                <Chip selected={reminderView === "followups"} onClick={() => { setReminderView("followups"); setLimit(PAGE_SIZE) }}>{t("फॉलो-अप कॉल", "Follow-up calls")}</Chip>
              </div>
              <LoadState state={reminderState} t={t} retry={refresh} />
              {!reminderState.loading && !reminderState.error && !visibleReminders.length && (
                <div className="tc-empty">
                  {reminderView === "sent" ? t("पाठवलेले डोस येथे दिसतील.", "Sent doses will show here.") : t("फॉलो-अप नाही", "No follow-up calls")}
                </div>
              )}
              {visibleReminders.length > 0 && (
                <div className="tc-card">
                  {visibleReminders.slice(0, limit).map(({ card, dose }) => (
                    <div className="tc-schedule-row tc-wrap" key={`${card.id}-${dose?.doseNo || "follow"}`}>
                      <div className="tc-grow">
                        <strong>{card.farmerName}</strong>
                        <div className="tc-muted">{[card.village, card.mobile, card.varietyLabel].filter(Boolean).join(" · ")}</div>
                      </div>
                      <div className="tc-grow">
                        {dose ? (
                          <>
                            <strong>{doseTitle(dose, marathi)}</strong>
                            <div className="tc-muted">{formatDate(dose.dueDate)}</div>
                          </>
                        ) : (
                          <>
                            <strong>{t("फॉलो-अप", "Follow-up")}: {relativeDate(card.nextFollowUpDate, t)}</strong>
                            <div className="tc-muted">{lastCallNote(card, t)}</div>
                          </>
                        )}
                      </div>
                      {dose && <span className="tc-pill tc-green">{doseStatus(dose, t)}</span>}
                      <button type="button" onClick={() => openCall(card, false)}>{t("तपशील", "Details")}</button>
                    </div>
                  ))}
                </div>
              )}
              {more(visibleReminders.length)}
            </div>
          )}

          {tab === "planted" && (
            <Suspense fallback={<div className="tc-loading">{t("लोड होत आहे…", "Loading…")}</div>}>
              <PlantedFarmersBoard key={revision} />
            </Suspense>
          )}

          {tab === "profile" && (
            <div className="tc-stack">
              <section className="tc-card tc-row tc-between tc-wrap">
                <div className="tc-row">
                  <div className="tc-avatar tc-green">{firstName[0]?.toUpperCase()}</div>
                  <div>
                    <h2>{name}</h2>
                    <div className="tc-muted">{t("राम टेलिकॉलर", "Ram Telecaller")}{user?.phoneNumber ? ` · ${user.phoneNumber}` : ""}</div>
                  </div>
                </div>
                <button type="button" onClick={() => logoutModel.logout()}>{t("लॉग आउट", "Log out")}</button>
              </section>
              <LocalRecordings userId={String(user?._id || user?.id || name)} />
            </div>
          )}
        </div>

        {call && <CallDialog key={call.card.id} card={call.card} dialed={call.dialed} onClose={() => setCall(null)} />}
        {exportOpen && (
          <Suspense fallback={null}>
            <DosageExportDialog
              initialCrop={crop}
              doseNumbers={cards.flatMap((c) => c.doses.map((d) => d.doseNo))}
              onClose={() => setExportOpen(false)}
            />
          </Suspense>
        )}
        {confirmation && <ConfirmShare request={confirmation} onClose={() => setConfirmation(null)} />}
        <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
          <Alert severity={toast?.severity || "success"} variant="filled" onClose={() => setToast(null)}>
            {toast?.message || ""}
          </Alert>
        </Snackbar>
      </div>
    </TeleContext.Provider>
  )
}

export default Telecaller
