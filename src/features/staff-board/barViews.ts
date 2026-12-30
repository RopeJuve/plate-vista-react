import type { RestaurantSettings } from "../../shared/restaurant-settings/restaurantSettings";

/** The tabs of the staff home screen: the tables, the Pickups, and the order rail. */
export type BarView = "tables" | "pickups" | "orders";

/** What this restaurant's staff can look at. Pickups placed before the switch went off still have to be handed over. */
export const barViews = (
  { tablesEnabled, pickupEnabled }: RestaurantSettings,
  hasOpenPickups: boolean
): BarView[] => {
  const views: BarView[] = [];
  if (tablesEnabled) {
    views.push("tables");
  }
  if (pickupEnabled || hasOpenPickups) {
    views.push("pickups");
  }
  return [...views, "orders"];
};

/** The tab to show: the one asked for, or else what this kind of restaurant mostly does. */
export const chosenView = (asked: string | null, views: BarView[], { type, pickupEnabled }: RestaurantSettings): BarView => {
  const found = views.find((view) => view === asked);
  if (found) {
    return found;
  }
  return type === "imbiss" && pickupEnabled ? "pickups" : views[0];
};
