export const MAX_DOSES = 50

export const doseColors = {
  green: "#1B8A4A",
  greenDark: "#146C3A",
  wash: "linear-gradient(180deg, #eef8f1 0%, #ffffff 72%)",
  ink: "#14221b",
  muted: "#5c6b63",
  line: "#e4eee7",
  card: "#ffffff",
  soft: "#f4faf6",
  accent: "#0F6E56",
  amber: "#9C6300",
}

export const ease = "180ms ease-out"

export function blankDose(doseNo, prevOffset) {
  const offsetDays = prevOffset == null ? (doseNo === 1 ? 0 : (doseNo - 1) * 15) : Number(prevOffset) + 15
  return {
    doseNo,
    title: { mr: "", en: "" },
    stage: "",
    offsetDays,
    method: "Drenching",
    inputs: [],
    messages: { mr: "", hi: "", en: "" },
    sendMode: "MANUAL",
    sendTime: "09:00",
    waTemplateId: "",
    waApprovalStatus: "APPROVED",
    smsDltId: "",
  }
}

/** D0 — at planting, before lagwad (not numbered in 1..N). */
export const DEFAULT_PLANTING_MESSAGE = `लागवड करत असताना लागलीच

सेटिंग किंग/सेव्हन 1 लिटर
गूळ/साखर 2 किलो
12.61.00 1 किलो`

export function blankPlantingDose(message = DEFAULT_PLANTING_MESSAGE) {
  const body = String(message || "").trim()
  return {
    title: { mr: "D0 · लागवड करताना", en: "D0 · At planting" },
    messages: { mr: body, hi: body, en: body },
  }
}

export function plantingMessageOf(planting) {
  return String(planting?.messages?.mr || planting?.messages?.en || "").trim()
}

export function resizeDoses(doses, count) {
  const safe = Math.max(1, Math.min(MAX_DOSES, Number(count) || 1))
  const next = doses.slice(0, safe).map((dose, index) => ({ ...dose, doseNo: index + 1 }))
  while (next.length < safe) {
    const prev = next[next.length - 1]
    next.push(blankDose(next.length + 1, prev ? prev.offsetDays : null))
  }
  return next
}

export function validateDoses(doses) {
  const problems = [];
  if (!doses.length) return ["Add at least one dose"];
  let prev = -1;
  doses.forEach((dose, index) => {
    const n = index + 1;
    if (Number(dose.doseNo) !== n) problems.push(`Dose numbers must run 1 to ${doses.length}`);
    const offset = Number(dose.offsetDays);
    const gap = index === 0 ? offset : offset - prev;
    if (!Number.isFinite(offset) || offset < 0 || gap < 0) {
      problems.push(`Dose ${n}: days cannot be negative`);
    } else if (index > 0 && gap < 1) {
      problems.push(`Dose ${n}: days after previous dose must be at least 1`);
    } else prev = offset;
    const message = String(dose.messages?.mr || dose.messages?.en || "").trim();
    if (!message) problems.push(`Dose ${n}: paste the WhatsApp message`);
  });
  return [...new Set(problems)];
}

export function gapFromPrevious(doses, index) {
  const offset = Number(doses[index]?.offsetDays) || 0;
  if (index === 0) return offset;
  return offset - (Number(doses[index - 1]?.offsetDays) || 0);
}

export function setDoseGap(doses, index, gap) {
  const safe = Math.max(0, Number(gap) || 0);
  const prev = index === 0 ? 0 : Number(doses[index - 1]?.offsetDays) || 0;
  const oldOffset = Number(doses[index]?.offsetDays) || 0;
  const nextOffset = index === 0 ? safe : prev + safe;
  const delta = nextOffset - oldOffset;
  if (!delta) return doses;
  return doses.map((dose, i) => (
    i < index ? dose : { ...dose, offsetDays: (Number(dose.offsetDays) || 0) + delta }
  ));
}

export function dayFromLagwadLabel(doses, index) {
  const offset = Number(doses[index]?.offsetDays) || 0;
  return offset === 0 ? "Lagwad day" : `Day ${offset} from lagwad`;
}

export function previewDate(lagwadValue, offsetDays) {
  if (!lagwadValue) return "";
  const [y, m, d] = lagwadValue.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + (Number(offsetDays) || 0));
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
