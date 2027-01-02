import { act, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GOOD_CARD, setFakePayment } from "../../../mocks/fakePaymentSettings";
import { server } from "../../../mocks/server";
import { attemptFor, latestPickupToken, rememberPickup } from "../pickupDraft";
import { fillFields, openCheckout, payButton, waitingPickup } from "./openCheckoutPage";

const SLUG = "pizza-eck";
const MINUTE = 60_000;

const heading = (name: string) => screen.findByRole("heading", { name });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
/** The fields are there, and the page has begun to watch the payment. */
const opened = async () => {
  await payButton();
  await wait(50);
};
const notice = /^Less than/;
const fieldsShown = () => screen.queryByLabelText("Card number") !== null;

/** The guest sent this cart from the same device, which remembers it until it is over. */
const sentFromHere = (pickupToken: string) =>
  rememberPickup(SLUG, attemptFor(SLUG, [{ productId: "1", quantity: 1 }], "Mira"), pickupToken);

/** No request gets through any more. */
const loseConnection = () => server.use(http.all("*", () => HttpResponse.error()));

beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }));

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("the time to pay", () => {
  it("is mentioned for the last 5 minutes, and announced", async () => {
    const { pickupToken, leaveMinutes } = waitingPickup();
    leaveMinutes(pickupToken, 6);
    openCheckout(pickupToken);
    await opened();
    expect(screen.queryByText(notice)).not.toBeInTheDocument();

    await wait(MINUTE + 1_000);

    const [announced, shown] = screen.getAllByText("Less than 5 minutes left to pay");
    expect(announced).toHaveAttribute("role", "status");
    expect(shown).toBeVisible();
    await wait(4 * MINUTE);
    expect(screen.getAllByText("Less than a minute left to pay")).toHaveLength(2);
    expect(fieldsShown()).toBe(true);
  });

  it("takes the fields away when it runs out, and leads to a new payment only once it is known how this one ended", async () => {
    const { pickupToken, leaveMinutes, expire, close } = waitingPickup();
    sentFromHere(pickupToken);
    leaveMinutes(pickupToken, 1);
    openCheckout(pickupToken);
    await opened();

    expire(pickupToken);
    await wait(MINUTE + 1_000);

    expect(await heading("Time to pay ran out")).toHaveFocus();
    expect(fieldsShown()).toBe(false);
    expect(screen.queryByText(/Nothing was ordered/)).not.toBeInTheDocument();
    expect(latestPickupToken(SLUG)).toBe(pickupToken);

    close(pickupToken);
    await wait(15_000);
    expect(screen.getByText(/Nothing was ordered/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your order" })).toHaveAttribute("href", "/r/pizza-eck/pickup");
    expect(latestPickupToken(SLUG)).toBeUndefined();
  });

  it("is over only when the server says so: a phone's clock can be wrong", async () => {
    const { pickupToken, leaveMinutes, expire } = waitingPickup();
    // For this phone the time was up long ago.
    leaveMinutes(pickupToken, -10);
    openCheckout(pickupToken);
    await opened();

    await wait(2 * MINUTE);
    expect(fieldsShown()).toBe(true);
    expect(screen.queryByText(notice)).not.toBeInTheDocument();

    expire(pickupToken);
    await wait(15_000);
    expect(await heading("Time to pay ran out")).toBeInTheDocument();
  });

  it("is also what ran out when the server has ended the order since", async () => {
    const { pickupToken, leaveMinutes, close } = waitingPickup();
    leaveMinutes(pickupToken, 1);
    openCheckout(pickupToken);
    await opened();
    vi.setSystemTime(Date.now() + 40 * MINUTE);
    close(pickupToken);

    act(() => void document.dispatchEvent(new Event("visibilitychange")));

    expect(await heading("Time to pay ran out")).toBeInTheDocument();
  });
});

describe("a payment that changes in another tab", () => {
  it("is noticed when it was cancelled", async () => {
    const { pickupToken, close } = waitingPickup();
    sentFromHere(pickupToken);
    openCheckout(pickupToken);
    await opened();

    close(pickupToken);
    await wait(15_000);

    expect(await heading("This payment was stopped")).toHaveFocus();
    expect(fieldsShown()).toBe(false);
    expect(screen.getByText(/Nothing was ordered/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your order" })).toBeInTheDocument();
    expect(latestPickupToken(SLUG)).toBeUndefined();
  });

  it("is noticed at once when the guest comes back to this tab after paying in the other", async () => {
    const { pickupToken, markPaid } = waitingPickup();
    openCheckout(pickupToken);
    await opened();
    markPaid(pickupToken);

    act(() => void document.dispatchEvent(new Event("visibilitychange")));

    expect(await heading("This order is already paid")).toHaveFocus();
    expect(fieldsShown()).toBe(false);
    expect(screen.getByRole("link", { name: "See your order" })).toHaveAttribute(
      "href",
      `/r/pizza-eck/pickup/${pickupToken}`
    );
  });

  it("doesn't touch what the guest typed while nothing changed, or while the server can't be asked", async () => {
    const { pickupToken } = waitingPickup();
    const user = openCheckout(pickupToken);
    await fillFields(user, GOOD_CARD);
    await wait(40_000);
    loseConnection();
    await wait(40_000);

    expect(screen.getByLabelText("Card number")).toHaveValue(GOOD_CARD);
    expect(await payButton()).toBeEnabled();
  });
});

describe("a connection that is lost while paying", () => {
  const payOffline = async () => {
    const restaurant = waitingPickup();
    const user = openCheckout(restaurant.pickupToken);
    await fillFields(user, GOOD_CARD);
    const button = await payButton();
    loseConnection();
    await user.click(button);
    expect(await heading("We couldn't check your payment")).toHaveFocus();
    expect(fieldsShown()).toBe(false);
    return restaurant;
  };

  const backOnline = (handlers: ReturnType<typeof waitingPickup>["handlers"]) => {
    server.use(...handlers);
    act(() => void window.dispatchEvent(new Event("online")));
  };

  it("leads to the Pickup once it turns out that the payment went through", async () => {
    const { pickupToken, finishCheckout, handlers } = await payOffline();
    finishCheckout(pickupToken);
    backOnline(handlers);

    expect(await screen.findByText(`Status of ${pickupToken}`)).toBeInTheDocument();
  });

  it("lets the guest pay again once it turns out that it didn't", async () => {
    const { handlers } = await payOffline();
    backOnline(handlers);

    expect(await payButton()).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("you won't be charged twice");
  });
});

describe("fields that don't load", () => {
  it("never send the guest to the hosted page", async () => {
    setFakePayment({ load: "fail" });
    const { pickupToken } = waitingPickup();
    const user = openCheckout(pickupToken);
    expect(await heading("The payment couldn't be loaded")).toHaveFocus();

    setFakePayment({});
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(fieldsShown()).toBe(true));
  });

  it("are not blamed when the time had run out", async () => {
    setFakePayment({ load: "never" });
    const { pickupToken, expire } = waitingPickup();
    openCheckout(pickupToken);
    await opened();
    expire(pickupToken);
    await wait(15_000);

    expect(await heading("Time to pay ran out")).toBeInTheDocument();
  });
});
