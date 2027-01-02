import { useEffect, useRef, type Dispatch } from "react";
import { errorAnswer } from "../../../shared/api/errorAnswer";
import {
  hearsNews,
  isWatched,
  needsAnswer,
  payableUntil,
  type CheckoutAnswer,
  type CheckoutEvent,
  type CheckoutState,
} from "../checkoutState";
import { nextLookMs } from "../timeToPay";

/** There is nothing behind this address for this guest: no such payment, or a table token that ran out. */
const isUnknown = (status?: number) => status === 404 || status === 401;

/** Staff are about to say what becomes of the bill, and the guest waits for it. */
const SETTLING_LOOK_MS = 2_000;

/**
 * Asks the server where the payment stands: at once when the page can't go on without knowing, and
 * otherwise from time to time, when the time is up, and when the guest or their connection is back.
 * `news` goes up with everything else that may have changed it. An answer that was on its way then may be
 * older than that, so it is dropped and the server asked again.
 */
export const useRunningCheckout = (
  state: CheckoutState,
  dispatch: Dispatch<CheckoutEvent>,
  read: (signal: AbortSignal) => Promise<CheckoutAnswer>,
  news = 0
) => {
  const answeredNews = useRef(news);
  const asking = needsAnswer(state);
  const watching = isWatched(state);
  const hearing = hearsNews(state);
  const settling = state.stage === "settling";
  const expiresAt = payableUntil(state);

  useEffect(() => {
    if (!asking) {
      return;
    }
    const controller = new AbortController();
    const settle = (event: CheckoutEvent) => {
      if (!controller.signal.aborted) {
        answeredNews.current = news;
        dispatch(event);
      }
    };
    read(controller.signal).then(
      (answer) => settle({ type: "answered", ...answer }),
      (error) => settle({ type: "readFailed", notFound: isUnknown(errorAnswer(error)?.status) })
    );
    return () => controller.abort();
  }, [asking, dispatch, news, read]);

  useEffect(() => {
    if (!hearing) {
      return;
    }
    const hasNews = () => answeredNews.current !== news;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller = new AbortController();

    const lookLater = () => {
      clearTimeout(timer);
      if (watching) {
        const wait = nextLookMs(expiresAt ? Date.parse(expiresAt) - Date.now() : Infinity);
        timer = setTimeout(look, settling ? SETTLING_LOOK_MS : wait);
      }
    };
    const look = () => {
      controller.abort();
      // Nobody is looking: the guest coming back asks.
      if (document.visibilityState === "hidden" && !hasNews()) {
        return;
      }
      const { signal } = (controller = new AbortController());
      lookLater();
      read(signal).then(
        (answer) => {
          if (!signal.aborted) {
            answeredNews.current = news;
            dispatch({ type: "answered", ...answer });
          }
        },
        // What is on screen stands until there is an answer.
        () => undefined
      );
    };

    if (hasNews()) {
      look();
    } else {
      lookLater();
    }
    if (watching) {
      document.addEventListener("visibilitychange", look);
      window.addEventListener("online", look);
    }
    return () => {
      clearTimeout(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, [dispatch, expiresAt, hearing, news, read, settling, watching]);
};
