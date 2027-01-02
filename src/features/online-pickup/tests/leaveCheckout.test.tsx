import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../../App";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { setFakePayment } from "../../../mocks/fakePaymentSettings";
import { cancelPickupErrors, imbissMenu } from "../../../mocks/fixtures/onlinePickup";
import { apiPaths } from "../../../mocks/handlers/paths";
import { mockCancelPickupResponse, mockOnlinePickups } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";

const [margherita] = imbissMenu;

const heading = (name: string | RegExp) => screen.findByRole("heading", { name }, { timeout: 5000 });
const backButton = () => screen.findByRole("button", { name: "Back to your order" });
const atOrder = () => waitFor(() => expect(window.location.pathname).toBe("/r/pizza-eck/pickup"), { timeout: 5000 });
const browserBack = () => act(() => window.history.back());

const openApp = (path: string) => {
  window.history.pushState({}, "", path);
  render(
    <ContextProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ContextProvider>
  );
  return userEvent.setup();
};

const payFromCart = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole("button", { name: /^Open cart, 2 items/ }, { timeout: 5000 }));
  await user.click(screen.getByRole("button", { name: /^Pay / }));
};

/** Two slices for Mira, from the cart to the Checkout as a guest gets there. */
const goToCheckout = async (arrivedAt = "Pay for your order") => {
  const restaurant = mockOnlinePickups();
  localStorage.setItem(
    "cart:pickup:pizza-eck",
    JSON.stringify([{ productId: margherita._id, quantity: 2, notes: "Extra hot" }])
  );
  localStorage.setItem("pickup:pizza-eck", JSON.stringify({ guestName: "Mira" }));
  const user = openApp("/r/pizza-eck/pickup");
  await payFromCart(user);
  await heading(arrivedAt);
  const [{ pickupToken }] = restaurant.pickups();
  return { ...restaurant, user, pickupToken, stateNow: () => restaurant.pickups()[0].state };
};

const expectCartKept = async (user: ReturnType<typeof userEvent.setup>) => {
  await atOrder();
  await user.click(await screen.findByRole("button", { name: /^Open cart, 2 items/ }));
  const cart = within(screen.getByRole("dialog", { name: "Your order" }));
  expect(cart.getByLabelText(`Notes for ${margherita.title}`)).toHaveValue("Extra hot");
  expect(cart.getByLabelText("Your name")).toHaveValue("Mira");
};

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv("VITE_CHECKOUT", "in_app");
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each([
  ["the page's own button", async ({ user }: Awaited<ReturnType<typeof goToCheckout>>) => user.click(await backButton())],
  ["the phone's or browser's own way back", async () => browserBack()],
])("going back from the Checkout with %s", (_, goBack) => {
  it("cancels the payment and leads to the cart as it was", async () => {
    const checkout = await goToCheckout();
    await goBack(checkout);

    await expectCartKept(checkout.user);
    expect(checkout.stateNow()).toBe("CLOSED");
  });

  it("leads to the confirmation just after paying", async () => {
    const checkout = await goToCheckout();
    checkout.finishCheckout(checkout.pickupToken);
    await goBack(checkout);

    expect(await heading("Pickup 47")).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/r/pizza-eck/pickup/${checkout.pickupToken}`);
    expect(localStorage.getItem("cart:pickup:pizza-eck")).toBeNull();
  });

  it("waits for a payment that is still processed, and keeps the cart", async () => {
    const checkout = await goToCheckout();
    checkout.keepProcessing(checkout.pickupToken);
    await goBack(checkout);

    expect(await heading("Confirming your payment…")).toBeInTheDocument();
    expect(localStorage.getItem("cart:pickup:pizza-eck")).not.toBeNull();
  });

  it("claims nothing when the server doesn't answer, and can be tried again", async () => {
    const checkout = await goToCheckout();
    mockCancelPickupResponse(cancelPickupErrors.providerError.status, cancelPickupErrors.providerError.body);
    await goBack(checkout);

    expect(await heading("We couldn't check your payment")).toHaveFocus();
    expect(checkout.stateNow()).toBe("UNPAID");
    expect(screen.getByRole("link", { name: "Back to your order" })).toHaveAttribute("href", "/r/pizza-eck/pickup");

    server.use(...checkout.handlers);
    await checkout.user.click(screen.getByRole("button", { name: "Try again" }));
    await atOrder();
    expect(checkout.stateNow()).toBe("CLOSED");
  });
});

/** The guest looks at the page again once their time to pay is over. */
const timeRunsOut = async ({ expire, pickupToken }: Awaited<ReturnType<typeof goToCheckout>>) => {
  expire(pickupToken);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await heading("Time to pay ran out");
};

/** From the restaurant's QR code, so without the Checkout's own way back. */
const payTheSameCartAgain = async () => {
  cleanup();
  await payFromCart(openApp("/r/pizza-eck/pickup"));
};

describe("paying the same cart again after the time ran out", () => {
  it("leads to the order when the first payment had gone through", async () => {
    const checkout = await goToCheckout();
    checkout.finishCheckout(checkout.pickupToken);
    await timeRunsOut(checkout);

    await payTheSameCartAgain();

    expect(await heading("Pickup 47")).toBeInTheDocument();
    expect(checkout.pickups()).toHaveLength(1);
  });

  it("doesn't start another payment while the first is still processed", async () => {
    const checkout = await goToCheckout();
    checkout.keepProcessing(checkout.pickupToken);
    await timeRunsOut(checkout);

    await payTheSameCartAgain();

    expect(await screen.findByRole("link", { name: "See your order" })).toBeInTheDocument();
    expect(checkout.pickups()).toHaveLength(1);
  });

  it("starts a new payment by itself when the first was never made", async () => {
    const checkout = await goToCheckout();
    await timeRunsOut(checkout);

    await payTheSameCartAgain();

    await heading("Pay for your order");
    expect(checkout.pickups().map(({ state }) => state)).toEqual(["CLOSED", "UNPAID"]);
  });
});

describe("going back from the Checkout", () => {
  it("is possible while a payment is under way, and its outcome is the server's to say", async () => {
    const checkout = await goToCheckout();
    // Stripe has the payment, but this page doesn't hear of it.
    server.use(
      http.post(apiPaths.fakeStripePay, async () => {
        checkout.finishCheckout(checkout.pickupToken);
        await new Promise(() => undefined);
        return HttpResponse.json({});
      })
    );
    await checkout.user.type(await screen.findByLabelText("Email"), "mira@example.test");
    await checkout.user.type(screen.getByLabelText("Card number"), "4242 4242 4242 4242");
    await checkout.user.click(screen.getByRole("button", { name: /^Pay / }));
    await waitFor(() => expect(checkout.stateNow()).toBe("FINISHED"));

    await checkout.user.click(await backButton());

    expect(await heading("Pickup 47")).toBeInTheDocument();
  });

  it("also cancels when Stripe's fields didn't load", async () => {
    setFakePayment({ load: "fail" });
    const checkout = await goToCheckout("The payment couldn't be loaded");

    await checkout.user.click(await backButton());

    await atOrder();
    expect(checkout.stateNow()).toBe("CLOSED");
  });

  it("tells a guest whose money came too late that it was given back", async () => {
    const checkout = await goToCheckout();
    checkout.refundLate(checkout.pickupToken, 700);

    await checkout.user.click(await backButton());

    expect(await heading("Your payment was refunded")).toBeInTheDocument();
  });

  it.each([
    ["the page's own button", async (user: ReturnType<typeof userEvent.setup>) => user.click(await backButton())],
    ["the browser", async () => browserBack()],
  ])("after the time ran out with %s finds the payment that went through", async (_, goBack) => {
    const checkout = await goToCheckout();
    checkout.finishCheckout(checkout.pickupToken);
    await timeRunsOut(checkout);

    await goBack(checkout.user);

    expect(await heading("Pickup 47")).toBeInTheDocument();
  });

  it("after the time ran out ends the payment nobody made, and keeps the cart", async () => {
    const checkout = await goToCheckout();
    await timeRunsOut(checkout);

    await checkout.user.click(await backButton());

    await expectCartKept(checkout.user);
    expect(checkout.stateNow()).toBe("CLOSED");
  });
});
