import { errorAnswer } from "../../shared/api/errorAnswer";
import type { RestaurantSettings } from "../../shared/restaurant-settings/restaurantSettings";

const TABLES_IN_USE = "A table is still open. Close every open table, then switch tables off.";
const NOT_SAVED = "We couldn't save this. Please try again.";

const ONLY_WAY_TO_ORDER: Partial<Record<keyof RestaurantSettings, string>> = {
  tablesEnabled: "Guests need at least one way to order. Switch pickup on first.",
  pickupEnabled: "Guests need at least one way to order. Switch tables on first.",
};

/** Why the API refused to change this setting, and what the owner can do about it. */
export const settingsProblem = (error: unknown, field: keyof RestaurantSettings): string => {
  const code = errorAnswer(error)?.data?.code;
  if (code === "TABLES_IN_USE") {
    return TABLES_IN_USE;
  }
  // The app only ever sends true or false, so a refused switch means both would be off.
  return (code === "VALIDATION" && ONLY_WAY_TO_ORDER[field]) || NOT_SAVED;
};
