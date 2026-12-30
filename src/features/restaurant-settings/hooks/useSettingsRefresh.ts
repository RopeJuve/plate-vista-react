import { useEffect } from "react";
import { useRestaurantSettings } from "../../../shared/restaurant-settings/RestaurantSettingsProvider";

const REFRESH_MS = 60_000;

/**
 * Reads the settings again every minute, and whenever this tab comes back into view. The API sends
 * no event when they change, so this is how a screen that stays open all evening hears of it.
 */
export const useSettingsRefresh = () => {
  const { reload } = useRestaurantSettings();

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") {
        void reload();
      }
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload]);
};
