/** Parse Mongo Decimal128 or plain number/string to number. */
export function decToNumber(val) {
  if (val == null || val === "") return 0;
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") return Number(val) || 0;
  if (typeof val === "object" && val.$numberDecimal != null) return Number(val.$numberDecimal) || 0;
  return Number(val) || 0;
}

export function formatRupee(amount) {
  const n = decToNumber(amount);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

/** API party status; fallback for legacy rows missing partyStatus. */
export function partyStatusOf(party) {
  if (!party) return "";
  if (party.partyStatus) return party.partyStatus;
  if (party.isActive === false) return "PENDING";
  return "ACTIVE";
}

export function formatDateDDMMYYYY(d) {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = dt.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}