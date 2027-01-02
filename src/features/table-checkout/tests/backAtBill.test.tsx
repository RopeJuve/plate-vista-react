import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../../../App";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { TABLE_PATH } from "../../../mocks/handlers/tableBill";
import { mockTable } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { SHOW_BILL } from "../../guest-ordering/guestTablePaths";

const openApp = () =>
  render(
    <ContextProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ContextProvider>
  );

const cartButton = () => screen.findByRole("button", { name: /^Open cart/, hidden: true }, { timeout: 5000 });
const bill = () => screen.queryByRole("dialog", { name: "Cart" });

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
  server.use(http.get("*/r/:slug/menu-items", () => HttpResponse.json([])));
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("opens the bill once for a guest back from paying, and not again when they reload", async () => {
  mockTable();
  // As the Checkout leads back to the table's page, at an address with a query of its own.
  window.history.pushState({ usr: SHOW_BILL, key: "back", idx: 0 }, "", `${TABLE_PATH}?from=poster`);
  const entries = window.history.length;
  openApp();
  await cartButton();
  await waitFor(() => expect(bill()).toBeInTheDocument());

  cleanup();
  openApp();
  await cartButton();

  expect(bill()).not.toBeInTheDocument();
  expect(window.location.pathname + window.location.search).toBe(`${TABLE_PATH}?from=poster`);
  expect(window.history.length).toBe(entries);
});
