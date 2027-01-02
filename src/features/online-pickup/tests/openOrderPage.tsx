import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, vi } from "vitest";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { imbissMenu } from "../../../mocks/fixtures/onlinePickup";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";
import PickupOrderPage from "../PickupOrderPage";
import CheckoutProbe from "./CheckoutProbe";
import StatusProbe from "./StatusProbe";

const [margherita] = imbissMenu;

const realLocation = window.location;
/** Records where the page sent the browser: the payment page. */
export let assign: ReturnType<typeof vi.fn>;

export const openPage = (slug = "pizza-eck") => {
  const user = userEvent.setup();
  render(
    <ContextProvider>
      <RealtimeTestProviders realtime={createMockRealtime()} path={`/r/${slug}/pickup`}>
        <Routes>
          <Route path="/r/:slug/pickup" element={<PickupOrderPage />} />
          <Route path="/r/:slug/pickup/:pickupToken" element={<StatusProbe />} />
          <Route path="/r/:slug/pickup/:pickupToken/checkout" element={<CheckoutProbe />} />
        </Routes>
      </RealtimeTestProviders>
    </ContextProvider>
  );
  return user;
};

type User = ReturnType<typeof openPage>;

export const add = async (user: User, title: string) =>
  user.click(await screen.findByRole("button", { name: `Add ${title} to cart` }));

export const openCart = async (user: User) => {
  await user.click(await screen.findByRole("button", { name: /^Open cart/ }));
  return within(screen.getByRole("dialog", { name: "Your order" }));
};

export const payButton = () => screen.getByRole("button", { name: /^Pay / });

/** One Margherita slice for Mira, with the cart open and ready to pay. */
export const readyToPay = async () => {
  const user = openPage();
  await add(user, margherita.title);
  const cart = await openCart(user);
  await user.type(cart.getByLabelText("Your name"), "Mira");
  return { user, cart };
};

export const reload = (slug?: string) => {
  cleanup();
  return openPage(slug);
};

beforeEach(() => {
  // The category row measures and scrolls itself; jsdom does neither.
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  // `location.assign` cannot be spied on in jsdom, so the test swaps in a location that records it.
  assign = vi.fn();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: new Proxy({} as Location, {
      get: (_, key) => {
        if (key === "assign") {
          return assign;
        }
        const value = Reflect.get(realLocation, key, realLocation);
        return typeof value === "function" ? value.bind(realLocation) : value;
      },
    }),
  });
});

afterEach(() => {
  cleanup();
  Object.defineProperty(window, "location", { configurable: true, value: realLocation });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  localStorage.clear();
});
