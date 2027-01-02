import { describe, expect, it } from "vitest";
import {
  checkoutReducer,
  endsByGoingBack,
  hearsNews,
  isWatched,
  needsAnswer,
  OPENING,
  type CheckoutEvent,
  type CheckoutState,
  type CancelOutcome,
  type PaymentEnd,
} from "../checkoutState";
import type { PaymentReport } from "../paymentReport";
import type { RunningCheckout } from "../../../shared/api/checkout";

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

const answered = (running: RunningCheckout, endedAt: string | null = null): CheckoutEvent => ({
  type: "answered",
  running,
  slip,
  endedAt,
});
const closed = (state: Exclude<RunningCheckout["state"], "open">, endedAt?: string) =>
  answered({ state, checkout: null }, endedAt);
const told = (report: PaymentReport): CheckoutEvent => ({ type: "reported", report });
const cancelAnswered = (outcome: CancelOutcome): CheckoutEvent => ({ type: "cancelAnswered", outcome });
const after = (...events: CheckoutEvent[]) => events.reduce<CheckoutState>(checkoutReducer, OPENING);

const ready = [answered(open()), told({ type: "ready" }), told({ type: "canPay", canPay: true })];
const paying = told({ type: "paying" });
const declined = told({ type: "failed", message: "Your card was declined." });
const unclear = told({ type: "failed", message: "" });
const loadFailed = told({ type: "loadFailed" });
const readFailed: CheckoutEvent = { type: "readFailed", notFound: false };
const wentBack: CheckoutEvent = { type: "wentBack" };
const retried: CheckoutEvent = { type: "retried" };
const DIDNT_GO_THROUGH = /^That payment didn't go through/;

describe("opening the Checkout", () => {
  it("shows the fields of a payment that is still open", () => {
    expect(after(...ready)).toMatchObject({ stage: "open", totalCents: 900, slip, canPay: true, activity: null });
  });

  it("goes to the address of a hosted one", () => {
    expect(after(answered(open(null)))).toEqual({ stage: "hosted", url: "https://pay.test/1" });
  });

  it.each(["confirming", "paid", "none", "over"] as const)("believes the server when it says %s", (state) => {
    expect(after(closed(state))).toEqual({ stage: state });
  });

  it("is unsure when the server can't be asked: the guest may come back from their bank", () => {
    expect(after(readFailed)).toMatchObject({ stage: "failed", why: "unsure" });
  });
});

describe("a try to pay", () => {
  it("only confirms once Stripe's fields say that they are done", () => {
    expect(after(...ready, paying, told({ type: "complete" }))).toEqual({ stage: "confirming" });
  });

  it("that didn't work is checked with the server, and then the guest can try again with the reason", () => {
    const checking = after(...ready, paying, declined);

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

  it("takes the last reason away", () => {
    expect(after(...ready, paying, declined, answered(open()), paying)).toMatchObject({ message: "" });
  });

  it("starts with empty fields when another payment runs by now", () => {
    expect(after(...ready, paying, declined, answered(open("secret-2")))).toMatchObject({
      fieldsReady: false,
      canPay: false,
      message: "",
    });
  });

  it("stays under way while the server still says that it is open", () => {
    expect(after(...ready, paying, answered(open()))).toMatchObject({ activity: "paying" });
  });

  it("that nobody can say the outcome of keeps the guest from paying until the server is heard", () => {
    const unsure = after(...ready, paying, unclear, readFailed);
    expect(unsure).toMatchObject({ stage: "failed", why: "unsure" });
    expect(isWatched(unsure)).toBe(true);

    expect(checkoutReducer(unsure, closed("confirming"))).toEqual({ stage: "confirming" });
    expect(checkoutReducer(unsure, answered(open()))).toMatchObject({
      stage: "open",
      message: expect.stringMatching(DIDNT_GO_THROUGH),
    });
    expect([retried, answered(open())].reduce(checkoutReducer, unsure)).toMatchObject({
      stage: "open",
      message: expect.stringMatching(DIDNT_GO_THROUGH),
    });
  });
});

describe("fields that don't load", () => {
  it("are our only problem when the payment is still open", () => {
    const checking = after(answered(open()), loadFailed);
    expect(needsAnswer(checking)).toBe(true);
    expect(checkoutReducer(checking, answered(open()))).toMatchObject({ stage: "failed", why: "notLoaded" });
    expect(checkoutReducer(checking, readFailed)).toMatchObject({ stage: "failed", why: "notLoaded" });
  });

  it("may be those of a payment that is over", () => {
    expect(after(answered(open()), loadFailed, closed("expired"))).toMatchObject({ stage: "timeUp" });
  });

  it("leave the guest unsure when they had pressed pay", () => {
    expect(after(...ready, paying, loadFailed, readFailed)).toMatchObject({ stage: "failed", why: "unsure" });
  });

  it("start over without a word about a try nobody made", () => {
    expect(after(answered(open()), loadFailed, answered(open()), retried, answered(open()))).toMatchObject({
      stage: "open",
      message: "",
    });
  });
});

describe("what happens elsewhere while the page is open", () => {
  it("leaves the fields and what the guest is told alone as long as nothing changed", () => {
    const state = after(...ready, paying, declined, answered(open()));
    expect(checkoutReducer(state, answered(open()))).toEqual(state);
    expect(isWatched(state)).toBe(true);
  });

  it("takes the fields away when it was paid", () => {
    expect(after(...ready, closed("paid"))).toEqual({ stage: "alreadyPaid" });
  });

  it("keeps the receipt that came with the answer", () => {
    const paid: CheckoutEvent = {
      type: "answered",
      running: { state: "paid", checkout: null },
      slip,
      endedAt: null,
      receiptToken: "receipt-1",
    };
    expect(after(...ready, paid)).toEqual({ stage: "alreadyPaid", receiptToken: "receipt-1" });
    expect(after(paid)).toEqual({ stage: "paid", receiptToken: "receipt-1" });
  });

  it("is not told apart from the guest's own try", () => {
    expect(after(...ready, paying, closed("paid"))).toEqual({ stage: "paid" });
    expect(after(...ready, paying, unclear, readFailed, closed("paid"))).toEqual({ stage: "paid" });
  });

  it("takes the fields away when it was cancelled before its time was up", () => {
    expect(after(...ready, closed("over", "2027-01-02T12:10:00.000Z"))).toEqual({ stage: "stopped" });
  });

  it("is time running out when the server ended it after that, whatever the phone's clock says", () => {
    expect(after(...ready, closed("over", "2027-01-02T12:30:02.000Z"))).toEqual({ stage: "expired" });
  });

  it("ends like a Pickup that is over when a table's bill is open again", () => {
    expect(after(...ready, closed("none", "2027-01-02T12:10:00.000Z"))).toEqual({ stage: "stopped" });
    expect(after(...ready, closed("none", "2027-01-02T12:30:02.000Z"))).toEqual({ stage: "expired" });
    expect(after(closed("none", "2027-01-02T12:10:00.000Z"))).toEqual({ stage: "none" });
  });

  it("was stopped when the server doesn't say when a Pickup ended", () => {
    expect(after(...ready, closed("over"))).toEqual({ stage: "stopped" });
  });

  it("is over without a word about the payment when staff closed the table", () => {
    const tableClosed: CheckoutEvent = {
      type: "answered",
      running: { state: "over", checkout: null },
      slip,
      endedAt: null,
      visitOver: true,
    };
    expect(after(...ready, tableClosed)).toEqual({ stage: "over" });
  });

  it("no longer matters once Stripe's fields are done", () => {
    expect(after(...ready, paying, told({ type: "complete" }), answered(open()))).toEqual({ stage: "confirming" });
  });

  it("is not looked for while an answer is on its way, or once there is nothing to pay", () => {
    expect(isWatched(OPENING)).toBe(false);
    expect(isWatched(after(...ready, paying, declined))).toBe(false);
    expect(isWatched(after(...ready, ended("expired")))).toBe(false);
  });

  it("ignores fields that are gone", () => {
    expect(after(...ready, ended("expired"), told({ type: "complete" }))).toEqual({ stage: "expired" });
  });
});

/** What the table's Checkout answers once its bill is open again, and the phone's time then. */
const ended = (endedBy?: PaymentEnd, at = "12:10:00"): CheckoutEvent => ({
  type: "answered",
  running: { state: "none", checkout: null },
  slip,
  endedAt: `2027-01-02T${at}.000Z`,
  endedBy,
});
const finished = closed("confirming");
const paidToStaff: CheckoutEvent = { ...closed("paid"), paidToStaff: true } as CheckoutEvent;
const tableClosed: CheckoutEvent = { ...closed("over"), visitOver: true } as CheckoutEvent;

describe("how a payment ended, as the server tells it", () => {
  it.each([
    ["stopped", "stopped"],
    ["expired", "expired"],
    ["failed", "paymentFailed"],
  ] as const)("%s, whatever the phone's clock says", (endedBy, stage) => {
    expect(after(...ready, ended(endedBy, "12:10:00"))).toEqual({ stage });
    expect(after(...ready, ended(endedBy, "12:31:00"))).toEqual({ stage });
  });

  it("waits a moment when staff took over, as their payment or the closed table comes right after", () => {
    const settling = after(...ready, ended("staff"));
    expect(settling).toMatchObject({ stage: "settling" });
    expect(isWatched(settling)).toBe(true);
    expect(endsByGoingBack(settling)).toBe(false);

    expect(checkoutReducer(settling, paidToStaff)).toEqual({ stage: "alreadyPaid" });
    expect(checkoutReducer(settling, tableClosed)).toEqual({ stage: "over" });
    expect(checkoutReducer(settling, ended("staff", "12:10:02"))).toBe(settling);
    expect(checkoutReducer(settling, ended("staff", "12:10:09"))).toEqual({ stage: "stopped" });
  });

  it("was this guest's own doing when they went back and only the answer got lost", () => {
    const notCancelled = after(...ready, wentBack, cancelAnswered("failed"));
    expect(hearsNews(notCancelled)).toBe(true);

    expect(checkoutReducer(notCancelled, ended("stopped"))).toEqual({ stage: "cancelled" });
    expect(checkoutReducer(notCancelled, answered(open()))).toBe(notCancelled);
  });
});

describe("a payment that someone else finished", () => {
  const beingConfirmed = after(...ready, finished);

  it("is not this guest's own, and not paid yet", () => {
    expect(beingConfirmed).toMatchObject({ stage: "beingConfirmed" });
    expect(isWatched(beingConfirmed)).toBe(true);
    expect(endsByGoingBack(beingConfirmed)).toBe(false);
    expect(checkoutReducer(beingConfirmed, closed("paid"))).toEqual({ stage: "alreadyPaid" });
  });

  it("is this guest's own once they tried to pay", () => {
    expect(after(...ready, paying, finished)).toEqual({ stage: "confirming" });
  });

  it("stays finished while the server can't ask Stripe and calls it open or expired", () => {
    expect(checkoutReducer(beingConfirmed, answered(open()))).toBe(beingConfirmed);
    expect(checkoutReducer(beingConfirmed, closed("expired"))).toBe(beingConfirmed);
  });

  it("didn't go through when the bill is open again, also when nobody says why", () => {
    expect(checkoutReducer(beingConfirmed, ended("failed"))).toEqual({ stage: "paymentFailed" });
    expect(checkoutReducer(beingConfirmed, ended())).toEqual({ stage: "paymentFailed" });
  });
});

describe("a payment whose time is up by the server's clock", () => {
  const timeUp = after(...ready, closed("expired"));
  const tried = after(...ready, paying, unclear, closed("expired"));
  const next = open("secret-2");
  const another = answered({ ...next, checkout: { ...next.checkout, expiresAt: "2027-01-02T13:10:00.000Z" } } as RunningCheckout);

  it("is not settled: the page keeps asking, and so does going back", () => {
    expect(timeUp).toMatchObject({ stage: "timeUp" });
    expect(after(closed("expired"))).toEqual({ stage: "timeUp", seen: null });
    expect(isWatched(timeUp)).toBe(true);
    expect(endsByGoingBack(timeUp)).toBe(true);
    expect(checkoutReducer(timeUp, wentBack)).toMatchObject({ stage: "leaving" });
    expect(checkoutReducer(timeUp, closed("expired"))).toBe(timeUp);
  });

  it.each([
    ["the Pickup is over", closed("over", "2027-01-02T12:31:00.000Z")],
    ["the bill is open again", ended()],
    ["someone ended it on their way back", ended("stopped")],
    ["another payment runs", another],
  ])("is settled, and still ran out, once %s", (_, event) => {
    expect(checkoutReducer(timeUp, event)).toEqual({ stage: "expired" });
  });

  it("is the guest's own once they tried to pay and Stripe has it", () => {
    expect(checkoutReducer(tried, finished)).toEqual({ stage: "confirming" });
    expect(checkoutReducer(tried, closed("paid"))).toEqual({ stage: "paid" });
    expect(checkoutReducer(tried, paidToStaff)).toEqual({ stage: "alreadyPaid" });
    expect(checkoutReducer(timeUp, closed("paid"))).toEqual({ stage: "alreadyPaid" });
  });

  it("no longer matters when staff closed the table", () => {
    expect(checkoutReducer(timeUp, tableClosed)).toEqual({ stage: "over" });
  });
});

describe("money that staff took while the guest was paying", () => {
  it("is never this guest's own payment", () => {
    expect(after(...ready, paying, paidToStaff)).toEqual({ stage: "alreadyPaid" });
  });
});

describe("news once the page has said that the payment is over", () => {
  it.each([
    ["stopped", after(...ready, ended("stopped"))],
    ["expired", after(...ready, ended("expired"))],
    ["paymentFailed", after(...ready, ended("failed"))],
    ["none", after(closed("none"))],
  ])("%s: only a paid bill or a closed table changes it", (_, state) => {
    expect(hearsNews(state)).toBe(true);
    expect(isWatched(state)).toBe(false);

    expect(checkoutReducer(state, closed("paid"))).toEqual({ stage: "alreadyPaid" });
    expect(checkoutReducer(state, tableClosed)).toEqual({ stage: "over" });
    for (const event of [answered(open("secret-2")), finished, ended("staff"), ended("expired"), closed("over")]) {
      expect(checkoutReducer(state, event)).toBe(state);
    }
  });

  it("leaves fields that didn't load alone while the same payment runs", () => {
    const notLoaded = after(answered(open()), loadFailed, answered(open()));
    expect(hearsNews(notLoaded)).toBe(true);
    expect(checkoutReducer(notLoaded, answered(open()))).toBe(notLoaded);
    expect(checkoutReducer(notLoaded, closed("paid"))).toEqual({ stage: "alreadyPaid" });
  });
});

describe("going back", () => {
  it("waits for the server's answer, and not for what the fields or an older question say", () => {
    const leaving = after(...ready, paying, wentBack);

    expect(leaving).toMatchObject({ stage: "leaving" });
    expect(checkoutReducer(leaving, answered(open()))).toBe(leaving);
    expect(checkoutReducer(leaving, declined)).toBe(leaving);
    expect(checkoutReducer(leaving, retried)).toBe(leaving);
  });

  it.each(["cancelled", "confirming", "paid", "over", "notFound"] as const)("goes where %s leads", (outcome) => {
    expect(after(...ready, wentBack, cancelAnswered(outcome))).toEqual({ stage: outcome });
  });

  it("can be tried again when the server didn't answer, without waiting on a page that nobody wants", () => {
    const failed = after(...ready, wentBack, cancelAnswered("failed"));

    expect(failed).toMatchObject({ stage: "failed", why: "notCancelled" });
    expect(isWatched(failed)).toBe(false);
    expect(checkoutReducer(failed, retried)).toMatchObject({ stage: "leaving" });
  });

  it("ends the payment wherever the guest could still pay or doesn't know where it stands", () => {
    expect(endsByGoingBack(OPENING)).toBe(true);
    expect(endsByGoingBack(after(...ready))).toBe(true);
    expect(endsByGoingBack(after(...ready, paying))).toBe(true);
    expect(endsByGoingBack(after(readFailed))).toBe(true);
    expect(endsByGoingBack(after(...ready, wentBack))).toBe(true);
  });

  it("just goes back when there is nothing left to end, or ending it was tried", () => {
    expect(endsByGoingBack(after(...ready, ended("expired")))).toBe(false);
    expect(endsByGoingBack(after(...ready, closed("paid")))).toBe(false);
    expect(endsByGoingBack(after(...ready, wentBack, cancelAnswered("failed")))).toBe(false);
  });
});
