import { COUNTER } from "./counterTheme";

export const RADIUS = { sm: 6, md: 10, lg: 14, xl: 16 };

export const SHADOW = {
  card: "0 1px 2px rgba(28, 36, 32, 0.06), 0 4px 12px rgba(28, 36, 32, 0.05)",
  header: "0 1px 0 rgba(28, 36, 32, 0.06)",
  lift: "0 8px 24px rgba(47, 107, 60, 0.12)",
};

/** Scoped MUI field styling inside counter shell */
export const fieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: `${RADIUS.sm}px`,
    bgcolor: COUNTER.surface,
    fontWeight: 600,
    fontSize: 15,
    "& fieldset": { borderColor: COUNTER.line },
    "&:hover fieldset": { borderColor: COUNTER.primary },
    "&.Mui-focused fieldset": { borderColor: COUNTER.primary, borderWidth: 2 },
  },
  "& .MuiInputLabel-root": { fontWeight: 700, color: COUNTER.onSurfaceVariant },
  "& .MuiFormHelperText-root": { fontWeight: 600, fontSize: 12 },
};

export const primaryBtnSx = {
  bgcolor: COUNTER.primary,
  color: COUNTER.onPrimary,
  fontWeight: 700,
  fontSize: 15,
  px: 2.5,
  py: 1,
  minHeight: 44,
  borderRadius: `${RADIUS.md}px`,
  boxShadow: "none",
  "&:hover": { bgcolor: "#285d34", boxShadow: SHADOW.lift },
};

export const outlineBtnSx = {
  fontWeight: 700,
  borderRadius: `${RADIUS.sm}px`,
  borderColor: COUNTER.line,
  color: COUNTER.primary,
  minHeight: 36,
  "&:hover": { borderColor: COUNTER.primary, bgcolor: COUNTER.primaryContainer },
};

export const cardSx = {
  border: `1px solid ${COUNTER.line}`,
  borderRadius: `${RADIUS.lg}px`,
  bgcolor: COUNTER.surface,
  boxShadow: SHADOW.card,
  overflow: "hidden",
};

export const sectionTitleSx = {
  fontSize: 18,
  fontWeight: 700,
  letterSpacing: "-0.2px",
  color: COUNTER.ink,
};

export const tableHeadCellSx = {
  fontWeight: 700,
  fontSize: 12,
  textTransform: "uppercase",
  letterSpacing: 0.5,
  color: COUNTER.onSurfaceVariant,
  bgcolor: COUNTER.surfaceLow,
  borderBottom: `1px solid ${COUNTER.line}`,
  py: 1.5,
};

export const tableBodyCellSx = {
  fontSize: 14,
  fontWeight: 600,
  py: 1.75,
  borderBottom: `1px solid ${COUNTER.lineVariant}`,
};

export const pageCanvasSx = {
  bgcolor: COUNTER.surfaceLow,
  borderRadius: `${RADIUS.xl}px`,
  border: `1px solid ${COUNTER.lineVariant}`,
  p: { xs: 2, md: 3 },
  minHeight: 320,
};

export const pillTabSx = (active) => ({
  fontWeight: 700,
  fontSize: 14,
  borderRadius: 999,
  px: 2.25,
  py: 0.85,
  minHeight: 40,
  bgcolor: active ? COUNTER.primary : COUNTER.surface,
  color: active ? COUNTER.onPrimary : COUNTER.ink,
  border: `1px solid ${active ? COUNTER.primary : COUNTER.line}`,
  boxShadow: active ? SHADOW.lift : "none",
  "&:hover": {
    bgcolor: active ? "#285d34" : COUNTER.primaryContainer,
    borderColor: COUNTER.primary,
  },
});

export const stickyFooterSx = {
  position: "fixed",
  left: 0,
  right: 0,
  bottom: 0,
  py: 1.75,
  px: 2,
  bgcolor: "rgba(255,255,255,0.92)",
  backdropFilter: "blur(8px)",
  borderTop: `1px solid ${COUNTER.line}`,
  boxShadow: "0 -4px 20px rgba(28,36,32,0.06)",
  zIndex: 20,
};