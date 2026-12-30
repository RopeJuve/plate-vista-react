import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../../App";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { cancelPickupErrors, imbissMenu } from "../../../mocks/fixtures/onlinePickup";
import { apiPaths } from "../../../mocks/handlers/paths";
import { mockCancelPickupResponse, mockOnlinePickups } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { clearTokens, saveTokens } from "../../../shared/api/tokens";
import { startPickup } from "../onlinePickupApi";
import { attemptFor, rememberPickup } from "../pickupDraft";

const SLUG = "pizza-eck";
const [margherita] = imbissMenu;
const items = [{ productId: margherita._id, quantity: 2, notes: "Extra hot" }];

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

/** Two slices for Mira, sent to the payment page: the device is as the guest left it. */
const goToPayment = async () => {
  localStorage.setItem(`cart:pickup:${SLUG}`, JSON.stringify(items));
  localStorage.setItem(`pickup:${SLUG}`, JSON.stringify({ guestName: "Mira" }));
  const attempt = attemptFor(SLUG, items, "Mira");
  const { pickupToken } = await startPickup(SLUG, { clientOrderId: attempt.clientOrderId, guestName: "Mira", items });
  rememberPickup(SLUG, attempt, pickupToken);
  return pickupToken;
};

const goBack = (pickupToken: string) => openApp(`/r/${SLUG}/pickup/${pickupToken}?payment=cancelled`);

const heading = (name: string | RegExp) => screen.findByRole("heading", { name }, { timeout: 5000 });

const expectCartKept = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("link", { name: "Back to your order" }));
  await user.click(await screen.findByRole("button", { name: /^Open cart, 2 items/ }));
  const cart = within(screen.getByRole("dialog", { name: "Your order" }));
  expect(cart.getByLabelText(`Notes for ${margherita.title}`)).toHaveValue("Extra hot");
  expect(cart.getByLabelText("Your name")).toHaveValue("Mira");
};

beforeEach(() => {
  localStorage.clear();
  clearTokens();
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

describe("going back from the payment page", () => {
  it("says nothing was ordered, and leads back to the cart as it was", async () => {
    mockOnlinePickups();
    const user = goBack(await goToPayment());

    expect(await heading("Payment not completed")).toBeInTheDocument();
    expect(screen.getByText(/Nothing was ordered and you haven't been charged/)).toBeInTheDocument();
    await expectCartKept(user);
  });

  it("doesn't lead back to the ended Pickup when the restaurant has closed meanwhile", async () => {
    const { stopTaking } = mockOnlinePickups();
    const user = goBack(await goToPayment());
    await heading("Payment not completed");
    stopTaking("RESTAURANT_CLOSED");

    await user.click(screen.getByRole("link", { name: "Back to your order" }));

    expect(await heading("Closed right now")).toBeInTheDocument();
    expect(screen.getByText(/Your cart stays on this device/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "See your last order" })).not.toBeInTheDocument();
  });

  it("starts a new Pickup when the guest pays after all", async () => {
    const { pickups, starts } = mockOnlinePickups();
    const user = goBack(await goToPayment());
    await heading("Payment not completed");
    await expectCartKept(user);

    await user.click(screen.getByRole("button", { name: /^Pay / }));

    await waitFor(() => expect(pickups()).toHaveLength(2));
    expect(starts[starts.length - 1].clientOrderId).not.toBe(starts[0].clientOrderId);
  });

  it("goes to the Pickup's page and empties the cart when the payment did go through", async () => {
    const { markPaid } = mockOnlinePickups();
    const pickupToken = await goToPayment();
    markPaid(pickupToken);

    goBack(pickupToken);

    await waitFor(() => expect(window.location.search).toBe(""), { timeout: 5000 });
    expect(window.location.pathname).toBe(`/r/${SLUG}/pickup/${pickupToken}`);
    expect(screen.queryByText(/Nothing was ordered/)).not.toBeInTheDocument();
    expect(localStorage.getItem(`cart:pickup:${SLUG}`)).toBeNull();
  });

  it("waits on the Pickup's page, with the cart untouched, while a payment is still processed", async () => {
    const { keepProcessing } = mockOnlinePickups();
    const pickupToken = await goToPayment();
    keepProcessing(pickupToken);

    goBack(pickupToken);

    await waitFor(() => expect(window.location.search).toBe("?payment=return"), { timeout: 5000 });
    expect(window.location.pathname).toBe(`/r/${SLUG}/pickup/${pickupToken}`);
    expect(screen.queryByText(/Nothing was ordered/)).not.toBeInTheDocument();
    expect(localStorage.getItem(`cart:pickup:${SLUG}`)).not.toBeNull();
  });

  it("tells a guest whose money came too late that it was given back", async () => {
    const { refundLate } = mockOnlinePickups();
    const pickupToken = await goToPayment();
    refundLate(pickupToken, 700);

    goBack(pickupToken);

    expect(await heading("Your payment was refunded")).toBeInTheDocument();
    expect(screen.getByText(/arrived too late, so nothing was ordered/)).toHaveTextContent(/payment of 7,00\s€ arrived/);
    expect(screen.getByRole("link", { name: "Order again" })).toHaveAttribute("href", `/r/${SLUG}/pickup`);
  });

  it.each(["providerError", "rateLimited"] as const)("claims nothing after %s, and can ask again", async (name) => {
    const restaurant = mockOnlinePickups();
    const pickupToken = await goToPayment();
    mockCancelPickupResponse(cancelPickupErrors[name].status, cancelPickupErrors[name].body);
    const user = goBack(pickupToken);

    expect(await heading("We couldn't check your payment")).toBeInTheDocument();
    expect(screen.queryByText(/Nothing was ordered/)).not.toBeInTheDocument();
    expect(restaurant.pickups()[0].state).toBe("UNPAID");

    server.use(...restaurant.handlers);
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await heading("Payment not completed")).toBeInTheDocument();
  });

  it("does the same when there is no connection", async () => {
    mockOnlinePickups();
    const pickupToken = await goToPayment();
    server.use(http.post(apiPaths.cancelPickup, () => HttpResponse.error()));

    goBack(pickupToken);

    expect(await heading("We couldn't check your payment")).toBeInTheDocument();
  });

  it("says when the link leads to no order", async () => {
    mockOnlinePickups();

    goBack("0".repeat(32));

    expect(await heading("Order not found")).toBeInTheDocument();
  });

  it("asks without the token of a staff member signed in on the same device", async () => {
    mockOnlinePickups();
    const pickupToken = await goToPayment();
    saveTokens({ accessToken: "staff-token" });
    let authorization: string | null = "never asked";
    server.use(
      http.post(apiPaths.cancelPickup, ({ request }) => {
        authorization = request.headers.get("authorization");
        return HttpResponse.json({ paid: false, latePaymentRefund: null });
      })
    );

    goBack(pickupToken);

    await heading("Payment not completed");
    expect(authorization).toBeNull();
  });
});
