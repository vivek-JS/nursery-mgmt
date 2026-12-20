import {
  buildDispatchOrderEditPayload,
  orderEditQty,
  pickDispatchEditApiFlags,
  sowingFlagsFromSaveArg,
} from "./dispatchEditSowing";

const slot = "664f0b0b0b0b0b0b0b0b0b0b";

function order(extra = {}) {
  return {
    _id: "order-4997",
    orderId: 4997,
    numberOfPlants: 3000,
    additionalPlants: 0,
    rate: 10,
    orderStatus: "READY_FOR_DISPATCH",
    bookingSlot: slot,
    deliveryDate: "2026-12-16T00:00:00.000Z",
    ...extra,
  };
}

test("ready-for-dispatch qty 3000 → 3300 sends only the new booked count", () => {
  const row = order();
  const form = {
    rate: "10",
    quantity: "3300",
    deliveryDate: new Date(2026, 11, 16),
    bookingSlot: slot,
  };
  expect(orderEditQty(row)).toBe(3000);
  expect(buildDispatchOrderEditPayload(row, form)).toEqual({
    id: "order-4997",
    numberOfPlants: 3300,
  });
});

test("additional plants stay off the booked field", () => {
  const row = order({ numberOfPlants: 3000, additionalPlants: 200 });
  const payload = buildDispatchOrderEditPayload(row, {
    rate: 10,
    quantity: "3500",
    deliveryDate: "2026-12-16",
    bookingSlot: slot,
  });
  expect(payload.numberOfPlants).toBe(3300);
  expect(payload.bookingSlot).toBeUndefined();
  expect(payload.deliveryDate).toBeUndefined();
});

test("a changed delivery slot is still sent", () => {
  const payload = buildDispatchOrderEditPayload(order(), {
    rate: 10,
    quantity: "3000",
    deliveryDate: "2026-12-20",
    bookingSlot: "774f0b0b0b0b0b0b0b0b0b0b",
  });
  expect(payload.numberOfPlants).toBeUndefined();
  expect(payload.bookingSlot).toBe("774f0b0b0b0b0b0b0b0b0b0b");
  expect(payload.deliveryDate).toBe("2026-12-20T00:00:00.000Z");
});

test("save payload drops click-event fields so JSON can be sent", () => {
  const button = { nodeName: "BUTTON" };
  button.self = button;
  const clickEvent = {
    preventDefault() {},
    nativeEvent: {},
    target: button,
    isTrusted: true,
  };
  expect(sowingFlagsFromSaveArg(clickEvent)).toEqual({});
  expect(sowingFlagsFromSaveArg({ keepOwnSowing: true, dateChosen: true })).toEqual({
    keepOwnSowing: true,
    dateChosen: true,
  });
  expect(pickDispatchEditApiFlags({ ...clickEvent, keepOwnSowing: true })).toEqual({
    keepOwnSowing: true,
  });

  const payload = buildDispatchOrderEditPayload(
    order(),
    {
      rate: 10,
      quantity: "3000",
      deliveryDate: "2026-12-16",
      bookingSlot: slot,
    },
    { ...clickEvent, keepOwnSowing: true }
  );
  expect(payload).toEqual({ id: "order-4997", keepOwnSowing: true });
  expect(() => JSON.stringify(payload)).not.toThrow();
});
