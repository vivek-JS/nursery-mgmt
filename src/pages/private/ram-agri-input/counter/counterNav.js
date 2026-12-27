/** Top horizontal nav only — no module left sidebar (ERP sidebar has Agri Input). */

export const HORIZONTAL_TABS = [
  { label: "Home", to: "/u/ram-agri-input/counter", end: true },
  { label: "Merchants", to: "/u/ram-agri-input/counter/merchants" },
  { label: "Items", to: "/u/ram-agri-input/counter/items" },
  { label: "Opening stock", to: "/u/ram-agri-input/counter/opening-stock", roleGate: "openingStock" },
  { label: "Purchase orders", to: "/u/ram-agri-input/counter/purchase-orders" },
  { label: "Payments", to: "/u/ram-agri-input/counter/payments", phase: "5" },
  { label: "Stock", to: "/u/ram-agri-input/counter/stock" },
];

/** Shown under top tabs when viewing merchant routes */
export const MERCHANT_SUB_TABS = [
  { label: "All", to: "/u/ram-agri-input/counter/merchants" },
  { label: "Pending", to: "/u/ram-agri-input/counter/merchants", search: "?status=PENDING", badgeKey: "pending" },
  { label: "Active", to: "/u/ram-agri-input/counter/merchants", search: "?status=ACTIVE" },
  { label: "Blocked", to: "/u/ram-agri-input/counter/merchants", search: "?status=BLOCKED" },
  { label: "Rejected", to: "/u/ram-agri-input/counter/merchants", search: "?status=REJECTED" },
];