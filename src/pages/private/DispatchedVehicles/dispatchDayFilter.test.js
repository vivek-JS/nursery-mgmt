import { dispatchPageContinuesSameDay, isDispatchCreatedOn, keepDispatchesCreatedOn } from "./dispatchVehiclesUtils";

test("a vehicle stays on the day it was created, even after a later edit", () => {
  const today = { createdAt: "2026-12-11T04:30:00.000Z", updatedAt: "2026-12-11T06:00:00.000Z" };
  const editedYesterday = { createdAt: "2026-12-10T08:00:00.000Z", updatedAt: "2026-12-11T05:00:00.000Z" };
  expect(isDispatchCreatedOn(today, "2026-12-11")).toBe(true);
  expect(isDispatchCreatedOn(editedYesterday, "2026-12-11")).toBe(false);
  expect(keepDispatchesCreatedOn([today, editedYesterday], "2026-12-11")).toEqual([today]);
});

test("paging stops once the page includes another day", () => {
  const today = { createdAt: "2026-12-11T04:30:00.000Z" };
  const yesterday = { createdAt: "2026-12-10T08:00:00.000Z" };
  expect(dispatchPageContinuesSameDay([today, yesterday], "2026-12-11", true)).toBe(false);
  expect(dispatchPageContinuesSameDay([today], "2026-12-11", true)).toBe(true);
  expect(dispatchPageContinuesSameDay([today], "2026-12-11", false)).toBe(false);
});
