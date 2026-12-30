import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cancelPickupErrors, imbissMenu } from "../../../mocks/fixtures/onlinePickup";
import { apiPaths } from "../../../mocks/handlers/paths";
import { mockCancelPickupResponse, mockOnlinePickups } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { startPickup } from "../onlinePickupApi";
import { attemptFor, forgetPaidCart, rememberPickup } from "../pickupDraft";
import { add, assign, openCart, openPage, payButton, readyToPay, reload } from "./openOrderPage";

afterEach(() => vi.restoreAllMocks());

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

/** The guest went to the payment page and used the browser's own way back, which tells the server nothing. */
const backFromPayment = async () => {
  const restaurant = mockOnlinePickups();
  const { user, cart } = await readyToPay();
  await user.click(payButton());
  await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
  fireEvent(window, Object.assign(new Event("pageshow"), { persisted: true }));
  return { ...restaurant, user, cart, pickupToken: restaurant.pickups()[0].pickupToken };
};

const states = (restaurant: Pick<ReturnType<typeof mockOnlinePickups>, "pickups">) =>
  restaurant.pickups().map((pickup) => pickup.state);

describe("paying for a changed cart after the browser's way back", () => {
  it("ends the first Pickup before it starts another", async () => {
    const { user, cart, pickups } = await backFromPayment();

    await user.click(cart.getByRole("button", { name: `Increase ${margherita.title}` }));
    await user.click(payButton());

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(states({ pickups })).toEqual(["CLOSED", "UNPAID"]);
    expect(assign.mock.calls[1][0]).toContain(pickups()[1].pickupToken);
  });

  it("does so too when the cart was emptied and filled again", async () => {
    const { user, cart, pickups } = await backFromPayment();

    await user.click(cart.getByRole("button", { name: `Remove ${margherita.title}` }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    await add(user, salami.title);
    await openCart(user);
    await user.click(payButton());

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(states({ pickups })).toEqual(["CLOSED", "UNPAID"]);
  });

  it("opens the first Pickup's page, with the cart emptied, when that one is paid", async () => {
    const { user, cart, pickups, markPaid, pickupToken } = await backFromPayment();
    markPaid(pickupToken);

    await user.click(cart.getByRole("button", { name: `Increase ${margherita.title}` }));
    await user.click(payButton());

    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
    expect(states({ pickups })).toEqual(["PAID"]);

    const later = reload();
    await screen.findByRole("button", { name: `Add ${margherita.title} to cart` });
    expect(screen.queryByRole("button", { name: /^Open cart/ })).not.toBeInTheDocument();

    // Ordering a second time on purpose works.
    await add(later, salami.title);
    const next = await openCart(later);
    await later.type(next.getByLabelText("Your name"), "Mira");
    await later.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(states({ pickups })).toEqual(["PAID", "UNPAID"]);
  });

  it("starts nothing while the first payment is still processed, and leads to that order", async () => {
    const { user, cart, pickups, keepProcessing, starts, pickupToken } = await backFromPayment();
    keepProcessing(pickupToken);

    await user.click(cart.getByRole("button", { name: `Increase ${margherita.title}` }));
    await user.click(payButton());

    expect(await cart.findByRole("alert")).toHaveTextContent(/last payment is still being processed.*don't pay again/);
    expect(screen.queryByRole("button", { name: /^Pay / })).not.toBeInTheDocument();
    expect(pickups()).toHaveLength(1);
    expect(starts).toHaveLength(1);
    await user.click(cart.getByRole("link", { name: "See your order" }));
    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
  });

  it.each([
    ["the payment provider fails", () => mockCancelPickupResponse(502, cancelPickupErrors.providerError.body)],
    ["it asked too often", () => mockCancelPickupResponse(429, cancelPickupErrors.rateLimited.body)],
    ["there is no connection", () => server.use(http.post(apiPaths.cancelPickup, () => HttpResponse.error()))],
  ])("claims nothing and starts nothing when %s, and can be tried again", async (_, breakCancel) => {
    const { user, cart, pickups, starts, handlers } = await backFromPayment();
    breakCancel();

    await user.click(cart.getByRole("button", { name: `Increase ${margherita.title}` }));
    await user.click(payButton());

    expect(await cart.findByRole("alert")).toHaveTextContent(/couldn't check your last payment.*Nothing new was started/);
    expect(starts).toHaveLength(1);
    expect(states({ pickups })).toEqual(["UNPAID"]);

    server.use(...handlers);
    await user.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(states({ pickups })).toEqual(["CLOSED", "UNPAID"]);
  });

  it.each([
    ["changed", true],
    ["unchanged", false],
  ])("first says that a payment which came too late was given back (%s cart)", async (_, changed) => {
    const { user, cart, pickups, refundLate, pickupToken } = await backFromPayment();
    refundLate(pickupToken, 350);

    if (changed) {
      await user.click(cart.getByRole("button", { name: `Increase ${margherita.title}` }));
    }
    await user.click(payButton());

    expect(await cart.findByRole("alert")).toHaveTextContent(/last payment of 3,50\s€ arrived too late.*gave all of it back/);
    expect(pickups()).toHaveLength(1);
    await user.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(pickups()).toHaveLength(2);
  });
});

describe("a device that keeps nothing", () => {
  it("still has one payable Pickup for as long as the page is open", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    const { user, cart, pickups } = await backFromPayment();

    await user.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(pickups()).toHaveLength(1);

    fireEvent(window, Object.assign(new Event("pageshow"), { persisted: true }));
    await user.click(cart.getByRole("button", { name: `Increase ${margherita.title}` }));
    await user.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(3));
    expect(states({ pickups })).toEqual(["CLOSED", "UNPAID"]);
  });
});

describe("a new cart hours after the last one", () => {
  it("is ordered without asking about an old payment", async () => {
    const { user, cart, pickups, keepProcessing, pickupToken } = await backFromPayment();
    keepProcessing(pickupToken);
    await user.click(cart.getByRole("button", { name: `Remove ${margherita.title}` }));

    vi.setSystemTime(Date.now() + 5 * 60 * 60_000);
    const later = reload();
    await add(later, salami.title);
    const next = await openCart(later);
    await later.type(next.getByLabelText("Your name"), "Mira");
    await later.click(payButton());

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(states({ pickups })).toEqual(["PROCESSING", "UNPAID"]);
  });
});

describe("the restaurant stops taking orders while the guest is paying", () => {
  const cartStays = /Your cart stays on this device/;

  it.each(["ONLINE_PICKUP_PAUSED", "RESTAURANT_CLOSED"])(
    "says that the cart is kept and leads to the running order after a reload (%s)",
    async (reason) => {
      const { stopTaking, pickupToken } = await backFromPayment();
      stopTaking(reason);

      const user = reload();

      expect(await screen.findByText(cartStays)).toBeInTheDocument();
      await user.click(screen.getByRole("link", { name: "See your last order" }));
      expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
    }
  );

  it("mentions neither to a guest who has none", async () => {
    mockOnlinePickups({ reason: "ONLINE_PICKUP_PAUSED" });
    openPage();

    await screen.findByRole("heading", { name: "Online ordering is paused" });
    expect(screen.queryByText(cartStays)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "See your last order" })).not.toBeInTheDocument();
  });
});
