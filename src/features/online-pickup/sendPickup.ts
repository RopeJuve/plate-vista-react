import type { OrderCreateItemInput } from "../../shared/realtime/protocol";
import { checkoutKind } from "../checkout/checkoutSetting";
import type { EarlierAttempt } from "./cancelAnswer";
import { endPickup } from "./endPickup";
import { oneTabAtATime } from "./oneTabAtATime";
import { startPickup } from "./onlinePickupApi";
import {
  attemptFor,
  forgetAttempt,
  lastPaidToken,
  otherAttempts,
  rememberPickup,
  settlePaidCart,
  type PickupAttempt,
} from "./pickupDraft";
import { attemptEnded } from "./startPickupProblem";
import type { PickupCheckout } from "./types";

export type SentPickup =
  | { status: "checkout"; checkout: Extract<PickupCheckout, { paid: false }> }
  /** This order, or the one before it, is paid. Nothing else was started. */
  | { status: "paid"; pickupToken: string }
  | EarlierAttempt;

export type PickupToSend = {
  slug: string;
  items: OrderCreateItemInput[];
  guestName: string;
  /** The Pickup this device had paid for last when this cart was begun. */
  lastPaid: string | null;
};

const paid = (slug: string, pickupToken: string): SentPickup => {
  settlePaidCart(slug, pickupToken);
  return { status: "paid", pickupToken };
};

/** Makes sure an attempt can't be paid any more, and forgets it. Answers what keeps the guest from going on, if anything. */
const endAttempt = async (slug: string, attempt: PickupAttempt): Promise<SentPickup | null> => {
  const { clientOrderId, pickupToken } = attempt;
  if (!pickupToken) {
    // Its answer never arrived, so nobody has a payment page for it.
    forgetAttempt(slug, clientOrderId);
    return null;
  }
  const answer = await endPickup(pickupToken);
  switch (answer.status) {
    case "paid":
      return paid(slug, pickupToken);
    case "processing":
    case "failed":
      return answer;
    default:
      forgetAttempt(slug, clientOrderId);
      return answer.status === "refunded" ? answer : null;
  }
};

const settleAndStart = async ({ slug, items, guestName, lastPaid }: PickupToSend): Promise<SentPickup> => {
  // The cart on screen was paid for in another tab, and this one has not heard of it yet.
  const paidElsewhere = lastPaidToken(slug);
  if (paidElsewhere && paidElsewhere !== lastPaid) {
    return { status: "paid", pickupToken: paidElsewhere };
  }
  for (const earlier of otherAttempts(slug, items, guestName)) {
    const stop = await endAttempt(slug, earlier);
    if (stop) {
      return stop;
    }
  }

  const start = async (): Promise<SentPickup> => {
    const attempt = attemptFor(slug, items, guestName);
    const checkout = await startPickup(slug, {
      clientOrderId: attempt.clientOrderId,
      guestName,
      items,
      // Left out for the hosted one, as before there was a choice.
      ...(checkoutKind() === "in_app" && { checkout: "in_app" }),
    });
    if (checkout.paid) {
      return paid(slug, checkout.pickupToken);
    }
    rememberPickup(slug, attempt, checkout.pickupToken);
    return { status: "checkout", checkout };
  };
  try {
    return await start();
  } catch (error) {
    if (!attemptEnded(error)) {
      throw error;
    }
    // It ended unpaid, so this cart needs one new id.
    return (await endAttempt(slug, attemptFor(slug, items, guestName))) ?? start();
  }
};

/**
 * Sends the cart to be paid, under the id it was sent with before. One device has one payable Pickup
 * at a time: anything else it sent earlier is ended first, or found paid, and then nothing is started.
 * Rejects when this Pickup itself was refused.
 */
export const sendPickup = (order: PickupToSend): Promise<SentPickup> =>
  oneTabAtATime(`plate-vista:pickup:${order.slug.toLowerCase()}`, () => settleAndStart(order));
