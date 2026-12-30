import type { RestaurantSettings } from "../../shared/restaurant-settings/restaurantSettings";

/** The three setups the dashboard has to fit. */
export const restaurantSettings = {
  /** Also how a restaurant stored before the switches existed reads. */
  restaurant: { type: "restaurant", tablesEnabled: true, pickupEnabled: false },
  imbiss: { type: "imbiss", tablesEnabled: false, pickupEnabled: true },
  both: { type: "restaurant", tablesEnabled: true, pickupEnabled: true },
} satisfies Record<string, RestaurantSettings>;

/** The API's refusal while a table session is `open` or `paying`. */
export const tablesInUseError = {
  code: "TABLES_IN_USE",
  message: "Close every open table before switching tables off",
};
