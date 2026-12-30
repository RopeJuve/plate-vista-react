import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PICKUP_ID, pickupBoards, releasedOrder } from "../../../mocks/fixtures/pickups";
import { mockRefunds } from "../../../mocks/overrides";
import { clearTokens } from "../../../shared/api/tokens";
import type { ClosedSession, StaffBoard } from "../../../shared/realtime/protocol";
import { renderBar } from "../../pickup/tests/renderBar";

afterEach(() => clearTokens());

const bounced = "A refund did not reach the guest — see Till & payments";

const refunded = {
  sessionId: PICKUP_ID,
  refundId: "refund-1",
  amountCents: 1200,
  refundedCents: 1200,
  receiptToken: "refund-receipt-token-1",
};

const closedPickup: ClosedSession = {
  _id: PICKUP_ID,
  kind: "pickup",
  tableId: null,
  tableNumber: null,
  pickupNumber: 47,
  guestName: "Ada",
  status: "closed",
  openedAt: "2026-11-07T18:35:00.000Z",
  closedAt: "2026-11-07T18:55:00.000Z",
  totalCents: 1200,
  refundedCents: 0,
};

const closedBoard: StaffBoard = { ...pickupBoards.none, recentlyClosed: [closedPickup] };

const closedRow = async () =>
  within(await screen.findByRole("region", { name: "Recently closed" })).getByRole("button", { name: /Pickup 47/ });

describe("a Pickup refunded while the board is open", () => {
  it("leaves the list when it is refunded before it is handed over, and is marked among the closed ones", async () => {
    mockRefunds();
    const { realtime } = renderBar({ board: pickupBoards.placed });
    await screen.findByRole("article", { name: "Pickup 47" });

    realtime.emit("order.updated", { order: { ...releasedOrder("cancelled"), rev: 3 } });
    realtime.emit("bill.refunded", refunded);
    realtime.emit("session.closed", { sessionId: PICKUP_ID, tableId: null });

    const row = within(await closedRow());
    expect(row.getByText("Refunded")).toBeInTheDocument();
    expect(row.getByText("0,00 €")).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Pickup 47" })).not.toBeInTheDocument();
  });

  it("stays on the list, marked, when only a part of it was refunded", async () => {
    mockRefunds();
    const { realtime } = renderBar({ board: pickupBoards.placed });
    const card = within(await screen.findByRole("article", { name: "Pickup 47" }));
    realtime.emit("bill.refunded", { ...refunded, amountCents: 300, refundedCents: 300 });
    expect(await card.findByText("Partly refunded")).toBeInTheDocument();
  });

  it("is marked when it was handed over before, once however often it is told", async () => {
    mockRefunds();
    const { realtime } = renderBar({ board: closedBoard });
    expect(within(await closedRow()).getByText("12,00 €")).toBeInTheDocument();
    expect(screen.queryByText("Refunded")).not.toBeInTheDocument();

    realtime.emit("bill.refunded", { ...refunded, amountCents: 300, refundedCents: 300 });
    realtime.emit("bill.refunded", { ...refunded, amountCents: 300, refundedCents: 300 });

    const row = within(await closedRow());
    expect(await row.findByText("Partly refunded")).toBeInTheDocument();
    expect(row.getByText("9,00 €")).toBeInTheDocument();
  });

  it("is not marked for a refund that is only pending", async () => {
    const pickup = mockRefunds();
    const { realtime } = renderBar({ board: closedBoard });
    await closedRow();
    realtime.emit("refund.updated", { refund: pickup.refundElsewhere("processing") });
    expect(within(await closedRow()).getByText("12,00 €")).toBeInTheDocument();
    expect(screen.queryByText("Refunded")).not.toBeInTheDocument();
  });
});

describe("the bill of a refunded Pickup", () => {
  it("says what was refunded and leads to its page", async () => {
    const pickup = mockRefunds();
    pickup.refundElsewhere();
    const { user } = renderBar({
      board: { ...closedBoard, recentlyClosed: [{ ...closedPickup, totalCents: 0, refundedCents: 1200 }] },
    });
    await user.click(await closedRow());

    const dialog = within(await screen.findByRole("dialog", { name: "Pickup 47 bill" }));
    expect(await dialog.findByText("Everything was refunded before it was handed over.")).toBeInTheDocument();
    expect(dialog.getByText("12,00 €")).toBeInTheDocument();
    expect(dialog.queryByText("Nothing was ordered.")).not.toBeInTheDocument();

    await user.click(dialog.getByRole("link", { name: "Payment and refunds" }));
    expect(await screen.findByRole("list", { name: "Refunds" })).toBeInTheDocument();
  });
});

describe("a refund that fails while the board is open", () => {
  it.each(["owner", "admin"])("tells an %s once, with a link to where it can be retried", async (role) => {
    const pickup = mockRefunds();
    const { realtime } = renderBar({ board: closedBoard, role });
    await closedRow();
    const refund = pickup.refundElsewhere();
    realtime.emit("refund.updated", { refund });
    expect(screen.queryByRole("link", { name: bounced })).not.toBeInTheDocument();

    const failed = pickup.changeLater(refund.id, "cardGone");
    realtime.emit("refund.updated", { refund: failed });
    realtime.emit("refund.updated", { refund: { ...failed, signature: { status: "SIGNED" } } });

    expect(await screen.findByRole("link", { name: bounced })).toHaveAttribute("href", "/admin/kasse");
  });

  it("says nothing to bar staff", async () => {
    const pickup = mockRefunds();
    const { realtime } = renderBar({ board: closedBoard });
    await closedRow();
    realtime.emit("refund.updated", { refund: pickup.refundElsewhere("declined") });
    expect(screen.queryByText(bounced)).not.toBeInTheDocument();
  });
});
