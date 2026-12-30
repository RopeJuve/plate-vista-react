import { ORDER_STATUS_LABEL, type OrderStatus } from "../../shared/realtime/protocol";
import { TICKET_LABEL, type ticketsOf } from "../../shared/realtime/tickets";
import type { PickupStatus } from "./types";

/** What each status is called on a Pickup guest's page. On purpose not the staff's words: see PRODUCT.md, principle 1. */
export const PICKUP_STATUS_LABEL: Record<OrderStatus, string> = {
  ...ORDER_STATUS_LABEL,
  pending: "Received",
  accepted: "Received",
  served: "Handed over",
};

/** Only the server's own answer makes a Pickup paid. */
export const isPaid = ({ status }: Pick<PickupStatus, "status">) =>
  status !== "awaiting_payment" && status !== "abandoned";

/** Nothing more will happen in the kitchen or at the counter. */
export const isOver = ({ status, closedAt }: Pick<PickupStatus, "status" | "closedAt">) =>
  status === "abandoned" || Boolean(closedAt);

/** A paid Pickup as the shared ticket rules read an order. */
export const asTicketed = ({ status, items, tickets }: PickupStatus): Parameters<typeof ticketsOf>[0] => ({
  status: status as OrderStatus,
  items,
  tickets: tickets.map((ticket) => ({ ...ticket, cancelReason: "" })),
});

/** What the guest paid, whatever was refunded since. */
export const paidCents = ({ items }: Pick<PickupStatus, "items">) =>
  items.reduce((sum, item) => sum + item.lineTotalCents, 0);

/** Dishes were refunded, but their money came back from the guest's bank. */
export const refundReturned = ({ items, refunds }: Pick<PickupStatus, "items" | "refunds">) =>
  refunds.length === 0 && items.some((item) => item.refundedQuantity > 0);

export type PickupProgress = {
  stage: "received" | "preparing" | "ready" | "handedOver" | "cancelled" | "closed";
  title: string;
  text: string;
};

/** What one station has ready while the other is still at work. */
const readyAhead = ({ tickets }: PickupStatus): string => {
  const ready = tickets.find((ticket) => ticket.status === "ready");
  const waiting = tickets.find((ticket) => ["pending", "accepted", "preparing"].includes(ticket.status));
  if (!ready || !waiting) {
    return "";
  }
  const [done, rest] = [ready, waiting].map((ticket) => TICKET_LABEL.guest[ticket.station].toLowerCase());
  return ready.station === "bar"
    ? `Your ${done} are ready. The ${rest} needs a little longer.`
    : `Your ${done} is ready. The ${rest} need a little longer.`;
};

/** Where a paid Pickup stands, in the guest's words. */
export const pickupProgress = (pickup: PickupStatus): PickupProgress => {
  if (pickup.status === "served") {
    return { stage: "handedOver", title: "Handed over", text: "Enjoy your meal!" };
  }
  if (pickup.status === "cancelled") {
    const money = pickup.refunds.length ? "Your money was refunded." : "Ask them if you have questions.";
    return { stage: "cancelled", title: "Cancelled", text: `The restaurant isn't making this order. ${money}` };
  }
  if (pickup.closedAt) {
    return {
      stage: "closed",
      title: "Closed",
      text: "The restaurant has closed this order. If you don't have it yet, ask at the counter.",
    };
  }
  if (pickup.status === "ready") {
    return { stage: "ready", title: "Ready to collect", text: "Come to the counter and say your number." };
  }
  const text = readyAhead(pickup) || "This page tells you when it's ready.";
  return pickup.status === "preparing"
    ? { stage: "preparing", title: "Preparing", text }
    : { stage: "received", title: "Received", text };
};

/** Most payments are confirmed within this time. After it, the guest is told that some take longer. */
const CONFIRM_SOON_MS = 60_000;

export const confirmingTakesLong = (waitedMs: number) => waitedMs >= CONFIRM_SOON_MS;

/**
 * When to ask the server again; null once there is nothing left to hear. Events bring the news, but
 * none is sent for a Pickup that ends unpaid, and a phone that was asleep can miss any of them.
 */
export const nextReadMs = ({
  pickup,
  failed,
  live,
  waitedMs,
}: {
  /** The last answer, if there was one. */
  pickup: PickupStatus | null;
  /** The last request got no answer. */
  failed: boolean;
  /** The socket is connected. */
  live: boolean;
  /** How long the page has been open. */
  waitedMs: number;
}): number | null => {
  if (pickup && isOver(pickup)) {
    return null;
  }
  if (!pickup || failed) {
    return 5_000;
  }
  if (!isPaid(pickup)) {
    return confirmingTakesLong(waitedMs) ? 15_000 : 3_000;
  }
  return live ? 30_000 : 10_000;
};
