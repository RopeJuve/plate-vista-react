/** `docs/payments-contract.md` → "The Checkout: hosted or in the app" in plate-vista-api. */

/** Stripe's own page, or ours with Stripe's fields in it. */
export type CheckoutKind = "hosted" | "in_app";

/** What Stripe's browser library needs to show its fields. Never log it or put it in an address. */
export interface StripeFields {
  clientSecret: string;
  /** The restaurant's Payout Account. */
  stripeAccountId: string;
  publishableKey: string;
}

/** `GET /pickups/:pickupToken/checkout` and `GET /sessions/:id/online-payment`. Reading it changes nothing. */
export type RunningCheckout =
  | {
      state: "open";
      checkout: {
        url: string;
        expiresAt: string;
        totalCents: number;
        /** Null for a hosted one: go to `url`. */
        stripeFields: StripeFields | null;
      };
    }
  /** `confirming`: finished on Stripe, and the Payment is not recorded yet. `over`: nothing can be paid here any more. */
  | { state: "confirming" | "expired" | "paid" | "none" | "over"; checkout: null };

/** What the guest pays for, as it is printed on the Checkout's slip. */
export type CheckoutSlipContent = {
  /** Whose it is, such as "Pickup for Mira". */
  owner: string;
  lines: { title: string; quantity: number; notes: string; lineTotalCents: number }[];
};
