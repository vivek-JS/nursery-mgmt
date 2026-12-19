import moment from "moment";
import {
  buildBoardDispatchPayload,
  orderDayBucket,
  orderDayLabel,
  orderDeliveryDayLabel,
  orderPaymentSummary,
  varietyTotals,
} from "./orderBoardUtils";

test("today is Aaj only", () => {
  const order = { deliveryDate: moment().format("YYYY-MM-DD") };
  expect(orderDayLabel(order)).toBe("Aaj");
  expect(orderDayBucket(order)).toBe("TODAY");
  expect(orderDeliveryDayLabel(order)).toBe("Aaj");
});

test("tomorrow and the day after use Udya and Parva", () => {
  expect(orderDayLabel({ deliveryDate: moment().add(1, "day").format("YYYY-MM-DD") })).toBe("Udya");
  expect(orderDayBucket({ deliveryDate: moment().add(1, "day").format("YYYY-MM-DD") })).toBe("TOMORROW");
  expect(orderDayLabel({ deliveryDate: moment().add(2, "day").format("YYYY-MM-DD") })).toBe("Parva");
});

test("any other date shows that date", () => {
  const order = { deliveryDate: "2026-01-05" };
  expect(orderDayLabel(order)).toBe("05/01");
  expect(orderDayBucket(order)).toBe("2026-01-05");
});

test("dispatch day wins over the delivery date", () => {
  const order = {
    deliveryDate: moment().add(10, "days").format("YYYY-MM-DD"),
    dispatchDayKey: "TOMORROW",
  };
  expect(orderDayLabel(order)).toBe("Udya");
  expect(orderDeliveryDayLabel(order)).toBe(moment().add(10, "days").format("DD/MM"));
});

test("variety totals group plants and order counts", () => {
  const rows = varietyTotals([
    { numberOfPlants: 500, plantSubtype: { name: "Robusta" } },
    { numberOfPlants: 1200, plantSubtype: { name: "Grand Naine" } },
    { numberOfPlants: 300, plantSubtype: { name: "Grand Naine" } },
  ]);
  expect(rows).toEqual([
    { name: "Grand Naine", plants: 1500, orders: 2 },
    { name: "Robusta", plants: 500, orders: 1 },
  ]);
});

test("board dispatch sends the assigned vehicle and the remaining quantity", () => {
  const payload = buildBoardDispatchPayload({
    orders: [{ _id: "abc", numberOfPlants: 1000, remainingPlants: 800 }],
    fleet: {
      ownerId: "o",
      driverId: "d",
      vehicleId: "v",
      driverName: "Ramesh (99999)",
      driverMobile: "99999",
      vehicleName: "Tata",
      vehicleNumber: "MH 19",
      routeNotes: "east",
    },
  });
  expect(payload.vehicleId).toBe("v");
  expect(payload.vehicleNumber).toBe("MH 19");
  expect(payload.orderIds).toEqual(["abc"]);
  expect(payload.orderDispatchDetails[0]).toMatchObject({
    orderId: "abc",
    dispatchQuantity: 800,
    remainingAfterDispatch: 0,
    isPartialDispatch: false,
    driverName: "Ramesh (99999)",
  });
  expect(payload.plantsDetails).toBeUndefined();
  expect(payload.orderDispatchDetails[0].freightCharges).toBe(0);
});

test("board dispatch sends the farmer freight typed on each order", () => {
  const payload = buildBoardDispatchPayload({
    orders: [
      { _id: "abc", numberOfPlants: 1800, remainingPlants: 1800, freightCharges: 0 },
      { _id: "def", numberOfPlants: 3800, remainingPlants: 3800 },
    ],
    fleet: { ownerId: "o", driverId: "d", vehicleId: "v" },
    freightByOrderId: { abc: "350", def: "500.5" },
  });
  expect(payload.orderDispatchDetails.map((row) => row.freightCharges)).toEqual([350, 500.5]);
});

test("board dispatch sends farmer freight only when शेतकऱ्याकडून घेणे is ticked", () => {
  const payload = buildBoardDispatchPayload({
    orders: [
      { _id: "abc", numberOfPlants: 1800, remainingPlants: 1800, freightCharges: 0 },
      { _id: "def", numberOfPlants: 3800, remainingPlants: 3800 },
    ],
    fleet: { ownerId: "o", driverId: "d", vehicleId: "v" },
    freightByOrderId: { abc: "350", def: "500.5" },
    freightCollectByOrderId: { abc: true, def: false },
  });
  expect(payload.orderDispatchDetails.map((row) => row.freightCharges)).toEqual([350, 0]);
});

test("payment summary prefers board API fields then falls back to payment rows", () => {
  expect(
    orderPaymentSummary({ paymentCollected: 1000, paymentRemaining: 500, paymentRemark: "cash" })
  ).toEqual({ collected: 1000, remaining: 500, remark: "cash" });
  expect(
    orderPaymentSummary({
      numberOfPlants: 100,
      rate: 10,
      payment: [{ paidAmount: 400, paymentStatus: "COLLECTED", remark: "UPI" }],
    })
  ).toEqual({ collected: 400, remaining: 600, remark: "UPI" });
});

test("a saved target date of today stays Aaj", () => {
  const order = {
    dispatchDayKey: "DAY_AFTER",
    dispatchTargetDate: moment().format("YYYY-MM-DD"),
    deliveryDate: moment().add(9, "days").format("YYYY-MM-DD"),
  };
  expect(orderDayLabel(order)).toBe("Aaj");
  expect(orderDayBucket(order)).toBe("TODAY");
});
