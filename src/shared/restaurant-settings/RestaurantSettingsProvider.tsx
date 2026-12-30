import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useAuth } from "../../contexts/AuthContext";
import Loading from "../../pages/Loading";
import { useLoadedSettings } from "./hooks/useLoadedSettings";
import { useSettingsRefresh } from "./hooks/useSettingsRefresh";
import { lastSettings } from "./lastSettings";
import { DEFAULT_SETTINGS, type RestaurantSettings } from "./restaurantSettings";

type RestaurantSettingsValue = {
  /** Always usable: when they could not be loaded, those this device saw last, else tables on and pickup off. */
  settings: RestaurantSettings;
  /** True when `settings` is only that assumption. */
  loadFailed: boolean;
  /** Reads them again. A failure keeps what was loaded before. */
  reload: () => Promise<void>;
  /** Puts the settings a PATCH answered with in place, for every screen. */
  setSettings: (settings: RestaurantSettings) => void;
};

const RestaurantSettingsContext = createContext<RestaurantSettingsValue | undefined>(undefined);

export const useRestaurantSettings = () => {
  const context = useContext(RestaurantSettingsContext);
  if (!context) {
    throw new Error("useRestaurantSettings must be used within RestaurantSettingsProvider");
  }
  return context;
};

/**
 * The Restaurant Type and switches of the signed-in restaurant. Its children wait for the first
 * answer, so no screen shows tables first and takes them away again; but not for long, as a restaurant
 * has to work on without it. They are read again for as long as the screens are open.
 */
export const RestaurantSettingsProvider = ({ children }: { children: ReactNode }) => {
  const { restaurantId } = useAuth();
  const { settings, waiting, reload, setSettings } = useLoadedSettings(restaurantId);
  const loaded = settings !== null;
  useSettingsRefresh(reload, loaded);

  const value = useMemo(
    () => ({
      settings: settings ?? lastSettings(restaurantId) ?? DEFAULT_SETTINGS,
      loadFailed: !loaded,
      reload,
      setSettings,
    }),
    [settings, loaded, restaurantId, reload, setSettings]
  );

  if (waiting) {
    return <Loading />;
  }
  return <RestaurantSettingsContext.Provider value={value}>{children}</RestaurantSettingsContext.Provider>;
};
