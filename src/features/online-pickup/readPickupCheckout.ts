import type { CheckoutAnswer } from "../checkout/checkoutState";
import type { CheckoutSlipContent } from "../checkout/types";
import { fetchPickupCheckout, fetchPickupStatus } from "./onlinePickupApi";
import type { PickupStatus } from "./types";

export const pickupSlip = ({ guestName, items }: Pick<PickupStatus, "guestName" | "items">): CheckoutSlipContent => ({
  owner: guestName ? `Pickup for ${guestName}` : "Pickup",
  lines: items.map(({ title, quantity, notes, lineTotalCents }) => ({ title, quantity, notes, lineTotalCents })),
});

/** The Checkout running for a Pickup and what it is for. Nobody is asked to pay for dishes they can't see, so it takes both. */
export const readPickupCheckout = async (pickupToken: string, signal: AbortSignal): Promise<CheckoutAnswer> => {
  const [running, pickup] = await Promise.all([
    fetchPickupCheckout(pickupToken, signal),
    fetchPickupStatus(pickupToken, signal),
  ]);
  return { running, slip: pickupSlip(pickup), endedAt: pickup.closedAt };
};
