import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cardReaderLists } from "../../../mocks/fixtures/cardReaders";
import { onlinePaymentErrors, payoutAccounts } from "../../../mocks/fixtures/onlinePayments";
import { publicProfile } from "../../../mocks/fixtures/profile";
import { restaurantSettings } from "../../../mocks/fixtures/restaurantSettings";
import { inactiveTse } from "../../../mocks/fixtures/tse";
import {
  mockCardReadersResponse,
  mockOnlinePickups,
  mockPayoutAccountResponse,
  mockPickupAvailabilityResponse,
  mockPublicProfileResponse,
  mockRestaurantSettings,
  mockTseResponse,
} from "../../../mocks/overrides";
import { qrCodeImageSrc } from "../../../shared/links/qrCodeImage";
import { openDashboard } from "../../restaurant-settings/tests/openDashboard";

const ADDRESS = "https://guests.example/r/pizza-eck/pickup";

const section = () => screen.findByRole("region", { name: "Order page" }, { timeout: 5000 });
const missing = async () => within(await section()).findByRole("list", { name: "What is missing" });

const openSettings = (role = "owner") => {
  localStorage.setItem("restaurantSlug", "pizza-eck");
  return openDashboard("/admin/settings", role);
};

beforeEach(() => {
  vi.stubEnv("VITE_PLATE_VISTA_URL", "https://guests.example/");
  mockRestaurantSettings(restaurantSettings.imbiss);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Order page link", () => {
  it.each(["owner", "admin"])("lets an %s copy the address of the order page", async (role) => {
    const user = openSettings(role);
    const card = within(await section());
    expect(card.getByText(ADDRESS)).toBeInTheDocument();

    await user.click(card.getByRole("button", { name: "Copy link" }));
    expect(await card.findByText("Link copied")).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(ADDRESS);
  });

  it("offers the address to copy by hand when the browser refuses", async () => {
    const user = openSettings();
    const card = within(await section());
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));

    await user.click(card.getByRole("button", { name: "Copy link" }));
    expect(await card.findByRole("textbox", { name: "Copy this address" })).toHaveValue(ADDRESS);
  });

  it.each(["owner", "admin"])("lets an %s print a QR code with the restaurant's name and logo", async (role) => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const user = openSettings(role);
    const card = within(await section());

    expect(await card.findByText("Trattoria Sole")).toBeInTheDocument();
    expect(card.getByRole("img", { name: "Trattoria Sole logo" })).toHaveAttribute("src", publicProfile.logoUrl);
    const expected = await qrCodeImageSrc(ADDRESS);
    expect(await card.findByRole("img", { name: "QR code for your order page" })).toHaveAttribute("src", expected);

    await user.click(card.getByRole("button", { name: "Print QR code" }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("prints the name alone for a restaurant without a logo", async () => {
    mockPublicProfileResponse(200, { ...publicProfile, logoUrl: null });
    openSettings();
    const card = within(await section());
    expect(await card.findByText("Trattoria Sole")).toBeInTheDocument();
    expect(card.queryByRole("img", { name: /logo/ })).not.toBeInTheDocument();
    await waitFor(() => expect(card.getByRole("button", { name: "Print QR code" })).toBeEnabled());
  });

  it("prints nothing without the restaurant's name, but still gives the link", async () => {
    mockPublicProfileResponse(500);
    openSettings();
    const card = within(await section());
    expect(await card.findByText(/couldn't load your restaurant's name and logo/i)).toBeInTheDocument();
    expect(card.queryByRole("button", { name: "Print QR code" })).not.toBeInTheDocument();
    expect(card.getByRole("button", { name: "Copy link" })).toBeEnabled();
  });

  it("is shown only while pickup is on", async () => {
    mockRestaurantSettings(restaurantSettings.both);
    const user = openSettings();
    await section();

    const pickup = screen.getByRole("switch", { name: "Pickup" });
    await user.click(pickup);
    await waitFor(() => expect(screen.queryByRole("region", { name: "Order page" })).not.toBeInTheDocument());
    await user.click(pickup);
    expect(await section()).toBeInTheDocument();
  });

  it("says when this app does not know where guests order", async () => {
    vi.stubEnv("VITE_PLATE_VISTA_URL", "");
    openSettings();
    const card = within(await section());
    expect(card.getByText(/VITE_PLATE_VISTA_URL is not set/)).toBeInTheDocument();
    expect(card.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("What is missing before guests can order", () => {
  beforeEach(() => {
    mockOnlinePickups({ reason: "ONLINE_PAYMENT_UNAVAILABLE" });
  });

  it("names the TSE and the Payout Account to the owner, and where to set them up", async () => {
    mockTseResponse(200, inactiveTse);
    mockPayoutAccountResponse(200, payoutAccounts.notConnected);
    openSettings();

    const items = within(await missing()).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Activate the TSE. It signs every payment.",
      "Set up the Payout Account. Stripe pays your money out to it.",
    ]);
    const card = within(await section());
    expect(card.getByRole("link", { name: "Open Till & payments" })).toHaveAttribute("href", "/admin/kasse");
    // The link and the code can be prepared meanwhile.
    expect(card.getByRole("button", { name: "Copy link" })).toBeEnabled();
  });

  it.each([
    ["onboardingUnfinished", "Finish setting up the Payout Account."],
    ["underReview", "Stripe is still reviewing your Payout Account. This can take up to a few days."],
    ["readySwitchedOff", "Switch online payments on."],
  ] as const)("tells the owner where the Payout Account stands (%s)", async (account, text) => {
    mockPayoutAccountResponse(200, payoutAccounts[account]);
    openSettings();
    expect((await missing()).textContent).toBe(text);
  });

  it("sends an admin, who cannot open the Payout Account, to the owner", async () => {
    mockTseResponse(200, inactiveTse);
    mockCardReadersResponse(200, cardReaderLists.payoutNotReady);
    openSettings("admin");
    const items = within(await missing()).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Activate the TSE. It signs every payment.",
      "Ask the owner to finish setting up the Payout Account.",
    ]);
  });

  it("sends an admin to the owner when only the owner can see why", async () => {
    openSettings("admin");
    expect((await missing()).textContent).toBe("Ask the owner to check online payments.");
  });

  it("says when the server has no online payments", async () => {
    mockPayoutAccountResponse(onlinePaymentErrors.stripeNotConfigured.status, onlinePaymentErrors.stripeNotConfigured.body);
    openSettings();
    expect((await missing()).textContent).toBe("Online payments aren't available on this server yet.");
  });

  it("still says that something is missing when it cannot find out what", async () => {
    mockTseResponse(500);
    mockPayoutAccountResponse(500);
    openSettings();
    expect((await missing()).textContent).toBe("Check the TSE and online payments.");
  });
});

describe("When guests can order", () => {
  it.each([null, "ONLINE_PICKUP_PAUSED", "RESTAURANT_CLOSED"])("has nothing to complain about (%s)", async (reason) => {
    mockOnlinePickups({ reason });
    openSettings();
    const card = within(await section());
    expect(await card.findByText("Trattoria Sole")).toBeInTheDocument();
    expect(card.queryByRole("list")).not.toBeInTheDocument();
    expect(card.queryByText(/couldn't check/)).not.toBeInTheDocument();
  });

  it("says that the server has to be set up first, which no setting here changes", async () => {
    mockOnlinePickups({ reason: "PICKUP_UNAVAILABLE" });
    openSettings();
    const card = within(await section());
    expect(await card.findByText(/Guests can't order here yet\. The server still has to be set up/)).toBeInTheDocument();
    expect(card.queryByRole("link", { name: /Till/ })).not.toBeInTheDocument();
  });

  it("says so when it could not check", async () => {
    mockPickupAvailabilityResponse(500);
    openSettings();
    const card = within(await section());
    expect(await card.findByText(/couldn't check whether guests can pay online/i)).toBeInTheDocument();
  });
});
