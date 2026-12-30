import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../../App";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { mockCancelPickupResponse, mockOnlinePickups } from "../../../mocks/overrides";

const PICKUP_PAGE = "/r/pizza-eck/pickup/0123456789abcdef0123456789abcdef";

const openApp = (path: string) => {
  window.history.pushState({}, "", path);
  render(
    <ContextProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ContextProvider>
  );
};

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  mockOnlinePickups();
});

describe("the page Stripe sends the guest back to", () => {
  it("leads back to the cart after going back from the payment", async () => {
    mockCancelPickupResponse(200, { paid: false, latePaymentRefund: null });
    openApp(`${PICKUP_PAGE}?payment=cancelled`);

    expect(await screen.findByRole("heading", { name: "Payment not completed" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your order" })).toHaveAttribute("href", "/r/pizza-eck/pickup");
  });

  it.each(["?payment=return", ""])("promises no more than is known after paying (%s)", async (query) => {
    openApp(`${PICKUP_PAGE}${query}`);

    expect(await screen.findByRole("heading", { name: "Your pickup order" })).toBeInTheDocument();
    expect(screen.getByText(/as soon as your payment is confirmed/)).toBeInTheDocument();
  });
});
