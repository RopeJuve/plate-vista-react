import api from "../../services/api";
import type { Refund, RefundBody, RefundsNeedingAttention } from "../../shared/api/payments";

const refundsPath = (sessionId: string) => `/sessions/${encodeURIComponent(sessionId)}/refunds`;

/** `POST /sessions/:id/refunds`: read `status` for what became of it, a pending or failed one is a 201 too. */
export const startRefund = async (sessionId: string, body: RefundBody) =>
  (await api.post<Refund>(refundsPath(sessionId), body, { skipErrorToast: true })).data;

/** `POST /sessions/:id/refunds/:refundId/retry`: sends a failed one again, or asks Stripe about a pending one. */
export const retryRefund = async ({ sessionId, id }: Pick<Refund, "sessionId" | "id">) =>
  (
    await api.post<Refund>(`${refundsPath(sessionId)}/${encodeURIComponent(id)}/retry`, undefined, {
      skipErrorToast: true,
    })
  ).data;

/** `GET /restaurant/refunds/attention`: newest first. */
export const fetchRefundsNeedingAttention = async () =>
  (await api.get<RefundsNeedingAttention>("/restaurant/refunds/attention", { skipErrorToast: true })).data.items;
