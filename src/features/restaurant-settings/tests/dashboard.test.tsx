import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { restaurantSettings } from "../../../mocks/fixtures/restaurantSettings";
import { mockRestaurantSettings, mockSettingsResponse } from "../../../mocks/overrides";
import { markOnboarding } from "../../admin/onboarding";
import { openDashboard } from "./openDashboard";

/** The nav groups as they were before the switches, plus the Settings page. */
const EVERY_LINK = [
  "Overview",
  "Daily Sales",
  "Total Income",
  "Trending Dishes",
  "Total Orders",
  "Best Employees",
  "Menu",
  "Categories",
  "Orders",
  "Tables",
  "Employees",
  "QR Codes",
  "Till & payments",
  "Restaurant profile",
  "Settings",
];

// The first test in the file loads the lazy pages in a cold worker.
const navLinks = async () => {
  const nav = await screen.findByRole("navigation", { name: "Admin" }, { timeout: 5000 });
  return within(nav)
    .getAllByRole("link")
    .map((link) => link.textContent)
    .filter((name) => name !== "Plate Vista");
};

const heading = (name: string) => screen.findByRole("heading", { level: 1, name }, { timeout: 5000 });

describe("Dashboard of a Restaurant", () => {
  it.each(["restaurant", "both"] as const)("shows tables and their QR codes (%s)", async (setup) => {
    mockRestaurantSettings(restaurantSettings[setup]);
    openDashboard("/admin/tables");
    expect(await heading("Tables")).toBeInTheDocument();
    expect(await navLinks()).toEqual(EVERY_LINK);
  });

  it("asks a new owner for a table and a menu item", async () => {
    markOnboarding();
    openDashboard("/admin/overview");
    expect(await screen.findByText(/Create your first table and menu item/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a table" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a menu item" })).toBeInTheDocument();
  });

  it("stays as it was when the settings cannot be loaded", async () => {
    mockSettingsResponse(500);
    openDashboard("/admin/tables");
    expect(await heading("Tables")).toBeInTheDocument();
    expect(await navLinks()).toEqual(EVERY_LINK);
  });
});

describe("Dashboard of an Imbiss", () => {
  it("leaves tables and their QR codes out of the nav", async () => {
    mockRestaurantSettings(restaurantSettings.imbiss);
    openDashboard("/admin/overview");
    await heading("Overview");
    expect(await navLinks()).toEqual(EVERY_LINK.filter((name) => name !== "Tables" && name !== "QR Codes"));
  });

  it.each(["/admin/tables", "/admin/qrcodes"])("sends a direct link to %s to the overview", async (path) => {
    mockRestaurantSettings(restaurantSettings.imbiss);
    openDashboard(path);
    expect(await heading("Overview")).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe("/admin/overview"));
  });

  it("asks a new owner for a menu item only", async () => {
    mockRestaurantSettings(restaurantSettings.imbiss);
    markOnboarding();
    openDashboard("/admin/overview");
    expect(await screen.findByRole("button", { name: "Add a menu item" }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a table" })).not.toBeInTheDocument();
    expect(screen.queryByText(/first table|QR code/)).not.toBeInTheDocument();
  });
});
