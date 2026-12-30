import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { paidPickupBill, PICKUP_ID, pickupBoards } from "../../../mocks/fixtures/pickups";
import { restaurantSettings } from "../../../mocks/fixtures/restaurantSettings";
import { mockBillResponse } from "../../../mocks/overrides";
import { clearTokens } from "../../../shared/api/tokens";
import type { ClosedSession, StaffBoard } from "../../../shared/realtime/protocol";
import { renderBar } from "./renderBar";

afterEach(() => clearTokens());

const closedPickup: ClosedSession = {
  _id: PICKUP_ID,
  kind: "pickup",
  tableId: null,
  tableNumber: null,
  pickupNumber: 47,
  guestName: "Ada",
  status: "closed",
  openedAt: "2026-11-07T18:35:00.000Z",
  closedAt: "2026-11-07T18:55:00.000Z",
  totalCents: 1200,
};

const closedTable: ClosedSession = {
  _id: "session-closed",
  kind: "table",
  tableId: "table-4",
  tableNumber: 4,
  pickupNumber: null,
  guestName: null,
  status: "closed",
  openedAt: "2026-11-07T17:00:00.000Z",
  closedAt: "2026-11-07T18:30:00.000Z",
  totalCents: 2050,
};

const board: StaffBoard = { ...pickupBoards.none, recentlyClosed: [closedPickup, closedTable] };

const closedRows = async () =>
  within(await screen.findByRole("region", { name: "Recently closed" })).getAllByRole("button");

describe("recently closed", () => {
  it("lists tables and Pickups on the floor, each under its own number", async () => {
    const { user } = renderBar({ board, settings: restaurantSettings.both, path: "/bar?view=tables" });
    const [pickup, table] = await closedRows();
    expect(within(pickup).getByText("Pickup 47")).toBeInTheDocument();
    expect(pickup).toHaveAccessibleName(/^Show bill for Pickup 47, closed/);
    expect(within(table).getByText("T4")).toBeInTheDocument();
    expect(table).toHaveAccessibleName(/^Show bill for table 4, closed/);

    mockBillResponse(200, paidPickupBill);
    await user.click(pickup);
    const dialog = await screen.findByRole("dialog", { name: "Pickup 47 bill" });
    expect(await within(dialog).findByText("Margherita slice")).toBeInTheDocument();
  });

  it("titles a table's bill as before", async () => {
    const { user } = renderBar({ board, settings: restaurantSettings.both, path: "/bar?view=tables" });
    await user.click((await closedRows())[1]);
    expect(await screen.findByRole("dialog", { name: "Table 4 bill" })).toBeInTheDocument();
  });

  it("lists only the Pickups with the Pickups, so an Imbiss without tables finds them too", async () => {
    renderBar({ board });
    const rows = await closedRows();
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText("Pickup 47")).toBeInTheDocument();
  });

  it("gets a Pickup as soon as it is handed over", async () => {
    const { realtime } = renderBar({ board: pickupBoards.ready });
    await screen.findByRole("article", { name: "Pickup 47" });
    realtime.emit("session.closed", { sessionId: PICKUP_ID, tableId: null });
    expect(within((await closedRows())[0]).getByText("Pickup 47")).toBeInTheDocument();
  });

  it("does not list an order that was discarded unpaid", async () => {
    const { realtime } = renderBar({ board: pickupBoards.waiting });
    await screen.findByRole("article", { name: "Ada" });
    realtime.emit("session.closed", { sessionId: PICKUP_ID, tableId: null });
    expect(await screen.findByText("No Pickups right now")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Recently closed" })).not.toBeInTheDocument();
  });
});
