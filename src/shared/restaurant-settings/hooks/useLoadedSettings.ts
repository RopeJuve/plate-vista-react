import { useCallback, useEffect, useRef, useState } from "react";
import { keepSettings } from "../lastSettings";
import type { RestaurantSettings } from "../restaurantSettings";
import { fetchSettings } from "../settingsApi";

/** How long the screens wait for the first answer before they go on without it. */
const MAX_WAIT_MS = 4_000;

const sameSettings = (a: RestaurantSettings | null, b: RestaurantSettings) => JSON.stringify(a) === JSON.stringify(b);

/** The settings as the server has them, null until it says so, and whether it is worth waiting for that. */
export const useLoadedSettings = (restaurantId: string | null) => {
  const [settings, storeSettings] = useState<RestaurantSettings | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  /** Counts what was put in place, so an answer that was asked for before a change doesn't undo it. */
  const changes = useRef(0);
  const reading = useRef<Promise<void> | null>(null);

  const store = useCallback(
    (next: RestaurantSettings) => {
      keepSettings(restaurantId, next);
      // The same answer again redraws nothing.
      storeSettings((current) => (sameSettings(current, next) ? current : next));
    },
    [restaurantId]
  );

  const setSettings = useCallback(
    (next: RestaurantSettings) => {
      changes.current += 1;
      store(next);
    },
    [store]
  );

  const read = useCallback(async () => {
    const before = changes.current;
    try {
      const loaded = await fetchSettings().finally(() => {
        reading.current = null;
      });
      if (changes.current === before) {
        store(loaded);
      }
    } catch {
      setGaveUp(true);
    }
  }, [store]);

  /** Asks once at a time: whoever asks meanwhile gets the same answer. */
  const reload = useCallback(() => {
    reading.current ??= read();
    return reading.current;
  }, [read]);

  useEffect(() => {
    void reload();
    const timer = setTimeout(() => setGaveUp(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, [reload]);

  return { settings, waiting: !settings && !gaveUp, reload, setSettings };
};
