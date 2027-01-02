import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CustomerPage from "../../../Components/Customer/CustomerPage";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { SESSION_ID, unpaidBill } from "../../../mocks/fixtures/bill";
import { publicProfile } from "../../../mocks/fixtures/profile";
import { mockPublicProfileResponse } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";
import { emptyHours } from "../../restaurant-profile/openingHours";

const soup = {
  _id: "dish-soup",
  title: "Tomato soup",
  description: "",
  priceCents: 650,
  image: "",
  category: "Starters",
  inStock: true,
  station: "kitchen",
  popular: false,
};

/** No station has started on it yet. */
const pendingOrder = {
  ...unpaidBill.orders[0],
  status: "pending" as const,
  tickets: unpaidBill.orders[0].tickets.map((ticket) => ({ ...ticket, status: "pending" as const })),
};

// A Monday in winter, open 11:00–22:00 in Berlin, one hour ahead of UTC.
const hours = (close = "22:00") => ({ ...publicProfile, openingHours: { ...emptyHours(), mon: [{ open: "11:00", close }] } });
const MORNING = "2027-01-11T09:00:00Z";
const OPENING = "2027-01-11T10:00:00.000Z";
const EVENING = "2027-01-11T20:55:00Z";
const CLOSING = "2027-01-11T21:00:00Z";

const joined = () =>
  HttpResponse.json({ token: "guest-token", session: { _id: SESSION_ID, tableId: "table-4", tableNumber: 4 } });
const refused = () =>
  HttpResponse.json({ code: "RESTAURANT_CLOSED", message: "Closed", details: { nextOpensAt: OPENING } }, { status: 409 });

const scan = (answer: () => Response) => {
  const joins = vi.fn(answer);
  server.use(
    http.post("*/auth/table/:qrCode", () => joins() as HttpResponse<null>),
    http.get("*/r/:slug/menu-items", () => HttpResponse.json([soup]))
  );
  const realtime = createMockRealtime();
  render(
    <ContextProvider>
      <RealtimeTestProviders realtime={realtime} path="/r/demo/t/qr-table-4">
        <Routes>
          <Route path="/r/:slug/t/:qrCode" element={<CustomerPage />} />
        </Routes>
      </RealtimeTestProviders>
    </ContextProvider>
  );
  return { joins, realtime, user: userEvent.setup() };
};

/** The page comes back into view at `time`, which reads the clock again. */
const lookAt = (time: string) => {
  vi.setSystemTime(time);
  fireEvent(document, new Event("visibilitychange"));
};

const addSoup = () => screen.findByRole("button", { name: "Add Tomato soup to cart" });

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  mockPublicProfileResponse(200, hours());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

describe("scanning a free table while the restaurant is closed", () => {
  it("shows the menu to read, when it opens, and nothing of a table", async () => {
    vi.setSystemTime(MORNING);
    const { joins } = scan(refused);

    expect(await addSoup()).toBeDisabled();
    expect(await screen.findByText("You can order again today at 11:00.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /waiter/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Open cart/ })).not.toBeInTheDocument();
    expect(joins).toHaveBeenCalledTimes(1);
  });

  it("joins the table by itself once the restaurant opens", async () => {
    vi.setSystemTime(MORNING);
    const { joins } = scan(refused);
    await screen.findByText("You can order again today at 11:00.");

    joins.mockImplementation(joined);
    lookAt(OPENING);

    await waitFor(async () => expect(await addSoup()).toBeEnabled());
    expect(screen.queryByText("Closed right now")).not.toBeInTheDocument();
    expect(joins).toHaveBeenCalledTimes(2);
  });

  it("keeps the menu, without asking over and over, when the phone's clock is ahead", async () => {
    vi.setSystemTime(MORNING);
    const { joins } = scan(refused);
    await screen.findByText("You can order again today at 11:00.");

    lookAt(OPENING);

    await waitFor(() => expect(joins).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(joins).toHaveBeenCalledTimes(2);
    expect(await addSoup()).toBeDisabled();
  });
});

describe("a seated guest at closing time", () => {
  it("can't add or send any more, and still reaches the bill and the waiter", async () => {
    vi.setSystemTime(EVENING);
    const { realtime, user } = scan(joined);
    await user.click(await addSoup());
    realtime.open();

    lookAt(CLOSING);

    expect(await screen.findByText("Please ask your staff if you need anything.")).toBeInTheDocument();
    expect(await addSoup()).toBeDisabled();
    expect(screen.getByRole("button", { name: /waiter/i })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: /^Open cart/ }));
    const cart = within(screen.getByRole("dialog", { name: "Cart" }));
    expect(cart.getByText(/closed right now, so nothing more can be ordered/)).toBeInTheDocument();
    expect(cart.getByRole("button", { name: "Order now" })).toBeDisabled();
    expect(cart.getByRole("button", { name: "Increase Tomato soup" })).toBeDisabled();
    await user.click(cart.getByRole("button", { name: /^Bill/ }));
    expect(cart.getByText("Total")).toBeInTheDocument();
  });

  it("can cancel an order the kitchen hasn't started, but not change it", async () => {
    vi.setSystemTime(EVENING);
    const { realtime, user } = scan(joined);
    await addSoup();
    realtime.open();
    await user.click(screen.getByRole("button", { name: /^Open cart/ }));
    await user.click(screen.getByRole("button", { name: /^Bill/ }));
    realtime.emit("order.created", { order: pendingOrder });
    expect(await screen.findByRole("button", { name: "Edit" })).toBeInTheDocument();

    lookAt(CLOSING);

    await waitFor(() => expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Cancel order" })).toBeEnabled();
  });

  it("goes on when the owner has changed the hours to stay open longer", async () => {
    vi.setSystemTime(EVENING);
    scan(joined);
    expect(await addSoup()).toBeEnabled();
    await screen.findByText("· until 22:00");

    mockPublicProfileResponse(200, hours("23:30"));
    lookAt(CLOSING);

    expect(await screen.findByText("· until 23:30")).toBeInTheDocument();
    expect(await addSoup()).toBeEnabled();
  });
});
