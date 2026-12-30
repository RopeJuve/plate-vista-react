import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { orderHistory } from "../../../mocks/fixtures/orders";
import { PICKUP_ID, pickupBoards } from "../../../mocks/fixtures/pickups";
import { pickupBillPaidBy } from "../../../mocks/fixtures/refunds";
import { mockRefundResponse, mockRefunds } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { clearTokens } from "../../../shared/api/tokens";
import "../../../pages/Orders";
import { renderBar } from "../../pickup/tests/renderBar";
import { openDashboard } from "../../restaurant-settings/tests/openDashboard";

const MARGHERITA = "dish-margherita";
const SPEZI = "drink-spezi";
const UNANSWERED = "The last refund got no answer. It may have gone through.";
const ARRIVED = "The refund that got no answer did reach the server. It is in the list above.";

afterEach(() => {
  clearTokens();
  localStorage.clear();
});

const openPickup = (role = "owner") =>
  renderBar({ path: `/bar/pickup/${PICKUP_ID}`, board: pickupBoards.placed, role });

type User = ReturnType<typeof openPickup>["user"];

/** Refunds one Margherita slice, up to pressing the button. */
const sendOneSlice = async (user: User) => {
  await user.click(await screen.findByRole("button", { name: "Refund" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Refund Pickup 47?" }));
  await user.click(dialog.getByRole("button", { name: "Increase Margherita slice" }));
  await user.type(dialog.getByLabelText("Reason"), "Sold out");
  await user.click(dialog.getByRole("button", { name: /^Refund 4,50\s€$/ }));
  return dialog;
};

const sendAgain = async (user: User) => {
  await user.click(await screen.findByRole("button", { name: "Send the refund again" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Refund Pickup 47?" }));
  expect(dialog.getByText("Margherita slice").closest("li")).toHaveTextContent("1×Margherita slice4,50");
  expect(dialog.getByLabelText("Reason")).toHaveValue("Sold out");
  expect(dialog.getByLabelText("Reason")).toHaveAttribute("readonly");
  expect(dialog.queryByRole("button", { name: /Margherita slice/ })).not.toBeInTheDocument();
  await user.click(dialog.getByRole("button", { name: "Send again" }));
  return dialog;
};

const online = () => mockRefunds(pickupBillPaidBy("ONLINE"));

/** What another device would see and do is not told to this page unless a test emits it. */
const billCantBeRead = () =>
  server.use(http.get("*/sessions/:sessionId/bill", () => HttpResponse.json({}, { status: 500 })));

describe("a refund without an answer", () => {
  it("is repeated as it was after the page was left or loaded again", async () => {
    const pickup = online();
    pickup.loseNextRequest();
    const before = openPickup();
    await within(await screen.findByRole("main")).findByRole("button", { name: "Refund" });
    const dialog = await sendOneSlice(before.user);
    await dialog.findByText(/No answer from the server/);

    cleanup();
    const { user } = openPickup();
    expect(await screen.findByText(UNANSWERED)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();
    await sendAgain(user);

    await waitFor(() => expect(pickup.refunds()).toHaveLength(1));
    const [first, second] = pickup.requests();
    expect(second).toEqual(first);
    expect(await screen.findByRole("button", { name: "Refund" })).toBeInTheDocument();
    expect(screen.queryByText(UNANSWERED)).not.toBeInTheDocument();
  });

  it("is kept when the page is loaded again while it is on its way", async () => {
    const pickup = online();
    server.use(
      http.post("*/sessions/:sessionId/refunds", () => delay("infinite"), { once: true })
    );
    const before = openPickup();
    await sendOneSlice(before.user);

    cleanup();
    const { user } = openPickup();
    await sendAgain(user);
    expect(await screen.findByRole("listitem", { name: /^Refund of 4,50/ })).toBeInTheDocument();
    expect(pickup.refunds()).toHaveLength(1);
  });

  it("is kept when the order history's dialog is closed", async () => {
    const pickup = online();
    pickup.loseNextRequest();
    server.use(http.get("*/orders", () => HttpResponse.json(orderHistory)));
    const user = openDashboard("/admin/orders");
    await user.click(await screen.findByRole("button", { name: "Refunds of Pickup 47" }));
    const dialog = await sendOneSlice(user);
    await user.click(await dialog.findByRole("button", { name: "Not now" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Refunds of Pickup 47" }));
    await sendAgain(user);
    await waitFor(() => expect(pickup.refunds()).toHaveLength(1));
    expect(pickup.requests()[1]).toEqual(pickup.requests()[0]);
  });

  it("makes no second refund when the first did arrive and the bill can't be read", async () => {
    const pickup = online();
    pickup.loseNextAnswer();
    const { user } = openPickup();
    await screen.findByRole("button", { name: "Refund" });
    billCantBeRead();
    const dialog = await sendOneSlice(user);
    await user.click(await dialog.findByRole("button", { name: "Send again" }));

    expect(await screen.findByRole("listitem", { name: /^Refund of 4,50/ })).toBeInTheDocument();
    expect(pickup.requests()).toHaveLength(2);
    expect(pickup.refunds()).toHaveLength(1);
  });

  it("is over once the bill shows that refund", async () => {
    const pickup = online();
    pickup.loseNextAnswer();
    const { user } = openPickup();
    await sendOneSlice(user);

    expect(await screen.findByText(ARRIVED)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("listitem", { name: /^Refund of 4,50/ })).toBeInTheDocument();
    expect(screen.queryByText(UNANSWERED)).not.toBeInTheDocument();

    // The next one is a refund of its own, though it is for the same thing.
    await sendOneSlice(user);
    await waitFor(() => expect(pickup.refunds()).toHaveLength(2));
    expect(pickup.requests()[1].clientRefundId).not.toBe(pickup.requests()[0].clientRefundId);
    expect(screen.queryByText(ARRIVED)).not.toBeInTheDocument();
  });

  it("is not taken for a refund of the same amount that somebody else made", async () => {
    const pickup = online();
    pickup.loseNextRequest();
    const { user, realtime } = openPickup();
    const dialog = await sendOneSlice(user);
    await dialog.findByText(/No answer from the server/);
    realtime.emit("refund.updated", { refund: pickup.refundElsewhere("done", { [MARGHERITA]: 1 }) });

    expect(await dialog.findByText(/Another refund was made since/)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Send again" })).toBeEnabled();
    await user.click(dialog.getByRole("button", { name: "Not now" }));
    expect(screen.getByText(UNANSWERED)).toBeInTheDocument();
    expect(screen.getByText(/Another refund was made since/)).toBeInTheDocument();
  });

  it("is over when its items were refunded elsewhere", async () => {
    const pickup = online();
    pickup.loseNextRequest();
    const { user, realtime } = openPickup();
    const dialog = await sendOneSlice(user);
    await dialog.findByText(/No answer from the server/);
    realtime.emit("refund.updated", { refund: pickup.refundElsewhere("done", { [MARGHERITA]: 2 }) });

    expect(
      await screen.findByText("The refund that got no answer is over: its items are in another refund by now. See the list above.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send the refund again" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refund" })).toBeInTheDocument();
  });

  it("goes back to choosing when the server says that less is left", async () => {
    const pickup = online();
    pickup.loseNextRequest();
    const { user } = openPickup();
    const dialog = await sendOneSlice(user);
    pickup.refundElsewhere("done", { [MARGHERITA]: 2 });
    await user.click(await dialog.findByRole("button", { name: "Send again" }));

    expect(await dialog.findByText("Less is left than you chose: no Margherita slice. Your refund was not recorded.")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Increase Spezi" })).toBeEnabled();
    expect(pickup.refunds()).toHaveLength(1);
  });

  it.each([
    [429, { message: "Too many requests" }],
    [403, { message: "Not allowed" }],
    [404, undefined],
  ])("stays what it is when repeating it is answered with %i, which says nothing about the first", async (status, body) => {
    const pickup = online();
    pickup.loseNextRequest();
    const { user } = openPickup();
    const dialog = await sendOneSlice(user);
    await dialog.findByText(/No answer from the server/);
    const handler = http.post("*/sessions/:sessionId/refunds", () => HttpResponse.json(body, { status }), { once: true });
    server.use(handler);
    await user.click(dialog.getByRole("button", { name: "Send again" }));

    expect(await dialog.findByText(/still don't know whether the refund went through/)).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "Not now" }));
    await sendAgain(user);
    await waitFor(() => expect(pickup.refunds()).toHaveLength(1));
    expect(pickup.requests()[1]).toEqual(pickup.requests()[0]);
  });

  it("is let go when the first request was refused, so that something else can be chosen", async () => {
    online();
    mockRefundResponse(403, { message: "Not allowed" });
    const { user } = openPickup();
    const dialog = await sendOneSlice(user);
    expect(await dialog.findByText("Not allowed")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Increase Spezi" })).toBeEnabled();
    expect(dialog.getByLabelText("Reason")).toHaveValue("Sold out");
  });

  it("also stops a new refund in another tab of this browser", async () => {
    const pickup = online();
    pickup.loseNextRequest();
    const first = openPickup();
    await (await sendOneSlice(first.user)).findByText(/No answer from the server/);
    const stored = { ...localStorage };
    cleanup();
    localStorage.clear();

    openPickup();
    expect(await screen.findByRole("button", { name: "Refund" })).toBeInTheDocument();
    act(() => {
      Object.entries(stored).forEach(([key, newValue]) => {
        localStorage.setItem(key, String(newValue));
        window.dispatchEvent(new StorageEvent("storage", { key, newValue: String(newValue) }));
      });
    });
    expect(await screen.findByText(UNANSWERED)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();
  });

  it("is nothing bar staff on the same device are told about", async () => {
    const pickup = online();
    pickup.loseNextRequest();
    const owner = openPickup();
    await (await sendOneSlice(owner.user)).findByText(/No answer from the server/);
    cleanup();
    openPickup("bar");
    expect(await screen.findByText(/Paid · Online/)).toBeInTheDocument();
    expect(screen.queryByText(UNANSWERED)).not.toBeInTheDocument();
    expect(screen.queryByText(/Sold out/)).not.toBeInTheDocument();
    expect(pickup.refunds().map(({ lines }) => lines.map(({ productId }) => productId))).not.toContain([SPEZI]);
  });
});
