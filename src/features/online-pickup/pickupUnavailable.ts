import { nextOpeningLabel } from "./nextOpening";
import type { PickupAvailability } from "./types";

/** What to tell a guest who cannot order ahead now. */
export type PickupNotice = {
  title: string;
  text: string;
  /** What the title says, for where only a sentence fits. */
  lead?: string;
  /** It can end by itself soon, so asking again makes sense. */
  passing?: boolean;
};

/** What is known about the restaurant's next opening. */
export type NextOpening = {
  nextOpensAt?: string | null;
  /** The restaurant's own; without it no time is shown, as it could be the wrong one. */
  timezone?: string | null;
};

const LATER = "You can still order at the counter.";

const closedNotice = ({ nextOpensAt, timezone }: NextOpening): PickupNotice => ({
  title: "Closed right now",
  lead: "The restaurant is closed right now.",
  text: `You can order online again ${
    nextOpensAt && timezone ? nextOpeningLabel(nextOpensAt, timezone, new Date()) : "once it opens"
  }.`,
  passing: true,
});

/**
 * One entry for each reason the API gives, in `GET /r/:slug/pickup` and when an order is refused alike.
 * One it adds later reads as "not right now" until it has words of its own.
 */
const NOTICES: Record<string, (opening: NextOpening) => PickupNotice> = {
  PICKUP_DISABLED: () => ({
    title: "No online orders here",
    text: "This restaurant doesn't take pickup orders online.",
  }),
  // The counter can't take them either.
  PICKUP_UNAVAILABLE: () => ({
    title: "No pickup orders right now",
    text: "The restaurant can't take pickup orders at the moment. Please try again later.",
    passing: true,
  }),
  ONLINE_PAYMENT_UNAVAILABLE: () => ({
    title: "Online ordering isn't available right now",
    text: `Pickup orders are paid online, and this restaurant can't take online payments at the moment. ${LATER}`,
  }),
  ONLINE_PICKUP_PAUSED: () => ({
    title: "Online ordering is paused",
    text: "The restaurant has paused online orders for now. Try again later, or order at the counter.",
    passing: true,
  }),
  RESTAURANT_CLOSED: closedNotice,
};

const NOT_NOW: PickupNotice = { title: "Online ordering isn't available right now", text: LATER };

export const pickupNotice = (reason: PickupAvailability["reason"], opening: NextOpening = {}): PickupNotice =>
  (reason && NOTICES[reason]?.(opening)) || NOT_NOW;
