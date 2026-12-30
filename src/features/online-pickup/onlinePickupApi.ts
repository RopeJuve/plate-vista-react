import api from "../../shared/api/client";
import type { PickupAvailability, PickupCancellation, PickupCheckout, StartPickupBody } from "./types";

/** A guest on a bad connection hears that it failed, and can press again, instead of waiting for ever. */
const PAYMENT_TIMEOUT_MS = 30_000;

const restaurantPath = (slug: string) => `/r/${encodeURIComponent(slug)}`;

/** Whether this restaurant takes online Pickups now. Rejects with 404 when there is no such restaurant. */
export const fetchPickupAvailability = async (slug: string, signal?: AbortSignal) =>
  (await api.get<PickupAvailability>(`${restaurantPath(slug)}/pickup`, { signal, skipErrorToast: true })).data;

/** Starts a Pickup, or finds the one this `clientOrderId` started before. Callers show their own errors. */
export const startPickup = async (slug: string, body: StartPickupBody) =>
  (
    await api.post<PickupCheckout>(`${restaurantPath(slug)}/pickups`, body, {
      skipErrorToast: true,
      timeout: PAYMENT_TIMEOUT_MS,
    })
  ).data;

/**
 * The guest gives up paying. Safe to repeat: it ends a Pickup that is still waiting for its payment, and
 * answers where one that is paid or over stands. To only read the status, don't use this.
 */
export const cancelPickup = async (pickupToken: string) =>
  (
    await api.post<PickupCancellation>(`/pickups/${encodeURIComponent(pickupToken)}/cancel`, undefined, {
      skipErrorToast: true,
      timeout: PAYMENT_TIMEOUT_MS,
    })
  ).data;
