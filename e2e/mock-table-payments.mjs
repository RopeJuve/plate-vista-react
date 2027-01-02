import { randomUUID } from "node:crypto";

const MINUTES_TO_PAY = 30;

/**
 * Paying a table's bill online as the API has it (docs/payments-contract.md), over the mock server's own
 * sessions: one payment at a time for the whole table, and no orders while it runs. A restaurant takes it
 * once a spec has asked for it with `faults.payBillsOnline`. What Stripe knows arrives only when it is
 * asked, or when a spec posts to `/stripe/:sessionId`.
 */
export const mockTablePayments = ({ sessions, faults, sessionTotal, emitToStaff, emitToGuest, port }) => {
  /** sessionId -> the payment its bill is frozen for. */
  const attempts = new Map();

  const attemptOf = (token) => [...attempts.values()].find((attempt) => attempt.token === token);
  const isPayable = (session) =>
    Boolean(faults.payBillsOnline) &&
    session.kind !== "pickup" &&
    session.status === "open" &&
    !session.payment &&
    sessionTotal(session._id) > 0;

  const tell = (session, event, data) => {
    emitToStaff(event, { sessionId: session._id, ...data });
    emitToGuest(session, event, { sessionId: session._id, ...data });
  };

  const start = (session, origin, inApp) => {
    const token = randomUUID().replaceAll("-", "");
    const page = `${origin}/r/${session.slug}/t/${encodeURIComponent(session.qrCode)}`;
    const attempt = {
      token,
      sessionId: session._id,
      inApp,
      url: inApp ? `${page}/checkout` : `http://127.0.0.1:${port}/stripe/${token}?page=${encodeURIComponent(page)}`,
      expiresAt: new Date(Date.now() + MINUTES_TO_PAY * 60_000).toISOString(),
      totalCents: sessionTotal(session._id),
      finished: false,
    };
    attempts.set(session._id, attempt);
    session.status = "paying";
    tell(session, "bill.frozen", { expiresAt: attempt.expiresAt, kind: "ONLINE", totalCents: attempt.totalCents });
    return attempt;
  };

  const record = (session) => {
    const { totalCents } = attempts.get(session._id);
    attempts.delete(session._id);
    session.status = "open";
    session.payment = {
      id: randomUUID(),
      sessionId: session._id,
      method: "ONLINE",
      amountCents: totalCents,
      paidAt: new Date().toISOString(),
      receiptToken: randomUUID(),
      signature: { status: "SIGNED" },
    };
    const { id: paymentId, receiptToken, method } = session.payment;
    tell(session, "bill.paid", { paymentId, receiptToken, method, totalCents });
  };

  const reopen = (session, reason = "CANCELLED") => {
    attempts.delete(session._id);
    session.status = "open";
    tell(session, "bill.unfrozen", { reason });
  };

  const stripeFieldsOf = ({ token, inApp }) =>
    inApp
      ? { clientSecret: `cs_test_${token}_secret_e2e`, stripeAccountId: "acct_e2e", publishableKey: "pk_test_e2e" }
      : null;

  /** `GET /sessions/:id/online-payment`: only reads. */
  const running = (session) => {
    const attempt = attempts.get(session._id);
    if (session.payment || session.status === "closed" || !attempt) {
      return { state: session.payment ? "paid" : session.status === "closed" ? "over" : "none", checkout: null };
    }
    if (attempt.finished) {
      return { state: "confirming", checkout: null };
    }
    const { url, expiresAt, totalCents } = attempt;
    return { state: "open", checkout: { url, expiresAt, totalCents, stripeFields: stripeFieldsOf(attempt) } };
  };

  const answerStart = (session, origin, checkout) => {
    if (!attempts.has(session._id) && !isPayable(session)) {
      return [409, { code: "ONLINE_PAYMENT_UNAVAILABLE", message: "This bill can't be paid online" }];
    }
    const attempt = attempts.get(session._id) ?? start(session, origin, checkout === "in_app");
    return [
      200,
      {
        url: attempt.url,
        expiresAt: attempt.expiresAt,
        ...(checkout === "in_app" && { stripeFields: stripeFieldsOf(attempt) }),
      },
    ];
  };

  const answerCancel = (session) => {
    const attempt = attempts.get(session._id);
    // Stripe is asked first, and a payment it has is recorded.
    if (attempt) {
      (attempt.finished ? record : reopen)(session);
    }
    return [200, { status: session.status }];
  };

  const answerReceiptToken = (session) => {
    if (session.payment) {
      return [200, { receiptToken: session.payment.receiptToken }];
    }
    return attempts.has(session._id) ? [202, { status: "PAYING" }] : [404, { code: "NOT_FOUND", message: "Not found" }];
  };

  return {
    reset: () => attempts.clear(),
    isPayable,
    /** Staff take the money themselves or close the table: whatever payment ran is over first. */
    end: (sessionId) => {
      if (attempts.has(sessionId)) {
        reopen(sessions.get(sessionId), "STAFF_PAYMENT");
      }
    },
    /** What Stripe says later: the time to pay ran out, or a delayed payment failed. */
    endUnpaid: (sessionId, reason) => reopen(sessions.get(sessionId), reason),
    /** Everyone at the table and the staff hear of a payment that staff took. */
    tellPaid: (session) => {
      const { id: paymentId, receiptToken, method, amountCents: totalCents } = session.payment;
      tell(session, "bill.paid", { paymentId, receiptToken, method, totalCents });
    },
    /** The guest pressed pay in the app; null when it is not a table's payment. */
    payInApp: (token) => {
      const attempt = attemptOf(token);
      if (!attempt) {
        return null;
      }
      attempt.finished = true;
      return [200, { status: "complete" }];
    },
    /** Stripe's word for this table's payment arrives. */
    confirm: (sessionId) => {
      const isDue = Boolean(attempts.get(sessionId)?.finished);
      if (isDue) {
        record(sessions.get(sessionId));
      }
      return isDue;
    },
    /** The hosted page's payment, for the stand-in of that page. */
    hosted: attemptOf,
    /** [status, body] for a request about a table's online payment, or null for any other. */
    answer: ({ method, route, body, user, origin }) => {
      const [, sessionId, what] = route.match(/^\/sessions\/([^/]+)\/(online-payment|online-payment\/cancel|receipt-token)$/) ?? [];
      if (!sessionId) {
        return null;
      }
      const session = sessions.get(sessionId);
      if (!session || !user || (user.sessionId && user.sessionId !== sessionId)) {
        return [404, { code: "NOT_FOUND", message: "Not found" }];
      }
      switch (`${method} ${what}`) {
        case "GET online-payment":
          return [200, running(session)];
        case "POST online-payment":
          return answerStart(session, origin, body.checkout);
        case "POST online-payment/cancel":
          return answerCancel(session);
        case "GET receipt-token":
          return answerReceiptToken(session);
        default:
          return null;
      }
    },
  };
};
