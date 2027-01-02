import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DECLINED_CARD, GOOD_CARD, setFakePayment } from "../../../mocks/fakePaymentSettings";
import { publicProfile } from "../../../mocks/fixtures/profile";
import { apiPaths } from "../../../mocks/handlers/paths";
import { mockOnlinePickups, mockPickupCheckoutResponse } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { fillFields, openCheckout, payButton, waitingPickup } from "./openCheckoutPage";

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("the Checkout of a Pickup", () => {
  it("shows whom the guest pays, what for and how much", async () => {
    const { pickupToken } = waitingPickup();
    openCheckout(pickupToken);

    expect(await screen.findByText(publicProfile.name)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pay for your order" })).toHaveFocus();
    expect(screen.getByText("The kitchen starts once you've paid.")).toBeInTheDocument();
    const [slices, drink] = within(screen.getByRole("list", { name: "What you pay for" })).getAllByRole("listitem");
    expect(slices).toHaveTextContent(/2×Margherita slice\s*Extra hot\s*7,00/);
    expect(drink).toHaveTextContent(/1×Lemonade\s*3,20/);
    expect(await payButton()).toBeDisabled();
    expect(screen.getByText("Payment processed securely by Stripe")).toBeInTheDocument();
    expect(screen.getByText("Your card details go straight to Stripe.").parentElement).toHaveTextContent(
      "Your card details go straight to Stripe. Plate Vista never sees them."
    );
  });

  it("takes the payment and goes on to the Pickup's page", async () => {
    const { pickupToken, pickups } = waitingPickup();
    const user = openCheckout(pickupToken);
    await fillFields(user, GOOD_CARD);

    await user.click(await payButton());

    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
    expect(pickups()[0].state).toBe("FINISHED");
  });

  it("offers a wallet only on a phone that has one, and pays with it at once", async () => {
    setFakePayment({ wallet: "Apple Pay" });
    const { pickupToken } = waitingPickup();
    const user = openCheckout(pickupToken);

    await user.click(await screen.findByRole("button", { name: "Apple Pay" }));

    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
  });

  it("announces why a card was declined, and takes another one", async () => {
    const { pickupToken } = waitingPickup();
    const user = openCheckout(pickupToken);
    await fillFields(user, DECLINED_CARD);
    await user.click(await payButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("Your card was declined.");
    expect(await payButton()).toBeEnabled();
    expect(screen.getByLabelText("Email")).toHaveValue("mira@example.test");
    await fillFields(user, GOOD_CARD);
    await user.click(await payButton());

    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
  });
});

describe("opening or coming back to the Checkout", () => {
  it.each([
    ["is being confirmed", "finishCheckout"],
    ["is paid", "markPaid"],
    ["was ended", "close"],
  ] as const)("goes to the Pickup's page when the payment %s", async (_, happen) => {
    const pickup = waitingPickup();
    pickup[happen](pickup.pickupToken);
    openCheckout(pickup.pickupToken);

    expect(await screen.findByText(`Status of ${pickup.pickupToken}`)).toBeInTheDocument();
  });

  it("asks again when the browser shows the page as the guest left it for their bank", async () => {
    const { pickupToken, finishCheckout } = waitingPickup();
    openCheckout(pickupToken);
    await payButton();
    finishCheckout(pickupToken);

    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));

    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
  });

  it("never cancels anything", async () => {
    const { pickupToken } = waitingPickup();
    const cancelled = vi.fn();
    server.use(
      http.post(apiPaths.cancelPickup, () => {
        cancelled();
        return HttpResponse.json({ paid: false, latePaymentRefund: null });
      })
    );
    openCheckout(pickupToken);
    await payButton();

    expect(cancelled).not.toHaveBeenCalled();
  });

  it("says when the time to pay has run out", async () => {
    const { pickupToken, expire } = waitingPickup();
    expire(pickupToken);
    openCheckout(pickupToken);

    expect(await screen.findByRole("heading", { name: "Time to pay ran out" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to your order" })).toBeInTheDocument();
    // They may come back from their bank, where they did pay.
    expect(screen.queryByText(/Nothing was ordered/)).not.toBeInTheDocument();
  });

  it("says when there is no such order, or nothing to pay", async () => {
    mockOnlinePickups();
    openCheckout("unknown");
    expect(await screen.findByRole("heading", { name: "Order not found" })).toBeInTheDocument();

    const { pickupToken } = waitingPickup();
    mockPickupCheckoutResponse(200, { state: "none", checkout: null });
    openCheckout(pickupToken);
    expect(await screen.findByRole("heading", { name: "There is no payment to continue" })).toBeInTheDocument();
  });

  it("can be tried again when the server or Stripe's fields can't be reached", async () => {
    const { pickupToken, handlers } = waitingPickup();
    setFakePayment({ load: "fail" });
    const user = openCheckout(pickupToken);
    expect(await screen.findByRole("heading", { name: "The payment couldn't be loaded" })).toBeInTheDocument();

    setFakePayment({});
    mockPickupCheckoutResponse(503, { code: "STRIPE_NOT_CONFIGURED" });
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "We couldn't check your payment" })).toBeInTheDocument();

    server.use(...handlers);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await payButton()).toBeInTheDocument();
  });
});
