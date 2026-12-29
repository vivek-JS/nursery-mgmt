import {
  computeFocusDay,
  filterPendingCompleteDispatches,
  formatFocusDayMarathiTitle,
  shouldAutoOpenWizard,
  SESSION_DONE_KEY,
} from "./pendingVehicleCompleteQueue";

const d27 = { _id: "a", createdAt: "2026-12-27T04:30:00.000Z", transportStatus: "LOADED" };
const d28Loaded = { _id: "b", createdAt: "2026-12-28T06:00:00.000Z", transportStatus: "LOADED" };
const d28Delivered = {
  _id: "c",
  createdAt: "2026-12-28T08:00:00.000Z",
  transportStatus: "DELIVERED",
};

beforeEach(() => {
  sessionStorage.removeItem(SESSION_DONE_KEY);
});

test("Marathi title for focus day", () => {
  expect(formatFocusDayMarathiTitle("2026-12-27")).toBe("27 डिसेंबरच्या गाड्या पूर्ण करा");
});

test("focus day is today minus 3 (calendar)", () => {
  expect(computeFocusDay("2026-12-31")).toBe("2026-12-28");
  expect(computeFocusDay("2026-12-30")).toBe("2026-12-27");
});

test("queue for 28 Dec excludes 27 Dec rows", () => {
  const queue = filterPendingCompleteDispatches([d27, d28Loaded, d28Delivered], "2026-12-28");
  expect(queue.map((r) => r._id)).toEqual(["b"]);
});

test("all delivered on focus day → empty queue → no auto-open", () => {
  const queue = filterPendingCompleteDispatches([d28Delivered], "2026-12-28");
  expect(queue).toHaveLength(0);
  expect(shouldAutoOpenWizard({ focusDay: "2026-12-28", pendingCount: 0 })).toBe(false);
});

test("auto-open when pending and session not marked done for focus day", () => {
  expect(shouldAutoOpenWizard({ focusDay: "2026-12-28", pendingCount: 2 })).toBe(true);
  sessionStorage.setItem(SESSION_DONE_KEY, "2026-12-28");
  expect(shouldAutoOpenWizard({ focusDay: "2026-12-28", pendingCount: 2 })).toBe(false);
});