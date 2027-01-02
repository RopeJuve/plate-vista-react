import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "../../../contexts/CartContext";
import { useMenu } from "../../guest-ordering/MenuProvider";
import { toOrderItems } from "../../guest-ordering/pendingOrder";
import { pickupCheckoutPath, pickupStatusPath } from "../guestPickupPaths";
import { latestPickupToken } from "../pickupDraft";
import { sendPickup } from "../sendPickup";
import { earlierAttemptProblem, startPickupProblem, type StartPickupProblem } from "../startPickupProblem";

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
 * Takes the guest from their cart to the Checkout: our own, or Stripe's page. The same cart and name are always the
 * same Pickup, however often this runs, and an earlier one is ended first. When the server's total is
 * not the one on screen, the guest sees it first and presses again; when the Pickup turns out to be
 * paid, they go to its page.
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
    starting.current = true;
    setPending(true);
    setProblem(null);
    try {
      const sent = await sendPickup({ slug, items: toOrderItems(cart), guestName: guestName.trim(), lastPaid });
      if (!mounted.current) {
        return;
      }
      if (sent.status === "paid") {
        navigate(pickupStatusPath(slug, sent.pickupToken));
      } else if (sent.status !== "checkout") {
        setProblem(earlierAttemptProblem(sent));
        unlock();
      } else if (sent.checkout.totalCents !== totalCents) {
        setNewTotalCents(sent.checkout.totalCents);
        reloadMenu();
        unlock();
      } else if (sent.checkout.stripeFields) {
        navigate(pickupCheckoutPath(slug, sent.checkout.pickupToken));
      } else {
        // Stays pending: the browser is leaving for the payment page.
        window.location.assign(sent.checkout.url);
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
    /** Where to follow what was paid for already, while its payment is on its way. */
    payingPath: payingToken ? pickupStatusPath(slug, payingToken) : null,
  };
};

export type PickupCheckoutState = ReturnType<typeof usePickupCheckout>;
