import type { OrderCreateItemInput } from "../../shared/realtime/protocol";

/**
 * Ordering ahead over HTTP, without a table: `docs/payments-contract.md` → "Online Pickups"
 * in plate-vista-api. Public, so none of these requests carries a token.
 */

/** Why a guest cannot start an online Pickup now. The API may add reasons, so treat an unknown one as "not now". */
export type PickupUnavailableReason =
  | "PICKUP_DISABLED"
  | "ONLINE_PAYMENT_UNAVAILABLE"
  | "ONLINE_PICKUP_PAUSED"
  | "RESTAURANT_CLOSED";

/** `GET /r/:slug/pickup` */
export interface PickupAvailability {
  available: boolean;
  /** Null when available. */
  reason: PickupUnavailableReason | (string & {}) | null;
  /** ISO instant. Only with RESTAURANT_CLOSED, and even then it may be null. */
  nextOpensAt: string | null;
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
  | "ONLINE_PICKUP_PAUSED"
  | "RESTAURANT_CLOSED"
  | "OUT_OF_STOCK"
  | "ONLINE_PAYMENT_UNAVAILABLE"
  | "SESSION_CLOSED"
  /** This clientOrderId's payment is still being processed: another id could charge twice. */
  | "BILL_PAYING_ONLINE"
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
    /** RESTAURANT_CLOSED: as in `PickupAvailability`. */
    nextOpensAt?: string | null;
    /** RATE_LIMITED: when the same clientOrderId can be sent again. */
    retryAfterMs?: number;
  };
}

/** Money that arrived after the Pickup was abandoned, and was given back in full. */
export type LatePaymentRefund = { amountCents: number; refundedAt: string };

/** `POST /pickups/:pickupToken/cancel`: where the Pickup stands once the guest gives up paying. */
export interface PickupCancellation {
  /** True: the payment went through first, so the order is placed. False: abandoned, nothing was ordered. */
  paid: boolean;
  latePaymentRefund: LatePaymentRefund | null;
}

/** What the API accepts as a guest's name, after trimming. */
export const MAX_GUEST_NAME = 60;
