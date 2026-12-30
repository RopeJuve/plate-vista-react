import type { PickupStatus, StartPickupBody } from "../../features/online-pickup/types";
import type { OrderStatus, Station } from "../../shared/realtime/protocol";
import type { PublicMenuItem } from "../fixtures/onlinePickup";
import { SIGNED_RECEIPT_TOKEN } from "../fixtures/receipts";

/** What the API answers for one Pickup, and how paying and the kitchen change it. */

const LIFECYCLE: OrderStatus[] = ["pending", "accepted", "preparing", "ready", "served"];
const STATIONS: Station[] = ["kitchen", "bar"];

export const awaitingPayment = (
  { guestName, items }: Pick<StartPickupBody, "guestName" | "items">,
  menu: PublicMenuItem[]
): PickupStatus => {
  const lines = items.map(({ productId, quantity, notes = "" }) => {
    const item = menu.find((entry) => entry._id === productId);
    const unitPriceCents = item?.priceCents ?? 0;
    return {
      title: item?.title ?? "",
      quantity,
      refundedQuantity: 0,
      unitPriceCents,
      lineTotalCents: unitPriceCents * quantity,
      notes,
      station: (item?.station ?? "kitchen") as Station,
    };
  });
  return {
    status: "awaiting_payment",
    pickupNumber: null,
    guestName: guestName.trim(),
    items: lines,
    tickets: STATIONS.filter((station) => lines.some((line) => line.station === station)).map((station) => ({
      station,
      status: "pending",
    })),
    rev: 1,
    totalCents: lines.reduce((sum, line) => sum + line.lineTotalCents, 0),
    receiptToken: null,
    refundedCents: 0,
    refunds: [],
    closedAt: null,
    latePaymentRefund: null,
  };
};

export const paid = (pickup: PickupStatus, pickupNumber: number): PickupStatus => ({
  ...pickup,
  status: "pending",
  pickupNumber,
  receiptToken: SIGNED_RECEIPT_TOKEN,
  rev: pickup.rev + 1,
});

export const abandoned = (pickup: PickupStatus): PickupStatus => ({
  ...pickup,
  status: "abandoned",
  closedAt: new Date().toISOString(),
});

/** The whole Pickup is refunded: what was not handed over yet is cancelled, and it closes. */
export const refunded = (pickup: PickupStatus): PickupStatus => {
  const tickets = pickup.tickets.map((ticket) =>
    ticket.status === "served" ? ticket : { ...ticket, status: "cancelled" as const }
  );
  const refundedAt = new Date().toISOString();
  return {
    ...pickup,
    tickets,
    status: tickets.some((ticket) => ticket.status === "served") ? "served" : "cancelled",
    items: pickup.items.map((item) => ({ ...item, refundedQuantity: item.quantity })),
    rev: pickup.rev + 1,
    totalCents: 0,
    refundedCents: pickup.totalCents,
    refunds: [{ amountCents: pickup.totalCents, refundedAt, receiptToken: "refund-receipt-token-1" }],
    closedAt: pickup.closedAt ?? refundedAt,
  };
};

/** Moves one station's ticket, or all of them. The order is as far as its slowest one, and closes when it is served. */
export const moved = (pickup: PickupStatus, status: OrderStatus, station?: Station): PickupStatus => {
  const tickets = pickup.tickets.map((ticket) => (!station || ticket.station === station ? { ...ticket, status } : ticket));
  const steps = tickets.filter((ticket) => ticket.status !== "cancelled").map((ticket) => LIFECYCLE.indexOf(ticket.status));
  const slowest = steps.length ? LIFECYCLE[Math.min(...steps)] : "cancelled";
  const over = slowest === "served" || slowest === "cancelled";
  return {
    ...pickup,
    tickets,
    status: slowest,
    rev: pickup.rev + 1,
    closedAt: over ? new Date().toISOString() : null,
  };
};
