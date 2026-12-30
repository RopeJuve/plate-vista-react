import api from "../../shared/api/client";
import type { PickupAvailability, PickupCheckout, StartPickupBody } from "./types";

/** A guest on a bad connection hears that it failed, and can press again, instead of waiting for ever. */
const START_TIMEOUT_MS = 30_000;

const restaurantPath = (slug: string) => `/r/${encodeURIComponent(slug)}`;

/** Whether this restaurant takes online Pickups now. Rejects with 404 when there is no such restaurant. */
export const fetchPickupAvailability = async (slug: string, signal?: AbortSignal) =>
  (await api.get<PickupAvailability>(`${restaurantPath(slug)}/pickup`, { signal, skipErrorToast: true })).data;

/** Starts a Pickup, or finds the one this `clientOrderId` started before. Callers show their own errors. */
export const startPickup = async (slug: string, body: StartPickupBody) =>
  (
    await api.post<PickupCheckout>(`${restaurantPath(slug)}/pickups`, body, {
      skipErrorToast: true,
      timeout: START_TIMEOUT_MS,
    })
  ).data;
