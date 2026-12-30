import api from "../../shared/api/client";
import { fetchWsTicket } from "../../shared/api/wsTicket";
import type { PickupAvailability, PickupCheckout, PickupStatus, StartPickupBody } from "./types";

/** A guest on a bad connection hears that it failed, and can press again, instead of waiting for ever. */
const START_TIMEOUT_MS = 30_000;

/** While it waits for the payment the server asks Stripe first, so this can take a moment. */
const STATUS_TIMEOUT_MS = 15_000;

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

const pickupPath = (pickupToken: string) => `/pickups/${encodeURIComponent(pickupToken)}`;

/** Where a Pickup stands, also after it is over. Rejects with 404 when there is none behind this link. */
export const fetchPickupStatus = async (pickupToken: string, signal?: AbortSignal) =>
  (
    await api.get<PickupStatus>(pickupPath(pickupToken), {
      signal,
      skipErrorToast: true,
      timeout: STATUS_TIMEOUT_MS,
    })
  ).data;

/**
 * A ticket to follow one Pickup live. The read-only guest token it takes is asked for each time and
 * never stored, so it can't run out here or take the place of a table's or a staff member's token.
 */
export const fetchPickupTicket = async (pickupToken: string) => {
  const { data } = await api.post<{ token: string }>(`${pickupPath(pickupToken)}/guest-token`, undefined, {
    skipErrorToast: true,
  });
  return fetchWsTicket(data.token);
};
