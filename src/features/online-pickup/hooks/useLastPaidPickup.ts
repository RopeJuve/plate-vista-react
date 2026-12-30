import { useSyncExternalStore } from "react";
import { lastPaidToken } from "../pickupDraft";

/** Another tab changed something, or this page comes back from where it heard of no changes. */
const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener("pageshow", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("pageshow", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
};

/** The Pickup this device paid for last at this restaurant, whichever tab it was paid in. */
export const useLastPaidPickup = (slug: string) => useSyncExternalStore(subscribe, () => lastPaidToken(slug));
