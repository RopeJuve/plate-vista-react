import { describe, expect, it } from "vitest";
import { nextReadMs, pickupProgress } from "../pickupStatus";
import type { PickupStatus } from "../types";

const pickup = (partial: Partial<PickupStatus> = {}): PickupStatus => ({
  status: "pending",
  pickupNumber: 47,
  guestName: "Mira",
  items: [],
  tickets: [
    { station: "kitchen", status: "pending" },
    { station: "bar", status: "pending" },
  ],
  rev: 1,
  totalCents: 700,
  receiptToken: "receipt-1",
  refundedCents: 0,
  refunds: [],
  closedAt: null,
  latePaymentRefund: null,
  ...partial,
});

describe("pickupProgress", () => {
  it("names the station that is ahead", () => {
    const tickets = (kitchen: "ready" | "preparing", bar: "ready" | "preparing"): PickupStatus["tickets"] => [
      { station: "kitchen", status: kitchen },
      { station: "bar", status: bar },
    ];

    expect(pickupProgress(pickup({ status: "preparing", tickets: tickets("preparing", "ready") })).text).toBe(
      "Your drinks are ready. The food needs a little longer."
    );
    expect(pickupProgress(pickup({ status: "preparing", tickets: tickets("ready", "preparing") })).text).toBe(
      "Your food is ready. The drinks need a little longer."
    );
  });
});

describe("nextReadMs", () => {
  const read = { pickup: pickup(), failed: false, live: true, waitedMs: 0 };

  it("asks less often while the socket brings the news", () => {
    expect(nextReadMs(read)).toBe(30_000);
    expect(nextReadMs({ ...read, live: false })).toBe(10_000);
  });

  it("asks often for the payment at first, then less", () => {
    const unpaid = { ...read, pickup: pickup({ status: "awaiting_payment" }) };
    expect(nextReadMs(unpaid)).toBe(3_000);
    expect(nextReadMs({ ...unpaid, waitedMs: 60_000 })).toBe(15_000);
  });

  it("stops once the Pickup is over", () => {
    expect(nextReadMs({ ...read, pickup: pickup({ closedAt: "2026-12-30T12:00:00.000Z" }) })).toBeNull();
    expect(nextReadMs({ ...read, pickup: pickup({ status: "abandoned" }) })).toBeNull();
  });
});
