import { useEffect } from "react";

const REFRESH_MS = 60_000;
/** Until the first answer the screens only assume what is switched on. */
const RETRY_MS = 5_000;

/**
 * Reads the settings again every minute, and whenever this tab comes back into view. The API sends
 * no event when they change, so this is how a screen that stays open all evening hears of it.
 */
export const useSettingsRefresh = (reload: () => Promise<void>, loaded: boolean) => {
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") {
        void reload();
      }
    };
    const timer = window.setInterval(refresh, loaded ? REFRESH_MS : RETRY_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loaded, reload]);
};
