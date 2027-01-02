import type { PaymentReport } from "./paymentReport";
import type { RunningCheckout, StripeFields } from "../../shared/api/checkout";
import type { CheckoutSlipContent } from "./types";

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
  /**
   * The server calls the time over, but nobody has settled how the payment ended: Stripe may not have been
   * asked, so the guest may have paid. Going back asks, and a start that is repeated does too.
   */
  | { stage: "timeUp"; seen: Seen }
  /** The time ran out, and the payment ended unpaid. */
  | { stage: "expired" }
  /** Cancelled by someone else, or in another tab, while the guest had the fields in front of them. */
  | { stage: "stopped" }
  | { stage: "none" }
  /** Someone else finished paying, and the Payment is not recorded yet: nobody can pay, and nothing is paid. */
  | { stage: "beingConfirmed"; seen: Seen }
  /** Staff took the payment away, and what they do instead is about to arrive. `since`: when this page heard. */
  | { stage: "settling"; since: number; seen: Seen }
  /** The payment was finished, and the money never came, as with a bank debit that fails. */
  | { stage: "paymentFailed" }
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

/** Why a payment ended without the bill being paid. `staff`: they take the money themselves, or close the table. */
export type PaymentEnd = "stopped" | "expired" | "failed" | "staff";

export type CheckoutAnswer = {
  running: RunningCheckout;
  slip: CheckoutSlipContent;
  /**
   * When what this guest was paying ended, for telling a stopped payment from one whose time ran out.
   * Null when it is not over, or when the server doesn't say.
   */
  endedAt: string | null;
  /** Why it ended, when that was heard. It wins over working it out from `endedAt`. */
  endedBy?: PaymentEnd | null;
  /** The bill was paid to the staff, so not by this guest, whatever they tried. */
  paidToStaff?: boolean;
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

/** What staff do after they took a payment away follows at once. Without it, they only stopped the payment. */
const SETTLE_MS = 6_000;

const seenOf = (state: CheckoutState): Seen => {
  if (state.stage === "open") {
    return { expiresAt: state.expiresAt, tried: state.tried };
  }
  return "seen" in state ? state.seen : null;
};

const timeRanOut = (expiresAt: string, endedAt: string | null) =>
  endedAt !== null && Date.parse(endedAt) >= Date.parse(expiresAt) - ROUNDING_MS;

/** The payment that ran is over, and the bill is not paid. */
const ended = (state: CheckoutState, expiresAt: string, { endedAt, endedBy }: CheckoutAnswer): CheckoutState => {
  if (state.stage === "failed" && state.why === "notCancelled") {
    // What the guest had asked for; only the answer didn't arrive.
    return { stage: "cancelled" };
  }
  if (state.stage === "settling" || endedBy === "staff") {
    const now = Date.parse(endedAt ?? "");
    const since = state.stage === "settling" ? state.since : now;
    if (!(now - since < SETTLE_MS)) {
      return { stage: "stopped" };
    }
    return state.stage === "settling" ? state : { stage: "settling", since, seen: seenOf(state) };
  }
  if (endedBy === "failed" || (!endedBy && state.stage === "beingConfirmed")) {
    return { stage: "paymentFailed" };
  }
  return { stage: endedBy ?? (timeRanOut(expiresAt, endedAt) ? "expired" : "stopped") };
};

/** The page has to stay as it is although the server calls the payment it knows `open`. */
const staysAsItIs = (state: CheckoutState, expiresAt: string) => {
  const samePayment = seenOf(state)?.expiresAt === expiresAt;
  if (state.stage === "failed") {
    return state.why === "notCancelled" || (state.why === "notLoaded" && samePayment);
  }
  return state.stage === "beingConfirmed" && samePayment;
};

const answered = (state: CheckoutState, answer: CheckoutAnswer): CheckoutState => {
  const { running, slip, endedAt, receiptToken, paidToStaff, visitOver } = answer;
  const seen = seenOf(state);
  if (running.state === "paid") {
    const byOthers = seen && (!seen.tried || paidToStaff);
    return { stage: byOthers ? "alreadyPaid" : "paid", ...(receiptToken && { receiptToken }) };
  }
  // A Pickup is over then; a table's bill is open again, with no payment running.
  const isEnded = running.state === "over" ? !visitOver : running.state === "none" && endedAt !== null;
  if (isEnded && seen) {
    return ended(state, seen.expiresAt, answer);
  }
  if (running.state === "confirming" && seen && !seen.tried) {
    return state.stage === "beingConfirmed" ? state : { stage: "beingConfirmed", seen };
  }
  if (running.state === "expired") {
    // Without Stripe's word, the server calls a finished payment expired once its time is up.
    return state.stage === "beingConfirmed" ? state : { stage: "timeUp", seen };
  }
  if (running.state !== "open") {
    return { stage: running.state };
  }
  const { url, expiresAt, totalCents, stripeFields } = running.checkout;
  if (staysAsItIs(state, expiresAt)) {
    return state;
  }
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

/** The page has said that the payment is over. The bill may still be paid, or the table closed. */
const answeredAfterwards = (state: CheckoutState, { running, receiptToken, visitOver }: CheckoutAnswer): CheckoutState => {
  if (running.state === "paid") {
    return { stage: "alreadyPaid", ...(receiptToken && { receiptToken }) };
  }
  return running.state === "over" && visitOver ? { stage: "over" } : state;
};

/** The payment whose time is up is settled once the server has none any more, or runs another one. */
const answeredWhenTimeIsUp = (
  state: Extract<CheckoutState, { stage: "timeUp" }>,
  answer: CheckoutAnswer
): CheckoutState => {
  const { running } = answer;
  if (running.state === "expired") {
    return state;
  }
  const isAnother = running.state === "open" && state.seen && running.checkout.expiresAt !== state.seen.expiresAt;
  return running.state === "none" || running.state === "over" || isAnother
    ? answeredAfterwards({ stage: "expired" }, answer)
    : answered(state, answer);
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

/** Someone else is about to settle the bill: the guest can only wait for it, or leave. */
const isWaiting = ({ stage }: CheckoutState) => stage === "beingConfirmed" || stage === "settling";

const isOver = ({ stage }: CheckoutState) =>
  stage === "stopped" || stage === "expired" || stage === "paymentFailed" || stage === "none";

export const checkoutReducer = (state: CheckoutState, event: CheckoutEvent): CheckoutState => {
  switch (event.type) {
    case "answered":
      if (isOver(state)) {
        return answeredAfterwards(state, event);
      }
      if (state.stage === "timeUp") {
        return answeredWhenTimeIsUp(state, event);
      }
      return isUndecided(state) || isWaiting(state) ? answered(state, event) : state;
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
      return isUndecided(state) || state.stage === "timeUp" ? { stage: "leaving", seen: seenOf(state) } : state;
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
  (state.stage === "open" && state.activity !== "checking") ||
  (state.stage === "failed" && state.why === "unsure") ||
  state.stage === "timeUp" ||
  isWaiting(state);

/** An event about the bill is worth asking the server for, also when the page no longer asks by itself. */
export const hearsNews = (state: CheckoutState) => isWatched(state) || state.stage === "failed" || isOver(state);

/**
 * A guest who goes back from here gives up paying, so the server is asked to cancel, which also settles a
 * payment whose time is up. If it couldn't be
 * reached for that, they may leave anyway: the payment ends by itself.
 */
export const endsByGoingBack = (state: CheckoutState) =>
  state.stage === "leaving" ||
  state.stage === "timeUp" ||
  (isUndecided(state) && !(state.stage === "failed" && state.why === "notCancelled"));

/** Until when the guest can pay, as far as this page has heard. */
export const payableUntil = (state: CheckoutState) => seenOf(state)?.expiresAt ?? null;
