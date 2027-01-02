import { useEffect, type Dispatch } from "react";
import { errorAnswer } from "../../../shared/api/errorAnswer";
import { isWatched, needsAnswer, payableUntil, type CheckoutAnswer, type CheckoutEvent, type CheckoutState } from "../checkoutState";
import { nextLookMs } from "../timeToPay";

/** There is nothing behind this address for this guest: no such payment, or a table token that ran out. */
const isUnknown = (status?: number) => status === 404 || status === 401;

/**
 * Asks the server where the payment stands: at once when the page can't go on without knowing, and
 * otherwise from time to time, when the time is up, and when the guest or their connection is back.
 */
export const useRunningCheckout = (
  state: CheckoutState,
  dispatch: Dispatch<CheckoutEvent>,
  read: (signal: AbortSignal) => Promise<CheckoutAnswer>
) => {
  const asking = needsAnswer(state);
  const watching = isWatched(state);
  const expiresAt = payableUntil(state);

  useEffect(() => {
    if (!asking) {
      return;
    }
    const controller = new AbortController();
    const settle = (event: CheckoutEvent) => !controller.signal.aborted && dispatch(event);
    read(controller.signal).then(
      (answer) => settle({ type: "answered", ...answer }),
      (error) => settle({ type: "readFailed", notFound: isUnknown(errorAnswer(error)?.status) })
    );
    return () => controller.abort();
  }, [asking, dispatch, read]);

  useEffect(() => {
    if (!watching) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller = new AbortController();

    const lookLater = () => {
      clearTimeout(timer);
      timer = setTimeout(look, nextLookMs(expiresAt ? Date.parse(expiresAt) - Date.now() : Infinity));
    };
    const look = () => {
      controller.abort();
      // Nobody is looking: the guest coming back asks.
      if (document.visibilityState === "hidden") {
        return;
      }
      const { signal } = (controller = new AbortController());
      lookLater();
      read(signal).then(
        (answer) => !signal.aborted && dispatch({ type: "answered", ...answer }),
        // What is on screen stands until there is an answer.
        () => undefined
      );
    };

    lookLater();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("online", look);
    return () => {
      clearTimeout(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, [dispatch, expiresAt, read, watching]);
};
