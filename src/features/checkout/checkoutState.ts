import type { PaymentReport } from "./paymentReport";
import type { CheckoutSlipContent, RunningCheckout, StripeFields } from "./types";

/**
 * Where a guest stands on the Checkout page. The server's answer decides every stage; what Stripe's
 * fields report only says when to ask it again, or that there is something to wait for.
 */
export type OpenCheckout = {
  stage: "open";
  slip: CheckoutSlipContent;
  totalCents: number;
  expiresAt: string;
  stripeFields: StripeFields;
  fieldsReady: boolean;
  canPay: boolean;
  /** `checking`: a payment didn't go through, and the server is asked whether the guest can try again. */
  activity: "paying" | "checking" | null;
  /** Why the last try didn't work. */
  message: string;
};

export type CheckoutState =
  | { stage: "loading" }
  | OpenCheckout
  /** It was started on Stripe's hosted page, and goes on there. */
  | { stage: "hosted"; url: string }
  | { stage: "confirming" }
  | { stage: "paid" }
  | { stage: "expired" }
  | { stage: "none" }
  | { stage: "over" }
  | { stage: "notFound" }
  /** `unsure`: the server couldn't be asked, and the guest may have paid. Otherwise only Stripe's fields are missing. */
  | { stage: "failed"; unsure: boolean };

export type CheckoutAnswer = { running: RunningCheckout; slip: CheckoutSlipContent };

export type CheckoutEvent =
  | ({ type: "answered" } & CheckoutAnswer)
  | { type: "readFailed"; notFound: boolean }
  | { type: "reported"; report: PaymentReport }
  | { type: "retried" };

const NO_REASON = "That payment didn't go through. Check your details, or pay another way.";

const answered = (state: CheckoutState, { running, slip }: CheckoutAnswer): CheckoutState => {
  if (running.state !== "open") {
    return { stage: running.state };
  }
  const { url, expiresAt, totalCents, stripeFields } = running.checkout;
  if (!stripeFields) {
    return { stage: "hosted", url };
  }
  if (state.stage === "open" && state.stripeFields.clientSecret === stripeFields.clientSecret) {
    // The fields stay as the guest filled them in.
    return { ...state, activity: null, message: state.message || NO_REASON };
  }
  return {
    stage: "open",
    slip,
    totalCents,
    expiresAt,
    stripeFields,
    fieldsReady: false,
    canPay: false,
    activity: null,
    message: "",
  };
};

const reported = (state: OpenCheckout, report: PaymentReport): CheckoutState => {
  switch (report.type) {
    case "ready":
      return { ...state, fieldsReady: true };
    case "canPay":
      return { ...state, canPay: report.canPay };
    case "paying":
      return { ...state, activity: "paying", message: "" };
    case "failed":
      return { ...state, activity: "checking", message: report.message };
    case "expired":
      return { ...state, activity: "checking" };
    case "complete":
      return { stage: "confirming" };
    case "loadFailed":
      return { stage: "failed", unsure: state.activity !== null };
  }
};

export const checkoutReducer = (state: CheckoutState, event: CheckoutEvent): CheckoutState => {
  switch (event.type) {
    case "answered":
      return answered(state, event);
    case "readFailed":
      return event.notFound ? { stage: "notFound" } : { stage: "failed", unsure: true };
    case "reported":
      // A late report from fields that are gone changes nothing.
      return state.stage === "open" ? reported(state, event.report) : state;
    case "retried":
      return { stage: "loading" };
  }
};

/** The page waits for the server to say where the payment stands. */
export const needsAnswer = (state: CheckoutState) =>
  state.stage === "loading" || (state.stage === "open" && state.activity === "checking");
