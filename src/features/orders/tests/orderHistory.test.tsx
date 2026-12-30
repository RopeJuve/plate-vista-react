import { render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import ToastProvider from "../../../Components/ToastProvider";
import { orderHistory } from "../../../mocks/fixtures/orders";
import { staffBoard } from "../../../mocks/fixtures/staffBoard";
import { server } from "../../../mocks/server";
import Orders from "../../../pages/Orders";

/** The Location cell of each order in the history, top to bottom. */
const locations = async () => {
  await screen.findByRole("columnheader", { name: "Location" });
  await screen.findByRole("cell", { name: "4" });
  const [head, ...rows] = screen.getAllByRole("row");
  const column = within(head).getAllByRole("columnheader").findIndex((cell) => cell.textContent === "Location");
  return rows.map((row) => within(row).getAllByRole("cell")[column].textContent);
};

const renderHistory = () => {
  server.use(http.get("*/table", () => HttpResponse.json(staffBoard.tables)));
  render(
    <ToastProvider>
      <Orders />
    </ToastProvider>
  );
};

describe("order history", () => {
  it("shows a Pickup's number where a table's order shows its table", async () => {
    renderHistory();
    expect(await locations()).toEqual(["Pickup 47", "4"]);
  });

  it("says just Pickup should one ever have no number", async () => {
    const [pickup, table] = orderHistory.orders;
    server.use(http.get("*/orders", () => HttpResponse.json({ orders: [{ ...pickup, pickupNumber: null }, table], total: 2 })));
    renderHistory();
    expect(await locations()).toEqual(["Pickup", "4"]);
  });
});
