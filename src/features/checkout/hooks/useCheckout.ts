import { useCallback, useEffect, useReducer } from "react";
import {
  checkoutReducer,
  endsByGoingBack,
  OPENING,
  type CancelOutcome,
  type CheckoutAnswer,
} from "../checkoutState";
import type { PaymentReport } from "../paymentReport";
import { useBrowserBack } from "./useBrowserBack";
import { useRunningCheckout } from "./useRunningCheckout";

type CheckoutRequests = {
  /** Asks the server which Checkout is running and what it is for. Changes nothing. */
  read: (signal: AbortSignal) => Promise<CheckoutAnswer>;
  /** Asks the server to cancel the payment, and says where that leaves it. Never rejects, and is safe to repeat. */
  cancel: () => Promise<CancelOutcome>;
  /** Goes up when something happened elsewhere that may have changed the payment: the server is asked at once. */
  news?: number;
};

/**
 * One payment on our own Checkout, for a Pickup or a table's Bill. Both requests have to stay the same
 * function between renders. Only `goBack`, which the browser's own way back calls too, cancels anything:
 * opening, reloading or returning to the page never does.
 */
export const useCheckout = ({ read, cancel, news }: CheckoutRequests) => {
  const [state, dispatch] = useReducer(checkoutReducer, OPENING);
  const leaving = state.stage === "leaving";

  useRunningCheckout(state, dispatch, read, news);

  useEffect(() => {
    if (!leaving) {
      return;
    }
    let current = true;
    void cancel().then((outcome) => {
      if (current) {
        dispatch({ type: "cancelAnswered", outcome });
      }
    });
    return () => {
      current = false;
    };
  }, [cancel, leaving]);

  const retry = useCallback(() => dispatch({ type: "retried" }), []);
  const report = useCallback((told: PaymentReport) => dispatch({ type: "reported", report: told }), []);
  const goBack = useCallback(() => dispatch({ type: "wentBack" }), []);

  useBrowserBack(endsByGoingBack(state), goBack);

  // Back from a bank or PayPal, a browser may show this page as it was left: still paying.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        retry();
      }
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [retry]);

  return { state, report, retry, goBack };
};
