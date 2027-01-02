import { screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { imbissMenu, startPickupErrors } from "../../../mocks/fixtures/onlinePickup";
import { mockOnlinePickups, mockStartPickupResponse } from "../../../mocks/overrides";
import { assign, payButton, readyToPay } from "./openOrderPage";

const [margherita] = imbissMenu;

beforeEach(() => vi.stubEnv("VITE_CHECKOUT", "in_app"));

it("opens the Checkout inside the app", async () => {
  const { starts, pickups } = mockOnlinePickups();
  const { user } = await readyToPay();
  await user.click(payButton());

  expect(await screen.findByText(`Checkout of ${pickups()[0].pickupToken}`)).toBeInTheDocument();
  expect(starts[0].checkout).toBe("in_app");
  expect(assign).not.toHaveBeenCalled();
});

it("shows a new total before the Checkout opens", async () => {
  const { changeItem } = mockOnlinePickups();
  const { user } = await readyToPay();
  changeItem(margherita._id, { priceCents: 400 });
  await user.click(payButton());

  expect(await screen.findByRole("button", { name: /^Pay 4,00/ })).toBeEnabled();
  await user.click(payButton());
  expect(await screen.findByText(/^Checkout of/)).toBeInTheDocument();
});

it("goes on with the hosted Checkout that was started before the switch", async () => {
  vi.stubEnv("VITE_CHECKOUT", "hosted");
  const { pickups } = mockOnlinePickups();
  const { user } = await readyToPay();
  await user.click(payButton());
  await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
  window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  vi.stubEnv("VITE_CHECKOUT", "in_app");

  await user.click(await screen.findByRole("button", { name: /^Pay / }));

  await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
  expect(pickups()).toHaveLength(1);
});

it("says so when the server can't show the Checkout", async () => {
  mockOnlinePickups();
  const { user } = await readyToPay();
  mockStartPickupResponse(startPickupErrors.stripeNotConfigured.status, startPickupErrors.stripeNotConfigured.body);
  await user.click(payButton());

  expect(await screen.findByRole("alert")).toHaveTextContent("The payment page couldn't be opened.");
});
