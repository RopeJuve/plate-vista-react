import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { imbissMenu } from "../../../mocks/fixtures/onlinePickup";
import { mockOnlinePickups } from "../../../mocks/overrides";
import { startPickup } from "../onlinePickupApi";
import { attemptFor, forgetPaidCart, rememberPickup } from "../pickupDraft";
import { add, assign, openCart, openPage, payButton, readyToPay } from "./openOrderPage";

const SLUG = "pizza-eck";
const [margherita, salami] = imbissMenu;

/** Mira's Margherita slice, sent to the payment page from another tab of the same browser. */
const sendFromAnotherTab = async () => {
  const items = [{ productId: margherita._id, quantity: 1, notes: "" }];
  const attempt = attemptFor(SLUG, items, "Mira");
  const { pickupToken } = await startPickup(SLUG, { clientOrderId: attempt.clientOrderId, guestName: "Mira", items });
  rememberPickup(SLUG, attempt, pickupToken);
  return pickupToken;
};

/** The order page is open with a cart, and another tab has paid for that cart and shown its Pickup. */
const paidInAnotherTab = async () => {
  const restaurant = mockOnlinePickups();
  const { user, cart } = await readyToPay();
  const pickupToken = await sendFromAnotherTab();
  restaurant.markPaid(pickupToken);
  forgetPaidCart(SLUG, pickupToken);
  return { ...restaurant, user, cart, pickupToken };
};

describe("a cart that was paid for in another tab", () => {
  it.each([
    ["the browser tells this tab", () => fireEvent(window, new StorageEvent("storage"))],
    [
      "the browser brings this page back",
      () => fireEvent(window, Object.assign(new Event("pageshow"), { persisted: true })),
    ],
    ["the guest comes back to this tab", () => fireEvent(document, new Event("visibilitychange"))],
  ])("is gone once %s, with a way to the order", async (_, notice) => {
    const { pickupToken } = await paidInAnotherTab();

    act(() => void notice());

    expect(await screen.findByText("Your order is paid.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See your order" })).toHaveAttribute(
      "href",
      `/r/${SLUG}/pickup/${pickupToken}`
    );
    expect(screen.queryByRole("button", { name: /^Open cart|^Pay / })).not.toBeInTheDocument();
  });

  it("leads to the paid order when this tab hears of it only as the guest pays, also with a changed cart", async () => {
    const { user, cart, pickups, starts, pickupToken } = await paidInAnotherTab();

    await user.click(cart.getByRole("button", { name: `Increase ${margherita.title}` }));
    await user.click(payButton());

    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
    expect(pickups()).toHaveLength(1);
    expect(starts).toHaveLength(1);
    expect(assign).not.toHaveBeenCalled();

    // What was typed into the old cart after it was paid doesn't come back as a new one.
    openPage();
    await screen.findByRole("button", { name: `Add ${margherita.title} to cart` });
    expect(screen.queryByRole("button", { name: /^Open cart/ })).not.toBeInTheDocument();
  });

  it("doesn't keep the guest from ordering a second time", async () => {
    const { user, pickups, pickupToken } = await paidInAnotherTab();
    fireEvent(window, new StorageEvent("storage"));
    await screen.findByText("Your order is paid.");

    await add(user, salami.title);
    const cart = await openCart(user);
    await user.type(cart.getByLabelText("Your name"), "Mira");
    await user.click(payButton());

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(pickups().map((pickup) => pickup.pickupToken)).toEqual([pickupToken, expect.any(String)]);
    expect(assign.mock.calls[0][0]).toContain(pickups()[1].pickupToken);
  });
});
