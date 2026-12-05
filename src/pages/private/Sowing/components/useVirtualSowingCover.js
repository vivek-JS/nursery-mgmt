import { useEffect, useMemo, useState } from "react"
import { NetworkManager, API } from "network/core"

/** Every open order counts, whatever the date filter, as in Can Book. */
const TILL = "2099-12-31"
const TTL_MS = 60 * 1000
const cache = new Map()

const varietyKey = (row) => (row?.plantId && row?.subtypeId ? `${row.plantId}|${row.subtypeId}` : "")

function fetchVariety(plantId, subtypeId) {
  const key = `${plantId}|${subtypeId}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.promise
  const promise = NetworkManager(API.sowing.GET_VIRTUAL_COVER)
    .request({}, { plantId, subtypeId, till: TILL })
    .then((res) => {
      const body = res?.data
      if (!body?.success) throw new Error(body?.message || "Virtual cover failed")
      const variety = (body.varieties || []).find(
        (v) => String(v.plantId) === String(plantId) && String(v.subtypeId) === String(subtypeId)
      )
      return toSowingMap(variety)
    })
  cache.set(key, { at: Date.now(), promise })
  promise.catch(() => cache.delete(key))
  return promise
}

/** requestNumber -> { covered, orderIds, left } from the new FIFO allocation. */
export function toSowingMap(variety) {
  const map = new Map()
  const slot = (request) => {
    if (!map.has(request)) map.set(request, { covered: 0, orderIds: [], left: 0 })
    return map.get(request)
  }
  for (const order of variety?.deliveries || []) {
    for (const cover of order.covers || []) {
      if (!cover.requestNumber) continue
      const row = slot(cover.requestNumber)
      row.covered += Number(cover.plants) || 0
      if (!row.orderIds.includes(order.orderId)) row.orderIds.push(order.orderId)
    }
  }
  for (const bal of variety?.balance || []) {
    if (!bal.requestNumber) continue
    slot(bal.requestNumber).left += Number(bal.plants) || 0
  }
  return map
}

/**
 * Returns rowCoverOf(row) -> { covered, orderIds, left } | null.
 * One virtual-cover call per variety on the page, cached for a minute.
 * Null means not loaded yet, so the caller keeps the stored cover.
 */
export function useVirtualSowingCover(items) {
  const [byVariety, setByVariety] = useState(() => new Map())
  const varieties = useMemo(() => {
    const seen = new Map()
    for (const row of items || []) {
      const key = varietyKey(row)
      if (key && !seen.has(key)) seen.set(key, row)
    }
    return [...seen.values()]
  }, [items])

  useEffect(() => {
    let alive = true
    for (const row of varieties) {
      fetchVariety(row.plantId, row.subtypeId)
        .then((map) => {
          if (alive) setByVariety((prev) => new Map(prev).set(varietyKey(row), map))
        })
        .catch(() => {})
    }
    return () => {
      alive = false
    }
  }, [varieties])

  return useMemo(
    () => (row) => {
      const map = byVariety.get(varietyKey(row))
      return map ? map.get(row?.requestNumber) || { covered: 0, orderIds: [], left: 0 } : null
    },
    [byVariety]
  )
}
