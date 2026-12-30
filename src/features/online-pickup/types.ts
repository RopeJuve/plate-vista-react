import type { OrderCreateItemInput } from "../../shared/realtime/protocol";

/**
 * Ordering ahead over HTTP, without a table: `docs/payments-contract.md` → "Online Pickups"
 * in plate-vista-api. Public, so none of these requests carries a token.
 */

/** Why a guest cannot start an online Pickup now. The API may add reasons, so treat an unknown one as "not now". */
export type PickupUnavailableReason = "PICKUP_DISABLED" | "ONLINE_PAYMENT_UNAVAILABLE";

/** `GET /r/:slug/pickup` */
export interface PickupAvailability {
  available: boolean;
  /** Null when available. */
  reason: PickupUnavailableReason | (string & {}) | null;
}

/** Body of `POST /r/:slug/pickups`. */
export interface StartPickupBody {
  /** One per attempt: sending it again answers the same Pickup, never a second one. */
  clientOrderId: string;
  /** 1–60 characters. */
  guestName: string;
  items: OrderCreateItemInput[];
}

/** `POST /r/:slug/pickups` → 201 (new) or 200 (the same clientOrderId again). */
export type PickupCheckout = {
  /** 32 hex characters: the only key to this Pickup. */
  pickupToken: string;
  /** What the guest is charged, from the server's own prices. */
  totalCents: number;
} & (
  | { paid: false; /** Stripe Checkout */ url: string; expiresAt: string }
  /** The Pickup of a repeated clientOrderId was paid meanwhile. */
  | { paid: true; url: null; expiresAt: null }
);

export type StartPickupErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "PICKUP_DISABLED"
  | "OUT_OF_STOCK"
  | "ONLINE_PAYMENT_UNAVAILABLE"
  | "SESSION_CLOSED"
  | "BILL_EMPTY"
  | "PAYMENT_PROVIDER_ERROR"
  | "RATE_LIMITED";

export interface StartPickupErrorBody {
  code: StartPickupErrorCode | (string & {});
  message?: string;
  details?: {
    /** VALIDATION: what is wrong, by field (`guestName`, `items.0.notes`). */
    fields?: Record<string, string>;
    /** OUT_OF_STOCK: every item that is sold out or no longer on the menu. */
    productIds?: string[];
  };
}

/** What the API accepts as a guest's name, after trimming. */
export const MAX_GUEST_NAME = 60;
