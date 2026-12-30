import { act, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { restaurantSettings } from "../../../mocks/fixtures/restaurantSettings";
import { apiPaths } from "../../../mocks/handlers/paths";
import { mockChangeSettingsResponse, mockRestaurantSettings } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { renderBar } from "../../pickup/tests/renderBar";
import { openDashboard } from "./openDashboard";

const paused = { ...restaurantSettings.imbiss, onlinePickupPaused: true };

const button = (name: string) => screen.findByRole("button", { name }, { timeout: 5000 });

describe("pausing online ordering", () => {
  it.each(["owner", "admin"])("lets an %s pause and go on, and nothing else changes", async (role) => {
    mockRestaurantSettings(restaurantSettings.both);
    const user = openDashboard("/admin/settings", role);

    await user.click(await button("Pause online ordering"));
    expect(await screen.findByText("Online ordering is paused")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Pickup" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "Tables" })).toBeChecked();

    await user.click(await button("Resume online ordering"));
    expect(await screen.findByText("Online ordering is on")).toBeInTheDocument();
  });

  it("has nothing to pause while pickup is off", async () => {
    mockRestaurantSettings({ ...paused, pickupEnabled: false });
    openDashboard("/admin/settings");

    await screen.findByRole("switch", { name: "Pickup" }, { timeout: 5000 });
    expect(screen.queryByText(/^Online ordering is/)).not.toBeInTheDocument();
  });

  it("says so when it could not be saved", async () => {
    mockRestaurantSettings(restaurantSettings.both);
    mockChangeSettingsResponse(500);
    const user = openDashboard("/admin/settings");

    await user.click(await button("Pause online ordering"));

    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't save this. Please try again.");
    expect(screen.getByText("Online ordering is on")).toBeInTheDocument();
  });
});

describe("a change while the settings are being read again", () => {
  it("is not undone by the answer from before", async () => {
    mockRestaurantSettings(restaurantSettings.imbiss);
    const user = openDashboard("/admin/settings");
    const pause = await button("Pause online ordering");
    let answer = () => {};
    const asked = new Promise<void>((resolve) => {
      server.use(
        http.get(apiPaths.settings, async () => {
          resolve();
          await new Promise<void>((release) => {
            answer = release;
          });
          return HttpResponse.json(restaurantSettings.imbiss);
        })
      );
    });
    document.dispatchEvent(new Event("visibilitychange"));
    await asked;

    await user.click(pause);
    await screen.findByText("Online ordering is paused");
    answer();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(screen.getByText("Online ordering is paused")).toBeInTheDocument();
  });
});

describe("on the staff's list of Pickups", () => {
  afterEach(() => vi.useRealTimers());

  it("shows bar and kitchen the state, without a button", async () => {
    renderBar({ settings: paused });

    expect(await screen.findByText("Online ordering is paused")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New order" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /online ordering/ })).not.toBeInTheDocument();
  });

  it("follows a change made on another device, without a reload", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderBar({ settings: restaurantSettings.imbiss });
    await screen.findByText("Online ordering is on");
    mockRestaurantSettings(paused);

    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(await screen.findByText("Online ordering is paused")).toBeInTheDocument();
  });

  it("lets an admin who works in the kitchen pause", async () => {
    mockRestaurantSettings(restaurantSettings.imbiss);
    server.use(http.post("*/ws-ticket", () => HttpResponse.json({}, { status: 503 })));
    const user = openDashboard("/bar", "admin", "kitchen");

    await user.click(await button("Pause online ordering"));

    expect(await screen.findByText("Online ordering is paused")).toBeInTheDocument();
  });
});
