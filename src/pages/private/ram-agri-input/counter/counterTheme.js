/** Ram Agri counter tokens (Stitch / 10-web-ui) */
export const COUNTER = {
  ink: "#1C2420",
  primary: "#2F6B3C",
  onPrimary: "#FFFFFF",
  primaryContainer: "#E5F2E7",
  onPrimaryContainer: "#003915",
  surface: "#FFFFFF",
  surfaceLow: "#F7F9F7",
  surfaceContainer: "#EAF3EC",
  surfaceHigh: "#DCE5DE",
  onSurfaceVariant: "#404944",
  warn: "#B77900",
  warnContainer: "#FEF5E0",
  onWarnContainer: "#5C3D00",
  block: "#B3261E",
  errorContainer: "#FCEAE8",
  line: "#D9DED9",
  lineVariant: "#E8ECE8",
  sidebarWidth: 268,
  fontFamily: "'Mukta', sans-serif",
  pageBg: "#F4F7F5",
};

export const counterSx = {
  fontFamily: COUNTER.fontFamily,
  color: COUNTER.ink,
  "& .MuiTypography-root": { fontFamily: COUNTER.fontFamily },
  "& .MuiButton-root": { fontFamily: COUNTER.fontFamily, fontWeight: 600, textTransform: "none", borderRadius: "8px" },
  "& .MuiTableCell-root": { fontFamily: COUNTER.fontFamily },
  "& .MuiOutlinedInput-root": { fontFamily: COUNTER.fontFamily },
  "& .MuiInputLabel-root": { fontFamily: COUNTER.fontFamily },
};