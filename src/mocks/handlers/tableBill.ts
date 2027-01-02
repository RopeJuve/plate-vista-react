import { http, HttpResponse } from "msw";
import type { CheckoutKind, RunningCheckout, StripeFields } from "../../features/checkout/types";
import type { OnlinePaymentStart, PaymentMethod } from "../../shared/api/payments";
import type { Order, SessionBill } from "../../shared/realtime/protocol";
import { SESSION_ID, unpaidBill } from "../fixtures/bill";
import { onlinePaymentErrors } from "../fixtures/onlinePayments";
import { payment } from "../fixtures/payments";
import { apiPaths } from "./paths";

const CHECKOUT_MINUTES = 30;

export const TABLE_PATH = "/r/demo/t/qr-table-4";
export const HOSTED_URL = "https://pay.stripe.test/session-1";

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

const refuse = ({ status, body }: { status: number; body: object }) => HttpResponse.json(body, { status });
const notFound = () => refuse({ status: 404, body: { code: "NOT_FOUND" } });

/** FINISHED: the guest has paid, and Stripe has not reported it yet. PROCESSING: a delayed payment, such as a bank debit. */
type Stage = "OPEN" | "FINISHED" | "PROCESSING";

type MockAttempt = {
  id: number;
  kind: CheckoutKind;
  expiresAt: string;
  stage: Stage;
  /** The time to pay has run out, and the bill is still frozen: nobody has asked Stripe yet how it ended. */
  timeUp: boolean;
};

const STRIPE_STATE = { FINISHED: "confirming", PROCESSING: "confirming" } as const;

const stripeFieldsOf = ({ id, kind }: MockAttempt): StripeFields | null =>
  kind === "in_app"
    ? { clientSecret: `cs_test_table${id}_secret_mock`, stripeAccountId: "acct_mock", publishableKey: "pk_test_mock" }
    : null;

/** A guest's table token, as far as the app reads it. */
export const guestToken = (sessionId: string = SESSION_ID) =>
  `e30.${btoa(JSON.stringify({ role: "guest", sessionId, tableId: "table-4" }))}.mock`;

/**
 * Table 4 and the payment of its bill, by the contract: one payment at a time for the whole table, and
 * orders only while none runs. The returned controls play the parts this guest does not see: someone
 * else at the table, the staff, and Stripe.
 */
export const mockTableBill = ({ orders = unpaidBill.orders }: { orders?: Order[] } = {}) => {
  const totalCents = orders
    .filter(({ status }) => status !== "cancelled")
    .reduce((sum, order) => sum + order.totalCents, 0);
  let attempt: MockAttempt | null = null;
  let started = 0;
  let paid: PaymentMethod | null = null;
  let closed = false;
  const starts: unknown[] = [];
  const cancels: (string | null)[] = [];

  const recordPayment = (method: PaymentMethod = "ONLINE") => {
    paid = method;
    attempt = null;
  };
  /** Stripe is asked first, and a payment it has taken is recorded: the bill is open again then, and paid. */
  const settle = () => {
    if (attempt?.stage === "FINISHED") {
      recordPayment();
    }
    attempt = null;
  };
  const start = (kind: CheckoutKind): MockAttempt =>
    (attempt ??= { id: (started += 1), kind, expiresAt: inMinutes(CHECKOUT_MINUTES), stage: "OPEN", timeUp: false });
  const change = (next: Partial<MockAttempt>) => {
    if (attempt) attempt = { ...attempt, ...next };
  };
  const urlOf = ({ kind }: MockAttempt) =>
    kind === "in_app" ? `${globalThis.location?.origin ?? "http://localhost"}${TABLE_PATH}/checkout` : HOSTED_URL;

  const bill = (): SessionBill => ({
    ...unpaidBill,
    session: { ...unpaidBill.session, status: closed ? "closed" : attempt ? "paying" : "open" },
    orders: orders.filter(({ status }) => status !== "cancelled"),
    totalCents,
    payment: paid ? { ...payment, method: paid, amountCents: totalCents } : null,
    canPayOnline: !attempt && !paid && !closed,
  });

  const running = (): RunningCheckout => {
    if (paid) return { state: "paid", checkout: null };
    if (closed) return { state: "over", checkout: null };
    if (!attempt) return { state: "none", checkout: null };
    if (attempt.timeUp) return { state: "expired", checkout: null };
    if (attempt.stage !== "OPEN") return { state: STRIPE_STATE[attempt.stage], checkout: null };
    const { expiresAt } = attempt;
    return {
      state: "open",
      checkout: { url: urlOf(attempt), expiresAt, totalCents, stripeFields: stripeFieldsOf(attempt) },
    };
  };

  /** Like the API: a guest's token only reaches its own table. */
  const isGuestOfTable = (request: Request) => request.headers.get("authorization") === `Bearer ${guestToken()}`;

  const handlers = [
    http.post(apiPaths.joinTable, () =>
      HttpResponse.json({
        token: guestToken(),
        sessionId: SESSION_ID,
        joinCode: "K7PQ",
        opened: false,
        table: { _id: "table-4", tableNumber: 4 },
      })
    ),
    http.get(apiPaths.bill, ({ request }) => (isGuestOfTable(request) ? HttpResponse.json(bill()) : notFound())),
    http.get(apiPaths.onlinePayment, ({ request }) =>
      isGuestOfTable(request)
        ? HttpResponse.json(running(), { headers: { "Cache-Control": "no-store" } })
        : notFound()
    ),
    http.post(apiPaths.onlinePayment, async ({ request }) => {
      const text = await request.text();
      const body = text ? (JSON.parse(text) as { checkout?: CheckoutKind }) : undefined;
      starts.push(body);
      if (attempt?.timeUp && body?.checkout === "in_app") {
        if (attempt.stage === "PROCESSING") {
          return refuse(onlinePaymentErrors.billPayingOnline);
        }
        settle();
      }
      if (paid || closed || attempt?.timeUp) {
        return refuse(onlinePaymentErrors.unavailable);
      }
      const current = start(body?.checkout ?? "hosted");
      return HttpResponse.json<OnlinePaymentStart>({
        url: urlOf(current),
        expiresAt: current.expiresAt,
        // Only for a client that knows of the choice.
        ...(body?.checkout === "in_app" && { stripeFields: stripeFieldsOf(current) }),
      });
    }),
    http.post(apiPaths.cancelOnlinePayment, ({ request }) => {
      cancels.push(request.headers.get("authorization"));
      if (attempt?.stage === "PROCESSING") {
        return refuse(onlinePaymentErrors.billPayingOnline);
      }
      settle();
      return HttpResponse.json({ status: closed ? "closed" : "open" });
    }),
    http.get(apiPaths.receiptToken, () => {
      if (attempt?.stage === "FINISHED") {
        recordPayment();
      }
      if (paid) {
        return HttpResponse.json({ receiptToken: payment.receiptToken });
      }
      return attempt ? HttpResponse.json({ status: "PAYING" }, { status: 202 }) : notFound();
    }),
    http.post(apiPaths.fakeStripePay, () => {
      if (attempt?.stage !== "OPEN" || attempt.timeUp) {
        return HttpResponse.json({ status: "expired" }, { status: 409 });
      }
      change({ stage: "FINISHED" });
      return HttpResponse.json({ status: "complete" });
    }),
  ];

  return {
    handlers,
    /** The body of every start this guest's app sent; undefined for one without. */
    starts,
    /** Who asked to cancel, by their auth header. */
    cancels,
    /** Someone at the table starts to pay, or goes on with the payment that runs. */
    start: (kind: CheckoutKind = "in_app") => void start(kind),
    /** They go back, or staff stop the payment: the bill is open again. */
    stop: () => void (attempt = null),
    finishCheckout: () => change({ stage: "FINISHED" }),
    keepProcessing: () => change({ stage: "PROCESSING" }),
    /** Stripe's word for the payment arrives. */
    markPaid: () => recordPayment(),
    /** Staff take cash or a card; a payment that ran is stopped first. */
    payStaff: (method: Exclude<PaymentMethod, "ONLINE"> = "CASH") => recordPayment(method),
    leaveMinutes: (minutes: number) => change({ expiresAt: inMinutes(minutes) }),
    /** The time to pay has run out, and the bill has yet to open again. The server calls it expired, whatever Stripe has. */
    expire: () => change({ timeUp: true }),
    /** Staff close the table. */
    close: () => {
      attempt = null;
      closed = true;
    },
    /** How the payment stands now. */
    stageNow: () => (paid ? "PAID" : (attempt?.stage ?? "NONE")),
  };
};
