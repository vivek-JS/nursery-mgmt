import React, { useCallback, useEffect, useState } from "react"
import { Alert, Box, CircularProgress } from "@mui/material"
import axiosInstance from "services/axiosConfig"
import DosageStart from "./DosageStart"
import DosageCreator from "./DosageCreator"
import { findCropTemplate } from "./doseTemplates"
import { blankPlantingDose, plantingMessageOf, resizeDoses } from "./dosageRules"

function seedForSelection(selection, plants) {
  const plant = plants.find((row) => String(row._id) === String(selection?.plantId))
  const subtype = plant?.subtypes?.find((row) => String(row._id) === String(selection?.subtypeId))
  const template = findCropTemplate(
    selection?.plantName || plant?.name || selection?.label,
    selection?.subtypeName || subtype?.name || selection?.label
  )
  if (template) {
    return {
      doses: template.doses(),
      plantingDose: typeof template.plantingDose === "function" ? template.plantingDose() : blankPlantingDose(),
    }
  }
  return { doses: resizeDoses([], 4), plantingDose: blankPlantingDose() }
}

function listOf(payload) {
  const data = payload?.data?.data ?? payload?.data
  return Array.isArray(data) ? data : []
}

function DosageConfigure() {
  const [plants, setPlants] = useState([])
  const [schedules, setSchedules] = useState([])
  const [selection, setSelection] = useState(null)
  const [screen, setScreen] = useState("start")
  const [draft, setDraft] = useState(null)
  const [label, setLabel] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const loadSchedules = useCallback(async () => {
    try {
      const res = await axiosInstance.get("/api/v1/telecaller/dose-schedules")
      setSchedules(listOf(res))
      setError("")
    } catch (err) {
      const status = err?.response?.status
      const body = err?.response?.data
      const text = typeof body === "string" ? body : body?.message
      if (status === 404 || (typeof text === "string" && text.includes("Cannot GET"))) {
        setError("Dosage API is not running on this server yet. Crops below are from Plant CMS.")
      } else if (text) {
        setError(String(text))
      }
      setSchedules([])
    }
  }, [])

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const plantRes = await axiosInstance.get("/api/v1/plantcms/plants")
        if (!live) return
        const rows = plantRes?.data?.data || plantRes?.data || []
        setPlants(Array.isArray(rows) ? rows : [])
      } catch (err) {
        if (live) setError(err?.response?.data?.message || "Could not load Plant CMS crops")
      }
      if (live) await loadSchedules()
    })()
    return () => { live = false }
  }, [loadSchedules])

  const openCreator = (nextDraft, nextLabel) => {
    setDraft({
      ...nextDraft,
      doses: nextDraft.doses?.length ? nextDraft.doses : resizeDoses([], 4),
      plantingDose: plantingMessageOf(nextDraft.plantingDose) ? nextDraft.plantingDose : blankPlantingDose(),
    })
    setLabel(nextLabel)
    setScreen("creator")
    setError("")
  }

  const onCreate = async () => {
    if (!selection) return
    setBusy(true)
    setError("")
    try {
      const seed = seedForSelection(selection, plants)
      const res = await axiosInstance.post("/api/v1/telecaller/dose-schedules", {
        plantId: selection.plantId,
        subtypeId: selection.subtypeId,
        doses: seed.doses,
        plantingDose: seed.plantingDose,
      })
      let saved = res?.data?.data || res?.data
      const id = saved?._id || saved?.id
      const emptyMessages = !(saved?.doses || []).some((dose) => String(dose?.messages?.mr || dose?.messages?.en || "").trim())
      const emptyD0 = !plantingMessageOf(saved?.plantingDose)
      if (id && (seed.doses.length > 4 && (emptyMessages || (saved.doses?.length || 0) < seed.doses.length) || emptyD0)) {
        const putRes = await axiosInstance.put(`/api/v1/telecaller/dose-schedules/${id}`, {
          plantId: selection.plantId,
          subtypeId: selection.subtypeId,
          doses: seed.doses,
          plantingDose: seed.plantingDose,
        })
        saved = putRes?.data?.data || putRes?.data || { ...saved, doses: seed.doses, plantingDose: seed.plantingDose }
      }
      openCreator({
        ...saved,
        doses: saved?.doses?.length ? saved.doses : seed.doses,
        plantingDose: plantingMessageOf(saved?.plantingDose) ? saved.plantingDose : seed.plantingDose,
        plantName: saved?.plantName || selection.plantName,
        subtypeName: saved?.subtypeName || selection.subtypeName,
      }, selection.label)
      await loadSchedules()
    } catch (err) {
      setError(err?.response?.data?.message || "Could not start a schedule")
    } finally {
      setBusy(false)
    }
  }

  const onEdit = async (row) => {
    const nextLabel = `${row.plantName} · ${row.subtypeName}`
    if (row.status === "DRAFT") {
      openCreator(row, nextLabel)
      return
    }
    setBusy(true)
    try {
      const res = await axiosInstance.post("/api/v1/telecaller/dose-schedules", {
        plantId: row.plantId,
        subtypeId: row.subtypeId,
        doses: row.doses || [],
        plantingDose: row.plantingDose || blankPlantingDose(),
      })
      openCreator(res?.data?.data || res?.data, nextLabel)
      await loadSchedules()
    } catch (err) {
      setError(err?.response?.data?.message || "Could not open this schedule")
    } finally {
      setBusy(false)
    }
  }

  const onSave = async (next) => {
    setBusy(true)
    setError("")
    try {
      const body = {
        plantId: next.plantId,
        subtypeId: next.subtypeId,
        doses: next.doses,
        plantingDose: next.plantingDose || blankPlantingDose(),
      }
      const res = next._id || next.id
        ? await axiosInstance.put(`/api/v1/telecaller/dose-schedules/${next._id || next.id}`, body)
        : await axiosInstance.post("/api/v1/telecaller/dose-schedules", body)
      const saved = res?.data?.data || res?.data
      setDraft(saved)
      await loadSchedules()
    } catch (err) {
      setError(err?.response?.data?.message || "Save failed")
    } finally {
      setBusy(false)
    }
  }

  const onPublish = async (doses, applyToPending, plantingDose) => {
    setBusy(true)
    setError("")
    try {
      const id = draft?._id || draft?.id
      const body = {
        plantId: draft.plantId,
        subtypeId: draft.subtypeId,
        doses,
        plantingDose: plantingDose || draft.plantingDose || blankPlantingDose(),
      }
      const savedRes = await axiosInstance.put(`/api/v1/telecaller/dose-schedules/${id}`, body)
      const saved = savedRes?.data?.data || savedRes?.data
      await axiosInstance.post(`/api/v1/telecaller/dose-schedules/${saved._id || id}/publish`, { applyToPending })
      setScreen("start")
      setDraft(null)
      await loadSchedules()
    } catch (err) {
      const problems = err?.response?.data?.data
      setError(Array.isArray(problems) ? problems.join(" · ") : err?.response?.data?.message || "Publish failed")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Box sx={{ px: { xs: 2, md: 4 }, pb: 6, bgcolor: "#f7faf8", minHeight: "100%" }}>
      {error && <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError("")}>{error}</Alert>}
      {busy && screen === "start" && (
        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}><CircularProgress size={28} /></Box>
      )}
      {screen === "start" ? (
        <DosageStart
          plants={plants}
          schedules={schedules}
          selection={selection}
          onSelect={setSelection}
          onCreate={onCreate}
          onEdit={onEdit}
          busy={busy}
        />
      ) : (
        <DosageCreator
          key={draft?._id || draft?.id || "new"}
          draft={draft}
          label={label}
          saving={busy}
          onBack={() => { setScreen("start"); loadSchedules() }}
          onSave={onSave}
          onPublish={onPublish}
        />
      )}
    </Box>
  )
}

export default DosageConfigure
