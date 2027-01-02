import api from "../../shared/api/client";
import { fetchWsTicket } from "../../shared/api/wsTicket";
import type { RunningCheckout } from "../../shared/api/checkout";
import type {
  PickupAvailability,
  PickupCancellation,
  PickupCheckout,
  PickupStatus,
  StartPickupBody,
} from "./types";

/** A guest on a bad connection hears that it failed, and can press again, instead of waiting for ever. */
const PAYMENT_TIMEOUT_MS = 30_000;

/** While it waits for the payment the server asks Stripe first, so this can take a moment. */
const STATUS_TIMEOUT_MS = 15_000;

const restaurantPath = (slug: string) => `/r/${encodeURIComponent(slug)}`;

const pickupEndpoint = (pickupToken: string) => `/pickups/${encodeURIComponent(pickupToken)}`;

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
    await api.post<PickupCancellation>(`${pickupEndpoint(pickupToken)}/cancel`, undefined, {
      skipErrorToast: true,
      timeout: PAYMENT_TIMEOUT_MS,
    })
  ).data;

/** Where a Pickup stands, also after it is over. Rejects with 404 when there is none behind this link. */
export const fetchPickupStatus = async (pickupToken: string, signal?: AbortSignal) =>
  (
    await api.get<PickupStatus>(pickupEndpoint(pickupToken), {
      signal,
      skipErrorToast: true,
      timeout: STATUS_TIMEOUT_MS,
    })
  ).data;

/** The Checkout that is running for a Pickup, if any. Only reads: it never starts or ends one. */
export const fetchPickupCheckout = async (pickupToken: string, signal?: AbortSignal) =>
  (
    await api.get<RunningCheckout>(`${pickupEndpoint(pickupToken)}/checkout`, {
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
  const { data } = await api.post<{ token: string }>(`${pickupEndpoint(pickupToken)}/guest-token`, undefined, {
    skipErrorToast: true,
  });
  return fetchWsTicket(data.token);
};
