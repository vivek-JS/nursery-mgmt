import { useEffect, useState } from "react"
import { NetworkManager, API } from "network/core"

/** Walks /sowing/entries until every matching row is loaded. */
export async function fetchAllSowingEntries(query) {
  let page = 1
  let rows = []
  let total = 0
  while (page < 40) {
    const res = await NetworkManager(API.sowing.GET_SOWING_ENTRIES).request(
      {},
      { ...query, page, limit: 200 }
    )
    const body = res?.data
    if (body?.success !== true) {
      throw new Error(body?.message || "Failed to load sowing entries")
    }
    const chunk = body.items || []
    rows = rows.concat(chunk)
    total = body.total || rows.length
    if (!chunk.length || rows.length >= total) break
    page += 1
  }
  return rows
}

/** Old sowings appended under the current table while the switch is on. */
export function useAppendedOldSowings(showOld, filters, setError) {
  const [oldRows, setOldRows] = useState([])
  const [oldLoading, setOldLoading] = useState(false)
  const { refreshToken, sortKey, sortDir, q, sowFrom, sowTo, plantId, subtypeId } = filters

  useEffect(() => {
    if (!showOld) {
      setOldRows([])
      setOldLoading(false)
      return
    }
    let alive = true
    setOldLoading(true)
    setError("")
    fetchAllSowingEntries({
      isOld: 1,
      sort: sortKey,
      dir: sortDir,
      ...(q ? { q } : {}),
      ...(sowFrom ? { sowFrom } : {}),
      ...(sowTo ? { sowTo } : {}),
      ...(plantId ? { plantId } : {}),
      ...(plantId && subtypeId ? { subtypeId } : {}),
    })
      .then((rows) => {
        if (alive) setOldRows(rows)
      })
      .catch((err) => {
        if (!alive) return
        setOldRows([])
        setError(err?.response?.data?.message || err?.message || "Failed to load old sowings")
      })
      .finally(() => {
        if (alive) setOldLoading(false)
      })
    return () => {
      alive = false
    }
  }, [showOld, refreshToken, sortKey, sortDir, q, sowFrom, sowTo, plantId, subtypeId, setError])

  return { oldRows, setOldRows, oldLoading }
}
