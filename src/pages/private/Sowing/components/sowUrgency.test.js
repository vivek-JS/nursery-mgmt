import { delayDaysOf, sowUrgencyOf, groupSowUrgency } from "./sowUrgency"

test("2 days delayed is urgent", () => {
  const u = sowUrgencyOf({ delayDays: 2 })
  expect(u.key).toBe("urgent")
  expect(u.blink).toBe(true)
  expect(u.label).toBe("Urgent · 2d")
})

test("3+ days delayed is super urgent", () => {
  const u = sowUrgencyOf({ delayDays: 3 })
  expect(u.key).toBe("super")
  expect(u.blink).toBe(true)
})

test("today or future is not urgent", () => {
  expect(sowUrgencyOf({ delayDays: 0 }).key).toBe("upcoming")
  expect(sowUrgencyOf({ delayDays: 0 }).blink).toBe(false)
})

test("in-progress is not treated as overdue blink", () => {
  const u = sowUrgencyOf({ delayDays: 9, inProgress: true })
  expect(u.key).toBe("progress")
  expect(u.blink).toBe(false)
})

test("delay days come from the most overdue slot", () => {
  expect(delayDaysOf({ slots: [{ daysUntilSow: 2 }, { daysUntilSow: -2 }, { daysUntilSow: -5 }] })).toBe(5)
  expect(delayDaysOf({ daysUntilSow: 4, dueGap: 1000 })).toBe(0)
})

test("accordion uses the worst delay in the group", () => {
  const g = groupSowUrgency([
    { slots: [{ daysUntilSow: 3 }], dueGap: 0, todayGap: 2000 },
    { slots: [{ daysUntilSow: -2 }], dueGap: 4000, todayGap: 0 },
    { slots: [{ daysUntilSow: -6 }], dueGap: 8000, todayGap: 0 },
  ])
  expect(g.key).toBe("super")
  expect(g.delayDays).toBe(6)
  expect(g.overdueRows).toBe(2)
})

test("plant ready days 18 is not a sow delay", () => {
  expect(delayDaysOf({ plantReadyDays: 18, slots: [{ daysUntilSow: 2 }] })).toBe(0)
  expect(delayDaysOf({ plantReadyDays: 18, slots: [{ daysUntilSow: -2 }] })).toBe(2)
})

test("accordion ignores in-progress 18d and uses open varieties", () => {
  const g = groupSowUrgency([
    { slots: [{ daysUntilSow: -2 }], dueGap: 33600, sowingInProgress: false },
    { slots: [{ daysUntilSow: -18 }], dueGap: 40320, sowingInProgress: true, activeRequest: { status: "issued" } },
    { slots: [{ daysUntilSow: -4 }], dueGap: 6944 },
  ])
  expect(g.key).toBe("super")
  expect(g.delayDays).toBe(4)
  expect(g.label).toBe("Super urgent · 4d")
})
