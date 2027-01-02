import type { StripeFields } from "../../shared/api/checkout";

/** What Stripe's fields tell the page, in our own words. None of it says that something is paid: only the server does. */
export type PaymentReport =
  /** The fields can be filled in. */
  | { type: "ready" }
  /** Whether everything Stripe needs is filled in. */
  | { type: "canPay"; canPay: boolean }
  /** The guest pressed our button, or confirmed in their wallet. */
  | { type: "paying" }
  /** Declined, or not known how it went. `message` is for the guest, and empty when Stripe gave no reason. */
  | { type: "failed"; message: string }
  | { type: "complete" }
  | { type: "expired" }
  | { type: "loadFailed" };

export type PaymentFieldsProps = {
  fields: StripeFields;
  /** What the page says the guest pays. Fields that would charge anything else are reported as `loadFailed`. */
  totalCents: number;
  onReport: (report: PaymentReport) => void;
};

/** For our own pay button. How it went comes as a report. */
export type PaymentFieldsHandle = { pay: () => void };
