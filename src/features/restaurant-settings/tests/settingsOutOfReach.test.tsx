import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { restaurantSettings } from "../../../mocks/fixtures/restaurantSettings";
import { apiPaths } from "../../../mocks/handlers/paths";
import { mockRestaurantSettings, mockSettingsResponse } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { renderBar } from "../../pickup/tests/renderBar";
import { openDashboard } from "./openDashboard";

const nav = () => screen.findByRole("navigation", { name: "Admin" }, { timeout: 5000 });
const tablesLink = async () => within(await nav()).queryByRole("link", { name: "Tables" });
const barTab = (name: RegExp) => screen.findByRole("tab", { name }, { timeout: 5000 });
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const settingsNeverAnswer = () => server.use(http.get(apiPaths.settings, () => delay("infinite")));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("settings that can't be loaded at first", () => {
  it("are asked for again by the dashboard, whichever page is open", async () => {
    mockSettingsResponse(500);
    openDashboard("/admin/overview");
    expect(await tablesLink()).toBeInTheDocument();

    mockRestaurantSettings(restaurantSettings.imbiss);
    await pass(5_000);

    await waitFor(async () => expect(await tablesLink()).not.toBeInTheDocument());
  });

  it("are asked for again on the staff screens, while the connection stays as it is", async () => {
    renderBar();
    mockSettingsResponse(500);
    expect(await barTab(/Dine In/)).toBeInTheDocument();

    mockRestaurantSettings(restaurantSettings.imbiss);
    await pass(5_000);

    expect(await barTab(/Pickups/)).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Dine In/ })).not.toBeInTheDocument();
  });

  it("are those this device saw last, so an Imbiss sees no tables", async () => {
    localStorage.setItem("restaurantId", "r1");
    mockRestaurantSettings(restaurantSettings.imbiss);
    openDashboard("/admin/overview");
    expect(await tablesLink()).not.toBeInTheDocument();
    cleanup();

    mockSettingsResponse(500);
    openDashboard("/admin/overview");
    expect(await tablesLink()).not.toBeInTheDocument();
    cleanup();

    // Another restaurant on the same device is not taken for this one.
    localStorage.setItem("restaurantId", "r2");
    openDashboard("/admin/overview");
    expect(await tablesLink()).toBeInTheDocument();
  });
});

describe("settings that don't answer", () => {
  it("keep neither the dashboard nor the staff screens waiting for long", async () => {
    settingsNeverAnswer();
    openDashboard("/admin/overview");
    await pass(6_000);
    expect(await tablesLink()).toBeInTheDocument();
    cleanup();

    renderBar();
    settingsNeverAnswer();
    await pass(6_000);
    expect(await barTab(/Dine In/)).toBeInTheDocument();
  });

  it("count as soon as they are there after all", async () => {
    let answer = () => {};
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.get(apiPaths.settings, async () => {
        await answered;
        return HttpResponse.json(restaurantSettings.imbiss);
      })
    );
    openDashboard("/admin/overview");
    await pass(6_000);
    expect(await tablesLink()).toBeInTheDocument();

    answer();

    await waitFor(async () => expect(await tablesLink()).not.toBeInTheDocument());
  });

  it("don't show a guess while they may still come", async () => {
    settingsNeverAnswer();
    openDashboard("/admin/overview");
    await pass(2_000);

    expect(screen.queryByRole("navigation", { name: "Admin" })).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });
});

describe("a change made on another device", () => {
  it("reaches staff who stay on their tables", async () => {
    renderBar({ settings: restaurantSettings.restaurant });
    await screen.findByLabelText("Plate Vista board");
    expect(screen.queryByRole("tab", { name: /Pickups/ })).not.toBeInTheDocument();
    mockRestaurantSettings(restaurantSettings.both);

    await pass(60_000);

    expect(await barTab(/Pickups/)).toBeInTheDocument();
    expect(await barTab(/Dine In/)).toHaveAttribute("aria-selected", "true");
  });
});
