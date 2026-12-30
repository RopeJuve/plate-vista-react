import { pickupNotice, type NextOpening } from "./pickupUnavailable";
import type { StartPickupErrorBody } from "./types";

/** Why a guest's order did not get to the payment page, and what on their order it is about. */
export type StartPickupProblem = {
  message: string;
  /** What is wrong with the name. */
  nameError: string;
  /** By field, for the cart's lines: `items.0.notes`. */
  fieldErrors: Record<string, string>;
  /** Dishes that cannot be ordered any more. */
  unavailableIds: string[];
  /** This order was paid for already, and the bank has yet to confirm it. */
  stillPaying: boolean;
};

const answerOf = (error: unknown) =>
  (error as { response?: { status?: number; data?: Partial<StartPickupErrorBody> } } | null)?.response;

/** The attempt this id stands for ended unpaid, so the cart needs a new one. */
export const attemptEnded = (error: unknown) => answerOf(error)?.data?.code === "SESSION_CLOSED";

const NO_ANSWER = "We couldn't reach the restaurant. Check your connection and try again: you won't be charged twice.";
const STILL_PAYING =
  "Your payment for this order is still being processed, so please don't pay again. The kitchen starts once it is confirmed.";
const NOT_STARTED = "The payment page couldn't be opened. Nothing was charged, so please try again.";

const problem = (message: string, about: Partial<StartPickupProblem> = {}): StartPickupProblem => ({
  message,
  nameError: "",
  fieldErrors: {},
  unavailableIds: [],
  stillPaying: false,
  ...about,
});

const tooManyAttempts = (retryAfterMs = 0) => {
  const minutes = Math.ceil(retryAfterMs / 60_000);
  const when = minutes > 0 ? `try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}` : "wait a moment and try again";
  return `Too many attempts. Please ${when}.`;
};

/** Paused, closed or switched off since the guest opened the page. */
const notTakingOrders = (reason: string, opening: NextOpening) => {
  const { text, passing } = pickupNotice(reason, opening);
  return passing ? `${text} Your cart stays here.` : text;
};

export const startPickupProblem = (error: unknown, timezone?: string): StartPickupProblem => {
  const answer = answerOf(error);
  if (!answer) {
    return problem(NO_ANSWER);
  }
  const { code = "", details } = answer.data ?? {};
  switch (code) {
    case "VALIDATION": {
      const { guestName: nameError = "", ...fieldErrors } = details?.fields ?? {};
      return problem(nameError ? "" : "Please check your order.", {
        nameError: nameError && "Please check your name.",
        fieldErrors,
      });
    }
    // The cart names the dishes itself.
    case "OUT_OF_STOCK":
      return problem("", { unavailableIds: details?.productIds ?? [] });
    case "BILL_EMPTY":
      return problem("There is nothing to pay for in this order.");
    case "NOT_FOUND":
      return problem("This restaurant can't be found any more.");
    case "RATE_LIMITED":
      return problem(tooManyAttempts(details?.retryAfterMs));
    case "BILL_PAYING_ONLINE":
      return problem(STILL_PAYING, { stillPaying: true });
    case "SESSION_CLOSED":
    case "PAYMENT_PROVIDER_ERROR":
      return problem(NOT_STARTED);
    default:
      // Any other conflict is a reason not to take orders now, also one this app doesn't know yet.
      return problem(
        answer.status === 409 ? notTakingOrders(code, { nextOpensAt: details?.nextOpensAt, timezone }) : NOT_STARTED
      );
  }
};
