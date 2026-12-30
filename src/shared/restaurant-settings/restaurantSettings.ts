export const RESTAURANT_TYPES = ["restaurant", "imbiss"] as const;

/** What kind of business it is. It sets defaults and wording; the switches decide what is possible. */
export type RestaurantType = (typeof RESTAURANT_TYPES)[number];

/** GET and PATCH /restaurant/settings. */
export type RestaurantSettings = {
  type: RestaurantType;
  tablesEnabled: boolean;
  pickupEnabled: boolean;
  /** Stops guests from starting online Pickups, and nothing else, until someone changes it back. */
  onlinePickupPaused: boolean;
};

/** How a restaurant without these fields reads, and what the app assumes when it cannot load them. */
export const DEFAULT_SETTINGS: RestaurantSettings = {
  type: "restaurant",
  tablesEnabled: true,
  pickupEnabled: false,
  onlinePickupPaused: false,
};
