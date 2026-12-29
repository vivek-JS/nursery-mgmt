import React, { useCallback, useContext, useEffect, useState } from "react"
import { Trash2 } from "lucide-react"
import { TeleContext } from "./TelecallerDetails"

function database() {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open("ram-telecaller-recordings", 1)
    req.onupgradeneeded = () => req.result.createObjectStore("recordings", { keyPath: "id" })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function transaction(mode, action) {
  const db = await database()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("recordings", mode)
      const req = action(tx.objectStore("recordings"))
      tx.oncomplete = () => resolve(req?.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export default function LocalRecordings({ userId }) {
  const { t } = useContext(TeleContext)
  const [items, setItems] = useState([])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const all = await transaction("readonly", (s) => s.getAll())
      setItems((all || []).filter((r) => r.userId === userId).sort((a, b) => b.added - a.added)
        .map((r) => ({ ...r, url: URL.createObjectURL(r.blob) })))
    } catch (err) {
      setError(err?.message || "Could not load recordings")
    }
  }, [userId])

  useEffect(() => { load() }, [load])
  useEffect(() => () => items.forEach((r) => URL.revokeObjectURL(r.url)), [items])

  const add = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ""
    if (!files.length) return
    setBusy(true)
    setError("")
    try {
      for (const file of files) {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
        await transaction("readwrite", (s) => s.put({
          id, userId, name: file.name, size: file.size, added: Date.now(), blob: file,
        }))
      }
      await load()
    } catch (err) {
      setError(err?.message || "Could not save recording")
    } finally {
      setBusy(false)
    }
  }

  const remove = async (item) => {
    if (!window.confirm(t(`डिलीट करायचे? ${item.name}`, `Delete ${item.name}?`))) return
    try {
      await transaction("readwrite", (s) => s.delete(item.id))
      await load()
    } catch (err) {
      setError(err?.message || "Could not delete recording")
    }
  }

  return (
    <section className="tc-card tc-stack">
      <div>
        <h2>{t("कॉल रेकॉर्डिंग्ज", "Call recordings")}</h2>
        <p className="tc-muted">
          {t(
            "मोबाइलवरील रेकॉर्डिंग फक्त फोनवर सेव्ह होतात. येथे ऑडिओ फाइल जोडा; ती फक्त या ब्राउझरमध्ये राहील.",
            "Mobile recordings stay on the phone. Add audio files here to listen; they are stored only in this browser."
          )}
        </p>
      </div>
      <input type="file" accept="audio/*" multiple disabled={busy} onChange={add} aria-label={t("रेकॉर्डिंग जोडा", "Add recordings")} />
      {error && <div className="tc-alert tc-error" role="alert">{error}</div>}
      {!items.length && !error && <p className="tc-muted">{t("अजून रेकॉर्डिंग नाही", "No recordings yet")}</p>}
      {items.map((item) => (
        <div className="tc-schedule-row tc-wrap" key={item.id}>
          <div className="tc-grow">
            <strong>{item.name}</strong>
            <div className="tc-muted">{(item.size / 1024 / 1024).toFixed(2)} MB · {new Date(item.added).toLocaleString()}</div>
          </div>
          <audio controls preload="none" src={item.url} />
          <button type="button" className="tc-icon" onClick={() => remove(item)} aria-label={`${t("डिलीट", "Delete")} ${item.name}`}>
            <Trash2 size={17} />
          </button>
        </div>
      ))}
    </section>
  )
}
