import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { Route, Routes, useParams } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { imbissMenu, startPickupErrors } from "../../../mocks/fixtures/onlinePickup";
import { apiPaths } from "../../../mocks/handlers/paths";
import {
  mockOnlinePickups,
  mockPickupAvailabilityResponse,
  mockPublicProfileResponse,
  mockStartPickupResponse,
} from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { formatCents } from "../../../shared/money/formatCents";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";
import PickupOrderPage from "../PickupOrderPage";

const [margherita, salami, , salad] = imbissMenu;

const StatusProbe = () => <p>Status of {useParams().pickupToken}</p>;

const realLocation = window.location;
let assign: ReturnType<typeof vi.fn>;

const openPage = (slug = "pizza-eck") => {
  const user = userEvent.setup();
  render(
    <ContextProvider>
      <RealtimeTestProviders realtime={createMockRealtime()} path={`/r/${slug}/pickup`}>
        <Routes>
          <Route path="/r/:slug/pickup" element={<PickupOrderPage />} />
          <Route path="/r/:slug/pickup/:pickupToken" element={<StatusProbe />} />
        </Routes>
      </RealtimeTestProviders>
    </ContextProvider>
  );
  return user;
};

type User = ReturnType<typeof openPage>;

const add = async (user: User, title: string) =>
  user.click(await screen.findByRole("button", { name: `Add ${title} to cart` }));

const openCart = async (user: User) => {
  await user.click(await screen.findByRole("button", { name: /^Open cart/ }));
  return within(screen.getByRole("dialog", { name: "Your order" }));
};

const payButton = () => screen.getByRole("button", { name: /^Pay / });

/** One Margherita slice for Mira, with the cart open and ready to pay. */
const readyToPay = async () => {
  const user = openPage();
  await add(user, margherita.title);
  const cart = await openCart(user);
  await user.type(cart.getByLabelText("Your name"), "Mira");
  return { user, cart };
};

const reload = (slug?: string) => {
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
  vi.useRealTimers();
  localStorage.clear();
});

describe("ordering ahead", () => {
  it("sends the cart with its note and the guest's name, and goes to the payment page", async () => {
    const { starts, pickups } = mockOnlinePickups();
    const user = openPage();
    await add(user, margherita.title);
    await add(user, margherita.title.replace("Margherita", "Salami"));
    const cart = await openCart(user);
    await user.click(cart.getByRole("button", { name: `Increase ${margherita.title}` }));
    await user.click(cart.getAllByRole("button", { name: "Note" })[0]);
    await user.type(cart.getByLabelText(`Notes for ${margherita.title}`), "Extra hot");
    await user.type(cart.getByLabelText("Your name"), "  Mira ");

    await user.click(cart.getByRole("button", { name: `Pay ${formatCents(2 * 350 + 420)}` }));

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(assign.mock.calls[0][0]).toContain(pickups()[0].pickupToken);
    expect(starts).toEqual([
      {
        clientOrderId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        guestName: "Mira",
        items: [
          { productId: margherita._id, quantity: 2, notes: "Extra hot" },
          { productId: salami._id, quantity: 1, notes: "" },
        ],
      },
    ]);
  });
});

describe("the order page before a cart is filled", () => {
  it("shows the menu by category, with a sold-out dish that can't be added", async () => {
    mockOnlinePickups();
    const user = openPage();

    expect(await screen.findByRole("heading", { name: /^Margherita slice/ })).toBeInTheDocument();
    expect(screen.getByText("Sold out")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Calzone to cart" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Salads" }));
    expect(screen.getByRole("heading", { name: salad.title })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^Margherita slice/ })).not.toBeInTheDocument();
  });

  it.each([
    ["PICKUP_DISABLED", "No online orders here"],
    ["ONLINE_PAYMENT_UNAVAILABLE", "Online ordering isn't available right now"],
    ["A_REASON_ADDED_LATER", "Online ordering isn't available right now"],
  ])("says so instead of showing the menu when the answer is %s", async (reason, title) => {
    mockOnlinePickups({ reason });
    openPage();

    expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /to cart$/ })).not.toBeInTheDocument();
  });

  it("says when a closed restaurant next opens, by its own clock", async () => {
    vi.setSystemTime("2027-01-10T20:00:00Z");
    mockOnlinePickups({ reason: "RESTAURANT_CLOSED", nextOpensAt: "2027-01-11T10:00:00.000Z" });
    openPage();

    expect(await screen.findByRole("heading", { name: "Closed right now" })).toBeInTheDocument();
    expect(await screen.findByText(/order online again tomorrow at 11:00/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /to cart$/ })).not.toBeInTheDocument();
  });

  it.each([
    ["the next opening is not known", () => mockOnlinePickups({ reason: "RESTAURANT_CLOSED" })],
    [
      "the restaurant's timezone is not known",
      () => {
        mockOnlinePickups({ reason: "RESTAURANT_CLOSED", nextOpensAt: "2027-01-11T10:00:00.000Z" });
        mockPublicProfileResponse(500);
      },
    ],
  ])("gives no time when %s", async (_, setup) => {
    setup();
    openPage();

    expect(await screen.findByRole("heading", { name: "Closed right now" })).toBeInTheDocument();
    expect(await screen.findByText(/order online again once it opens/)).toBeInTheDocument();
  });

  it("says when online ordering is paused, and shows the menu once it goes on", async () => {
    mockOnlinePickups({ reason: "ONLINE_PICKUP_PAUSED" });
    const user = openPage();

    expect(await screen.findByRole("heading", { name: "Online ordering is paused" })).toBeInTheDocument();
    expect(screen.getByText(/Try again later, or order at the counter/)).toBeInTheDocument();
    mockOnlinePickups();
    await user.click(screen.getByRole("button", { name: "Check again" }));

    expect(await screen.findByRole("heading", { name: /^Margherita slice/ })).toBeInTheDocument();
  });

  it("says when there is no such restaurant", async () => {
    mockPickupAvailabilityResponse(404, { code: "NOT_FOUND" });
    openPage();

    expect(await screen.findByRole("heading", { name: "Restaurant not found" })).toBeInTheDocument();
  });

  it("can be tried again when it could not be loaded", async () => {
    mockPickupAvailabilityResponse(500, { code: "INTERNAL" });
    const user = openPage();
    const again = await screen.findByRole("button", { name: "Try again" });
    mockOnlinePickups();

    await user.click(again);

    expect(await screen.findByRole("heading", { name: /^Margherita slice/ })).toBeInTheDocument();
  });
});

describe("the cart between visits", () => {
  it("survives a reload with its note and the guest's name", async () => {
    mockOnlinePickups();
    const { user, cart } = await readyToPay();
    await user.click(cart.getByRole("button", { name: "Note" }));
    await user.type(cart.getByLabelText(`Notes for ${margherita.title}`), "Extra hot");

    const again = await openCart(reload());

    expect(again.getByLabelText(`Notes for ${margherita.title}`)).toHaveValue("Extra hot");
    expect(again.getByLabelText("Your name")).toHaveValue("Mira");
    expect(payButton()).toBeEnabled();
  });

  it("is separate for each restaurant", async () => {
    mockOnlinePickups();
    await readyToPay();

    reload("burger-bude");
    await screen.findByRole("heading", { name: /^Margherita slice/ });
    expect(screen.queryByRole("button", { name: /^Open cart/ })).not.toBeInTheDocument();

    reload("Pizza-Eck");
    expect(await screen.findByRole("button", { name: /^Open cart, 1 items/ })).toBeInTheDocument();
  });
});

describe("one cart, one order", () => {
  it("sends a double tap once", async () => {
    const { starts } = mockOnlinePickups();
    server.use(
      http.post(apiPaths.startPickup, async () => {
        await delay(50);
        return undefined;
      })
    );
    const { user } = await readyToPay();

    await user.dblClick(payButton());

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(starts).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Opening the payment page…" })).toBeDisabled();
  });

  it("finds the same Pickup again when the answer was lost", async () => {
    const { pickups } = mockOnlinePickups();
    const { user } = await readyToPay();
    server.use(
      http.post(
        apiPaths.startPickup,
        async ({ request }) => {
          // The order reaches the server; its answer never reaches the guest.
          await fetch(request.url, { method: "POST", body: await request.clone().text() });
          return HttpResponse.error();
        },
        { once: true }
      )
    );

    await user.click(payButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(/you won't be charged twice/);
    await user.click(payButton());

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(pickups()).toHaveLength(1);
  });

  it("goes to the same Pickup after a reload", async () => {
    const { pickups } = mockOnlinePickups();
    const { cart } = await readyToPay();
    await userEvent.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(cart.getByLabelText("Your name")).toBeDisabled();

    const user = reload();
    await openCart(user);
    await user.click(payButton());

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(assign.mock.calls[1]).toEqual(assign.mock.calls[0]);
    expect(pickups()).toHaveLength(1);
  });

  it("is usable again when the browser brings the page back from the payment page", async () => {
    const { pickups } = mockOnlinePickups();
    const { user } = await readyToPay();
    await user.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));

    fireEvent(window, Object.assign(new Event("pageshow"), { persisted: true }));
    await user.click(payButton());

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(pickups()).toHaveLength(1);
  });

  it("starts another Pickup for a changed cart, and finds the first one when it is changed back", async () => {
    const { pickups } = mockOnlinePickups();
    await readyToPay();
    await userEvent.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));

    const user = reload();
    const again = await openCart(user);
    await user.click(again.getByRole("button", { name: `Increase ${margherita.title}` }));
    await user.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(pickups().map((pickup) => pickup.totalCents)).toEqual([350, 700]);

    const last = reload();
    await last.click((await openCart(last)).getByRole("button", { name: `Decrease ${margherita.title}` }));
    await last.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(3));
    expect(assign.mock.calls[2]).toEqual(assign.mock.calls[0]);
    expect(pickups()).toHaveLength(2);
  });

  it("starts anew when the earlier Pickup ended unpaid", async () => {
    const { pickups, close, starts } = mockOnlinePickups();
    await readyToPay();
    await userEvent.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    close(pickups()[0].pickupToken);

    const user = reload();
    await openCart(user);
    await user.click(payButton());

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    expect(assign.mock.calls[1][0]).toContain(pickups()[1].pickupToken);
    expect(starts.map((start) => start.clientOrderId === starts[0].clientOrderId)).toEqual([true, true, false]);
  });

  it("opens the Pickup's own page and empties the cart when it is already paid", async () => {
    const { pickups, markPaid } = mockOnlinePickups();
    await readyToPay();
    await userEvent.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    const [{ pickupToken }] = pickups();
    markPaid(pickupToken);

    const user = reload();
    await openCart(user);
    await user.click(payButton());

    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
    expect(assign).toHaveBeenCalledTimes(1);

    // The same dish again is a new order now.
    const later = reload();
    await add(later, margherita.title);
    const cart = await openCart(later);
    await later.type(cart.getByLabelText("Your name"), "Mira");
    await later.click(payButton());
    await waitFor(() => expect(pickups()).toHaveLength(2));
  });
});

describe("an order that can't go through as it is", () => {
  it("asks for the name first", async () => {
    const { starts } = mockOnlinePickups();
    const user = openPage();
    await add(user, margherita.title);
    const cart = await openCart(user);

    await user.click(payButton());

    expect(cart.getByLabelText("Your name")).toHaveFocus();
    expect(cart.getByLabelText("Your name")).toHaveAccessibleDescription("Please enter your name.");
    expect(starts).toHaveLength(0);
  });

  it("names a dish that sold out meanwhile, and goes on once it is removed", async () => {
    const { changeItem } = mockOnlinePickups();
    const user = openPage();
    await add(user, margherita.title);
    await add(user, salami.title);
    const cart = await openCart(user);
    await user.type(cart.getByLabelText("Your name"), "Mira");
    changeItem(salami._id, { inStock: false });

    await user.click(payButton());

    expect(await cart.findByRole("alert")).toHaveTextContent(`${salami.title} is no longer available.`);
    await waitFor(() => expect(payButton()).toBeDisabled());
    await user.click(cart.getByRole("button", { name: `Remove ${salami.title}` }));
    expect(cart.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: `Pay ${formatCents(350)}` }));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
  });

  it("still names a dish that left the menu while the guest was away", async () => {
    const { removeItem } = mockOnlinePickups();
    await readyToPay();
    removeItem(margherita._id);

    const cart = await openCart(reload());

    expect(cart.getByRole("alert")).toHaveTextContent(`${margherita.title} is no longer available.`);
    expect(cart.getByRole("button", { name: `Remove ${margherita.title}` })).toBeEnabled();
  });

  it("shows a changed total before going to the payment page", async () => {
    const { changeItem, pickups } = mockOnlinePickups();
    const { user, cart } = await readyToPay();
    changeItem(margherita._id, { priceCents: 380 });

    await user.click(payButton());

    expect(await cart.findByRole("alert")).toHaveTextContent(/Your order is now 3,80\s€/);
    expect(assign).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: `Pay ${formatCents(380)}` }));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(pickups()).toHaveLength(1);
  });

  it("keeps the cart and says why when the restaurant stops taking orders", async () => {
    const { stopTaking } = mockOnlinePickups();
    const { user, cart } = await readyToPay();
    stopTaking("ONLINE_PAYMENT_UNAVAILABLE");

    await user.click(payButton());

    expect(await cart.findByRole("alert")).toHaveTextContent(/can't take online payments at the moment/);
    expect(cart.getByText(margherita.title)).toBeInTheDocument();
  });

  it.each([
    ["ONLINE_PICKUP_PAUSED", /paused online orders.*Try again later, or order at the counter/],
    ["RESTAURANT_CLOSED", /closed right now.*order online again tomorrow at 11:00/],
  ])("keeps the cart and says why when the answer is %s meanwhile", async (reason, message) => {
    vi.setSystemTime("2027-01-10T20:00:00Z");
    const { stopTaking, starts } = mockOnlinePickups();
    const { user, cart } = await readyToPay();
    stopTaking(reason, "2027-01-11T10:00:00.000Z");

    await user.click(payButton());

    expect(await cart.findByRole("alert")).toHaveTextContent(message);
    expect(cart.getByRole("alert")).toHaveTextContent(/Your cart stays here/);
    expect(cart.getByText(margherita.title)).toBeInTheDocument();

    // Once it takes orders again, the same press goes through.
    stopTaking("");
    await user.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(starts[1].clientOrderId).toBe(starts[0].clientOrderId);
  });

  it("doesn't order again while the payment for this order is still processed", async () => {
    const { pickups, keepProcessing, starts } = mockOnlinePickups();
    await readyToPay();
    await userEvent.click(payButton());
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    const [{ pickupToken }] = pickups();
    keepProcessing(pickupToken);

    const earlier = reload();
    await openCart(earlier);
    await earlier.click(payButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(/still being processed.*don't pay again/);
    expect(screen.queryByRole("button", { name: /^Pay / })).not.toBeInTheDocument();

    const user = reload();
    const cart = await openCart(user);
    await user.click(payButton());
    await waitFor(() => expect(starts).toHaveLength(3));

    expect(new Set(starts.map((start) => start.clientOrderId)).size).toBe(1);
    expect(pickups()).toHaveLength(1);
    await user.click(await cart.findByRole("link", { name: "See your order" }));
    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
  });

  it.each([
    ["providerError", /Nothing was charged, so please try again/],
    ["rateLimited", /try again in 5 minutes/],
    ["billEmpty", /nothing to pay for/],
  ] as const)("can be sent again after %s", async (name, message) => {
    mockOnlinePickups();
    const { user, cart } = await readyToPay();
    mockStartPickupResponse(startPickupErrors[name].status, startPickupErrors[name].body);

    await user.click(payButton());

    expect(await cart.findByRole("alert")).toHaveTextContent(message);
    expect(payButton()).toBeEnabled();
    expect(assign).not.toHaveBeenCalled();
  });
});
