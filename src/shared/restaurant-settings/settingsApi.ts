import api from "../../services/api";
import type { RestaurantSettings } from "./restaurantSettings";

/** After this the provider asks again, instead of waiting for an answer that won't come. */
const TIMEOUT_MS = 15_000;

/** Any staff member may read them. A failure is handled by the provider, so no toast. */
export const fetchSettings = async () =>
  (await api.get<RestaurantSettings>("/restaurant/settings", { skipErrorToast: true, timeout: TIMEOUT_MS })).data;

/** Owner and admin only. Send just what changes; the answer holds all settings. */
export const changeSettings = async (change: Partial<RestaurantSettings>) =>
  (await api.patch<RestaurantSettings>("/restaurant/settings", change, { skipErrorToast: true })).data;
