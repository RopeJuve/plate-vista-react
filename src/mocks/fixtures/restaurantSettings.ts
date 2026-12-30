import type { RestaurantSettings } from "../../shared/restaurant-settings/restaurantSettings";

/** The setups the dashboard has to fit. */
export const restaurantSettings = {
  /** Also how a restaurant stored before the switches existed reads. */
  restaurant: { type: "restaurant", tablesEnabled: true, pickupEnabled: false, onlinePickupPaused: false },
  imbiss: { type: "imbiss", tablesEnabled: false, pickupEnabled: true, onlinePickupPaused: false },
  both: { type: "restaurant", tablesEnabled: true, pickupEnabled: true, onlinePickupPaused: false },
} satisfies Record<string, RestaurantSettings>;

/** The API's refusal while a table session is `open` or `paying`. */
export const tablesInUseError = {
  code: "TABLES_IN_USE",
  message: "Close every open table before switching tables off",
};
