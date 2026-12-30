import type { FailedSignature, TseStatus } from "../../shared/api/payments";

export const inactiveTse: TseStatus = { active: false, failedSignatures: 0 };

export const activeTse: TseStatus = {
  active: true,
  tssSerial: "tss-serial-0001",
  clientId: "client-0001",
  setupAt: "2026-11-01T09:00:00.000Z",
  failedSignatures: 0,
};

export const failedSignatures: FailedSignature[] = [
  {
    kind: "PAYMENT",
    id: "payment-failed-1",
    tableNumber: 4,
    billKind: "table",
    pickupNumber: null,
    at: "2026-11-07T19:12:00.000Z",
    amountCents: 4250,
    error: "TSS unreachable",
    retryCount: 1,
  },
  {
    kind: "PAYMENT",
    id: "payment-failed-2",
    tableNumber: 7,
    billKind: "table",
    pickupNumber: null,
    at: "2026-11-07T20:03:00.000Z",
    amountCents: 1890,
    error: "TSS unreachable",
    retryCount: 2,
  },
  {
    kind: "ORDER",
    id: "order-failed-1",
    tableNumber: 2,
    billKind: "table",
    pickupNumber: null,
    at: "2026-11-07T20:40:00.000Z",
    amountCents: 990,
    error: "Signature timeout",
    retryCount: 0,
  },
];

/** The payment of a Pickup the TSE has not signed yet. */
export const pickupFailedSignature: FailedSignature = {
  ...failedSignatures[0],
  id: "payment-failed-pickup",
  tableNumber: null,
  billKind: "pickup",
  pickupNumber: 47,
  amountCents: 1200,
};

/** The refund of that Pickup: the TSE signs what was given back as negative. */
export const refundFailedSignature: FailedSignature = {
  ...pickupFailedSignature,
  kind: "REFUND",
  id: "refund-1",
  amountCents: -1200,
};

export const activeTseWithFailures: TseStatus = {
  ...activeTse,
  failedSignatures: failedSignatures.length,
};
