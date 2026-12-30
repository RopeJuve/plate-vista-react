import { http, HttpResponse } from "msw";
import type { CloseUnpaidBody, PayBillBody, RecordedPayment } from "../../shared/api/payments";
import { unpaidBill } from "../fixtures/bill";
import { closeUnpaidError, payment } from "../fixtures/payments";
import { PICKUP_ID, pickupPayment, waitingPickupBill } from "../fixtures/pickups";
import { apiPaths } from "./paths";

/** By default the bill is unpaid (`PICKUP_ID` is a Pickup's, any other session a table's), paying succeeds (201), and closing needs an `unpaidReason`. */
export const paymentHandlers = [
  http.get(apiPaths.bill, ({ params }) =>
    HttpResponse.json(
      params.sessionId === PICKUP_ID ? waitingPickupBill : { ...unpaidBill, sessionId: String(params.sessionId) }
    )
  ),
  http.post(apiPaths.pay, async ({ params, request }) => {
    const body = (await request.json()) as PayBillBody;
    const created: RecordedPayment = {
      // Only a Pickup's payment is answered with a number.
      ...(params.sessionId === PICKUP_ID ? pickupPayment : payment),
      sessionId: String(params.sessionId),
      method: body.method,
      amountCents: body.expectedTotalCents,
    };
    return HttpResponse.json(created, { status: 201 });
  }),
  http.post(apiPaths.close, async ({ request }) => {
    const body = (await request.json().catch(() => null)) as Partial<CloseUnpaidBody> | null;
    if (!body?.unpaidReason) {
      return HttpResponse.json(closeUnpaidError, { status: 409 });
    }
    return new HttpResponse(null, { status: 204 });
  }),
];
