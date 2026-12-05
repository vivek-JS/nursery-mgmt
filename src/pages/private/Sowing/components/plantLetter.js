const LETTER = [
  [/water|tarbuj/i, "W"],
  [/papaya/i, "P"],
  [/musk|kharbuj/i, "M"],
  [/banana/i, "B"],
  [/tomato/i, "T"],
  [/chill|mirchi/i, "C"],
]

const TONE = {
  W: { bg: "#dcfce7", color: "#166534", border: "#86efac" },
  P: { bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  M: { bg: "#ffe4e6", color: "#9f1239", border: "#fda4af" },
  B: { bg: "#fef9c3", color: "#854d0e", border: "#fde047" },
  T: { bg: "#fee2e2", color: "#991b1b", border: "#fca5a5" },
  C: { bg: "#ffedd5", color: "#9a3412", border: "#fdba74" },
}

export function plantLetter(name) {
  const s = String(name || "")
  for (const [re, letter] of LETTER) {
    if (re.test(s)) return letter
  }
  const c = s.trim().charAt(0)
  return c ? c.toUpperCase() : "?"
}

export function plantLetterTone(letter) {
  return TONE[letter] || { bg: "#e2e8f0", color: "#334155", border: "#cbd5e1" }
}
