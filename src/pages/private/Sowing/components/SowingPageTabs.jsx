import React from "react"
import { Box, Card, Tab, Tabs, Typography, useMediaQuery } from "@mui/material"
import { useTheme } from "@mui/material/styles"
import LocalFloristRoundedIcon from "@mui/icons-material/LocalFloristRounded"
import ListAltRoundedIcon from "@mui/icons-material/ListAltRounded"
import Inventory2RoundedIcon from "@mui/icons-material/Inventory2Rounded"
import SpaRoundedIcon from "@mui/icons-material/SpaRounded"

const TAB_META = [
  { id: "request", label: "Request & sow", icon: LocalFloristRoundedIcon },
  { id: "entries", label: "Sowing entries", icon: ListAltRoundedIcon },
  { id: "unsown", label: "Not sown", icon: SpaRoundedIcon },
  { id: "stock", label: "Stock", icon: Inventory2RoundedIcon },
]

function TabLabel({ label, Icon }) {
  return (
    <Box display="flex" alignItems="center" gap={0.75}>
      <Icon sx={{ fontSize: 18 }} />
      <Typography component="span" variant="body2" fontWeight={700}>
        {label}
      </Typography>
    </Box>
  )
}

export default function SowingPageTabs({ tab, onTabChange, requestPanel, entriesPanel, unsownPanel, stockPanel }) {
  const panels = [requestPanel, entriesPanel, unsownPanel, stockPanel]
  const theme = useTheme()
  const stackTabs = useMediaQuery(theme.breakpoints.down("md"))

  return (
    <Card sx={{ mb: 3, boxShadow: 2, overflow: "visible" }}>
      <Tabs
        value={tab}
        onChange={(_, v) => onTabChange(v)}
        variant={stackTabs ? "fullWidth" : "scrollable"}
        scrollButtons={stackTabs ? false : "auto"}
        allowScrollButtonsMobile
        sx={{
          px: { xs: 0, md: 1 },
          borderBottom: 1,
          borderColor: "divider",
          bgcolor: "#fafafa",
          "& .MuiTab-root": {
            textTransform: "none",
            minHeight: 52,
            minWidth: { xs: 0, md: 120 },
            px: { xs: 0.5, md: 2 },
            fontSize: { xs: "0.72rem", sm: "0.8125rem" },
          },
        }}
      >
        {TAB_META.map((t) => (
          <Tab key={t.id} label={<TabLabel label={t.label} Icon={t.icon} />} />
        ))}
      </Tabs>
      <Box sx={{ p: { xs: 2, md: 3 } }}>{panels[tab] || null}</Box>
    </Card>
  )
}

export { TAB_META }
