import { http, HttpResponse } from "msw";
import type {
  Refund,
  RefundBody,
  RefundErrorBody,
  RefundLine,
  RefundsNeedingAttention,
} from "../../shared/api/payments";
import type { Order, SessionBill } from "../../shared/realtime/protocol";
import { paidPickupBill } from "../fixtures/pickups";
import {
  REFUND_RECEIPT_TOKEN,
  refundErrors,
  refundOutcomes,
  refundReceiptsByToken,
  type RefundOutcome,
} from "../fixtures/refunds";
import { apiPaths } from "./paths";

/** Refunds of one paid Pickup as the API keeps them: `docs/payments-contract.md` → "Refunds" in plate-vista-api. */

/** The API also takes a request without `lines`, for everything that is left; this app always names them. */
type Contract = Omit<RefundBody, "lines"> & Partial<Pick<RefundBody, "lines">>;

const refuse = ({ status, body }: { status: number; body: RefundErrorBody }) => HttpResponse.json(body, { status });

const invalid = (message: string) => refuse({ status: 400, body: { code: "VALIDATION", message } });

/** A Refund has its items unless it failed before it took effect. */
const hasItsItems = ({ status, refundedAt }: Refund) => status !== "failed" || refundedAt !== null;

const withoutRefunded = (order: Order, refunds: Refund[]): Order => {
  const items = order.items.map((item) => ({
    ...item,
    refundedQuantity: refunds
      .filter(({ refundedAt }) => refundedAt)
      .flatMap(({ lines }) => lines)
      .filter(({ productId }) => productId === item.productId)
      .reduce((sum, { quantity }) => sum + quantity, 0),
  }));
  const tickets = order.tickets.map((ticket) =>
    ticket.status !== "served" &&
    items.every((item) => item.station !== ticket.station || item.refundedQuantity === item.quantity)
      ? { ...ticket, status: "cancelled" as const, cancelReason: "Refunded" }
      : ticket
  );
  if (tickets.every(({ status }) => status === "cancelled")) {
    // A cancelled order keeps the total of what was cancelled.
    return { ...order, items, tickets, status: "cancelled" };
  }
  return {
    ...order,
    items,
    tickets,
    totalCents: items.reduce((sum, item) => sum + (item.quantity - item.refundedQuantity) * item.unitPriceCents, 0),
  };
};

/**
 * A paid Pickup that can be refunded. The returned controls play Stripe and the network:
 * how the next refund or retry ends, one whose answer is lost, and one that changes later.
 */
export const mockRefundablePickup = (paid: SessionBill = paidPickupBill) => {
  const refunds: Refund[] = [];
  const byClientId = new Map<string, Refund>();
  const requests: Contract[] = [];
  const retries: string[] = [];
  let next: RefundOutcome = "done";
  let answerIsLost = false;
  let requestIsLost = false;
  let paymentUnsigned = false;

  const change = (refund: Refund, outcome: RefundOutcome): Refund => {
    Object.assign(refund, refundOutcomes[outcome]);
    if (refund.status === "done" && !refund.refundedAt) {
      refund.refundedAt = "2026-11-07T19:00:00.000Z";
      refund.signature = paymentUnsigned ? { status: "PENDING", waitsFor: "PAYMENT" } : { status: "PENDING" };
    }
    return { ...refund };
  };

  const quantityLeft = (productId: string, quantity: number, except?: Refund) =>
    refunds
      .filter((refund) => refund !== except && hasItsItems(refund))
      .flatMap(({ lines }) => lines)
      .filter((line) => line.productId === productId)
      .reduce((left, line) => left - line.quantity, quantity);

  const paidItems = paid.orders.flatMap(({ items }) => items);

  const linesLeft = (): RefundLine[] =>
    paidItems
      .map(({ productId, title, quantity, unitPriceCents, vatRate }) => {
        const left = quantityLeft(productId, quantity);
        return { productId, title, quantity: left, unitPriceCents, lineTotalCents: left * unitPriceCents, vatRate };
      })
      .filter(({ quantity }) => quantity > 0);

  const canRetry = (refund: Refund) =>
    refund.refundedAt !== null ||
    refund.lines.every(({ productId, quantity }) => {
      const item = paidItems.find((entry) => entry.productId === productId);
      return item && quantityLeft(productId, item.quantity, refund) >= quantity;
    });

  const bill = (): SessionBill => {
    const orders = paid.orders.map((order) => withoutRefunded(order, refunds)).filter(({ status }) => status !== "cancelled");
    const refundedCents = refunds.filter(({ refundedAt }) => refundedAt).reduce((sum, { amountCents }) => sum + amountCents, 0);
    return {
      ...paid,
      session: {
        ...paid.session,
        refundedCents,
        ...(orders.length ? {} : { status: "closed" as const, closedAt: "2026-11-07T19:00:00.000Z" }),
      },
      orders,
      totalCents: orders.reduce((sum, { totalCents }) => sum + totalCents, 0),
      refunds: refunds.map((refund) => ({ ...refund })),
    };
  };

  const answer = (refund: Refund, status: number) => {
    if (answerIsLost) {
      answerIsLost = false;
      return HttpResponse.error();
    }
    return HttpResponse.json<Refund>({ ...refund }, { status });
  };

  const refundHandlers = [
    http.post(apiPaths.refunds, async ({ params, request }) => {
      const body = (await request.json()) as Contract;
      requests.push(body);
      if (requestIsLost) {
        requestIsLost = false;
        return HttpResponse.error();
      }
      if (!body.reason?.trim() || body.reason.length > 500 || !body.clientRefundId) {
        return invalid("reason and clientRefundId are required");
      }
      const replayed = byClientId.get(body.clientRefundId);
      if (replayed) {
        return answer(replayed, 200);
      }
      if (!paid.payment) {
        return refuse(refundErrors.unpaid);
      }
      const left = linesLeft();
      if (!left.length) {
        return refuse(refundErrors.nothingLeft);
      }
      if (body.lines && !body.lines.length) {
        return invalid("lines must name at least one item");
      }
      const asked = body.lines ?? left;
      const short = asked
        .map(({ productId, quantity }) => ({
          productId,
          quantity,
          quantityLeft: left.find((line) => line.productId === productId)?.quantity ?? 0,
        }))
        .filter(({ quantity, quantityLeft: available }) => quantity > available)
        .map(({ productId, quantityLeft: available }) => ({ productId, quantityLeft: available }));
      if (short.length) {
        return refuse({
          status: 409,
          body: {
            code: "NOTHING_TO_REFUND",
            message: "Less is left to refund of these items than was asked for",
            details: { lines: short },
          },
        });
      }
      const lines = left
        .map((line) => ({ ...line, quantity: asked.find(({ productId }) => productId === line.productId)?.quantity ?? 0 }))
        .filter(({ quantity }) => quantity > 0)
        .map((line) => ({ ...line, lineTotalCents: line.quantity * line.unitPriceCents }));
      const refund: Refund = {
        id: `refund-${refunds.length + 1}`,
        sessionId: String(params.sessionId),
        paymentId: paid.payment.id,
        ...refundOutcomes.unconfirmed,
        method: paid.payment.method,
        lines,
        amountCents: lines.reduce((sum, { lineTotalCents }) => sum + lineTotalCents, 0),
        reason: body.reason.trim(),
        refundedBy: "employee-1",
        createdAt: "2026-11-07T19:00:00.000Z",
        refundedAt: null,
        receiptToken: refunds.length ? `refund-receipt-token-${refunds.length + 1}` : REFUND_RECEIPT_TOKEN,
        signature: null,
      };
      change(refund, next);
      refunds.push(refund);
      byClientId.set(body.clientRefundId, refund);
      return answer(refund, 201);
    }),
    http.post(apiPaths.retryRefund, ({ params }) => {
      const refund = refunds.find(({ id }) => id === params.refundId);
      if (!refund) {
        return refuse({ status: 404, body: { code: "NOT_FOUND" } });
      }
      retries.push(refund.id);
      if (refund.status !== "done") {
        if (refund.status === "failed" && !canRetry(refund)) {
          return refuse({ status: 409, body: { code: "NOTHING_TO_REFUND", message: "Another refund has these items" } });
        }
        change(refund, next);
      }
      return answer(refund, 200);
    }),
    http.get(apiPaths.refundsNeedingAttention, () =>
      HttpResponse.json<RefundsNeedingAttention>({
        items: refunds
          .filter((refund) => refund.status === "pending" || (refund.status === "failed" && canRetry(refund)))
          .reverse()
          .map((refund) => ({
            ...refund,
            tableNumber: null,
            kind: "pickup",
            pickupNumber: paid.session.pickupNumber,
            guestName: paid.session.guestName,
          })),
      })
    ),
  ];

  return {
    refundHandlers,
    /** With its bill, which the default handlers leave unpaid. */
    handlers: [http.get(apiPaths.bill, () => HttpResponse.json<SessionBill>(bill())), ...refundHandlers],
    /** How the next refunds and retries end; `done` until told otherwise. */
    endAs: (outcome: RefundOutcome) => {
      next = outcome;
    },
    /** The next one is carried out, but its answer never arrives. */
    loseNextAnswer: () => {
      answerIsLost = true;
    },
    /** The next one never reaches the server. */
    loseNextRequest: () => {
      requestIsLost = true;
    },
    /** Someone else refunds everything that is left, or only `quantities` by product id. */
    refundElsewhere: (outcome: RefundOutcome = "done", quantities?: Record<string, number>): Refund => {
      const lines = quantities
        ? linesLeft()
            .filter(({ productId }) => quantities[productId])
            .map((line) => ({
              ...line,
              quantity: quantities[line.productId],
              lineTotalCents: quantities[line.productId] * line.unitPriceCents,
            }))
        : linesLeft();
      const refund: Refund = {
        ...refundOutcomes.unconfirmed,
        id: `refund-${refunds.length + 1}`,
        sessionId: paid.sessionId,
        paymentId: paid.payment?.id ?? "",
        method: paid.payment?.method ?? "CASH",
        lines,
        amountCents: lines.reduce((sum, { lineTotalCents }) => sum + lineTotalCents, 0),
        reason: "Oven broke",
        refundedBy: "employee-2",
        createdAt: "2026-11-07T18:59:00.000Z",
        refundedAt: null,
        receiptToken: REFUND_RECEIPT_TOKEN,
        signature: null,
      };
      refunds.push(refund);
      return change(refund, outcome);
    },
    /** Stripe reports later what became of one. Returns it as `refund.updated` carries it. */
    changeLater: (refundId: string, outcome: RefundOutcome): Refund => {
      const refund = refunds.find(({ id }) => id === refundId);
      if (!refund) {
        throw new Error(`No refund ${refundId}`);
      }
      return change(refund, outcome);
    },
    /** The Payment has no signature yet, so those of the next Refunds wait for it. */
    signaturesWait: () => {
      paymentUnsigned = true;
    },
    /** The TSE signed the Payment, and then every Refund in effect. */
    sign: () => {
      paymentUnsigned = false;
      refunds.filter(({ signature }) => signature).forEach((refund) => Object.assign(refund, { signature: { status: "SIGNED" } }));
    },
    bill,
    refunds: () => refunds.map((refund) => ({ ...refund })),
    requests: () => requests,
    retries: () => retries,
  };
};

export const refundReceiptHandlers = [
  http.get(apiPaths.refundReceipt, ({ params }) => {
    const receipt = refundReceiptsByToken[String(params.token)];
    return receipt ? HttpResponse.json(receipt) : HttpResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  }),
];
