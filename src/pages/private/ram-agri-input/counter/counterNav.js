/** Module left nav + horizontal tabs (phase 1 live; later phases disabled). */

export const HORIZONTAL_TABS = [
  { label: "Home", to: "/u/ram-agri-input/counter", end: true },
  { label: "Merchants", to: "/u/ram-agri-input/counter/merchants" },
  { label: "Items", to: "/u/ram-agri-input/counter/items" },
  { label: "Payments & Accounting", to: "/u/ram-agri-input/counter/payments", phase: "Phase 5" },
  { label: "Stock & Products", to: "/u/ram-agri-input/counter/stock", phase: "Phase 2" },
];

export const SIDE_NAV_GROUPS = [
  {
    id: "onboarding",
    label: "Onboarding",
    items: [
      { label: "Home", to: "/u/ram-agri-input/counter", end: true },
      { label: "Merchants", to: "/u/ram-agri-input/counter/merchants" },
      { label: "Pending approval", to: "/u/ram-agri-input/counter/merchants", search: "?status=PENDING", badgeKey: "pending" },
      { label: "Active", to: "/u/ram-agri-input/counter/merchants", search: "?status=ACTIVE" },
      { label: "Blocked / blacklist", to: "/u/ram-agri-input/counter/merchants", search: "?status=BLOCKED" },
      { label: "Rejected", to: "/u/ram-agri-input/counter/merchants", search: "?status=REJECTED" },
      { label: "New merchant", to: "/u/ram-agri-input/counter/merchants/new", cta: true },
    ],
  },
  {
    id: "master",
    label: "Master data",
    items: [
      { label: "Items & prices", to: "/u/ram-agri-input/counter/items" },
      { label: "Opening stock (dry-run)", to: "/u/ram-agri-input/counter/opening-stock", roleGate: "openingStock" },
    ],
  },
  {
    id: "later",
    label: "Later phases",
    items: [
      { label: "Sell orders", to: "/u/ram-agri-input/counter/sell-orders", phase: "4" },
      { label: "Purchase orders", to: "/u/ram-agri-input/counter/purchase-orders", phase: "3" },
      { label: "Payments", to: "/u/ram-agri-input/counter/payments", phase: "5" },
      { label: "Stock & lots", to: "/u/ram-agri-input/counter/stock", phase: "2" },
    ],
  },
  {
    id: "legacy",
    label: "Other",
    items: [{ label: "Ram Agri (legacy hub)", to: "/u/ram-agri-input", external: true }],
  },
];