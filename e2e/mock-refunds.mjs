import { randomUUID } from "node:crypto";

/**
 * Refunds of a paid Pickup as the API makes them (docs/payments-contract.md, "Refunds"), over the mock
 * server's own sessions and orders. `faults.declineNextRefund` plays a guest's bank that says no.
 */
export const mockRefunds = ({ sessions, orders, faults, restaurant, emitToStaff, emitToGuest, closePickup }) => {
  /** Oldest first, each with the clientRefundId it was made with. */
  const refunds = [];

  const publicRefund = ({ clientRefundId: _id, ...refund }) => refund;
  const ofSession = (sessionId) => refunds.filter((refund) => refund.sessionId === sessionId);
  const orderOf = (sessionId) => [...orders.values()].find((order) => order.sessionId === sessionId);
  const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);
  const refundedQuantity = (of, productId) =>
    sum(of.flatMap(({ lines }) => lines).filter((line) => line.productId === productId), ({ quantity }) => quantity);
  const refundedCents = (sessionId) =>
    sum(ofSession(sessionId).filter(({ refundedAt }) => refundedAt), ({ amountCents }) => amountCents);

  /** What no other refund has: one that failed without taking effect gave its items up. */
  const linesLeft = (sessionId, except) => {
    const holding = ofSession(sessionId).filter((entry) => entry !== except && (entry.status !== "failed" || entry.refundedAt));
    return orderOf(sessionId)
      .items.map(({ productId, title, quantity, unitPriceCents, station }) => {
        const left = quantity - refundedQuantity(holding, productId);
        const vatRate = station === "bar" ? "NORMAL" : "REDUCED_1";
        return { productId, title, quantity: left, unitPriceCents, lineTotalCents: left * unitPriceCents, vatRate };
      })
      .filter(({ quantity }) => quantity > 0);
  };

  /** The refund takes effect: off the order, told to everyone in the contract's order, and closed if nothing is left. */
  const takeEffect = (refund) => {
    const session = sessions.get(refund.sessionId);
    const order = orderOf(refund.sessionId);
    Object.assign(refund, { refundedAt: new Date().toISOString(), signature: { status: "SIGNED" } });
    const inEffect = ofSession(session._id).filter(({ refundedAt }) => refundedAt);
    order.items = order.items.map((item) => ({ ...item, refundedQuantity: refundedQuantity(inEffect, item.productId) }));
    order.tickets = order.tickets.map((ticket) =>
      ticket.status !== "served" &&
      order.items.every((item) => item.station !== ticket.station || item.refundedQuantity === item.quantity)
        ? { ...ticket, status: "cancelled", cancelReason: "Refunded" }
        : ticket
    );
    order.rev += 1;
    const over = order.tickets.every(({ status }) => status === "cancelled");
    // A cancelled order keeps the total of what was cancelled.
    if (over) {
      order.status = "cancelled";
    } else {
      order.totalCents = sum(order.items, (item) => (item.quantity - item.refundedQuantity) * item.unitPriceCents);
    }
    session.refundedCents = refundedCents(session._id);
    const data = {
      sessionId: session._id,
      refundId: refund.id,
      amountCents: refund.amountCents,
      refundedCents: session.refundedCents,
      receiptToken: refund.receiptToken,
    };
    for (const tell of [emitToStaff, (event, payload) => emitToGuest(session, event, payload)]) {
      if (session.status !== "closed") {
        tell("order.updated", { order });
      }
      tell("bill.refunded", data);
    }
    emitToStaff("refund.updated", { refund: publicRefund(refund) });
    if (over && session.status !== "closed") {
      closePickup(session);
    }
  };

  const sendMoney = (refund) => {
    if (faults.declineNextRefund) {
      faults.declineNextRefund = false;
      Object.assign(refund, {
        status: "failed",
        failure: {
          reason: "DECLINED",
          message: "The guest's bank declined the refund.",
          failedAt: new Date().toISOString(),
        },
      });
      emitToStaff("refund.updated", { refund: publicRefund(refund) });
      return;
    }
    Object.assign(refund, { status: "done", failure: null });
    if (refund.refundedAt) {
      emitToStaff("refund.updated", { refund: publicRefund(refund) });
    } else {
      takeEffect(refund);
    }
  };

  const start = (session, body, user) => {
    const known = refunds.find(({ clientRefundId }) => clientRefundId === body.clientRefundId);
    if (known) {
      return [200, publicRefund(known)];
    }
    if (!body.reason?.trim() || !body.clientRefundId || (body.lines !== undefined && !body.lines?.length)) {
      return [400, { code: "VALIDATION", message: "reason and clientRefundId are required" }];
    }
    if (session.kind !== "pickup") {
      return [
        409,
        { code: "REFUND_UNAVAILABLE", message: "Only a pickup can be refunded", details: { reason: "TABLE_BILL" } },
      ];
    }
    if (!session.payment) {
      return [409, { code: "BILL_UNPAID", message: "The bill is not paid yet" }];
    }
    const left = linesLeft(session._id);
    const asked = body.lines ?? left;
    const quantityLeft = (productId) => left.find((line) => line.productId === productId)?.quantity ?? 0;
    const short = asked.filter(({ productId, quantity }) => quantity > quantityLeft(productId));
    const nothingLeft = !sum(left, ({ lineTotalCents }) => lineTotalCents);
    if (nothingLeft || short.length) {
      const details = !nothingLeft && {
        lines: short.map(({ productId }) => ({ productId, quantityLeft: quantityLeft(productId) })),
      };
      return [409, { code: "NOTHING_TO_REFUND", message: "Nothing is left to refund", ...(details && { details }) }];
    }
    const lines = asked.map(({ productId, quantity }) => {
      const line = left.find((entry) => entry.productId === productId);
      return { ...line, quantity, lineTotalCents: quantity * line.unitPriceCents };
    });
    const refund = {
      id: randomUUID(),
      sessionId: session._id,
      paymentId: session.payment.id,
      status: "pending",
      method: session.payment.method,
      lines,
      amountCents: sum(lines, ({ lineTotalCents }) => lineTotalCents),
      reason: body.reason.trim(),
      refundedBy: user.id ?? null,
      createdAt: new Date().toISOString(),
      refundedAt: null,
      receiptToken: randomUUID(),
      signature: null,
      pendingReason: null,
      failure: null,
      clientRefundId: body.clientRefundId,
    };
    refunds.push(refund);
    sendMoney(refund);
    return [201, publicRefund(refund)];
  };

  const canRetry = (refund) =>
    Boolean(refund.refundedAt) ||
    refund.lines.every(
      ({ productId, quantity }) =>
        (linesLeft(refund.sessionId, refund).find((line) => line.productId === productId)?.quantity ?? 0) >= quantity
    );

  const receipt = ({ sessionId, lines, amountCents, method, refundedAt }) => {
    const session = sessions.get(sessionId);
    const vat = { NORMAL: 19, REDUCED_1: 7 };
    return {
      restaurant: {
        name: restaurant.name,
        legalName: `${restaurant.name} GmbH`,
        address: { street: "Hauptstraße 1", zip: "10115", city: "Berlin" },
        taxNumber: "12/345/67890",
        vatId: null,
      },
      receiptNumber: 2,
      originalReceiptNumber: 1,
      pickupNumber: session.pickupNumber,
      lines: lines.map(({ productId: _id, ...line }) => line),
      totalsByVat: Object.keys(vat)
        .map((vatRate) => {
          const grossCents = sum(lines.filter((line) => line.vatRate === vatRate), ({ lineTotalCents }) => lineTotalCents);
          const netCents = Math.round((grossCents * 100) / (100 + vat[vatRate]));
          return { vatRate, netCents, vatCents: grossCents - netCents, grossCents };
        })
        .filter(({ grossCents }) => grossCents > 0),
      totalCents: amountCents,
      method,
      paidAt: session.payment.paidAt,
      refundedAt,
      signature: { status: "SIGNED", txNumber: 2, counter: 4, value: "mock", timeStart: refundedAt, timeEnd: refundedAt },
    };
  };

  const notFound = [404, { code: "NOT_FOUND", message: "Not found" }];

  return {
    reset: () => {
      refunds.length = 0;
    },
    /** `refunds` of the bill, as staff see them. */
    ofBill: (sessionId) => ofSession(sessionId).map(publicRefund),
    /** `refunds` of a guest's Pickup: only those whose money is with them. */
    ofPickup: (sessionId) =>
      ofSession(sessionId)
        .filter(({ status }) => status === "done")
        .map(({ amountCents, refundedAt, receiptToken }) => ({ amountCents, refundedAt, receiptToken })),
    /** `[status, body]` when the request is about refunds, else null. */
    answer: ({ method, route, body, user }) => {
      const wanted = method === "GET" && route.match(/^\/refund-receipts\/([^/]+)$/);
      if (wanted) {
        const refund = refunds.find(({ receiptToken, refundedAt }) => refundedAt && receiptToken === wanted[1]);
        return refund ? [200, receipt(refund)] : notFound;
      }
      const attention = method === "GET" && route === "/restaurant/refunds/attention";
      const post = method === "POST" && route.match(/^\/sessions\/([^/]+)\/refunds(?:\/([^/]+)\/retry)?$/);
      if (!attention && !post) {
        return null;
      }
      if (![user?.role, user?.position].some((role) => role === "owner" || role === "admin")) {
        return user ? [403, { code: "FORBIDDEN", message: "Not allowed" }] : [401, { message: "Unauthorized" }];
      }
      if (attention) {
        const items = refunds
          .filter((refund) => refund.status === "pending" || (refund.status === "failed" && canRetry(refund)))
          .map((refund) => {
            const { pickupNumber, guestName } = sessions.get(refund.sessionId);
            return { ...publicRefund(refund), tableNumber: null, kind: "pickup", pickupNumber, guestName };
          });
        return [200, { items: items.reverse() }];
      }
      const [, sessionId, refundId] = post;
      const session = sessions.get(sessionId);
      if (!refundId) {
        return session ? start(session, body, user) : notFound;
      }
      const refund = ofSession(sessionId).find(({ id }) => id === refundId);
      if (!refund) {
        return notFound;
      }
      if (refund.status === "failed") {
        if (!canRetry(refund)) {
          return [409, { code: "NOTHING_TO_REFUND", message: "A newer refund has these items" }];
        }
        sendMoney(refund);
      }
      return [200, publicRefund(refund)];
    },
  };
};
