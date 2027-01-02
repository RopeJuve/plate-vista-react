import type { PaymentReport } from "./paymentReport";
import type { CheckoutSlipContent, RunningCheckout, StripeFields } from "./types";

/**
 * Where a guest stands on the Checkout page. The server's answer decides every stage; what Stripe's
 * fields report, a clock or a guest going back only says when to ask it, or that there is something to
 * wait for.
 */
export type OpenCheckout = {
  stage: "open";
  slip: CheckoutSlipContent;
  totalCents: number;
  expiresAt: string;
  stripeFields: StripeFields;
  fieldsReady: boolean;
  /** Stripe's fields didn't load, which may be because the payment is over. */
  fieldsFailed: boolean;
  canPay: boolean;
  /** `checking`: something didn't work, and the server is asked whether the guest can go on. */
  activity: "paying" | "checking" | null;
  /** The guest tried to pay, and nobody has said yet that it didn't work. */
  tried: boolean;
  /** Why the last try didn't work. */
  message: string;
};

/** What this page knew of the payment before it had to ask again; null when it has only just been opened. */
type Seen = Pick<OpenCheckout, "expiresAt" | "tried"> | null;

export type CheckoutState =
  | { stage: "loading"; seen: Seen }
  | OpenCheckout
  /** It was started on Stripe's hosted page, and goes on there. */
  | { stage: "hosted"; url: string }
  | { stage: "confirming" }
  /** `receiptToken`: of a table's bill, when it was read along. */
  | { stage: "paid"; receiptToken?: string }
  /** Paid by someone else, or in another tab, while the guest had the fields in front of them. */
  | { stage: "alreadyPaid"; receiptToken?: string }
  | { stage: "expired" }
  /** Cancelled by someone else, or in another tab, while the guest had the fields in front of them. */
  | { stage: "stopped" }
  | { stage: "none" }
  | { stage: "over" }
  | { stage: "notFound" }
  /** The guest goes back, and the server is asked to cancel the payment. */
  | { stage: "leaving"; seen: Seen }
  | { stage: "cancelled" }
  /**
   * `notLoaded`: only Stripe's fields are missing. `unsure`: the server couldn't be asked, and the guest
   * may have paid. `notCancelled`: the same, after they went back.
   */
  | { stage: "failed"; why: "notLoaded" | "unsure" | "notCancelled"; seen: Seen };

export type CheckoutAnswer = {
  running: RunningCheckout;
  slip: CheckoutSlipContent;
  /**
   * When what this guest was paying ended, for telling a stopped payment from one whose time ran out.
   * Null when it is not over, or when the server doesn't say.
   */
  endedAt: string | null;
  /** Staff closed the table: there is no bill to go back to, so how the payment ended no longer matters. */
  visitOver?: boolean;
  /** The receipt of a paid bill. A Pickup has its own page instead. */
  receiptToken?: string;
};

/** What the server made of a guest going back. `failed`: it didn't say. */
export type CancelOutcome = "cancelled" | "confirming" | "paid" | "over" | "notFound" | "failed";

export type CheckoutEvent =
  | ({ type: "answered" } & CheckoutAnswer)
  | { type: "readFailed"; notFound: boolean }
  | { type: "reported"; report: PaymentReport }
  | { type: "retried" }
  | { type: "wentBack" }
  | { type: "cancelAnswered"; outcome: CancelOutcome };

export const OPENING: CheckoutState = { stage: "loading", seen: null };

const NO_REASON = "That payment didn't go through. Check your details, or pay another way.";

/** The page lost sight of a try, as with a lost connection, and the payment turned out to be still open. */
const NOT_CHARGED = "That payment didn't go through, and you haven't been charged. You can try again.";

/** Stripe keeps whole seconds, so a payment may end up to one second before the time we were given. */
const ROUNDING_MS = 1_000;

const seenOf = (state: CheckoutState): Seen => {
  if (state.stage === "open") {
    return { expiresAt: state.expiresAt, tried: state.tried };
  }
  return "seen" in state ? state.seen : null;
};

const timeRanOut = (expiresAt: string, endedAt: string | null) =>
  endedAt !== null && Date.parse(endedAt) >= Date.parse(expiresAt) - ROUNDING_MS;

const answered = (state: CheckoutState, { running, slip, endedAt, receiptToken, visitOver }: CheckoutAnswer): CheckoutState => {
  const seen = seenOf(state);
  if (running.state === "paid") {
    return { stage: seen && !seen.tried ? "alreadyPaid" : "paid", ...(receiptToken && { receiptToken }) };
  }
  // A Pickup is over then; a table's bill is open again, with no payment running.
  const ended = running.state === "over" ? !visitOver : running.state === "none" && endedAt !== null;
  if (ended && seen) {
    return { stage: timeRanOut(seen.expiresAt, endedAt) ? "expired" : "stopped" };
  }
  if (running.state !== "open") {
    return { stage: running.state };
  }
  const { url, expiresAt, totalCents, stripeFields } = running.checkout;
  if (!stripeFields) {
    return { stage: "hosted", url };
  }
  if (state.stage === "open" && state.stripeFields.clientSecret === stripeFields.clientSecret) {
    if (state.activity !== "checking") {
      return state;
    }
    return state.fieldsFailed
      ? { stage: "failed", why: "notLoaded", seen: { expiresAt, tried: false } }
      : // The fields stay as the guest filled them in.
        { ...state, activity: null, tried: false, message: state.message || (state.tried ? NO_REASON : "") };
  }
  return {
    stage: "open",
    slip,
    totalCents,
    expiresAt,
    stripeFields,
    fieldsReady: false,
    fieldsFailed: false,
    canPay: false,
    activity: null,
    tried: false,
    message: state.stage !== "open" && seen?.tried ? NOT_CHARGED : "",
  };
};

const reported = (state: OpenCheckout, report: PaymentReport): CheckoutState => {
  switch (report.type) {
    case "ready":
      return { ...state, fieldsReady: true };
    case "canPay":
      return { ...state, canPay: report.canPay };
    case "paying":
      return { ...state, activity: "paying", tried: true, message: "" };
    case "failed":
      return { ...state, activity: "checking", message: report.message };
    case "expired":
      return { ...state, activity: "checking" };
    case "complete":
      return { stage: "confirming" };
    case "loadFailed":
      return { ...state, activity: "checking", fieldsFailed: true };
  }
};

const readFailed = (state: CheckoutState, notFound: boolean): CheckoutState => {
  if (notFound) {
    return { stage: "notFound" };
  }
  const onlyFields = state.stage === "open" && state.fieldsFailed && !state.tried;
  return { stage: "failed", why: onlyFields ? "notLoaded" : "unsure", seen: seenOf(state) };
};

/** Another answer can still change what the page shows. Once the guest goes back, only that one counts. */
const isUndecided = ({ stage }: CheckoutState) => stage === "loading" || stage === "open" || stage === "failed";

export const checkoutReducer = (state: CheckoutState, event: CheckoutEvent): CheckoutState => {
  switch (event.type) {
    case "answered":
      return isUndecided(state) ? answered(state, event) : state;
    case "readFailed":
      return isUndecided(state) ? readFailed(state, event.notFound) : state;
    case "reported":
      // A late report from fields that are gone changes nothing.
      return state.stage === "open" ? reported(state, event.report) : state;
    case "retried":
      if (state.stage === "failed" && state.why === "notCancelled") {
        return { stage: "leaving", seen: state.seen };
      }
      return isUndecided(state) ? { stage: "loading", seen: seenOf(state) } : state;
    case "wentBack":
      return isUndecided(state) ? { stage: "leaving", seen: seenOf(state) } : state;
    case "cancelAnswered":
      if (state.stage !== "leaving") {
        return state;
      }
      return event.outcome === "failed"
        ? { stage: "failed", why: "notCancelled", seen: state.seen }
        : { stage: event.outcome };
  }
};

/** The page waits for the server to say where the payment stands. */
export const needsAnswer = (state: CheckoutState) =>
  state.stage === "loading" || (state.stage === "open" && state.activity === "checking");

/** The server is asked from time to time, as the payment may end, or be paid, without this page hearing of it. */
export const isWatched = (state: CheckoutState) =>
  (state.stage === "open" && state.activity !== "checking") || (state.stage === "failed" && state.why === "unsure");

/**
 * A guest who goes back from here gives up paying, so the server is asked to cancel. If it couldn't be
 * reached for that, they may leave anyway: the payment ends by itself.
 */
export const endsByGoingBack = (state: CheckoutState) =>
  state.stage === "leaving" || (isUndecided(state) && !(state.stage === "failed" && state.why === "notCancelled"));

/** Until when the guest can pay, as far as this page has heard. */
export const payableUntil = (state: CheckoutState) => seenOf(state)?.expiresAt ?? null;
