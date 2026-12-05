function finiteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Rate and quantity from a freshly loaded order. */
export function liveOrderPricing(order) {
  const rate = finiteNumber(order?.rate ?? order?.details?.rate);
  const qty = finiteNumber(order?.numberOfPlants ?? order?.quantity);
  const lines =
    Array.isArray(order?.plantLineItems) && order.plantLineItems.length
      ? order.plantLineItems
      : null;
  return { rate, qty, lines };
}

/** Copy the live rate and quantity onto a list row that may still have the old values. */
export function applyLiveOrderPricing(order, fresh) {
  if (!order || !fresh) return order;
  const { rate, qty, lines } = liveOrderPricing(fresh);
  return {
    ...order,
    ...(rate != null ? { rate } : {}),
    ...(qty != null && qty > 0 ? { numberOfPlants: qty, quantity: qty } : {}),
    ...(lines ? { plantLineItems: lines } : {}),
    details: {
      ...(order.details || {}),
      ...(rate != null ? { rate } : {}),
    },
  };
}
