import React, { useState } from "react"
import { Box, Typography, Button, IconButton } from "@mui/material"
import { Add as AddIcon, Refresh as RefreshIcon, LocalFlorist } from "@mui/icons-material"
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined"
import WhatsAppIcon from "@mui/icons-material/WhatsApp"
import ContentPasteGoIcon from "@mui/icons-material/ContentPasteGo"
import ExcessiveSowingModal from "components/Modals/ExcessiveSowingModal"
import EasyRequestPanel from "./components/EasyRequestPanel"
import CollectionSowingEntries from "./components/CollectionSowingEntries"
import UnsownSowBoard from "./components/UnsownSowBoard"
import SowingSowBatchStockTab from "./components/SowingSowBatchStockTab"
import SowingPageTabs from "./components/SowingPageTabs"
import ReadyPlantsSowModal from "./components/ReadyPlantsSowModal"
import ReadyPlantsVehicleReceiveModal from "./components/ReadyPlantsVehicleReceiveModal"
import { SowHorizonProvider } from "./components/SowHorizonContext"
import SowAllTable from "./components/SowAllTable"
import PasteSowingMessageDialog from "./components/PasteSowingMessageDialog"
import { useIsOfficeAdmin, useIsSuperAdmin } from "utils/roleUtils"

export default function SowingGapAnalysis() {
  const canSow = useIsSuperAdmin() || useIsOfficeAdmin()
  const [tab, setTab] = useState(0)
  const [excessiveSowingModalOpen, setExcessiveSowingModalOpen] = useState(false)
  const [readyPlantsOpen, setReadyPlantsOpen] = useState(false)
  const [vehicleReceiveOpen, setVehicleReceiveOpen] = useState(false)
  const [sowAllOpen, setSowAllOpen] = useState(false)
  const [pasteMessageOpen, setPasteMessageOpen] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)
  const [whatsAppSignal, setWhatsAppSignal] = useState(0)

  const bumpRefresh = () => setRefreshToken((n) => n + 1)

  const openWhatsAppAll = () => {
    setTab(0)
    setWhatsAppSignal((n) => n + 1)
  }

  return (
    <Box p={3} sx={{ bgcolor: "#f5f5f5", minHeight: "100vh" }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box display="flex" alignItems="center" gap={2}>
          <LocalFlorist sx={{ fontSize: 32, color: "#0f766e" }} />
          <Box>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 800, color: "#0f766e" }}>
              Sowing Gap Analysis
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={600}>
              Request & sow · sowing entries · not sown · stock
            </Typography>
          </Box>
        </Box>
        <Box display="flex" gap={1} flexWrap="wrap" alignItems="center">
          <Button
            variant="contained"
            disableElevation
            startIcon={<WhatsAppIcon />}
            onClick={openWhatsAppAll}
            sx={{
              fontWeight: 800,
              textTransform: "none",
              bgcolor: "#16a34a",
              "&:hover": { bgcolor: "#15803d" },
            }}
          >
            WhatsApp sow needed
          </Button>
          {canSow ? (
            <Button
              variant="contained"
              disableElevation
              startIcon={<ContentPasteGoIcon />}
              onClick={() => setPasteMessageOpen(true)}
              sx={{
                fontWeight: 800,
                textTransform: "none",
                bgcolor: "#0f766e",
                "&:hover": { bgcolor: "#115e59" },
              }}
            >
              Record from Message
            </Button>
          ) : null}
          <Button
            variant="contained"
            color="success"
            startIcon={<AddIcon />}
            onClick={() => setExcessiveSowingModalOpen(true)}
            sx={{ fontWeight: 600, textTransform: "none", boxShadow: 2 }}
          >
            Create Excessive Sowing
          </Button>
          {canSow ? (
            <>
              <Button
                variant="contained"
                disableElevation
                startIcon={<LocalShippingOutlinedIcon />}
                onClick={() => setReadyPlantsOpen(true)}
                sx={{
                  fontWeight: 800,
                  textTransform: "none",
                  bgcolor: "#cd6600",
                  "&:hover": { bgcolor: "#a65200" },
                }}
              >
                Ready plants · pending
              </Button>
              <Button
                variant="outlined"
                disableElevation
                startIcon={<LocalShippingOutlinedIcon />}
                onClick={() => setVehicleReceiveOpen(true)}
                sx={{
                  fontWeight: 800,
                  textTransform: "none",
                  borderColor: "#cd6600",
                  color: "#9a3412",
                  bgcolor: "#fff7ed",
                  "&:hover": { borderColor: "#a65200", bgcolor: "#ffedd5" },
                }}
              >
                Vehicle received
              </Button>
            </>
          ) : null}
          <IconButton
            onClick={bumpRefresh}
            color="primary"
            sx={{ bgcolor: "#e3f2fd", "&:hover": { bgcolor: "#bbdefb" } }}
          >
            <RefreshIcon />
          </IconButton>
        </Box>
      </Box>

      <SowAllTable
        open={sowAllOpen}
        onClose={() => setSowAllOpen(false)}
        refreshToken={refreshToken}
        onSowed={bumpRefresh}
      />

      <SowingPageTabs
        tab={tab}
        onTabChange={setTab}
        requestPanel={
          <SowHorizonProvider defaultDays={0}>
            <EasyRequestPanel
              refreshToken={refreshToken}
              whatsAppSignal={whatsAppSignal}
              embedded
              onSowAll={canSow ? () => setSowAllOpen(true) : null}
            />
          </SowHorizonProvider>
        }
        entriesPanel={<CollectionSowingEntries refreshToken={refreshToken} />}
        unsownPanel={<UnsownSowBoard refreshToken={refreshToken} />}
        stockPanel={<SowingSowBatchStockTab refreshToken={refreshToken} />}
      />

      <ExcessiveSowingModal
        open={excessiveSowingModalOpen}
        onClose={() => setExcessiveSowingModalOpen(false)}
        onSuccess={bumpRefresh}
      />

      <ReadyPlantsSowModal
        open={readyPlantsOpen}
        onClose={() => setReadyPlantsOpen(false)}
        onSuccess={() => {
          bumpRefresh()
          setTab(1)
        }}
      />

      <ReadyPlantsVehicleReceiveModal
        open={vehicleReceiveOpen}
        onClose={() => setVehicleReceiveOpen(false)}
        onSuccess={() => {
          bumpRefresh()
          setTab(1)
        }}
      />

      <PasteSowingMessageDialog
        open={pasteMessageOpen}
        onClose={() => setPasteMessageOpen(false)}
        onParsed={() => {
          bumpRefresh()
          window.dispatchEvent(new Event("whatsapp-pending-refresh"))
        }}
      />
    </Box>
  )
}
