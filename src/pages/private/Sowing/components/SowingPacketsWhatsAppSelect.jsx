import React, { useEffect, useState } from "react"
import {
  Box,
  Button,
  Checkbox,
  Collapse,
  FormControlLabel,
  IconButton,
  Stack,
  Typography,
} from "@mui/material"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import { applyBufferToPlants, remainingPlantsOf } from "./sowingPackingUtils"
import { cropName, varietyName } from "../readyPlantsMessage"
import {
  delayTag,
  orderDeliveryLabel,
  plantKeyOf,
  sowingBufferPctOf,
  varietyKeyOf,
} from "./sowingPacketsToSowMessage"

function orderIdOf(row) {
  return String(row?.orderId || row?.orderNumber || "")
}

function plantGroupsOf(bundles) {
  const map = new Map()
  for (const bundle of bundles || []) {
    if (!bundle?.card) continue
    const key = plantKeyOf(bundle.card)
    if (!map.has(key)) {
      map.set(key, {
        key,
        plantName: bundle.card.plantName || "Plant",
        bundles: [],
      })
    }
    map.get(key).bundles.push(bundle)
  }
  return [...map.values()]
}

function idsOf(rows) {
  return (rows || []).map(orderIdOf).filter(Boolean)
}

export default function SowingPacketsWhatsAppSelect({
  bundles = [],
  lang,
  plants,
  varieties,
  orders,
  onPlants,
  onVarieties,
  onOrders,
}) {
  const groups = plantGroupsOf(bundles)
  const mr = lang === "mr"
  const [openVarieties, setOpenVarieties] = useState(() => new Set())

  useEffect(() => {
    setOpenVarieties(new Set((bundles || []).map((bundle) => varietyKeyOf(bundle.card))))
  }, [bundles])

  const toggleVarietyOpen = (varietyKey) => {
    setOpenVarieties((prev) => {
      const next = new Set(prev)
      if (next.has(varietyKey)) next.delete(varietyKey)
      else next.add(varietyKey)
      return next
    })
  }

  const publish = (nextP, nextV, nextO) => {
    onPlants(nextP)
    onVarieties(nextV)
    onOrders(nextO)
  }

  const setPlant = (group, on) => {
    const nextP = new Set(plants)
    const nextV = new Set(varieties)
    const nextO = new Set(orders)
    if (on) nextP.add(group.key)
    else nextP.delete(group.key)
    for (const bundle of group.bundles) {
      const varietyKey = varietyKeyOf(bundle.card)
      if (on) nextV.add(varietyKey)
      else nextV.delete(varietyKey)
      for (const id of idsOf(bundle.orders)) {
        if (on) nextO.add(id)
        else nextO.delete(id)
      }
    }
    publish(nextP, nextV, nextO)
  }

  const setVariety = (bundle, on) => {
    const varietyKey = varietyKeyOf(bundle.card)
    const plantKey = plantKeyOf(bundle.card)
    const nextV = new Set(varieties)
    const nextO = new Set(orders)
    const nextP = new Set(plants)
    if (on) nextV.add(varietyKey)
    else nextV.delete(varietyKey)
    for (const id of idsOf(bundle.orders)) {
      if (on) nextO.add(id)
      else nextO.delete(id)
    }
    const siblings = groups.find((group) => group.key === plantKey)?.bundles || []
    const anyOn = siblings.some((item) => nextV.has(varietyKeyOf(item.card)))
    if (anyOn) nextP.add(plantKey)
    else nextP.delete(plantKey)
    publish(nextP, nextV, nextO)
  }

  const toggleOrder = (bundle, id) => {
    const nextO = new Set(orders)
    if (nextO.has(id)) nextO.delete(id)
    else nextO.add(id)
    const varietyKey = varietyKeyOf(bundle.card)
    const plantKey = plantKeyOf(bundle.card)
    const nextV = new Set(varieties)
    const nextP = new Set(plants)
    const anyOrder = idsOf(bundle.orders).some((orderId) => nextO.has(orderId))
    if (anyOrder) nextV.add(varietyKey)
    else nextV.delete(varietyKey)
    const siblings = groups.find((group) => group.key === plantKey)?.bundles || []
    const anyVariety = siblings.some((item) => nextV.has(varietyKeyOf(item.card)))
    if (anyVariety) nextP.add(plantKey)
    else nextP.delete(plantKey)
    publish(nextP, nextV, nextO)
  }

  const selectAll = (on) => {
    if (!on) {
      publish(new Set(), new Set(), new Set())
      return
    }
    publish(
      new Set(groups.map((group) => group.key)),
      new Set(groups.flatMap((group) => group.bundles.map((bundle) => varietyKeyOf(bundle.card)))),
      new Set(groups.flatMap((group) => group.bundles.flatMap((bundle) => idsOf(bundle.orders))))
    )
  }

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} mb={1}>
        <Typography variant="caption" fontWeight={800} color="text.secondary">
          {mr ? "निवडा" : "Select"}
        </Typography>
        <Stack direction="row" spacing={0.5}>
          <Button
            size="small"
            variant="contained"
            onClick={() => selectAll(true)}
            sx={{ textTransform: "none", fontWeight: 800, bgcolor: "#15803d", "&:hover": { bgcolor: "#166534" } }}
          >
            {mr ? "सर्व निवडा" : "Select all"}
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            onClick={() => selectAll(false)}
            sx={{ textTransform: "none", fontWeight: 800 }}
          >
            {mr ? "सर्व काढा" : "Deselect all"}
          </Button>
        </Stack>
      </Stack>
      <Box sx={{ maxHeight: 480, overflowY: "auto", pr: 0.5 }}>
        {groups.map((group) => {
          const varietyStates = group.bundles.map((bundle) => {
            const ids = idsOf(bundle.orders)
            const picked = ids.filter((id) => orders.has(id)).length
            return { picked, total: ids.length }
          })
          const pickedVarieties = varietyStates.filter((state) => state.picked > 0).length
          const allPlant =
            group.bundles.length > 0 &&
            varietyStates.every((state) => state.total === 0 || state.picked === state.total)
          const somePlant = pickedVarieties > 0 && !allPlant
          return (
            <Box key={group.key} sx={{ mb: 1.25 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    size="small"
                    checked={allPlant}
                    indeterminate={somePlant}
                    onChange={() => setPlant(group, !allPlant)}
                  />
                }
                label={
                  <Typography fontWeight={800} fontSize="0.9rem" color="#14532d">
                    {cropName(group.plantName, lang)}
                  </Typography>
                }
              />
              {group.bundles.map((bundle) => {
                const varietyKey = varietyKeyOf(bundle.card)
                const ids = idsOf(bundle.orders)
                const picked = ids.filter((id) => orders.has(id)).length
                const allVariety = ids.length === 0 ? varieties.has(varietyKey) : picked === ids.length
                const someVariety = picked > 0 && picked < ids.length
                const open = openVarieties.has(varietyKey)
                const pct = sowingBufferPctOf(bundle.card)
                const varietyPlants = ids.reduce((sum, id) => {
                  const row = (bundle.orders || []).find((item) => orderIdOf(item) === id)
                  return sum + applyBufferToPlants(remainingPlantsOf(row), pct)
                }, 0)
                return (
                  <Box key={varietyKey} sx={{ pl: 2 }}>
                    <Stack direction="row" alignItems="center" spacing={0}>
                      <FormControlLabel
                        sx={{ mr: 0, flex: 1, minWidth: 0 }}
                        control={
                          <Checkbox
                            size="small"
                            checked={allVariety}
                            indeterminate={someVariety}
                            onChange={() => setVariety(bundle, !allVariety)}
                          />
                        }
                        label={
                          <Typography variant="body2" fontWeight={700} noWrap>
                            {varietyName(bundle.card.subtypeName, lang)}
                            <Typography component="span" variant="caption" color="text.secondary">
                              {` · ${ids.length} · +${pct}% · ${varietyPlants.toLocaleString("en-IN")}`}
                            </Typography>
                          </Typography>
                        }
                      />
                      <IconButton
                        size="small"
                        aria-label={open ? "Collapse variety" : "Expand variety"}
                        onClick={() => toggleVarietyOpen(varietyKey)}
                      >
                        {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                      </IconButton>
                    </Stack>
                    <Collapse in={open} unmountOnExit>
                      {ids.map((id) => {
                        const row = (bundle.orders || []).find((item) => orderIdOf(item) === id)
                        const tag = delayTag(row?.daysUntilSow, lang)
                        const when = orderDeliveryLabel(row)
                        const qty = applyBufferToPlants(remainingPlantsOf(row), pct)
                        return (
                          <FormControlLabel
                            key={id}
                            sx={{ ml: 2.5, display: "flex" }}
                            control={
                              <Checkbox
                                size="small"
                                checked={orders.has(id)}
                                onChange={() => toggleOrder(bundle, id)}
                              />
                            }
                            label={
                              <Typography variant="body2">
                                #{row?.orderNumber} · {qty.toLocaleString("en-IN")}
                                {when ? ` · ${when}` : ""}
                                {tag ? ` · ${tag}` : ""}
                              </Typography>
                            }
                          />
                        )
                      })}
                    </Collapse>
                  </Box>
                )
              })}
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}
