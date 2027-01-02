import type { CancelOutcome } from "../checkout/checkoutState";
import type { CancelAnswer } from "./cancelAnswer";
import { endPickup } from "./endPickup";

/** What each answer about the Pickup means for a guest who goes back from its Checkout. */
const OUTCOME: Record<CancelAnswer["status"], CancelOutcome> = {
  nothingOrdered: "cancelled",
  // The Pickup's own page tells of the money that was given back.
  refunded: "over",
  paid: "paid",
  processing: "confirming",
  notFound: "notFound",
  failed: "failed",
};

/** The guest goes back from paying: ends their Pickup, unless it turns out to be paid. */
export const cancelPickupCheckout = async (pickupToken: string) => OUTCOME[(await endPickup(pickupToken)).status];
