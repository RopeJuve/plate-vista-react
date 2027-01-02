import { describe, expect, it } from "vitest";
import { checkoutReducer, needsAnswer, type CheckoutEvent, type CheckoutState } from "../checkoutState";
import type { PaymentReport } from "../paymentReport";
import type { RunningCheckout } from "../types";

const slip = { owner: "Pickup for Mira", lines: [{ title: "Lager", quantity: 2, notes: "", lineTotalCents: 900 }] };

const open = (clientSecret: string | null = "secret-1"): RunningCheckout => ({
  state: "open",
  checkout: {
    url: "https://pay.test/1",
    expiresAt: "2027-01-02T12:30:00.000Z",
    totalCents: 900,
    stripeFields: clientSecret ? { clientSecret, stripeAccountId: "acct_1", publishableKey: "pk_1" } : null,
  },
});

const answered = (running: RunningCheckout): CheckoutEvent => ({ type: "answered", running, slip });
const told = (report: PaymentReport): CheckoutEvent => ({ type: "reported", report });
const after = (...events: CheckoutEvent[]) =>
  events.reduce<CheckoutState>(checkoutReducer, { stage: "loading" });

const ready = [answered(open()), told({ type: "ready" }), told({ type: "canPay", canPay: true })];
const declined = told({ type: "failed", message: "Your card was declined." });

describe("the Checkout page's stages", () => {
  it("shows the fields of a payment that is still open", () => {
    expect(after(...ready)).toMatchObject({ stage: "open", totalCents: 900, slip, canPay: true, activity: null });
  });

  it("goes to the address of a hosted one", () => {
    expect(after(answered(open(null)))).toEqual({ stage: "hosted", url: "https://pay.test/1" });
  });

  it.each(["confirming", "expired", "paid", "none", "over"] as const)("believes the server when it says %s", (state) => {
    expect(after(...ready, answered({ state, checkout: null }))).toEqual({ stage: state });
  });

  it("only confirms once Stripe's fields say that they are done", () => {
    expect(after(...ready, told({ type: "paying" }), told({ type: "complete" }))).toEqual({ stage: "confirming" });
  });

  it("asks the server after a try that didn't work, and then lets the guest try again with the reason", () => {
    const checking = after(...ready, told({ type: "paying" }), declined);

    expect(checking).toMatchObject({ activity: "checking", message: "Your card was declined." });
    expect(needsAnswer(checking)).toBe(true);
    expect(checkoutReducer(checking, answered(open()))).toMatchObject({
      stage: "open",
      activity: null,
      fieldsReady: true,
      canPay: true,
      message: "Your card was declined.",
    });
  });

  it("takes the reason away when the guest tries again", () => {
    expect(after(...ready, declined, answered(open()), told({ type: "paying" }))).toMatchObject({ message: "" });
  });

  it("starts with empty fields when another payment runs by now", () => {
    expect(after(...ready, declined, answered(open("secret-2")))).toMatchObject({
      fieldsReady: false,
      canPay: false,
      message: "",
    });
  });

  it("is unsure when nobody can say how the payment went", () => {
    const readFailed = { type: "readFailed", notFound: false } as const;

    expect(after(...ready, declined, readFailed)).toEqual({ stage: "failed", unsure: true });
    // Also on arrival: the guest may come back from their bank.
    expect(after(readFailed)).toEqual({ stage: "failed", unsure: true });
  });

  it("is sure that nothing was paid when only the fields didn't load", () => {
    expect(after(answered(open()), told({ type: "loadFailed" }))).toEqual({ stage: "failed", unsure: false });
  });

  it("ignores fields that are gone", () => {
    expect(after(...ready, answered({ state: "expired", checkout: null }), told({ type: "complete" }))).toEqual({
      stage: "expired",
    });
  });
});
