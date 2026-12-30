import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "../../../contexts/CartContext";
import { useMenu } from "../../guest-ordering/MenuProvider";
import { toOrderItems } from "../../guest-ordering/pendingOrder";
import type { CartLine } from "../../guest-ordering/types";
import { startPickup } from "../onlinePickupApi";
import { attemptFor, forgetPaidCart, lastPaidToken, latestPickupToken, rememberPickup } from "../pickupDraft";
import { pickupStatusPath } from "../pickupPaths";
import { attemptEnded, startPickupProblem, type StartPickupProblem } from "../startPickupProblem";
import type { PickupCheckout } from "../types";

/** Sends the cart under the id it was sent with before, or under one new id when that attempt is over. */
const sendCart = async (slug: string, cart: CartLine[], guestName: string): Promise<PickupCheckout> => {
  const items = toOrderItems(cart);
  const send = async (ended?: string) => {
    const attempt = attemptFor(slug, items, guestName, ended);
    try {
      const checkout = await startPickup(slug, { clientOrderId: attempt.clientOrderId, guestName, items });
      rememberPickup(slug, attempt, checkout.pickupToken);
      return checkout;
    } catch (error) {
      if (ended || !attemptEnded(error)) {
        throw error;
      }
      return send(attempt.clientOrderId);
    }
  };
  return send();
};

type PickupCheckoutInput = {
  slug: string;
  /** The restaurant's, to say when it opens again. */
  timezone?: string;
  /** The Pickup this device had paid for last when this cart was begun. */
  lastPaid: string | null;
  guestName: string;
  shownTotalCents: number;
};

/**
 * Takes the guest from their cart to Stripe's payment page. The same cart and name are always the
 * same Pickup, however often this runs. When the server's total is not the one on screen, the guest
 * sees it first and presses again; when the Pickup turns out to be paid, they go to its page.
 */
export const usePickupCheckout = ({ slug, timezone, lastPaid, guestName, shownTotalCents }: PickupCheckoutInput) => {
  const { cart } = useCart();
  const { reload: reloadMenu } = useMenu();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<StartPickupProblem | null>(null);
  /** The server's total, when it differed from the one the guest saw. */
  const [newTotalCents, setNewTotalCents] = useState<number | null>(null);
  const starting = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Changed since: what was said about the order before no longer holds.
  useEffect(() => {
    setProblem(null);
    setNewTotalCents(null);
  }, [cart, guestName]);

  const unlock = useCallback(() => {
    starting.current = false;
    setPending(false);
  }, []);

  // Back from the payment page, a browser may show this page as it was left: still on its way there.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        unlock();
      }
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [unlock]);

  const totalCents = newTotalCents ?? shownTotalCents;

  const pay = async () => {
    if (starting.current) {
      return;
    }
    // The cart on screen was paid for in another tab, and this one has not heard of it yet.
    const paidElsewhere = lastPaidToken(slug);
    if (paidElsewhere && paidElsewhere !== lastPaid) {
      navigate(pickupStatusPath(slug, paidElsewhere));
      return;
    }
    starting.current = true;
    setPending(true);
    setProblem(null);
    try {
      const checkout = await sendCart(slug, cart, guestName.trim());
      if (!mounted.current) {
        return;
      }
      if (checkout.paid) {
        forgetPaidCart(slug, checkout.pickupToken);
        navigate(pickupStatusPath(slug, checkout.pickupToken));
      } else if (checkout.totalCents !== totalCents) {
        setNewTotalCents(checkout.totalCents);
        reloadMenu();
        unlock();
      } else {
        // Stays pending: the browser is leaving for the payment page.
        window.location.assign(checkout.url);
      }
    } catch (error) {
      const next = startPickupProblem(error, timezone);
      setProblem(next);
      if (next.unavailableIds.length) {
        reloadMenu();
      }
      unlock();
    }
  };

  const payingToken = problem?.stillPaying ? latestPickupToken(slug) : undefined;

  return {
    pay,
    pending,
    problem,
    totalCents,
    newTotalCents,
    /** Where to follow this very order, when its payment is on its way already. */
    payingPath: payingToken ? pickupStatusPath(slug, payingToken) : null,
  };
};

export type PickupCheckoutState = ReturnType<typeof usePickupCheckout>;
