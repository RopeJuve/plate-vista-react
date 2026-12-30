import { deviceStorage } from "../storage/deviceStorage";
import { DEFAULT_SETTINGS, type RestaurantSettings } from "./restaurantSettings";

const storageKey = (restaurantId: string) => `restaurant-settings:${restaurantId}`;

/** The settings this device last had from the server, for when it can't be reached. */
export const lastSettings = (restaurantId: string | null): RestaurantSettings | null => {
  try {
    const stored = JSON.parse((restaurantId && deviceStorage.get(storageKey(restaurantId))) || "null");
    return stored && typeof stored === "object" ? { ...DEFAULT_SETTINGS, ...stored } : null;
  } catch {
    return null;
  }
};

export const keepSettings = (restaurantId: string | null, settings: RestaurantSettings) => {
  if (restaurantId) {
    deviceStorage.set(storageKey(restaurantId), JSON.stringify(settings));
  }
};
