const KEY = "dispatchBoardLayout.v1";

export const FONT_STEPS = [0.9, 1, 1.12, 1.25, 1.4];
export const DEFAULT_WIDTHS = [1.2, 1.05, 0.9]; // calling · ready · vehicles

export function loadBoardLayoutPrefs() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { widths: [...DEFAULT_WIDTHS], fontScale: 1.12 };
    const parsed = JSON.parse(raw);
    const widths = Array.isArray(parsed?.widths)
      ? parsed.widths.map((n) => Math.max(0.55, Number(n) || 1)).slice(0, 3)
      : [...DEFAULT_WIDTHS];
    while (widths.length < 3) widths.push(1);
    const fontScale = FONT_STEPS.includes(Number(parsed?.fontScale))
      ? Number(parsed.fontScale)
      : 1.12;
    return { widths, fontScale };
  } catch {
    return { widths: [...DEFAULT_WIDTHS], fontScale: 1.12 };
  }
}

export function saveBoardLayoutPrefs(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* ignore quota */
  }
}

export function nudgeFontScale(current, dir) {
  const idx = FONT_STEPS.findIndex((step) => Math.abs(step - current) < 0.001);
  const at = idx >= 0 ? idx : 1;
  const next = FONT_STEPS[Math.min(FONT_STEPS.length - 1, Math.max(0, at + dir))];
  return next;
}
