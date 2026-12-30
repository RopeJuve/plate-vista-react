import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { restaurantSettings, tablesInUseError } from "../../../mocks/fixtures/restaurantSettings";
import { mockChangeSettingsResponse, mockRestaurantSettings, mockSettingsResponse } from "../../../mocks/overrides";
import { openDashboard } from "./openDashboard";

const tables = () => screen.findByRole("switch", { name: "Tables" }, { timeout: 5000 });
const pickup = () => screen.findByRole("switch", { name: "Pickup" }, { timeout: 5000 });
const tablesLink = () => screen.queryByRole("link", { name: "Tables" });

describe("Settings page", () => {
  it.each([
    ["restaurant", "Restaurant", true, false],
    ["imbiss", "Imbiss", false, true],
    ["both", "Restaurant", true, true],
  ] as const)("shows what is switched on (%s)", async (setup, type, tablesOn, pickupOn) => {
    mockRestaurantSettings(restaurantSettings[setup]);
    openDashboard("/admin/settings");
    expect((await tables()).getAttribute("aria-checked")).toBe(String(tablesOn));
    expect((await pickup()).getAttribute("aria-checked")).toBe(String(pickupOn));
    expect(screen.getByRole("radio", { name: type })).toBeChecked();
  });

  it.each(["owner", "admin"])("lets an %s add tables to an Imbiss, and the nav follows", async (role) => {
    mockRestaurantSettings(restaurantSettings.imbiss);
    const user = openDashboard("/admin/settings", role);
    const tablesSwitch = await tables();
    expect(tablesLink()).not.toBeInTheDocument();

    await user.click(tablesSwitch);
    await waitFor(() => expect(tablesSwitch).toBeChecked());
    expect(await pickup()).toBeChecked();
    expect(tablesLink()).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "QR Codes" })).toBeInTheDocument();
  });

  it("corrects the type without touching the switches", async () => {
    mockRestaurantSettings(restaurantSettings.restaurant);
    const user = openDashboard("/admin/settings");
    await tables();

    await user.click(screen.getByRole("radio", { name: "Imbiss" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "Imbiss" })).toBeChecked());
    expect(await tables()).toBeChecked();
    expect(await pickup()).not.toBeChecked();
  });

  it("explains why the only way of ordering cannot be switched off", async () => {
    mockRestaurantSettings(restaurantSettings.restaurant);
    const user = openDashboard("/admin/settings");

    await user.click(await tables());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Guests need at least one way to order. Switch pickup on first."
    );
    expect(await tables()).toBeChecked();

    // Following the advice works, and the message goes away.
    await user.click(await pickup());
    await waitFor(async () => expect(await pickup()).toBeChecked());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(await tables());
    await waitFor(async () => expect(await tables()).not.toBeChecked());
    expect(tablesLink()).not.toBeInTheDocument();
  });

  it("explains the same for an Imbiss with pickup only", async () => {
    mockRestaurantSettings(restaurantSettings.imbiss);
    const user = openDashboard("/admin/settings");

    await user.click(await pickup());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Guests need at least one way to order. Switch tables on first."
    );
    expect(await pickup()).toBeChecked();
  });

  it("explains that an open table has to be closed first", async () => {
    mockRestaurantSettings(restaurantSettings.both);
    mockChangeSettingsResponse(409, tablesInUseError);
    const user = openDashboard("/admin/settings");

    await user.click(await tables());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A table is still open. Close every open table, then switch tables off."
    );
    expect(await tables()).toBeChecked();
    expect(tablesLink()).toBeInTheDocument();
  });

  it("shows what is really switched on when another device changed it first", async () => {
    mockRestaurantSettings(restaurantSettings.both);
    const user = openDashboard("/admin/settings");
    expect(await pickup()).toBeChecked();
    mockRestaurantSettings(restaurantSettings.restaurant);

    await user.click(await tables());
    expect(await screen.findByRole("alert")).toHaveTextContent("Switch pickup on first.");
    await waitFor(async () => expect(await pickup()).not.toBeChecked());
    expect(await tables()).toBeChecked();
  });

  it("says so when a change could not be saved", async () => {
    mockRestaurantSettings(restaurantSettings.both);
    mockChangeSettingsResponse(500);
    const user = openDashboard("/admin/settings");

    await user.click(await pickup());
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't save this. Please try again.");
    expect(await pickup()).toBeChecked();
  });

  it("offers a reload instead of guessed settings when they cannot be loaded", async () => {
    mockSettingsResponse(500);
    const user = openDashboard("/admin/settings");
    const reload = await screen.findByRole("button", { name: "Reload" }, { timeout: 5000 });
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();

    mockRestaurantSettings(restaurantSettings.imbiss);
    await user.click(reload);
    expect(await pickup()).toBeChecked();
    expect(tablesLink()).not.toBeInTheDocument();
  });
});
