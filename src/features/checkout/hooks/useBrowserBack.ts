import { useEffect, useRef } from "react";

/** React Router numbers the entries it adds to the browser's history. */
const entryOf = (state: unknown) => (state as { idx?: number } | null)?.idx;

/**
 * Treats the browser's back button, and the phone's or a swipe, as our own one while `active`: the
 * guest stays on this page, and `onBack` decides where they go.
 *
 * Only a way back inside the app is noticed. One that leaves it, such as to a bank or another site, looks to the
 * page the same as a reload or a closed tab, so nothing happens then.
 */
export const useBrowserBack = (active: boolean, onBack: () => void) => {
  const latest = useRef(onBack);

  useEffect(() => {
    latest.current = onBack;
  }, [onBack]);

  useEffect(() => {
    const here = entryOf(window.history.state);
    if (!active || here === undefined) {
      return;
    }
    let returning = false;

    const onPop = (event: PopStateEvent) => {
      const there = entryOf(event.state);
      if (there !== undefined && there < here) {
        // Before the router hears of it, which would take this page away.
        event.stopImmediatePropagation();
        returning = true;
        window.history.go(here - there);
      } else if (there === here && returning) {
        event.stopImmediatePropagation();
        returning = false;
        latest.current();
      }
    };

    window.addEventListener("popstate", onPop, { capture: true });
    return () => window.removeEventListener("popstate", onPop, { capture: true });
  }, [active]);
};
