import api from "../../services/api";
import type { RestaurantSettings } from "./restaurantSettings";

/** Any staff member may read them. A failure is handled by the provider, so no toast. */
export const fetchSettings = async () =>
  (await api.get<RestaurantSettings>("/restaurant/settings", { skipErrorToast: true })).data;

/** Owner and admin only. Send just what changes; the answer holds all settings. */
export const changeSettings = async (change: Partial<RestaurantSettings>) =>
  (await api.patch<RestaurantSettings>("/restaurant/settings", change, { skipErrorToast: true })).data;
