import type { PickupAvailability } from "./types";

/** What to tell a guest who cannot order ahead now. */
export type PickupNotice = { title: string; text: string };

const LATER = "You can still order at the counter.";

/**
 * One entry for each reason the API gives, in `GET /r/:slug/pickup` and when an order is refused alike.
 * One it adds later reads as "not right now" until it has words of its own.
 */
const NOTICES: Record<string, PickupNotice> = {
  PICKUP_DISABLED: {
    title: "No online orders here",
    text: "This restaurant doesn't take pickup orders online.",
  },
  ONLINE_PAYMENT_UNAVAILABLE: {
    title: "Online ordering isn't available right now",
    text: `Pickup orders are paid online, and this restaurant can't take online payments at the moment. ${LATER}`,
  },
};

const NOT_NOW: PickupNotice = { title: "Online ordering isn't available right now", text: LATER };

export const pickupNotice = (reason: PickupAvailability["reason"]): PickupNotice =>
  (reason && NOTICES[reason]) || NOT_NOW;
