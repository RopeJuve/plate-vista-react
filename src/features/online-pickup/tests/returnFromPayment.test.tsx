import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../../App";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { mockCancelPickupResponse, mockOnlinePickups } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";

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
  // No live connection here: the page also asks by itself.
  server.use(http.post("*/ws-ticket", () => HttpResponse.json({}, { status: 503 })));
});

describe("the page Stripe sends the guest back to", () => {
  it("leads back to the cart after going back from the payment", async () => {
    mockCancelPickupResponse(200, { paid: false, latePaymentRefund: null });
    openApp(`${PICKUP_PAGE}?payment=cancelled`);

    expect(await screen.findByRole("heading", { name: "Payment not completed" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your order" })).toHaveAttribute("href", "/r/pizza-eck/pickup");
  });

  it.each(["?payment=return", ""])("promises no more than is known after paying (%s)", async (query) => {
    const token = mockOnlinePickups().place();
    openApp(`/r/pizza-eck/pickup/${token}${query}`);

    expect(await screen.findByRole("heading", { name: "Confirming your payment…" })).toBeInTheDocument();
    expect(screen.queryByText(/paid|received/i)).not.toBeInTheDocument();
  });
});
