/**
 * Lets one page have a say before the router follows the browser's back button. `App` imports this file
 * for its listener: browsers call those on `window` in the order they were added, whatever their
 * `capture`, so this one has to be there before the router's.
 */
type BackGuard = (event: PopStateEvent) => void;

let guard: BackGuard | null = null;

window.addEventListener("popstate", (event) => guard?.(event));

/** `guard` sees every step through the browser's history, until the returned function is called. It can keep one from the router with `stopImmediatePropagation`. */
export const guardBack = (next: BackGuard) => {
  guard = next;
  return () => {
    if (guard === next) {
      guard = null;
    }
  };
};
