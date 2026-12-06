import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useSelector } from "react-redux"
import { API, NetworkManager } from "network/core"
import { APIConfig } from "network/config/serverConfig"
import { CookieKeys } from "constants/cookieKeys"
import { Toast } from "helpers/toasts/toastHelper"

const SURFACE = "#FAF7F2"
const INK = "#241916"
const MUTED = "#574842"
const LINE = "#D8CEC0"
const CARD = "#FFFFFF"
const PRIMARY = "#94341A"
const OWNERS = [
  { key: "vivek", name: "Vivek" },
  { key: "shruti", name: "Shruti" }
]

function isSuperAdmin(user) {
  const job = String(user?.jobTitle || "").toUpperCase()
  const role = String(user?.role || "").toUpperCase()
  return job === "SUPER_ADMIN" || job === "SUPERADMIN" || role === "SUPER_ADMIN" || role === "SUPERADMIN"
}

function istYearMonth(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit"
  }).formatToParts(date)
  const year = parts.find((part) => part.type === "year")?.value
  const month = parts.find((part) => part.type === "month")?.value
  return `${year}-${month}`
}

function istToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())
}

function shiftMonth(ym, delta) {
  const [year, month] = ym.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1 + delta, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
}

function monthLabel(ym) {
  const [year, month] = ym.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  })
}

function inr(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value) || 0)
}

function formatWhen(value) {
  if (!value) return ""
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  }).format(new Date(value))
}

function sourceLabel(source) {
  if (source === "whatsapp") return "WhatsApp"
  if (source === "import") return "Import"
  return "Ledger"
}

async function downloadReport(month, owner) {
  const base = String(APIConfig.BASE_URL || "").replace(/\/$/, "")
  const token = localStorage.getItem(CookieKeys.Auth)
  const person = OWNERS.find((row) => row.key === owner) || OWNERS[0]
  const res = await fetch(
    `${base}/folio-expenses/report.pdf?month=${encodeURIComponent(month)}&owner=${encodeURIComponent(person.key)}`,
    {
    headers: {
      ...(token ? { [APIConfig.API_AUTH_HEADER]: `${APIConfig.AUTH_TYPE} ${token}` } : {}),
      Accept: "application/pdf"
    }
  })
  if (!res.ok) throw new Error("Could not download the report")
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `Folio-${person.name}-${month}.pdf`
  link.click()
  URL.revokeObjectURL(url)
}

function spentAtFromDay(day) {
  if (day === istToday()) return new Date().toISOString()
  return new Date(`${day}T12:00:00+05:30`).toISOString()
}

const fieldClass =
  "w-full rounded border border-[#D8CEC0] bg-[#F4EFE7] px-3 py-2 text-[#241916] outline-none focus:border-[#94341A] focus:ring-2 focus:ring-[#94341A]"

export default function FolioExpensesPage() {
  const user = useSelector((state) => state?.userData?.userData)
  const [owner, setOwner] = useState("vivek")
  const [month, setMonth] = useState(istYearMonth)
  const [payload, setPayload] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState("All")
  const [query, setQuery] = useState("")
  const [newestFirst, setNewestFirst] = useState(true)
  const [logOpen, setLogOpen] = useState(false)
  const [categoryOpen, setCategoryOpen] = useState(false)

  const months = useMemo(() => {
    const current = istYearMonth()
    return Array.from({ length: 18 }, (_, index) => shiftMonth(current, -index))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await NetworkManager(API.FOLIO_EXPENSES.LIST).request({}, { month, owner })
      if (!res?.success) {
        Toast.error(res?.message || "Could not load expenses")
        setPayload(null)
        return
      }
      setPayload(res.data || null)
    } catch (err) {
      Toast.error(err?.message || "Could not load expenses")
      setPayload(null)
    } finally {
      setLoading(false)
    }
  }, [month, owner])

  useEffect(() => {
    if (!isSuperAdmin(user)) return
    load()
  }, [load, user])

  useEffect(() => {
    setFilter("All")
    setQuery("")
  }, [month, owner])

  if (!user) return null

  if (!isSuperAdmin(user)) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-xl font-semibold text-[#241916]">Folio</h1>
        <p className="mt-2 text-sm text-[#574842]">This ledger is only for Super Admin.</p>
      </div>
    )
  }

  const categories = payload?.categories || []
  const summary = payload?.summary || {}
  const monthName = monthLabel(payload?.month || month)
  const rows = (payload?.expenses || [])
    .filter((row) => filter === "All" || row.categoryName === filter)
    .filter((row) => {
      const haystack = `${row.note || ""} ${row.categoryName || ""} ${row.categoryCode || ""}`.toLowerCase()
      return haystack.includes(query.trim().toLowerCase())
    })
    .slice()
    .sort((a, b) => {
      const diff = new Date(a.spentAt) - new Date(b.spentAt)
      return newestFirst ? -diff : diff
    })

  const top = (payload?.expenses || [])
    .slice()
    .sort((a, b) => Number(b.amount) - Number(a.amount))
    .slice(0, 5)
  const topTotal = top.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const activeCategories = categories.filter((row) => row.total > 0)
  const previousLabel = monthLabel(shiftMonth(payload?.month || month, -1))

  return (
    <div className="-my-6 min-h-[calc(100vh-65px)]" style={{ background: SURFACE, color: INK }}>
      <header className="sticky top-0 z-20 border-b bg-[#FAF7F2]" style={{ borderColor: LINE }}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded text-white"
              style={{ background: PRIMARY }}
              aria-hidden="true"
            >
              <WalletIcon />
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-2xl font-semibold">Folio</h1>
              <span className="text-sm" style={{ color: MUTED }}>
                Personal &amp; Studio Ledger
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2" role="tablist" aria-label="Ledger">
            {OWNERS.map((person) => {
              const active = person.key === owner
              return (
                <button
                  key={person.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setOwner(person.key)}
                  className="rounded px-4 py-1.5 text-sm font-semibold"
                  style={
                    active
                      ? { background: PRIMARY, color: "#FFFFFF" }
                      : { background: CARD, color: INK, border: `1px solid ${LINE}` }
                  }
                >
                  {person.name}
                </button>
              )
            })}
          </div>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="folio-period">
              Billing period
            </label>
            <select
              id="folio-period"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className="rounded border bg-white px-3 py-1.5 text-sm"
              style={{ borderColor: LINE }}
            >
              {months.map((value) => (
                <option key={value} value={value}>
                  {monthLabel(value)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                downloadReport(month, owner).catch((err) => Toast.error(err?.message || "Could not download the report"))
              }
              className="rounded border bg-white px-3 py-1.5 text-sm font-semibold"
              style={{ borderColor: LINE }}
            >
              Report PDF
            </button>
            <button
              type="button"
              onClick={() => setCategoryOpen(true)}
              className="rounded border bg-white px-3 py-1.5 text-sm"
              style={{ borderColor: LINE }}
            >
              New category
            </button>
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="inline-flex items-center gap-1 rounded px-4 py-1.5 text-sm text-white"
              style={{ background: PRIMARY }}
            >
              <span aria-hidden="true">+</span>
              Log expense
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-6 md:px-8">
        <section className="grid grid-cols-1 gap-3 md:grid-cols-3" aria-label="Monthly summary">
          <article className="flex flex-col justify-between gap-2 rounded-md border p-4" style={{ background: CARD, borderColor: LINE }}>
            <header className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wider" style={{ color: MUTED }}>
                Total {monthName.split(" ")[0]} spend
              </span>
              {summary.changePct != null && (
                <span className="rounded bg-[#D8F2E5] px-2 py-0.5 font-mono text-xs text-[#184635]">
                  {summary.changePct > 0 ? "+" : ""}
                  {summary.changePct}% vs {previousLabel.split(" ")[0]}
                </span>
              )}
            </header>
            <p className="font-mono text-3xl tabular-nums md:text-4xl">{loading ? "…" : inr(summary.total || 0)}</p>
            <p className="text-sm tabular-nums" style={{ color: MUTED }}>
              {summary.count || 0} logged expenses
            </p>
          </article>
          <article className="flex flex-col justify-between gap-2 rounded-md border p-4" style={{ background: CARD, borderColor: LINE }}>
            <span className="text-xs uppercase tracking-wider" style={{ color: MUTED }}>
              Daily average
            </span>
            <p className="font-mono text-2xl tabular-nums">{loading ? "…" : inr(summary.dailyAverage || 0)}</p>
            <p className="text-sm tabular-nums" style={{ color: MUTED }}>
              Across {summary.count || 0} logged expenses in {monthName.split(" ")[0]}
            </p>
          </article>
          <article className="flex flex-col justify-between gap-2 rounded-md border p-4" style={{ background: CARD, borderColor: LINE }}>
            <header className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wider" style={{ color: MUTED }}>
                Largest category
              </span>
              {summary.largest && (
                <span className="rounded bg-[#F4EFE7] px-2 py-0.5 font-mono text-xs" style={{ color: PRIMARY }}>
                  {summary.largest.share}% share
                </span>
              )}
            </header>
            <p className="text-2xl font-semibold">{summary.largest?.name || "—"}</p>
            <p className="font-mono text-sm tabular-nums" style={{ color: MUTED }}>
              {summary.largest ? inr(summary.largest.total) : "No spend this month"}
            </p>
          </article>
        </section>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-5">
            <section className="flex flex-col gap-3 rounded-md border p-4" style={{ background: CARD, borderColor: LINE }}>
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-semibold">Category breakdown</h2>
                  <p className="text-sm" style={{ color: MUTED }}>
                    Click any category to filter the ledger
                  </p>
                </div>
                {filter !== "All" && (
                  <button type="button" className="text-sm underline" style={{ color: PRIMARY }} onClick={() => setFilter("All")}>
                    Clear filter
                  </button>
                )}
              </header>
              <div className="flex h-3 overflow-hidden rounded-sm bg-[#EDE6DC]" role="img" aria-label="Spending by category">
                {activeCategories.map((row) => (
                  <div
                    key={row._id}
                    title={`${row.name}: ${row.share}%`}
                    style={{ width: `${row.share}%`, background: row.color || PRIMARY }}
                  />
                ))}
              </div>
              <div className="flex flex-col divide-y" style={{ borderColor: LINE }}>
                {categories.map((row) => (
                  <button
                    key={row._id}
                    type="button"
                    onClick={() => setFilter(row.name)}
                    className="flex items-center justify-between gap-3 rounded px-1 py-2 text-left hover:bg-[#F4EFE7]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: row.color || PRIMARY }} />
                      <span className="truncate">
                        {row.name}{" "}
                        <span className="font-mono text-xs" style={{ color: MUTED }}>
                          {row.code}
                        </span>
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3 font-mono tabular-nums">
                      <span>{inr(row.total || 0)}</span>
                      <span className="w-12 text-right text-sm" style={{ color: MUTED }}>
                        {row.share || 0}%
                      </span>
                    </span>
                  </button>
                ))}
                {!categories.length && !loading && (
                  <p className="py-4 text-sm" style={{ color: MUTED }}>
                    No categories yet. Create one here or send create cat Petrol P on WhatsApp.
                  </p>
                )}
              </div>
            </section>

            <section className="flex flex-col gap-3 rounded-md border p-4" style={{ background: CARD, borderColor: LINE }}>
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-semibold">Top expenses</h2>
                  <p className="text-sm" style={{ color: MUTED }}>
                    5 highest charges in {monthName.split(" ")[0]}
                  </p>
                </div>
                <span className="font-mono text-sm tabular-nums" style={{ color: MUTED }}>
                  {inr(topTotal)}
                </span>
              </header>
              <ol className="flex flex-col divide-y" style={{ borderColor: LINE }}>
                {top.map((row, index) => (
                  <li key={row._id} className="flex items-center justify-between gap-3 py-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-[#EDE6DC] font-mono text-xs">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate">{row.note || row.categoryName}</p>
                        <p className="text-sm" style={{ color: MUTED }}>
                          {row.categoryName} · {formatWhen(row.spentAt)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums" style={{ color: index === 0 ? PRIMARY : INK }}>
                      {inr(row.amount)}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <section className="flex flex-col rounded-md border lg:col-span-7" style={{ background: CARD, borderColor: LINE }}>
            <div className="flex flex-col gap-3 border-b p-4" style={{ borderColor: LINE }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-semibold">List of expenses</h2>
                  <p className="text-sm tabular-nums" style={{ color: MUTED }}>
                    Showing {rows.length} of {(payload?.expenses || []).length} expenses
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor="folio-search">
                    Search expenses
                  </label>
                  <input
                    id="folio-search"
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search note..."
                    className="w-48 rounded border bg-[#F4EFE7] px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-[#94341A]"
                    style={{ borderColor: LINE }}
                  />
                  <button
                    type="button"
                    onClick={() => setNewestFirst((value) => !value)}
                    className="rounded-full border bg-[#F4EFE7] px-3 py-1.5 text-xs"
                    style={{ borderColor: LINE }}
                  >
                    Date: {newestFirst ? "Newest" : "Oldest"}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter expenses by category">
                <FilterChip active={filter === "All"} onClick={() => setFilter("All")}>
                  All
                </FilterChip>
                {categories.map((row) => (
                  <FilterChip key={row._id} active={filter === row.name} onClick={() => setFilter(row.name)}>
                    {row.name}
                  </FilterChip>
                ))}
              </div>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b bg-[#F4EFE7] text-xs uppercase tracking-wider" style={{ borderColor: LINE, color: MUTED }}>
                    <th className="px-4 py-2 font-medium">Date</th>
                    <th className="px-4 py-2 font-medium">Note</th>
                    <th className="px-4 py-2 font-medium">Category</th>
                    <th className="px-4 py-2 font-medium">Method</th>
                    <th className="px-4 py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: LINE }}>
                  {rows.map((row) => (
                    <tr key={row._id}>
                      <td className="whitespace-nowrap px-4 py-3 text-sm">{formatWhen(row.spentAt)}</td>
                      <td className="px-4 py-3">{row.note || "—"}</td>
                      <td className="px-4 py-3">
                        <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: row.categoryColor || PRIMARY }} />
                        {row.categoryName}
                      </td>
                      <td className="px-4 py-3 text-sm" style={{ color: MUTED }}>
                        {sourceLabel(row.source)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{inr(row.amount)}</td>
                    </tr>
                  ))}
                  {!rows.length && !loading && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm" style={{ color: MUTED }}>
                        No expenses in this view.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>

      {logOpen && (
        <LogModal
          owner={owner}
          categories={categories}
          onClose={() => setLogOpen(false)}
          onSaved={() => {
            setLogOpen(false)
            load()
          }}
        />
      )}
      {categoryOpen && (
        <CategoryModal
          onClose={() => setCategoryOpen(false)}
          onSaved={() => {
            setCategoryOpen(false)
            load()
          }}
        />
      )}
    </div>
  )
}

function FilterChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="rounded-full px-3 py-1 text-xs"
      style={
        active
          ? { background: PRIMARY, color: "#FFFFFF" }
          : { background: CARD, color: MUTED, border: `1px solid ${LINE}` }
      }
    >
      {children}
    </button>
  )
}

function LogModal({ owner, categories, onClose, onSaved }) {
  const [note, setNote] = useState("")
  const [amount, setAmount] = useState("")
  const [categoryId, setCategoryId] = useState(categories[0]?._id || "")
  const [day, setDay] = useState(istToday)
  const [saving, setSaving] = useState(false)

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const res = await NetworkManager(API.FOLIO_EXPENSES.CREATE).request({
        owner,
        categoryId,
        amount: Number(amount),
        note,
        spentAt: spentAtFromDay(day)
      })
      if (!res?.success) {
        Toast.error(res?.message || res?.data?.message || "Could not save expense")
        return
      }
      Toast.success("Expense saved")
      onSaved()
    } catch (err) {
      Toast.error(err?.message || "Could not save expense")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Log new expense" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        <label className="flex flex-col gap-1 text-sm">
          Note
          <input className={fieldClass} value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. Dmart" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Amount (₹)
            <input
              className={`${fieldClass} font-mono`}
              type="number"
              min="0.01"
              step="0.01"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Category
            <select className={fieldClass} required value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              {categories.map((row) => (
                <option key={row._id} value={row._id}>
                  {row.name} ({row.code})
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          Date
          <input className={fieldClass} type="date" required value={day} onChange={(event) => setDay(event.target.value)} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className="rounded border px-4 py-2 text-sm" style={{ borderColor: LINE }} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={saving || !categoryId} className="rounded px-4 py-2 text-sm text-white disabled:opacity-60" style={{ background: PRIMARY }}>
            Save expense
          </button>
        </div>
      </form>
    </Modal>
  )
}

function CategoryModal({ onClose, onSaved }) {
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [saving, setSaving] = useState(false)

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const res = await NetworkManager(API.FOLIO_EXPENSES.CREATE_CATEGORY).request({
        name,
        code
      })
      if (!res?.success) {
        Toast.error(res?.message || res?.data?.message || "Could not create category")
        return
      }
      Toast.success("Category created")
      onSaved()
    } catch (err) {
      Toast.error(err?.message || "Could not create category")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="New category" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={onSubmit}>
        <label className="flex flex-col gap-1 text-sm">
          Name
          <input className={fieldClass} required value={name} onChange={(event) => setName(event.target.value)} placeholder="Petrol" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Short code
          <input
            className={`${fieldClass} font-mono uppercase`}
            value={code}
            maxLength={4}
            onChange={(event) => setCode(event.target.value)}
            placeholder="P"
          />
        </label>
        <p className="text-sm" style={{ color: MUTED }}>
          Leave the code blank to use the first letter. On WhatsApp, send create cat Petrol P, then P 400.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className="rounded border px-4 py-2 text-sm" style={{ borderColor: LINE }} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className="rounded px-4 py-2 text-sm text-white disabled:opacity-60" style={{ background: PRIMARY }}>
            Create category
          </button>
        </div>
      </form>
    </Modal>
  )
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-md border bg-white p-5" style={{ borderColor: LINE }}>
        <header className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button type="button" aria-label="Close" className="h-8 w-8 rounded border text-[#574842]" style={{ borderColor: LINE }} onClick={onClose}>
            ×
          </button>
        </header>
        {children}
      </div>
    </div>
  )
}

function WalletIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2" y="6" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
      <path d="M16 15h2" />
    </svg>
  )
}
