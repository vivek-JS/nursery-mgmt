import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import WhatsAppIcon from "@mui/icons-material/WhatsApp"
import { Toast } from "helpers/toasts/toastHelper"
import { API, NetworkManager } from "network/core"
import SowingPacketsWhatsAppSelect from "./SowingPacketsWhatsAppSelect"
import SowingPacketsExcessPicker from "./SowingPacketsExcessPicker"
import { SOW_HORIZON_OPTIONS, useSowHorizon } from "./SowHorizonContext"
import {
  buildSowNeededMessage,
  filterBundlesBySowDays,
  packetsToSowOf,
  plantKeyOf,
  varietyKeyOf,
} from "./sowingPacketsToSowMessage"

function WhatsAppLine({ text }) {
  const parts = String(text || "").split(/(\*[^*\n]+\*)/g)
  return (
    <div>
      {parts.map((part, i) =>
        /^\*[^*]+\*$/.test(part) ? (
          <strong key={i}>{part.slice(1, -1)}</strong>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
      {text ? null : "\u00a0"}
    </div>
  )
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const el = document.createElement("textarea")
  el.value = text
  document.body.appendChild(el)
  el.select()
  document.execCommand("copy")
  document.body.removeChild(el)
}

function normalizeBundles(bundles, card, orders) {
  if (Array.isArray(bundles) && bundles.length) return bundles
  if (card) return [{ card, orders: orders || [] }]
  return []
}

export default function SowingPacketsWhatsAppDialog({
  open,
  onClose,
  card,
  orders = [],
  bundles: givenBundles,
  loading = false,
}) {
  const { sowHorizonDays } = useSowHorizon()
  const [lang, setLang] = useState("mr")
  const [horizonDays, setHorizonDays] = useState(sowHorizonDays)
  const [plants, setPlants] = useState(() => new Set())
  const [varieties, setVarieties] = useState(() => new Set())
  const [pickedOrders, setPickedOrders] = useState(() => new Set())
  const [excessItems, setExcessItems] = useState([])
  const [creatingRequests, setCreatingRequests] = useState(false)

  const allBundles = useMemo(
    () => normalizeBundles(givenBundles, card, orders),
    [givenBundles, card, orders]
  )

  const wasOpen = useRef(false)
  const dayBundles = useMemo(
    () => filterBundlesBySowDays(allBundles, horizonDays),
    [allBundles, horizonDays]
  )

  useEffect(() => {
    if (!open) {
      wasOpen.current = false
      return
    }
    if (!wasOpen.current) {
      setHorizonDays(sowHorizonDays)
      setExcessItems([])
    }
    wasOpen.current = true
    setPlants(new Set(allBundles.map((b) => plantKeyOf(b.card))))
    setVarieties(new Set(allBundles.map((b) => varietyKeyOf(b.card))))
    setPickedOrders(
      new Set(
        allBundles.flatMap((b) =>
          (b.orders || []).map((o) => String(o.orderId || o.orderNumber))
        )
      )
    )
  }, [open, allBundles, sowHorizonDays])

  const selectedBundles = useMemo(
    () =>
      dayBundles
        .filter(
          (b) =>
            plants.has(plantKeyOf(b.card)) && varieties.has(varietyKeyOf(b.card))
        )
        .map((b) => ({
          card: b.card,
          rows: (b.orders || []).filter((o) =>
            pickedOrders.has(String(o.orderId || o.orderNumber))
          ),
        })),
    [dayBundles, plants, varieties, pickedOrders]
  )

  const text = useMemo(
    () => buildSowNeededMessage({ bundles: selectedBundles, excessItems, lang }),
    [selectedBundles, excessItems, lang]
  )

  const cropCount = new Set(selectedBundles.map((b) => plantKeyOf(b.card))).size
  const orderCount = selectedBundles.reduce((s, b) => s + (b.rows?.length || 0), 0)

  const createSowingRequests = async () => {
    setCreatingRequests(true)
    let created = 0
    let failed = 0
    try {
      for (const b of selectedBundles) {
        if (!b?.card?.plantId || !b?.card?.subtypeId || !(b.rows?.length > 0)) continue
        const { packets } = packetsToSowOf(b.card, b.rows)
        const pkt = Math.max(1, Math.ceil(Number(packets) || 0))
        const linkedOrderIds = b.rows.map((r) => r.orderId).filter(Boolean)
        try {
          const res = await NetworkManager(API.sowing.CREATE_SOWING_REQUEST).request({
            plantId: b.card.plantId,
            subtypeId: b.card.subtypeId,
            packetsNeeded: pkt,
            packetsRequested: pkt,
            linkedOrderIds,
            directIssue: true,
            skipStockIssue: true,
            notes: "Auto-generated from Sowing WhatsApp dialog",
          })
          if (res?.data?.success || res?.data?.data) created += 1
        } catch {
          failed += 1
        }
      }
      for (const item of excessItems) {
        if (!item?.plantId || !item?.subtypeId || !(Number(item.packets) > 0)) continue
        try {
          const res = await NetworkManager(API.sowing.CREATE_EXCESSIVE_REQUEST).request({
            plantId: item.plantId,
            subtypeId: item.subtypeId,
            packetsRequested: Number(item.packets),
            packetsNeeded: Number(item.packets),
            notes: "Excess sowing from WhatsApp dialog",
          })
          if (res?.data?.success || res?.data?.data) created += 1
        } catch {
          failed += 1
        }
      }
      if (created > 0) {
        Toast.success(`Created ${created} sowing request${created === 1 ? "" : "s"}`)
      } else if (failed > 0) {
        Toast.error("Could not auto-create sowing requests")
      }
    } finally {
      setCreatingRequests(false)
    }
  }

  const onCopy = async () => {
    try {
      await createSowingRequests()
      await copyText(text)
      Toast.success("Message copied — paste it in WhatsApp")
    } catch {
      Toast.error("Could not copy. Select the text and copy it.")
    }
  }

  const onShare = async () => {
    setCreatingRequests(true)
    try {
      await createSowingRequests()
      const res = await NetworkManager(API.sowing.SEND_SOW_PLAN_WHATSAPP).request({
        message: text,
      })
      const data = res?.data || res || {}
      if (data?.success === false) {
        Toast.error(data?.message || "Could not send WhatsApp message")
        return
      }
      Toast.success(data?.message || "WhatsApp message sent from scanned number")
      onClose?.()
    } catch (err) {
      Toast.error(err?.response?.data?.message || "Could not send WhatsApp message")
    } finally {
      setCreatingRequests(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", pr: 1 }}>
        <WhatsAppIcon sx={{ color: "#16a34a", mr: 1 }} />
        <Box flex={1}>
          <Typography fontWeight={800}>लागवड झाली पाहिजे (WhatsApp Sow Needed)</Typography>
          <Typography variant="caption" color="text.secondary">
            {cropCount} crop{cropCount === 1 ? "" : "s"} · {orderCount} selected.
          </Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="Close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {loading ? (
          <Box display="flex" justifyContent="center" py={6}>
            <CircularProgress size={28} />
          </Box>
        ) : (
          <>
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              flexWrap="wrap"
              useFlexGap
              gap={1}
              sx={{ mb: 1.5 }}
            >
              <ToggleButtonGroup
                exclusive
                size="small"
                value={lang}
                onChange={(_, v) => v && setLang(v)}
              >
                <ToggleButton value="mr">मराठी</ToggleButton>
                <ToggleButton value="en">English</ToggleButton>
              </ToggleButtonGroup>
              <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap>
                {SOW_HORIZON_OPTIONS.map((opt) => {
                  const selected = horizonDays === opt.days
                  return (
                    <Chip
                      key={opt.days}
                      size="small"
                      clickable
                      label={opt.label}
                      onClick={() => setHorizonDays(opt.days)}
                      sx={{
                        height: 28,
                        fontWeight: 800,
                        fontSize: "0.75rem",
                        bgcolor: selected ? "#166534" : "#fff",
                        color: selected ? "#fff" : "#14532d",
                        border: "1.5px solid",
                        borderColor: selected ? "#166534" : "#86efac",
                      }}
                    />
                  )
                })}
              </Stack>
            </Stack>
            <SowingPacketsExcessPicker
              open={open}
              items={excessItems}
              onChange={setExcessItems}
              lang={lang}
            />
            <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems="stretch">
              <Box flex={1} minWidth={0}>
                <SowingPacketsWhatsAppSelect
                  bundles={dayBundles}
                  lang={lang}
                  plants={plants}
                  varieties={varieties}
                  orders={pickedOrders}
                  onPlants={setPlants}
                  onVarieties={setVarieties}
                  onOrders={setPickedOrders}
                />
              </Box>
              <Box
                flex={1}
                minWidth={0}
                sx={{
                  p: 1.25,
                  borderRadius: 1.5,
                  bgcolor: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  whiteSpace: "pre-wrap",
                  fontSize: 13,
                  fontWeight: 600,
                  lineHeight: 1.45,
                  maxHeight: 420,
                  overflowY: "auto",
                }}
              >
                {String(text || "")
                  .split("\n")
                  .map((line, i) => (
                    <WhatsAppLine key={i} text={line} />
                  ))}
              </Box>
            </Stack>
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.25 }}>
        <Button onClick={onCopy} disabled={!text || loading || creatingRequests}>
          {creatingRequests ? "Creating…" : "Copy & Create Requests"}
        </Button>
        <Button
          variant="contained"
          startIcon={<WhatsAppIcon />}
          disabled={!text || loading || creatingRequests}
          onClick={onShare}
          sx={{ bgcolor: "#16a34a", "&:hover": { bgcolor: "#15803d" } }}
        >
          {creatingRequests ? "Creating…" : "WhatsApp & Create Requests"}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
