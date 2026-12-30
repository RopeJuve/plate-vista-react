import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Loading from "../../pages/Loading";
import { DEFAULT_SETTINGS, type RestaurantSettings } from "./restaurantSettings";
import { fetchSettings } from "./settingsApi";

type RestaurantSettingsValue = {
  /** Always usable: tables on and pickup off when they could not be loaded. */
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
 * answer, so no screen shows tables first and takes them away again.
 */
export const RestaurantSettingsProvider = ({ children }: { children: ReactNode }) => {
  const [settings, storeSettings] = useState<RestaurantSettings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  /** Counts what was put in place, so an answer that was asked for before a change doesn't undo it. */
  const changes = useRef(0);

  const setSettings = useCallback((next: RestaurantSettings) => {
    changes.current += 1;
    storeSettings(next);
  }, []);

  const reload = useCallback(async () => {
    const before = changes.current;
    try {
      const loaded = await fetchSettings();
      if (changes.current === before) {
        storeSettings(loaded);
      }
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo(
    () => ({ settings: settings ?? DEFAULT_SETTINGS, loadFailed: loadFailed && !settings, reload, setSettings }),
    [settings, loadFailed, reload, setSettings]
  );

  if (!settings && !loadFailed) {
    return <Loading />;
  }
  return <RestaurantSettingsContext.Provider value={value}>{children}</RestaurantSettingsContext.Provider>;
};
