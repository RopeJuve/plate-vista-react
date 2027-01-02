import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import CustomerPage from "../../../Components/Customer/CustomerPage";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { GOOD_CARD } from "../../../mocks/fakePaymentSettings";
import { HOSTED_URL, TABLE_PATH } from "../../../mocks/handlers/tableBill";
import { mockTable } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { formatCents } from "../../../shared/money/formatCents";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";
import { recordLocationAssign, restoreLocation } from "../../../test/recordLocationAssign";
import TableCheckoutPage from "../TableCheckoutPage";
import { fillFields, payButton } from "./openTableCheckout";
import ReceiptProbe from "./ReceiptProbe";

const PAY_ONLINE = `Pay online ${formatCents(2050)}`;

let assign: ReturnType<typeof recordLocationAssign>;

/** A guest at table 4, from the menu to the receipt. */
const sitAtTable = () => {
  server.use(http.get("*/r/:slug/menu-items", () => HttpResponse.json([])));
  const realtime = createMockRealtime();
  const user = userEvent.setup();
  render(
    <ContextProvider>
      <RealtimeTestProviders realtime={realtime} path={TABLE_PATH}>
        <Routes>
          <Route path="/r/:slug/t/:qrCode" element={<CustomerPage />} />
          <Route path="/r/:slug/t/:qrCode/checkout" element={<TableCheckoutPage />} />
          <Route path="/receipt/:receiptToken" element={<ReceiptProbe />} />
        </Routes>
      </RealtimeTestProviders>
    </ContextProvider>
  );
  return { user, realtime };
};

const payFromBill = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole("button", { name: /Open cart/ }));
  await user.click(screen.getByRole("button", { name: "Bill" }));
  await user.click(await screen.findByRole("button", { name: PAY_ONLINE }));
};

beforeEach(() => {
  vi.stubEnv("VITE_CHECKOUT", "in_app");
  // The category row measures and scrolls itself; jsdom does neither.
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  assign = recordLocationAssign();
});

afterEach(() => {
  restoreLocation();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

it("pays the bill in the app, and ends at the receipt", async () => {
  const { starts } = mockTable();
  const { user } = sitAtTable();
  await payFromBill(user);

  expect(await screen.findByRole("heading", { name: "Pay your bill" })).toBeInTheDocument();
  expect(await screen.findByText("Table 4")).toBeInTheDocument();
  await fillFields(user, GOOD_CARD);
  await user.click(await payButton());

  expect(await screen.findByText("Receipt receipt-token-1")).toBeInTheDocument();
  expect(starts).toEqual([{ checkout: "in_app" }]);
  expect(assign).not.toHaveBeenCalled();
});

it("leads back to the open bill, which can be paid again", async () => {
  const { starts, stageNow } = mockTable();
  const { user } = sitAtTable();
  await payFromBill(user);
  await payButton();
  await user.click(screen.getByRole("button", { name: "Back to your bill" }));

  const bill = await screen.findByRole("dialog", { name: "Cart" });
  const payAgain = await within(bill).findByRole("button", { name: PAY_ONLINE });
  expect(stageNow()).toBe("NONE");
  await user.click(payAgain);

  expect(await payButton()).toBeInTheDocument();
  expect(starts).toHaveLength(2);
});

it("opens at the order again once the guest has closed their bill", async () => {
  mockTable();
  const { user } = sitAtTable();
  await payFromBill(user);
  await payButton();
  await user.click(screen.getByRole("button", { name: "Back to your bill" }));
  await screen.findByRole("dialog", { name: "Cart" });

  await user.keyboard("{Escape}");
  await user.click(await screen.findByRole("button", { name: /Open cart/ }));

  expect(screen.getByRole("button", { name: "Cart" })).toHaveAttribute("aria-pressed", "true");
});

it("opens the same Checkout on another phone at the table", async () => {
  const { start, stageNow } = mockTable();
  start();
  const { user } = sitAtTable();

  await user.click(await screen.findByRole("button", { name: "Continue to payment" }));

  expect(await payButton()).toBeInTheDocument();
  expect(stageNow()).toBe("OPEN");
});

it("continues a payment that runs on the hosted page there", async () => {
  mockTable().start("hosted");
  const { user } = sitAtTable();

  await user.click(await screen.findByRole("button", { name: "Continue to payment" }));

  await waitFor(() => expect(assign).toHaveBeenCalledWith(HOSTED_URL));
  expect(screen.queryByRole("heading", { name: "Pay your bill" })).not.toBeInTheDocument();
});

it("asks for nothing new while the app is set to the hosted page", async () => {
  vi.stubEnv("VITE_CHECKOUT", "hosted");
  const { starts } = mockTable();
  const { user } = sitAtTable();
  await payFromBill(user);

  await waitFor(() => expect(assign).toHaveBeenCalledWith(HOSTED_URL));
  expect(starts).toEqual([undefined]);
});

it("keeps the way back clear of the connection bar", async () => {
  mockTable();
  const { user, realtime } = sitAtTable();
  await screen.findByRole("button", { name: /Open cart/ });
  act(() => realtime.client().disconnect());
  expect(screen.getByText("Connecting…")).toBeInTheDocument();
  await payFromBill(user);
  await payButton();

  act(() => realtime.client().disconnect());

  expect(screen.queryByText("Connecting…")).not.toBeInTheDocument();
});
