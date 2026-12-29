import React from "react"
import { MenuPath } from "../core.js"
import HomeIcon from "@mui/icons-material/Home"
import BiotechIcon from "@mui/icons-material/Biotech"
import AlignHorizontalLeftIcon from "@mui/icons-material/AlignHorizontalLeft"
import AodIcon from "@mui/icons-material/Aod"
import GroupIcon from "@mui/icons-material/Group"
import InventoryIcon from "@mui/icons-material/Inventory"
import ListAltIcon from "@mui/icons-material/ListAlt"
import WhatsAppIcon from "@mui/icons-material/WhatsApp"
import LinkIcon from "@mui/icons-material/Link"
import GrassIcon from "@mui/icons-material/Grass"
import AssessmentIcon from "@mui/icons-material/Assessment"
import PriceChangeIcon from "@mui/icons-material/PriceChange"
import AccountTreeIcon from "@mui/icons-material/AccountTree"
import GroupsIcon from "@mui/icons-material/Groups"
import EventNoteIcon from "@mui/icons-material/EventNote"
import TrendingDownIcon from "@mui/icons-material/TrendingDown"
import DashboardIcon from "@mui/icons-material/Dashboard"
import StorefrontIcon from "@mui/icons-material/Storefront"
import ParkIcon from "@mui/icons-material/Park"
import AccountBalanceIcon from "@mui/icons-material/AccountBalance"
import LocalShippingIcon from "@mui/icons-material/LocalShipping"
import DirectionsBusIcon from "@mui/icons-material/DirectionsBus"
import BackupIcon from "@mui/icons-material/Backup"
import PercentIcon from "@mui/icons-material/Percent"
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents"
import QueryStatsIcon from "@mui/icons-material/QueryStats"
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined"
import MonitorHeartIcon from "@mui/icons-material/MonitorHeart"
import UndoIcon from "@mui/icons-material/Undo"
import AssignmentReturnIcon from "@mui/icons-material/AssignmentReturn"
import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet"
import WarehouseIcon from "@mui/icons-material/Warehouse"
import InsightsIcon from "@mui/icons-material/Insights"
import AccessTimeIcon from "@mui/icons-material/AccessTime"
import PlaceIcon from "@mui/icons-material/Place"
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong"
import DescriptionIcon from "@mui/icons-material/Description"
import LocalFloristIcon from "@mui/icons-material/LocalFlorist"
import PhoneInTalkIcon from "@mui/icons-material/PhoneInTalk"

export const DashboardMenus = [
  new MenuPath("Orders", <HomeIcon />, "/u/dashboard"),
  new MenuPath("Accounting Dashboard", <AccountBalanceIcon />, "/u/accountant-dashboard", null, [
    "ACCOUNTANT",
    "ACCOUNTANT_ASSISTANT",
    "SUPER_ADMIN",
    "RAM_AGRI_MASTER",
  ]),
  new MenuPath("Village Attendance", <GroupsIcon />, "/u/village-attendance", null, [
    "ADMIN",
    "SUPER_ADMIN",
    "SUPERADMIN",
    "OFFICE_ADMIN",
    "OFFICEADMIN",
  ]),
  new MenuPath("Admin Stats", <QueryStatsIcon />, "/u/admin-stats", null, ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "OFFICE_ADMIN", "OFFICEADMIN"]),
  new MenuPath("CMS", <AodIcon />, "/u/cms"),
  new MenuPath("DC", <ReceiptLongIcon />, "/u/sequence-ledger/dc", null, [
    "SUPER_ADMIN",
    "SUPERADMIN",
    "OFFICE_ADMIN",
    "OFFICEADMIN",
    "ACCOUNTANT",
  ]),
  new MenuPath("Invoices", <DescriptionIcon />, "/u/sequence-ledger/invoices", null, [
    "SUPER_ADMIN",
    "SUPERADMIN",
    "OFFICE_ADMIN",
    "OFFICEADMIN",
    "ACCOUNTANT",
  ]),
  new MenuPath(
    "Commission Management",
    <PercentIcon />,
    "/u/commission",
    null,
    ["ACCOUNTANT", "SUPER_ADMIN", "SUPERADMIN"]
  ),
  new MenuPath(
    "Reward Programs",
    <EmojiEventsIcon />,
    "/u/rewards-admin",
    null,
    ["ADMIN", "SUPER_ADMIN", "SUPERADMIN"]
  ),
  new MenuPath(
    "My Rewards",
    <EmojiEventsIcon />,
    "/u/my-rewards",
    null,
    ["DEALER", "SALES", "RAM_AGRI_SALES", "RAM_AGRI_SALES_MANAGER", "RAM_AGRI_SALES_OFFICE_MANAGER", "AGRI_INPUT_DEALER"]
  ),
  new MenuPath("Database Backup", <BackupIcon />, "/u/database-backup", null, ["SUPER_ADMIN", "SUPERADMIN"]),
  new MenuPath("Dealers", <ListAltIcon />, "/u/dealers"),
  new MenuPath("Telecaller Dashboard", <PhoneInTalkIcon />, "/u/telecaller", null, [
    "SUPER_ADMIN",
    "SUPERADMIN",
    "ADMIN",
    "OFFICE_ADMIN",
    "OFFICEADMIN",
  ]),
  new MenuPath("Dosage Configure", <LocalFloristIcon />, "/u/dosage-configure", null, [
    "SUPER_ADMIN",
    "SUPERADMIN",
    "ADMIN",
    "OFFICE_ADMIN",
    "OFFICEADMIN",
  ]),
  new MenuPath(
    "Complete Orders",
    <DirectionsBusIcon />,
    "/u/dispatched-vehicles",
    null,
    ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "OFFICE_ADMIN", "OFFICEADMIN", "ACCOUNTANT_ASSISTANT"]
  ),
  new MenuPath(
    "Unlinked WA loads",
    <LocalShippingIcon />,
    "/u/unlinked-shed-loads",
    null,
    ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "OFFICE_ADMIN", "OFFICEADMIN"]
  ),
  new MenuPath(
    "WhatsApp activity",
    <WhatsAppIcon />,
    "/u/whatsapp-loads",
    null,
    ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "OFFICE_ADMIN", "OFFICEADMIN"]
  ),
  new MenuPath(
    "Dispatch Orders",
    <LocalShippingIcon />,
    "/u/dispatch-orders",
    null,
    ["DISPATCH_MANAGER", "ADMIN", "SUPER_ADMIN", "SUPERADMIN", "OFFICE_ADMIN", "OFFICEADMIN"]
  ),
  new MenuPath(
    "Delivery Report",
    <LocalShippingOutlinedIcon />,
    "/u/delivery-report",
    null,
    ["ADMIN", "SUPER_ADMIN", "SUPERADMIN"]
  ),
  new MenuPath("Employees", <GroupIcon />, "/u/employeese"),
  new MenuPath("Attendance", <EventNoteIcon />, "/u/attendance", null, [
    "SUPER_ADMIN",
    "SUPERADMIN",
  ]),
  new MenuPath("Farmers", <BiotechIcon />, "/u/farmers"),
  new MenuPath(
    "Fleet",
    <DirectionsBusIcon />,
    "/u/fleet",
    null,
    ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "ACCOUNTANT"]
  ),
  new MenuPath("Hardening", <BiotechIcon />, "/u/hardening"),
  new MenuPath("Inventory", <InventoryIcon />, "/u/inventory"),
  new MenuPath("Labs", <BiotechIcon />, "/u/labs", ["LABORATORY_MANAGER", "SUPER_ADMIN"]),
  new MenuPath("Old Sales Analytics", <AssessmentIcon />, "/u/inventory/old-sales-analytics"),
  new MenuPath("Order Bucketing", <AccountTreeIcon />, "/u/order-bucketing"),
  new MenuPath("Plants and Products", <AlignHorizontalLeftIcon />, "/u/plants"),
  new MenuPath("Primary ops", <GrassIcon />, "/u/primary-mobile", null, ["SUPER_ADMIN", "ADMIN"]),
  new MenuPath("Primary lagwad", <GrassIcon />, "/u/primary-lagwad", null, [
    "SUPER_ADMIN",
    "SUPERADMIN",
    "ADMIN",
    "OFFICE_ADMIN",
    "OFFICEADMIN",
  ]),
  new MenuPath("Public Farmer Links", <LinkIcon />, "/u/public-links", null, ["SUPER_ADMIN", "SUPERADMIN"]),
  new MenuPath("Field Leads", <PlaceIcon />, "/u/field-leads", null, ["SUPER_ADMIN", "SUPERADMIN", "ADMIN"]),
  new MenuPath("Field Attendance", <AccessTimeIcon />, "/u/field-attendance", null, ["SUPER_ADMIN", "SUPERADMIN", "ADMIN"]),
  new MenuPath("Rate Approvals", <PriceChangeIcon />, "/u/rate-approvals", null, ["SUPER_ADMIN", "SUPERADMIN"]),
  new MenuPath("Agri Input", <StorefrontIcon />, "/u/ram-agri-input/counter"),
  new MenuPath("Ram Agri (legacy)", <DashboardIcon />, "/u/ram-agri-input"),
  new MenuPath("Stock", <WarehouseIcon />, "/u/inventory/ram-agri-stock"),
  new MenuPath("Sell Returns", <UndoIcon />, "/u/inventory/agri-sales-returns"),
  new MenuPath("Purchase Returns", <AssignmentReturnIcon />, "/u/inventory/purchase-returns"),
  new MenuPath("Money Ledger", <AccountBalanceWalletIcon />, "/u/inventory/ledger"),
  new MenuPath("Secondary ops", <ParkIcon />, "/u/secondary-sowing-entry", null, ["SUPER_ADMIN", "ADMIN"]),
  new MenuPath(
    "Secondary Dispatch Monitor",
    <MonitorHeartIcon />,
    "/u/secondary-dispatch-monitor",
    null,
    ["SUPER_ADMIN", "SUPERADMIN", "ADMIN"]
  ),
  new MenuPath("Slots Managment", <BiotechIcon />, "/u/slots"),
  new MenuPath("Lagwad Analysis", <InsightsIcon />, "/u/lagwad-analysis"),
  new MenuPath("Sowing Gap Analysis", <TrendingDownIcon />, "/u/sowing-gap-analysis"),
  new MenuPath("Shed-wise stock", <WarehouseIcon />, "/u/sowing-capacity"),
  new MenuPath(
    "Direct Sow Portal",
    <EventNoteIcon />,
    "/u/admin-direct-sow",
    null,
    ["SUPER_ADMIN", "SUPERADMIN", "OFFICE_ADMIN", "OFFICEADMIN"]
  ),
  new MenuPath("Sowing Management", <GrassIcon />, "/u/sowing"),
  new MenuPath("WhatsApp Management", <WhatsAppIcon />, "/u/whatsapp", null, ["SUPER_ADMIN", "SUPERADMIN"]),
  new MenuPath(
    "WhatsApp Connection",
    <WhatsAppIcon />,
    "/u/whatsapp-connection",
    null,
    ["SUPER_ADMIN", "SUPERADMIN"]
  )
]
