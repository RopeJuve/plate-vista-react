import type { OrderCreateItemInput, OrderStatus, Station } from "../../shared/realtime/protocol";
import type { CheckoutKind, StripeFields } from "../../shared/api/checkout";

/**
 * Ordering ahead over HTTP, without a table: `docs/payments-contract.md` → "Online Pickups"
 * in plate-vista-api. Public, so none of these requests carries a token.
 */

/** Why a guest cannot start an online Pickup now. The API may add reasons, so treat an unknown one as "not now". */
export type PickupUnavailableReason =
  | "PICKUP_DISABLED"
  /** The server is not set up for Pickups yet. */
  | "PICKUP_UNAVAILABLE"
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
  /** Hosted when left out. A repeat keeps the kind the Pickup was started with. */
  checkout?: CheckoutKind;
}

/** `POST /r/:slug/pickups` → 201 (new) or 200 (the same clientOrderId again). `PickupCheckout` in the contract. */
export type StartedPickup = {
  /** 32 hex characters: the only key to this Pickup. */
  pickupToken: string;
  /** What the guest is charged, from the server's own prices. */
  totalCents: number;
} & (
  | {
      paid: false;
      /** Stripe's page, or this Pickup's own Checkout page in this app. */
      url: string;
      expiresAt: string;
      /** Only when the request said `in_app`; null when the Checkout that runs is a hosted one. */
      stripeFields?: StripeFields | null;
    }
  /** The Pickup of a repeated clientOrderId was paid meanwhile. */
  | { paid: true; url: null; expiresAt: null; stripeFields?: null }
);

export type StartPickupErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "PICKUP_DISABLED"
  /** The server is not set up for Pickups yet. */
  | "PICKUP_UNAVAILABLE"
  | "ONLINE_PICKUP_PAUSED"
  | "RESTAURANT_CLOSED"
  | "OUT_OF_STOCK"
  | "ONLINE_PAYMENT_UNAVAILABLE"
  | "SESSION_CLOSED"
  /** This clientOrderId's payment is still being processed: another id could charge twice. */
  | "BILL_PAYING_ONLINE"
  | "BILL_EMPTY"
  | "PAYMENT_PROVIDER_ERROR"
  /** Only for an in-app Checkout: the server can't show Stripe's fields. */
  | "STRIPE_NOT_CONFIGURED"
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

export interface PickupStatusItem {
  title: string;
  /** As it was paid, like `lineTotalCents`. */
  quantity: number;
  /** How many of `quantity` the guest will not be handed. */
  refundedQuantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  notes: string;
  station: Station;
}

/** Money of a paid Pickup that was given back. */
export interface PickupRefund {
  amountCents: number;
  refundedAt: string;
  /** Opens `GET /refund-receipts/:receiptToken`. */
  receiptToken: string;
}

/** `GET /pickups/:pickupToken`: "Following a Pickup" in the payments contract. */
export interface PickupStatus {
  /** `awaiting_payment` and `abandoned`: not paid, so nothing was ordered. Else the order's own status. */
  status: "awaiting_payment" | "abandoned" | OrderStatus;
  /** Null until it is paid. */
  pickupNumber: number | null;
  /** Null once it was deleted, 30 days after the Pickup closed. */
  guestName: string | null;
  items: PickupStatusItem[];
  tickets: { station: Station; status: OrderStatus }[];
  rev: number;
  /** The order's own, so without what was refunded. What was paid is the sum of the items. */
  totalCents: number;
  /** Null until it is paid. */
  receiptToken: string | null;
  /** The sum of `refunds`. */
  refundedCents: number;
  /** Oldest first. One whose money came back from the guest's bank is not in it, but its items stay refunded. */
  refunds: PickupRefund[];
  /** Set once the Pickup is over. */
  closedAt: string | null;
  latePaymentRefund: LatePaymentRefund | null;
}
