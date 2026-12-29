import * as React from "react"
import { useEffect, useRef } from "react"
import { styled } from "@mui/material/styles"
import {
  Box,
  Drawer,
  List,
  Typography,
  ListItemIcon,
  Divider,
  ListItemText,
  ListItemButton
} from "@mui/material"
import { DashboardMenus } from "router/routes/dashboardRoutes"
import { Outlet, useLocation, useNavigate } from "react-router-dom"
import LogoutIcon from "@mui/icons-material/Logout"
import { usePrivateLayoutController } from "./privateLayout.controller"
import { useStyles } from "layout/privateLayoutStyles"
import { useSelector } from "react-redux"
import PasswordChangeModal from "components/Modals/PasswordChangeModal"
import MotivationalQuoteModal from "components/Modals/MotivationalQuoteModal"
import DailyNoteFab from "components/dailyNote/DailyNoteFab"
import WhatsAppPendingApprovalsGate from "components/WhatsAppPendingApprovalsGate"
import { useUserRole } from "utils/roleUtils"
import { useWorkspace } from "workspace/WorkspaceContext"
import AgriModeChrome from "workspace/AgriModeChrome"
import WorkspaceTopBar from "workspace/WorkspaceTopBar"
import InventoryNavChrome from "pages/private/inventory/InventoryNavChrome"
import {
  ACCOUNTING_PATH,
  AGRI_COUNTER_PATH,
  AGRI_HUB_PATH,
  AGRI_HOME_PATH,
  canSeeAgriAccounting,
  isAgriLockedRole,
  isAgriPathAllowed,
  isAgriInventoryPathBlocked,
  isRamAgriInputAdmin,
  isRamAgriMaster,
} from "workspace/agriAccess"
const drawerWidth = 65

// Sidebar entries hidden for SUPER_ADMIN only (routes stay reachable by URL; other roles unaffected)
const SUPER_ADMIN_HIDDEN_MENU_TITLES = [
  "Sowing Management",
  "Direct Sow Portal",
  "Secondary Dispatch Monitor",
  "Secondary ops",
  "Money Ledger",
  "Primary ops",
  "Purchase Returns",
  "Sell Returns",
  "Stock",
  "Order Bucketing",
  "Attendance",
  "Delivery Report",
  "Database Backup",
  "My Rewards",
  "Reward Programs"
]

const Main = styled("main", { shouldForwardProp: (prop) => prop !== "open" })(
  ({ theme, open }) => ({
    flexGrow: 1,
    // padding: theme.spacing(3),
    paddingRight: "unset",
    transition: theme.transitions.create("margin", {
      easing: theme.transitions.easing.sharp,
      duration: theme.transitions.duration.leavingScreen
    }),
    padding: "24px 0px",
    marginLeft: `${drawerWidth}px`,
    ...(open && {
      transition: theme.transitions.create("margin", {
        easing: theme.transitions.easing.easeOut,
        duration: theme.transitions.duration.enteringScreen
      })
    })
  })
)

const DrawerHeader = styled("div")(({ theme }) => ({
  display: "flex",
  alignItems: "center",
  padding: theme.spacing(0, 1),
  height: "65px",
  // necessary for content to be below app bar
  ...theme.mixins.toolbar,
  justifyContent: "center"
}))

export default function PrivateLayout(props) {
  // useEffect(() => {
  //   const source = new EventSource(`${process.env.REACT_APP_BASE_URL}api/v2/sse/init`)

  //   source.addEventListener("open", () => {})
  //   source.onmessage = (event) => {
  //     const appointment = JSON.parse(event.data)
  //     if (appointment?.appointmentStatus === 2 || appointment?.appointmentStatus === 3)
  //       PatientDispatcher.checkInActive(appointment)
  //   }
  //   source.addEventListener("post", (e) => {
  //     const data = JSON.parse(e.data)
  //     PatientDispatcher.checkInActive(data[0])
  //     //   setDonation(data)
  //   })

  //   return () => {
  //     //source.close()
  //   }
  // }, [])
  const styles = useStyles()
  const location = useLocation()
  const navigate = useNavigate()

  const userType = useSelector((state) => state?.userData?.userData?.jobTitle)
  const userRole = useUserRole()
  const userData = useSelector((state) => state?.userData?.userData)
  const primaryRedirectRef = useRef(false)
  const secondaryRedirectRef = useRef(false)
  const agriLockedRedirectRef = useRef(false)
  const agriModeRedirectRef = useRef(false)
  const accountantRedirectRef = useRef(false)
  const accountantAssistantRedirectRef = useRef(false)
  const cashierRedirectRef = useRef(false)
  const dispatchManagerRedirectRef = useRef(false)
  const lastPathRef = useRef(location.pathname)
  const { isAgriMode } = useWorkspace()
  const agriLocked = isAgriLockedRole(userData)
  
  console.log("User Type:", userType, "User Role:", userRole)
  
  // Check if user is PRIMARY employee
  const isPrimaryEmployee = userType && (userType.toUpperCase() === "PRIMARY")
  const isSecondaryEmployee = userType && (userType.toUpperCase() === "SECONDARY")
  const isSuperAdmin =
    userData?.jobTitle === "SUPER_ADMIN" ||
    userData?.jobTitle === "SUPERADMIN" ||
    userData?.role === "SUPER_ADMIN" ||
    userData?.role === "SUPERADMIN"
  const isAdmin =
    userData?.jobTitle === "ADMIN" ||
    userData?.role === "ADMIN" ||
    isSuperAdmin
  const jtUpper = String(userData?.jobTitle || "").toUpperCase().trim()
  const roleUpper = String(userRole || "").toUpperCase().trim()
  const isCashier = userType === "CASHIER" || userRole === "CASHIER" || userData?.jobTitle === "CASHIER"
  const isDispatchManagerOnly =
    !isSuperAdmin &&
    !isAdmin &&
    (userData?.jobTitle === "DISPATCH_MANAGER" || userRole === "DISPATCH_MANAGER")

  // Reset redirect flags when path changes (user navigated to a different route)
  useEffect(() => {
    if (lastPathRef.current !== location.pathname) {
      primaryRedirectRef.current = false
      secondaryRedirectRef.current = false
      agriLockedRedirectRef.current = false
      agriModeRedirectRef.current = false
      accountantRedirectRef.current = false
      accountantAssistantRedirectRef.current = false
      cashierRedirectRef.current = false
      dispatchManagerRedirectRef.current = false
      lastPathRef.current = location.pathname
    }
  }, [location.pathname])
  
  // PRIMARY users can ONLY access /u/primary-sowing-entry route
  // Redirect them immediately if they try to access any other route
  useEffect(() => {
    // Only run redirect if user data is loaded (to prevent infinite loops)
    if (!userData) return
    
    // Prevent multiple redirects for the same path
    if (primaryRedirectRef.current) return
    
    if (isPrimaryEmployee && !isSuperAdmin && !isAdmin) {
      const currentPath = location.pathname
      // With BrowserRouter, pathname is the actual route path
      const isPrimarySowingRoute = currentPath === "/u/primary-sowing-entry" || currentPath.includes("/u/primary-sowing-entry")
      
      if (!isPrimarySowingRoute) {
        // Redirect PRIMARY users to primary sowing entry page
        console.log(`[PrivateLayout] PRIMARY user accessing ${currentPath}, redirecting to /u/primary-sowing-entry`)
        primaryRedirectRef.current = true
        navigate("/u/primary-sowing-entry", { replace: true })
      }
    }
  }, [isPrimaryEmployee, isSuperAdmin, isAdmin, location.pathname, navigate, userData])

  // SECONDARY users land on /u/secondary-sowing-entry (parallel to /u/primary-sowing-entry); /u/secondary-mobile is an alias
  useEffect(() => {
    if (!userData) return
    if (secondaryRedirectRef.current) return
    if (isSecondaryEmployee && !isSuperAdmin && !isAdmin) {
      const currentPath = location.pathname
      const isSecondaryAllowedRoute =
        currentPath === "/u/secondary-sowing-entry" ||
        currentPath.includes("/u/secondary-sowing-entry") ||
        currentPath === "/u/secondary-mobile" ||
        currentPath.includes("/u/secondary-mobile")
      if (!isSecondaryAllowedRoute) {
        console.log(
          `[PrivateLayout] SECONDARY user accessing ${currentPath}, redirecting to /u/secondary-sowing-entry`
        )
        secondaryRedirectRef.current = true
        navigate("/u/secondary-sowing-entry", { replace: true })
      }
    }
  }, [isSecondaryEmployee, isSuperAdmin, isAdmin, location.pathname, navigate, userData])

  // RAM_AGRI_MASTER / RAM_AGRI_INPUT_ADMIN / RAM_AGRI_SALES_MANAGER: agri workspace paths only
  useEffect(() => {
    if (!userData) return
    if (agriLockedRedirectRef.current) return
    if (!agriLocked || isSuperAdmin) return
    const p = location.pathname
    const master = isRamAgriMaster(userData)
    if (p.startsWith(ACCOUNTING_PATH) && !master) {
      agriLockedRedirectRef.current = true
      navigate(AGRI_HOME_PATH, { replace: true })
      return
    }
    const adminOnly = isRamAgriInputAdmin(userData) && !master
    if (adminOnly && p.startsWith("/u/inventory/ram-agri-inputs-master")) {
      agriLockedRedirectRef.current = true
      navigate(AGRI_HOME_PATH, { replace: true })
      return
    }
    if (isAgriInventoryPathBlocked(p) || !isAgriPathAllowed(p)) {
      agriLockedRedirectRef.current = true
      navigate(AGRI_HOME_PATH, { replace: true })
    }
  }, [agriLocked, isSuperAdmin, location.pathname, navigate, userData])

  // Agri workspace mode: agri routes + agri accounting; block GRN/suppliers/etc.
  useEffect(() => {
    if (!userData) return
    if (agriModeRedirectRef.current) return
    if (!isAgriMode || agriLocked) return
    const p = location.pathname
    if (isAgriInventoryPathBlocked(p) || !isAgriPathAllowed(p)) {
      agriModeRedirectRef.current = true
      navigate(AGRI_HOME_PATH, { replace: true })
    }
  }, [isAgriMode, agriLocked, location.pathname, navigate, userData])
 
  // ACCOUNTANT can access Orders, Accounting Dashboard, and the sequence ledger
  useEffect(() => {
    if (!userData) return
    if (accountantRedirectRef.current) return
    // Check both role and jobTitle, prioritizing jobTitle
    const isAccountant = userData?.jobTitle === "ACCOUNTANT" || userRole === "ACCOUNTANT"
    if (!isAccountant || isSuperAdmin) return

    const p = location.pathname
    // Orders, Accounting Dashboard, and the DC / invoice sequence ledger
    const allowed =
      p === "/u/dashboard" ||
      p === "/u/accountant-dashboard" ||
      p.startsWith("/u/accountant-dashboard/") ||
      p === "/u/sequence-ledger/dc" ||
      p === "/u/sequence-ledger/invoices"

    if (!allowed) {
      console.log(`[PrivateLayout] ACCOUNTANT user accessing ${p}, redirecting to /u/dashboard`)
      accountantRedirectRef.current = true
      navigate("/u/dashboard", { replace: true })
    }
  }, [userRole, isSuperAdmin, location.pathname, navigate, userData])

  // ACCOUNTANT_ASSISTANT: orders (read), accounting dashboard (view), complete orders
  useEffect(() => {
    if (!userData) return
    if (accountantAssistantRedirectRef.current) return
    const isAssistant =
      userData?.jobTitle === "ACCOUNTANT_ASSISTANT" || userRole === "ACCOUNTANT_ASSISTANT"
    if (!isAssistant || isSuperAdmin) return

    const p = location.pathname
    const allowed =
      p === "/u/dashboard" ||
      p === "/u/accountant-dashboard" ||
      p.startsWith("/u/accountant-dashboard/") ||
      p === "/u/dispatched-vehicles" ||
      p.startsWith("/u/dispatched-vehicles/")

    if (!allowed) {
      accountantAssistantRedirectRef.current = true
      navigate("/u/dashboard", { replace: true })
    }
  }, [userRole, isSuperAdmin, location.pathname, navigate, userData])

  // CASHIER can only access cashier route
  useEffect(() => {
    if (!userData) return
    if (cashierRedirectRef.current) return
    if (!isCashier || isSuperAdmin || isAdmin) return
    const p = location.pathname
    const allowed = p === "/u/cashier" || p.startsWith("/u/cashier/")
    if (!allowed) {
      cashierRedirectRef.current = true
      navigate("/u/cashier", { replace: true })
    }
  }, [isCashier, isSuperAdmin, isAdmin, location.pathname, navigate, userData])

  // DISPATCH_MANAGER: only Dispatch Orders board and its nested paths
  useEffect(() => {
    if (!userData) return
    if (dispatchManagerRedirectRef.current) return
    if (!isDispatchManagerOnly) return
    const p = location.pathname
    const allowed = p === "/u/dispatch-orders" || p.startsWith("/u/dispatch-orders/")
    if (!allowed) {
      dispatchManagerRedirectRef.current = true
      navigate("/u/dispatch-orders", { replace: true })
    }
  }, [isDispatchManagerOnly, location.pathname, navigate, userData])

  // OFFICEADMIN / OFFICE_ADMIN: restrict sidebar & routes to a subset of menus
  useEffect(() => {
    if (!userData) return
    // jobTitle or role may indicate OFFICEADMIN or OFFICE_ADMIN
    const isOfficeAdmin = userData?.jobTitle === "OFFICEADMIN" || userRole === "OFFICEADMIN" || userData?.jobTitle === "OFFICE_ADMIN" || userRole === "OFFICE_ADMIN"
    if (!isOfficeAdmin || isSuperAdmin) return

    const p = location.pathname
    const allowed =
      p === "/u/dashboard" ||
      p === "/u/plants" ||
      p.startsWith("/u/plants/") ||
      p === "/u/sowing-gap-analysis" ||
      p.startsWith("/u/sowing-gap-analysis/") ||
      p === "/u/old-sowing-gap-analysis" ||
      p.startsWith("/u/old-sowing-gap-analysis/") ||
      p === "/u/sowing-capacity" ||
      p === "/u/lagwad-analysis" ||
      p.startsWith("/u/lagwad-analysis/") ||
      p === "/u/slots" ||
      p.startsWith("/u/slots/") ||
      p === "/u/admin-stats" ||
      p.startsWith("/u/admin-stats/") ||
      p === "/u/cms" ||
      p.startsWith("/u/cms/") ||
      p === "/u/employeese" ||
      p.startsWith("/u/employeese/") ||
      p === "/u/inventory" ||
      p.startsWith("/u/inventory") ||
      p === "/u/dealers" ||
      p.startsWith("/u/dealers/") ||
      p === "/u/sequence-ledger/dc" ||
      p === "/u/sequence-ledger/invoices" ||
      p === "/u/farmers" ||
      p.startsWith("/u/farmers/") ||
      p === "/u/telecaller" ||
      p === "/u/dosage-configure" ||
      p.startsWith("/u/dosage-configure/") ||
      p === "/u/dispatched-vehicles" ||
      p.startsWith("/u/dispatched-vehicles/") ||
      p === "/u/dispatch-orders" ||
      p.startsWith("/u/dispatch-orders/") ||
      p === "/u/admin-direct-sow" ||
      p.startsWith("/u/admin-direct-sow/") ||
      p === "/u/primary-lagwad" ||
      p === AGRI_HUB_PATH ||
      p.startsWith(`${AGRI_HUB_PATH}/`)

    if (!allowed) {
      console.log(`[PrivateLayout] OFFICEADMIN user accessing ${p}, redirecting to /u/dashboard`)
      navigate("/u/dashboard", { replace: true })
    }
  }, [userRole, isSuperAdmin, location.pathname, navigate, userData])

  // Hide sidebar for primary sowing entry, primary/secondary mobile ops, cashier
  // With BrowserRouter, pathname is the actual route path
  const hideSidebar =
    isCashier ||
    location.pathname === "/u/primary-sowing-entry" ||
    location.pathname === "/u/primary-mobile" ||
    location.pathname === "/u/secondary-sowing-entry" ||
    location.pathname === "/u/secondary-mobile"
  
  const { 
    handleLogout, 
    activeMenu,
    showPasswordModal,
    showQuoteModal,
    quote,
    handlePasswordChangeSuccess,
    handlePasswordModalClose,
    handleQuoteModalClose,
    userProfile
  } = usePrivateLayoutController(props)

  // Function to check if user has access to a menu item
  const hasMenuAccess = (menuItem) => {
    const userRoles = [userData?.jobTitle, userData?.role].filter(Boolean)

    // SUPER_ADMIN has access to everything (check both jobTitle and role)
    if (
      userRoles.some((r) => r === "SUPER_ADMIN" || r === "SUPERADMIN")
    ) {
      return true
    }
    
    const isAccountantAssistant =
      userData?.jobTitle === "ACCOUNTANT_ASSISTANT" || userRole === "ACCOUNTANT_ASSISTANT"
    if (isAccountantAssistant) {
      const allowedTitles = ["Orders", "Accounting Dashboard", "Complete Orders"]
      const allowedRoutes = [
        "/u/dashboard",
        "/u/accountant-dashboard",
        "/u/dispatched-vehicles",
      ]
      return allowedTitles.includes(menuItem.title) || allowedRoutes.includes(menuItem.route)
    }

    const isAccountant = userData?.jobTitle === "ACCOUNTANT" || userRole === "ACCOUNTANT"
    if (isAccountant) {
      const allowedTitles = ["Orders", "Accounting Dashboard", "DC", "Invoices"]
      const allowedRoutes = [
        "/u/dashboard",
        "/u/accountant-dashboard",
        "/u/sequence-ledger/dc",
        "/u/sequence-ledger/invoices",
      ]
      const hasAccess = allowedTitles.includes(menuItem.title) || allowedRoutes.includes(menuItem.route)
      return hasAccess
    }

    if (isCashier) {
      const allowedTitles = ["कॅशियर पेमेंट"]
      const allowedRoutes = ["/u/cashier"]
      return allowedTitles.includes(menuItem.title) || allowedRoutes.includes(menuItem.route)
    }

    if (isDispatchManagerOnly) {
      return (
        menuItem.title === "Dispatch Orders" ||
        menuItem.route === "/u/dispatch-orders"
      )
    }

    // OFFICEADMIN / OFFICE_ADMIN: sidebar order follows DashboardMenus (alphabetical)
    const isOfficeAdmin = userData?.jobTitle === "OFFICEADMIN" || userRole === "OFFICEADMIN" || userData?.jobTitle === "OFFICE_ADMIN" || userRole === "OFFICE_ADMIN"
    if (isOfficeAdmin) {
      const allowedTitles = [
        "Orders",
        "Plants and Products",
        "Sowing Gap Analysis",
        "Sowing Capacity",
        "Lagwad Analysis",
        "Direct Sow Portal",
        "Primary lagwad",
        "Slots Managment",
        "Admin Stats",
        "Complete Orders",
        "Dispatch Orders",
        "Unlinked WA loads",
        "CMS",
        "Farmers",
        "Employees",
        "Inventory",
        "Ram Agri Input",
        "Dealers",
        "Telecaller Dashboard",
        "Dosage Configure",
        "DC",
        "Invoices"
      ]
      const allowedRoutes = [
        "/u/dashboard",
        "/u/plants",
        "/u/sowing-gap-analysis",
        "/u/sowing-capacity",
        "/u/lagwad-analysis",
        "/u/admin-direct-sow",
        "/u/primary-lagwad",
        "/u/slots",
        "/u/admin-stats",
        "/u/dispatched-vehicles",
        "/u/dispatch-orders",
        "/u/unlinked-shed-loads",
        "/u/cms",
        "/u/farmers",
        "/u/employeese",
        "/u/inventory",
        "/u/inventory/ram-agri-sales-dashboard",
        AGRI_HUB_PATH,
        "/u/dealers",
        "/u/telecaller",
        "/u/dosage-configure",
        "/u/sequence-ledger/dc",
        "/u/sequence-ledger/invoices"
      ]
      const hasAccess = allowedTitles.includes(menuItem.title) || allowedRoutes.includes(menuItem.route)
      return hasAccess
    }

    if (agriLocked) {
      const allowedTitles = [
        "Ram Agri Input",
        "Inventory",
        "Orders",
        "Stock",
        "Sell Returns",
        "Purchase Returns",
        "Money Ledger",
      ]
      const allowedRoutes = [
        AGRI_HUB_PATH,
        "/u/inventory",
        "/u/dashboard",
        "/u/inventory/ram-agri-sales-dashboard",
        "/u/inventory/ram-agri-input-order/new",
        "/u/inventory/ram-agri-stock",
        "/u/inventory/agri-sales-returns",
        "/u/inventory/purchase-returns",
        "/u/inventory/ledger",
      ]
      if (isRamAgriMaster(userData)) {
        allowedTitles.push("Accounting Dashboard")
        allowedRoutes.push(ACCOUNTING_PATH, "/u/inventory/ram-agri-inputs-master")
      }
      return (
        allowedTitles.includes(menuItem.title) ||
        allowedRoutes.includes(menuItem.route)
      )
    }
    
    // If no allowedRoles specified, allow access (backward compatibility)
    if (!menuItem.allowedRoles) {
      return true
    }
    
    // Check if user's role or jobTitle is in the allowed roles
    const hasAccess = menuItem.allowedRoles.some((r) => userRoles.includes(r))

    return hasAccess
  }

  return (
    <Box sx={{ display: "flex" }}>
      {!hideSidebar && (
      <Drawer open={false} sx={styles.drawer} variant="permanent" anchor="left">
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            height: "100%",
            overflow: "hidden"
          }}>
          {/* Header Section */}
          <Box sx={{ flexShrink: 0 }}>
            <DrawerHeader>
              <ListItemButton
                style={{ padding: 10 }}
                sx={{ paddingLeft: "10px !important" }}></ListItemButton>
            </DrawerHeader>
            <Divider sx={styles.divider} />
          </Box>

          {/* Menu Items Section - Scrollable */}
          <Box
            sx={{
              flexGrow: 1,
              overflowY: "auto",
              overflowX: "hidden"
            }}>
            <List>
              {DashboardMenus.filter((item) => {
                // Debug logging for WhatsApp Management
                if (item.title === "WhatsApp Management") {
                  console.log("🔍 Filtering WhatsApp Management:", {
                    title: item.title,
                    allowedRoles: item.allowedRoles,
                    userRole: userRole,
                    userType: userType,
                    hasMenuAccessResult: hasMenuAccess(item)
                  })
                }
                
                // Legacy filter for LABORATORY_MANAGER (keeping for backward compatibility)
                if (userType === "LABORATORY_MANAGER" && item.title !== "Labs") {
                  return false
                }
                
                if (isSuperAdmin && SUPER_ADMIN_HIDDEN_MENU_TITLES.includes(item.title)) {
                  return false
                }

                // PRIMARY users should only see menu items that lead to primary-sowing-entry
                // Since PRIMARY users are redirected to primary-sowing-entry, hide all menu items
                if (isPrimaryEmployee && !isSuperAdmin && !isAdmin) {
                  return false
                }

                if (isSecondaryEmployee && !isSuperAdmin && !isAdmin) {
                  return false
                }

                // Agri workspace: agri menus + Accounting (Ram Agri org only) for allowed roles
                if (isAgriMode || agriLocked) {
                  const isAccounting =
                    item.title === "Accounting Dashboard" ||
                    item.route === ACCOUNTING_PATH
                  if (isAccounting) {
                    return canSeeAgriAccounting(userData) && hasMenuAccess(item)
                  }
                  const agriMenuOk =
                    item.route === AGRI_HUB_PATH ||
                    item.route === AGRI_COUNTER_PATH ||
                    item.route === "/u/inventory" ||
                    item.route === "/u/dashboard" ||
                    item.route === "/u/inventory/ram-agri-sales-dashboard" ||
                    item.route === "/u/inventory/ram-agri-stock" ||
                    item.route === "/u/inventory/agri-sales-returns" ||
                    item.route === "/u/inventory/purchase-returns" ||
                    item.route === "/u/inventory/ledger" ||
                    item.title === "Agri Input" ||
                    item.title === "Ram Agri (legacy)" ||
                    item.title === "Inventory" ||
                    item.title === "Orders" ||
                    item.title === "Stock" ||
                    item.title === "Sell Returns" ||
                    item.title === "Purchase Returns" ||
                    item.title === "Money Ledger" ||
                    item.route === "/u/sequence-ledger/dc" ||
                    item.route === "/u/sequence-ledger/invoices" ||
                    item.title === "DC" ||
                    item.title === "Invoices"
                  if (!agriMenuOk) return false
                }
                
                // Apply role-based access control
                return hasMenuAccess(item)
              }).map((item, index) => {
                return (
                  <ListItemButton
                    sx={activeMenu(item) ? styles.activeListItem : styles.listItem}
                    key={`${item.alias}-${item.route}-${index}`}
                    onClick={() => navigate(item.route)}>
                    <ListItemIcon sx={{ color: "inherit" }}>
                      {item.icon}
                    </ListItemIcon>
                    <ListItemText>
                      <Typography sx={styles.listItemText}>{item.title}</Typography>
                    </ListItemText>
                  </ListItemButton>
                )
              })}
            </List>
          </Box>

          {/* Logout Section - Fixed at Bottom */}
          <Box sx={{ flexShrink: 0 }}>
            <Divider sx={styles.divider} />
            <List>
              <ListItemButton sx={styles.logoutButton} onClick={handleLogout}>
                <ListItemIcon>
                  <LogoutIcon />
                </ListItemIcon>
                <ListItemText>
                  <Typography sx={styles.listItemText}>Logout</Typography>
                </ListItemText>
              </ListItemButton>
            </List>
          </Box>
        </Box>
      </Drawer>
      )}
      <Main open={false} sx={hideSidebar ? { marginLeft: 0, padding: 0, minWidth: 0 } : { minWidth: 0 }}>
        <WorkspaceTopBar />
        <AgriModeChrome />
        <InventoryNavChrome />
        <Outlet />
      </Main>
      
      {/* Password Change Modal - shown if user hasn't set password */}
      {showPasswordModal && userProfile && (
        <PasswordChangeModal
          open={showPasswordModal}
          onClose={handlePasswordModalClose}
          onSuccess={handlePasswordChangeSuccess}
          loginResponse={{
            isPasswordSet: false,
            forcePasswordReset: true,
            user: userProfile
          }}
        />
      )}

      {/* Motivational Quote Modal - shown once per day */}
      <MotivationalQuoteModal
        open={showQuoteModal}
        onClose={handleQuoteModalClose}
        quote={quote}
      />

      {/* Daily Notes — floating SpeedDial (add / previous / all) */}
      {!showPasswordModal && (
        <DailyNoteFab bottomOffset={hideSidebar ? 96 : 24} />
      )}

      {/* WhatsApp sowing + lagwad approvals — Office Admin and Super Admin; can minimize */}
      {!showPasswordModal && <WhatsAppPendingApprovalsGate />}
    </Box>
  )
}
