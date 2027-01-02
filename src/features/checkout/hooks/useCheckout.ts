import { useCallback, useEffect, useReducer } from "react";
import { errorAnswer } from "../../../shared/api/errorAnswer";
import { checkoutReducer, needsAnswer, type CheckoutAnswer } from "../checkoutState";
import type { PaymentReport } from "../paymentReport";

/**
 * One payment on our own Checkout, for a Pickup or a table's Bill. `read` asks the server which
 * Checkout is running and what it is for, and has to stay the same function between renders. It is
 * asked when the page opens and after every try that didn't work; opening a page never cancels anything.
 */
export const useCheckout = (read: (signal: AbortSignal) => Promise<CheckoutAnswer>) => {
  const [state, dispatch] = useReducer(checkoutReducer, { stage: "loading" });
  const asking = needsAnswer(state);

  useEffect(() => {
    if (!asking) {
      return;
    }
    const controller = new AbortController();
    read(controller.signal).then(
      (answer) => {
        if (!controller.signal.aborted) {
          dispatch({ type: "answered", ...answer });
        }
      },
      (error) => {
        if (!controller.signal.aborted) {
          dispatch({ type: "readFailed", notFound: errorAnswer(error)?.status === 404 });
        }
      }
    );
    return () => controller.abort();
  }, [asking, read]);

  const retry = useCallback(() => dispatch({ type: "retried" }), []);
  const report = useCallback((told: PaymentReport) => dispatch({ type: "reported", report: told }), []);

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

  return { state, report, retry };
};
