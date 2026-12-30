/** `GET /pickups/:pickupToken` as the API builds it, from the mock server's checkout, session, order and refunds. */
export const pickupStatus = ({ checkout, session, order, refunds }) => ({
  status: session ? order.status : checkout.abandoned ? "abandoned" : "awaiting_payment",
  pickupNumber: session?.pickupNumber ?? null,
  guestName: checkout.placed.guestName,
  items: order.items.map(({ title, quantity, refundedQuantity = 0, unitPriceCents, lineTotalCents, notes, station }) => ({
    title,
    quantity,
    refundedQuantity,
    unitPriceCents,
    lineTotalCents,
    notes,
    station,
  })),
  tickets: order.tickets.map(({ station, status }) => ({ station, status })),
  rev: order.rev,
  totalCents: order.totalCents,
  receiptToken: session?.payment?.receiptToken ?? null,
  refundedCents: refunds.reduce((sum, { amountCents }) => sum + amountCents, 0),
  refunds,
  closedAt: session?.closedAt ?? null,
  latePaymentRefund: null,
});
