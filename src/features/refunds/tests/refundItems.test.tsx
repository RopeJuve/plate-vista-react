import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { PICKUP_ID, paidPickupBill, pickupBoards } from "../../../mocks/fixtures/pickups";
import { mockRefunds } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { clearTokens } from "../../../shared/api/tokens";
import { renderBar } from "../../pickup/tests/renderBar";

const MARGHERITA = "dish-margherita";
const SPEZI = "drink-spezi";

afterEach(() => {
  clearTokens();
  localStorage.clear();
});

const openPickup = () => renderBar({ path: `/bar/pickup/${PICKUP_ID}`, board: pickupBoards.placed, role: "owner" });

type User = ReturnType<typeof openPickup>["user"];

const openRefund = async (user: User) => {
  await user.click(await screen.findByRole("button", { name: "Refund" }));
  return within(await screen.findByRole("dialog", { name: "Refund Pickup 47?" }));
};

const refundList = async () => within(await screen.findByRole("list", { name: "Refunds" }));

/** The row of an item in the refund dialog. */
const item = (dialog: Awaited<ReturnType<typeof openRefund>>, title: string) =>
  within(dialog.getByText(title).closest("li") as HTMLElement);

describe("refunding some items of a Pickup", () => {
  it("refunds just the chosen quantities, for the amount shown before confirming", async () => {
    const pickup = mockRefunds();
    const { user } = openPickup();
    const dialog = await openRefund(user);
    await user.type(dialog.getByLabelText("Reason"), "Sold out");
    expect(dialog.getByRole("button", { name: /^I gave back 0,00\s€$/ })).toBeDisabled();

    await user.click(dialog.getByRole("button", { name: "Increase Margherita slice" }));
    expect(dialog.getByText("Give the guest 4,50 € in cash, then confirm it here.")).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: /^I gave back 4,50\s€$/ }));

    const list = await refundList();
    expect(list.getByRole("listitem", { name: /^Refund of 4,50\s€$/ })).toHaveTextContent("1× Margherita slice. Reason: Sold out");
    expect(pickup.requests()).toEqual([
      { reason: "Sold out", clientRefundId: expect.any(String), lines: [{ productId: MARGHERITA, quantity: 1 }] },
    ]);
    expect(screen.getByRole("button", { name: "Refund" })).toBeInTheDocument();
  });

  it("lets nobody choose more than was paid for", async () => {
    mockRefunds();
    const { user } = openPickup();
    const dialog = await openRefund(user);
    const more = dialog.getByRole("button", { name: "Increase Margherita slice" });
    await user.click(more);
    await user.click(more);
    expect(more).toBeDisabled();
    expect(dialog.getByRole("button", { name: "Decrease Spezi" })).toBeDisabled();
  });

  it("marks what was refunded already, or is being refunded, and doesn't offer it again", async () => {
    const pickup = mockRefunds();
    pickup.refundElsewhere("done", { [MARGHERITA]: 1 });
    pickup.refundElsewhere("processing", { [SPEZI]: 1 });
    const { user } = openPickup();
    const dialog = await openRefund(user);

    const slices = item(dialog, "Margherita slice");
    expect(slices.getByText(/1 of 2 refunded/)).toBeInTheDocument();
    await user.click(slices.getByRole("button", { name: "Increase Margherita slice" }));
    expect(slices.getByRole("button", { name: "Increase Margherita slice" })).toBeDisabled();
    const drink = item(dialog, "Spezi");
    expect(drink.getByText(/Being refunded/)).toBeInTheDocument();
    expect(drink.queryByRole("button")).not.toBeInTheDocument();
  });

  it("names every item in a second refund that takes the rest", async () => {
    const pickup = mockRefunds();
    pickup.refundElsewhere("done", { [MARGHERITA]: 1 });
    const { user } = openPickup();
    const dialog = await openRefund(user);
    await user.click(dialog.getByRole("button", { name: "Choose all" }));
    await user.type(dialog.getByLabelText("Reason"), "Oven broke");
    await user.click(dialog.getByRole("button", { name: /^I gave back 7,50\s€$/ }));

    await waitFor(() => expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument());
    expect(pickup.requests()[0].lines).toEqual([
      { productId: MARGHERITA, quantity: 1 },
      { productId: SPEZI, quantity: 1 },
    ]);
  });

  it("does not refund free items alone", async () => {
    const [order] = paidPickupBill.orders;
    const free = { ...order.items[1], productId: "sauce", title: "Ketchup", unitPriceCents: 0, lineTotalCents: 0 };
    mockRefunds({ ...paidPickupBill, orders: [{ ...order, items: [...order.items, free] }] });
    const { user } = openPickup();
    const dialog = await openRefund(user);
    await user.type(dialog.getByLabelText("Reason"), "Sold out");
    await user.click(dialog.getByRole("button", { name: "Increase Ketchup" }));

    expect(dialog.getByText("Free items can only be refunded together with paid ones.")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: /^I gave back/ })).toBeDisabled();
    await user.click(dialog.getByRole("button", { name: "Increase Spezi" }));
    expect(dialog.getByRole("button", { name: /^I gave back 3,00\s€$/ })).toBeEnabled();
  });
});

describe("less is left than was chosen", () => {
  const chooseEverything = async (user: User) => {
    const dialog = await openRefund(user);
    await user.click(dialog.getByRole("button", { name: "Choose all" }));
    await user.type(dialog.getByLabelText("Reason"), "Oven broke");
    return dialog;
  };

  it("says what is left and shows the bill as it is now, and refunds nothing by itself", async () => {
    const pickup = mockRefunds();
    const { user } = openPickup();
    const dialog = await chooseEverything(user);
    pickup.refundElsewhere("done", { [MARGHERITA]: 1, [SPEZI]: 1 });
    await user.click(dialog.getByRole("button", { name: /^I gave back 12,00\s€$/ }));

    expect(await dialog.findByText(
      "Less is left than you chose: 1× Margherita slice, no Spezi. Your refund was not recorded."
    )).toBeInTheDocument();
    const slices = item(dialog, "Margherita slice");
    expect(await slices.findByText("Only 1 left")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: /^I gave back/ })).toBeDisabled();
    expect(pickup.requests()).toHaveLength(1);
    expect(pickup.refunds()).toHaveLength(1);

    // Staff choose anew, and confirm the new amount themselves.
    await user.click(dialog.getByRole("button", { name: "Decrease Margherita slice" }));
    await user.click(dialog.getByRole("button", { name: "Decrease Spezi" }));
    await user.click(dialog.getByRole("button", { name: /^I gave back 4,50\s€$/ }));
    expect(await (await refundList()).findByRole("listitem", { name: /^Refund of 4,50\s€$/ })).toBeInTheDocument();
    const [first, second] = pickup.requests();
    expect(second.lines).toEqual([{ productId: MARGHERITA, quantity: 1 }]);
    expect(second.clientRefundId).not.toBe(first.clientRefundId);
  });

  it("doesn't change the amount under the finger when somebody else refunds meanwhile", async () => {
    const pickup = mockRefunds();
    const { user, realtime } = openPickup();
    const dialog = await chooseEverything(user);
    realtime.emit("refund.updated", { refund: pickup.refundElsewhere("done", { [MARGHERITA]: 1 }) });

    expect(await dialog.findByText("Only 1 left")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: /^I gave back 12,00\s€$/ })).toBeDisabled();
  });

  it("ends when somebody else refunds everything while it is being chosen", async () => {
    const pickup = mockRefunds();
    const { user, realtime } = openPickup();
    const dialog = await chooseEverything(user);
    realtime.emit("refund.updated", { refund: pickup.refundElsewhere() });

    expect(await dialog.findByText("Nothing is left to refund any more.")).toBeInTheDocument();
    expect(dialog.queryByRole("button", { name: /^I gave back/ })).not.toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "OK" }));
    expect(pickup.requests()).toHaveLength(0);
  });

  it("says what is left also when the bill can't be read again", async () => {
    const pickup = mockRefunds();
    const { user } = openPickup();
    const dialog = await chooseEverything(user);
    pickup.refundElsewhere("done", { [SPEZI]: 1 });
    server.use(http.get("*/sessions/:sessionId/bill", () => HttpResponse.json({}, { status: 500 })));
    await user.click(dialog.getByRole("button", { name: /^I gave back 12,00\s€$/ }));

    expect(await dialog.findByText("Less is left than you chose: no Spezi. Your refund was not recorded.")).toBeInTheDocument();
    expect(pickup.refunds()).toHaveLength(1);
  });
});
