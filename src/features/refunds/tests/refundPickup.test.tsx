import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { PICKUP_ID, pickupBoards, releasedOrder } from "../../../mocks/fixtures/pickups";
import { pickupBillPaidBy, refundErrors } from "../../../mocks/fixtures/refunds";
import { mockRefundResponse, mockRefunds } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { clearTokens } from "../../../shared/api/tokens";
import { renderBar } from "../../pickup/tests/renderBar";

const PATH = `/bar/pickup/${PICKUP_ID}`;

afterEach(() => {
  clearTokens();
  localStorage.clear();
});

const openPickup = (role = "owner") => renderBar({ path: PATH, board: pickupBoards.placed, role });

type User = ReturnType<typeof openPickup>["user"];

/** Everything on Pickup 47, as a request names it. */
const ALL = [
  { productId: "dish-margherita", quantity: 2 },
  { productId: "drink-spezi", quantity: 1 },
];

/** Opens the refund dialog, chooses everything and says why. */
const fillRefund = async (user: User) => {
  await user.click(await screen.findByRole("button", { name: "Refund" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Choose all" }));
  await user.type(within(dialog).getByLabelText("Reason"), "Oven broke");
  return dialog;
};

const refundList = () => screen.findByRole("list", { name: "Refunds" });

describe("refunding a paid Pickup", () => {
  it.each(["owner", "admin"])("lets an %s refund it with a reason after a confirmation showing the amount", async (role) => {
    const pickup = mockRefunds();
    const { user } = openPickup(role);

    await user.click(await screen.findByRole("button", { name: "Refund" }));
    const dialog = await screen.findByRole("dialog", { name: "Refund Pickup 47?" });
    expect(within(dialog).getByText("Margherita slice")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Choose all" }));
    expect(within(dialog).getByText("12,00 €")).toBeInTheDocument();
    expect(within(dialog).getByText("Give the guest 12,00 € in cash, then confirm it here.")).toBeInTheDocument();
    const confirm = within(dialog).getByRole("button", { name: /^I gave back 12,00\s€$/ });
    expect(confirm).toBeDisabled();
    expect(pickup.requests()).toHaveLength(0);

    await user.type(within(dialog).getByLabelText("Reason"), "Oven broke");
    await user.click(confirm);

    const list = await refundList();
    expect(within(list).getByText("Refunded")).toBeInTheDocument();
    expect(within(list).getByText("12,00 €")).toBeInTheDocument();
    expect(within(list).getByText(/Oven broke/)).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: "Show refund receipt" })).toHaveAttribute(
      "href",
      "/refund-receipts/refund-receipt-token-1"
    );
    expect(pickup.requests()).toEqual([{ reason: "Oven broke", clientRefundId: expect.any(String), lines: ALL }]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();
  });

  it.each(["bar", "kitchen"])("shows %s staff what was refunded, but not the action", async (role) => {
    const pickup = mockRefunds();
    pickup.refundElsewhere("declined");
    openPickup(role);

    const list = await refundList();
    expect(within(list).getByText("Refund failed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry refund" })).not.toBeInTheDocument();
  });

  it.each(["ONLINE", "CARD_READER"] as const)("says a payment by %s goes back to the card", async (method) => {
    mockRefunds(pickupBillPaidBy(method));
    const { user } = openPickup();

    const dialog = await fillRefund(user);
    expect(within(dialog).getByText("12,00 € goes back to the card the guest paid with.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /^Refund 12,00\s€$/ }));

    expect(within(await refundList()).getByText("Refunded")).toBeInTheDocument();
  });

  it("asks staff to give the money back on the card terminal first", async () => {
    mockRefunds(pickupBillPaidBy("CARD_TERMINAL"));
    const { user } = openPickup();

    const dialog = await fillRefund(user);
    expect(
      within(dialog).getByText("Give the guest 12,00 € back on the card terminal, then confirm it here.")
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /^I gave back 12,00\s€$/ })).toBeEnabled();
  });

  it("sends one refund on a double click", async () => {
    const pickup = mockRefunds();
    const { user } = openPickup();
    const dialog = await fillRefund(user);

    await user.dblClick(within(dialog).getByRole("button", { name: /^I gave back 12,00\s€$/ }));

    await refundList();
    expect(pickup.requests()).toHaveLength(1);
  });

  it("offers no refund for a bill nobody paid, or from a server that knows no refunds", async () => {
    // The default bill comes from an API without `refunds`.
    renderBar({ path: PATH, board: pickupBoards.waiting, role: "owner" });
    expect(await screen.findByText("Waiting for payment")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();
  });
});

describe("a refund that did not simply go through", () => {
  it.each([
    ["processing", "Refund in progress", /Nothing has changed on the order yet/],
    ["noBalanceYet", "Refund waiting", /not enough money in the Stripe balance/],
    ["unconfirmed", "Refund not confirmed", /nobody knows yet whether the money left/],
  ] as const)("shows one that is %s as pending and can check on it", async (outcome, label, note) => {
    const pickup = mockRefunds(pickupBillPaidBy("ONLINE"));
    pickup.endAs(outcome);
    const { user } = openPickup();
    const dialog = await fillRefund(user);
    await user.click(within(dialog).getByRole("button", { name: /^Refund 12,00\s€$/ }));

    const list = await refundList();
    expect(within(list).getByText(label)).toBeInTheDocument();
    expect(within(list).getByText(note)).toBeInTheDocument();
    expect(screen.queryByText("Refunded")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Show refund receipt" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();

    pickup.endAs("done");
    await user.click(within(list).getByRole("button", { name: "Check now" }));
    expect(await within(list).findByText("Refunded")).toBeInTheDocument();
    expect(pickup.retries()).toEqual(["refund-1"]);
  });

  it("shows why it failed and can be retried", async () => {
    const pickup = mockRefunds(pickupBillPaidBy("ONLINE"));
    pickup.endAs("declined");
    const { user } = openPickup();
    const dialog = await fillRefund(user);
    await user.click(within(dialog).getByRole("button", { name: /^Refund 12,00\s€$/ }));

    const list = await refundList();
    expect(within(list).getByText("Refund failed")).toBeInTheDocument();
    expect(within(list).getByText("The guest's bank declined the refund.")).toBeInTheDocument();
    expect(within(list).getByText("No money was given back and the order has not changed.")).toBeInTheDocument();
    expect(screen.queryByText("Refunded")).not.toBeInTheDocument();

    pickup.endAs("done");
    await user.dblClick(within(list).getByRole("button", { name: "Retry refund" }));
    expect(await within(list).findByText("Refunded")).toBeInTheDocument();
    expect(pickup.retries()).toEqual(["refund-1"]);
  });

  it("still owes the guest the money of a refund that bounced after it was done", async () => {
    const pickup = mockRefunds(pickupBillPaidBy("ONLINE"));
    const refund = pickup.refundElsewhere();
    const { user, realtime } = openPickup();
    const list = await refundList();
    expect(within(list).getByText("Refunded")).toBeInTheDocument();

    realtime.emit("refund.updated", { refund: pickup.changeLater(refund.id, "cardGone") });

    expect(await within(list).findByText("Refund came back")).toBeInTheDocument();
    expect(within(list).getByText("The guest's card has expired or was cancelled.")).toBeInTheDocument();
    expect(within(list).getByText(/The guest is still owed this money/)).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: "Show refund receipt" })).toBeInTheDocument();
    // What it took off the order stays off: there is nothing left to refund, only this to send again.
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();
    expect(within(list).getByRole("button", { name: "Retry refund" })).toBeInTheDocument();
    await user.click(within(list).getByRole("button", { name: "Retry refund" }));
    await waitFor(() => expect(pickup.retries()).toEqual(["refund-1"]));
  });

  it("does not say that the order is unchanged while a bounced refund is sent again", async () => {
    const pickup = mockRefunds(pickupBillPaidBy("ONLINE"));
    const refund = pickup.refundElsewhere();
    pickup.changeLater(refund.id, "cardGone");
    pickup.endAs("processing");
    const { user } = openPickup();
    const list = await refundList();
    await user.click(within(list).getByRole("button", { name: "Retry refund" }));

    expect(await within(list).findByText("Refund in progress")).toBeInTheDocument();
    expect(within(list).getByText(/The items stay refunded/)).toBeInTheDocument();
    expect(within(list).queryByText(/Nothing has changed on the order/)).not.toBeInTheDocument();
  });

  it("does not offer to retry one whose items another refund has", async () => {
    const pickup = mockRefunds();
    pickup.refundElsewhere("declined");
    pickup.refundElsewhere("done");
    openPickup();

    const list = await refundList();
    expect(within(list).getByText("Refund failed")).toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: "Retry refund" })).not.toBeInTheDocument();
  });
});

describe("a refund whose payment is not signed yet", () => {
  const WAITS = "Its TSE signature waits for the payment's own signature.";

  it("tells an owner so, and where a failed payment signature is retried, without alarm", async () => {
    const pickup = mockRefunds();
    pickup.signaturesWait();
    pickup.refundElsewhere();
    const { realtime } = openPickup();
    const list = within(await refundList());
    expect(list.getByText(new RegExp(WAITS))).toHaveTextContent(
      `${WAITS} If that one failed, it is retried under Till & payments.`
    );
    expect(list.getByText("Refunded")).toBeInTheDocument();
    expect(list.getByRole("link", { name: "Show refund receipt" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    const [refund] = pickup.refunds();
    pickup.sign();
    realtime.emit("refund.updated", { refund: { ...refund, signature: { status: "SIGNED" } } });
    await waitFor(() => expect(list.queryByText(/TSE signature/)).not.toBeInTheDocument());
  });

  it("tells bar staff only that it waits", async () => {
    const pickup = mockRefunds();
    pickup.signaturesWait();
    pickup.refundElsewhere();
    openPickup("bar");
    expect(await within(await refundList()).findByText(WAITS)).toBeInTheDocument();
    expect(screen.queryByText(/Till & payments/)).not.toBeInTheDocument();
  });

  it("says nothing about a signature that is only pending", async () => {
    mockRefunds().refundElsewhere();
    openPickup();
    await refundList();
    expect(screen.queryByText(/TSE signature/)).not.toBeInTheDocument();
  });
});

describe("a refund that got no answer", () => {
  it("says so, and repeats the same refund", async () => {
    const pickup = mockRefunds(pickupBillPaidBy("ONLINE"));
    pickup.loseNextRequest();
    const { user } = openPickup();
    const dialog = await fillRefund(user);
    await user.click(within(dialog).getByRole("button", { name: /^Refund 12,00\s€$/ }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "No answer from the server, so we don't know whether the refund went through. Send it again: it is never refunded twice."
    );
    expect(within(dialog).getByLabelText("Reason")).toHaveAttribute("readonly");

    await user.click(within(dialog).getByRole("button", { name: "Send again" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(within(await refundList()).getAllByRole("listitem", { name: /Refund of/ })).toHaveLength(1);
    const [first, second] = pickup.requests();
    expect(second).toEqual(first);
  });

  it("keeps the same refund when the dialog is closed in between", async () => {
    const sent: unknown[] = [];
    mockRefunds(pickupBillPaidBy("ONLINE"));
    server.use(
      http.post("*/sessions/:sessionId/refunds", async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.error();
      })
    );
    const { user } = openPickup();
    const dialog = await fillRefund(user);
    await user.click(within(dialog).getByRole("button", { name: /^Refund 12,00\s€$/ }));
    await within(dialog).findByRole("alert");
    await user.click(within(dialog).getByRole("button", { name: "Not now" }));

    expect(await screen.findByText("The last refund got no answer. It may have gone through.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Send the refund again" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Send again" }));

    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual(sent[0]);
  });
});

describe("a refund the server refuses", () => {
  it.each([
    [refundErrors.noPayoutAccount, "This payment can't be refunded: the restaurant has no Payout Account."],
    [refundErrors.stripeNotConfigured, "Card refunds are not available right now. Nothing was refunded."],
    [{ status: 403, body: { message: "Not allowed" } }, "Not allowed"],
  ])("explains %o", async ({ status, body }, message) => {
    mockRefunds(pickupBillPaidBy("ONLINE"));
    mockRefundResponse(status, body);
    const { user } = openPickup();
    const dialog = await fillRefund(user);
    await user.click(within(dialog).getByRole("button", { name: /^Refund 12,00\s€$/ }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByText("Refunded")).not.toBeInTheDocument();
  });

  it("shows the refund somebody else just made instead", async () => {
    const pickup = mockRefunds();
    const { user } = openPickup();
    const dialog = await fillRefund(user);
    pickup.refundElsewhere();
    await user.click(within(dialog).getByRole("button", { name: /^I gave back 12,00\s€$/ }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Nothing is left to refund: it was refunded already, or a refund is on its way. Your refund was not recorded."
    );
    expect(within(dialog).queryByRole("button", { name: /^I gave back 12,00\s€$/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "OK" }));
    expect(within(await refundList()).getByText("Refunded")).toBeInTheDocument();
  });
});

describe("a Pickup refunded on another screen", () => {
  it("shows it once the board hears of it", async () => {
    const pickup = mockRefunds();
    const { realtime } = openPickup();
    await screen.findByRole("button", { name: "Refund" });

    const refund = pickup.refundElsewhere();
    realtime.emit("order.updated", { order: { ...releasedOrder("cancelled"), rev: 3 } });
    realtime.emit("bill.refunded", {
      sessionId: PICKUP_ID,
      refundId: refund.id,
      amountCents: 1200,
      refundedCents: 1200,
      receiptToken: refund.receiptToken,
    });
    realtime.emit("refund.updated", { refund });
    realtime.emit("session.closed", { sessionId: PICKUP_ID, tableId: null });

    expect(within(await refundList()).getByText("Refunded")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();
  });
});
