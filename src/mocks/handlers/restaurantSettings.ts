import { http, HttpResponse } from "msw";
import { RESTAURANT_TYPES, type RestaurantSettings } from "../../shared/restaurant-settings/restaurantSettings";
import { restaurantSettings } from "../fixtures/restaurantSettings";
import { apiPaths } from "./paths";

/** At least one of these stays on. */
const WAYS_TO_ORDER = ["tablesEnabled", "pickupEnabled"] as const;
const SWITCHES = [...WAYS_TO_ORDER, "onlinePickupPaused"] as const;
const KEEP_ONE_ON = "Keep tables or pickup switched on";

const validation = (fields: Record<string, string>) =>
  HttpResponse.json({ code: "VALIDATION", message: Object.values(fields)[0], details: { fields } }, { status: 400 });

const wrongFields = (change: Partial<Record<keyof RestaurantSettings, unknown>>) => {
  const fields: Record<string, string> = {};
  if (change.type !== undefined && !RESTAURANT_TYPES.some((type) => type === change.type)) {
    fields.type = "Type must be restaurant or imbiss";
  }
  SWITCHES.filter((name) => change[name] !== undefined && typeof change[name] !== "boolean").forEach((name) => {
    fields[name] = "Must be on or off";
  });
  return fields;
};

/** GET and PATCH that remember each change, starting from `initial`. */
export const settingsHandlers = (initial: RestaurantSettings = restaurantSettings.restaurant) => {
  let settings = initial;
  return [
    http.get(apiPaths.settings, () => HttpResponse.json<RestaurantSettings>(settings)),
    http.patch(apiPaths.settings, async ({ request }) => {
      const { type, tablesEnabled, pickupEnabled, onlinePickupPaused } = (await request.json()) as Partial<RestaurantSettings>;
      const change = Object.fromEntries(
        Object.entries({ type, tablesEnabled, pickupEnabled, onlinePickupPaused }).filter(([, value]) => value !== undefined)
      );
      const wrong = wrongFields(change);
      if (Object.keys(wrong).length) {
        return validation(wrong);
      }
      const after = { ...settings, ...change };
      if (!after.tablesEnabled && !after.pickupEnabled) {
        const switchedOff = WAYS_TO_ORDER.filter((name) => change[name] === false);
        return validation(Object.fromEntries(switchedOff.map((name) => [name, KEEP_ONE_ON])));
      }
      settings = after;
      return HttpResponse.json<RestaurantSettings>(settings);
    }),
  ];
};
