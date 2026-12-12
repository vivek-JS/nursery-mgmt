import React from "react";
import { Box, Typography } from "@mui/material";
import { boardRem, useBoardUi } from "./BoardUiContext";

const DAY_TONE = {
  Aaj: { bg: "#fee2e2", color: "#b91c1c" },
  Udya: { bg: "#dcfce7", color: "#166534" },
  Parva: { bg: "#ccfbf1", color: "#0f766e" },
};

export function DayChip({ label, onClick, title }) {
  if (!label) return null;
  const tone = DAY_TONE[label] || { bg: "#f1f5f9", color: "#334155" };
  return (
    <Box
      component="span"
      title={title}
      onClick={onClick}
      sx={{
        px: 0.7,
        py: 0.1,
        borderRadius: 99,
        bgcolor: tone.bg,
        color: tone.color,
        fontSize: "0.68rem",
        fontWeight: 800,
        lineHeight: 1.5,
        whiteSpace: "nowrap",
        cursor: onClick ? "pointer" : "default",
      }}
    >
      {label}
    </Box>
  );
}

export function PlaceChip({ taluka, village }) {
  const place = taluka && village ? `${taluka} → ${village}` : taluka || village;
  if (!place) return null;
  return (
    <Box
      component="span"
      title={place}
      sx={{
        px: 0.65,
        py: 0.05,
        borderRadius: 1,
        bgcolor: "#fef3c7",
        color: "#92400e",
        fontSize: "0.68rem",
        fontWeight: 800,
        lineHeight: 1.5,
        maxWidth: "100%",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}
    >
      {place}
    </Box>
  );
}

function summaryChipSx(active) {
  return {
    border: "1px solid",
    borderColor: active ? "#93c5fd" : "#e2e8f0",
    bgcolor: active ? "#dbeafe" : "#f8fafc",
    color: active ? "#1d4ed8" : "#334155",
    borderRadius: 99,
    px: 1,
    py: 0.3,
    fontSize: "0.68rem",
    fontWeight: 800,
    lineHeight: 1.25,
    whiteSpace: "nowrap",
    cursor: "pointer",
    fontFamily: "inherit",
  };
}

/** Compact strip: "Jmane · R G9 · 2 order · 4,500" — includes an All chip when onPlaceClick is set. */
export function PlaceVarietySummary({ rows, activePlace, onPlaceClick, allCount }) {
  if (!rows?.length) return null;
  const showAll = typeof onPlaceClick === "function";
  const allActive = showAll && !activePlace;
  const totalOrders =
    allCount != null
      ? Number(allCount) || 0
      : rows.reduce((sum, row) => sum + (Number(row.orders) || 0), 0);
  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        gap: 0.55,
        maxHeight: 96,
        overflowY: "auto",
        mb: 0.75,
        pr: 0.25,
        "&::-webkit-scrollbar": { width: 6 },
        "&::-webkit-scrollbar-thumb": { bgcolor: "#94a3b8", borderRadius: 99 },
      }}
    >
      {showAll ? (
        <Box
          component="button"
          type="button"
          onClick={() => onPlaceClick("")}
          title="All places"
          sx={summaryChipSx(allActive)}
        >
          All{totalOrders ? ` · ${totalOrders}` : ""}
        </Box>
      ) : null}
      {rows.map((row) => {
        const active = Boolean(activePlace) && activePlace === row.place;
        const label = `${row.place} · ${row.variety} · ${row.orders} ${
          row.orders === 1 ? "order" : "orders"
        } · ${Number(row.plants || 0).toLocaleString()}`;
        return (
          <Box
            key={`${row.place}-${row.variety}`}
            component="button"
            type="button"
            onClick={() => onPlaceClick(row.place)}
            title={label}
            sx={summaryChipSx(active)}
          >
            {label}
          </Box>
        );
      })}
    </Box>
  );
}

export const orderRowSx = {
  display: "flex",
  alignItems: "center",
  gap: 1,
  px: 0.9,
  py: 1.05,
  borderBottom: "1px solid #e2e8f0",
};

function MetaDivider() {
  return <Box component="span" aria-hidden sx={{ width: "1px", height: 14, bgcolor: "#cbd5e1", flexShrink: 0 }} />;
}

export function formatPhoneLabel(phone) {
  const digits = String(phone || "");
  if (digits.length !== 10) return digits;
  return `${digits.slice(0, 5)} ${digits.slice(5)}`;
}

export function PhoneLabel({ phone, showMissing = false, emphasize = false }) {
  const { fontScale } = useBoardUi();
  if (!phone) {
    if (!showMissing) return null;
    return (
      <Typography
        component="span"
        sx={{
          fontSize: boardRem(emphasize ? "0.8rem" : "0.7rem", fontScale),
          fontWeight: 800,
          color: "#94a3b8",
        }}
      >
        No mobile
      </Typography>
    );
  }
  return (
    <Box
      component="a"
      href={`tel:${phone}`}
      sx={{
        display: "inline-block",
        mt: 0.15,
        color: "#1d4ed8",
        fontSize: boardRem(emphasize ? "1rem" : "0.8rem", fontScale),
        fontWeight: 900,
        letterSpacing: "0.01em",
        textDecoration: "none",
        whiteSpace: "nowrap",
        "&:hover": { textDecoration: "underline" },
      }}
    >
      {formatPhoneLabel(phone)}
    </Box>
  );
}

export function PaymentLine({ collected, remaining, remark }) {
  const { fontScale } = useBoardUi();
  const paid = Math.max(0, Number(collected) || 0);
  const due = Math.max(0, Number(remaining) || 0);
  if (paid <= 0 && due <= 0) return null;
  const title = remark ? `Remark: ${remark}` : undefined;
  return (
    <Box
      title={title}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 0.55,
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      <Typography
        component="span"
        sx={{
          fontSize: boardRem("0.74rem", fontScale),
          fontWeight: 800,
          color: "#166534",
          whiteSpace: "nowrap",
        }}
      >
        Paid ₹{paid.toLocaleString("en-IN")}
      </Typography>
      <MetaDivider />
      <Typography
        component="span"
        sx={{
          fontSize: boardRem("0.74rem", fontScale),
          fontWeight: 800,
          color: due > 0 ? "#9a3412" : "#64748b",
          whiteSpace: "nowrap",
        }}
      >
        Due ₹{due.toLocaleString("en-IN")}
      </Typography>
    </Box>
  );
}

export function OrderMeta({
  variety,
  count,
  taluka,
  village,
  phone,
  showMissingPhone = false,
  emphasize = false,
  payment,
}) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5, mt: 0.5, minWidth: 0 }}>
      <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.75, minWidth: 0 }}>
        <VarietyCount variety={variety} count={count} emphasize={emphasize} />
        <MetaDivider />
        <PlaceChip taluka={taluka} village={village} />
      </Box>
      {phone || showMissingPhone ? (
        <PhoneLabel phone={phone} showMissing={showMissingPhone} emphasize={emphasize} />
      ) : null}
      {payment ? (
        <PaymentLine collected={payment.collected} remaining={payment.remaining} remark={payment.remark} />
      ) : null}
    </Box>
  );
}

export function VarietyCount({ variety, count, emphasize = false }) {
  const { fontScale } = useBoardUi();
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.55, minWidth: 0, maxWidth: "100%" }}>
      <Typography
        component="span"
        sx={{
          fontSize: boardRem(emphasize ? "1.05rem" : "0.72rem", fontScale),
          fontWeight: 900,
          color: "#0f172a",
          letterSpacing: "-0.01em",
        }}
        noWrap
      >
        {variety || "Variety"}
      </Typography>
      <Box
        component="span"
        sx={{
          px: emphasize ? 0.85 : 0.6,
          py: emphasize ? 0.2 : 0,
          borderRadius: 99,
          bgcolor: emphasize ? "#4338ca" : "#e0e7ff",
          color: emphasize ? "#fff" : "#3730a3",
          fontSize: boardRem(emphasize ? "0.92rem" : "0.68rem", fontScale),
          fontWeight: 900,
          lineHeight: 1.35,
          whiteSpace: "nowrap",
          boxShadow: emphasize ? "0 1px 2px rgba(67, 56, 202, 0.35)" : "none",
        }}
      >
        {Number(count || 0).toLocaleString()}
      </Box>
    </Box>
  );
}
