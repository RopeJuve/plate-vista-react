import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { guestToken, TABLE_PATH } from "../../../mocks/handlers/tableBill";
import { formatCents } from "../../../shared/money/formatCents";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";
import TableCheckoutPage from "../TableCheckoutPage";
import ReceiptProbe from "./ReceiptProbe";
import TableProbe from "./TableProbe";

export const payButton = (cents = 2050) => screen.findByRole("button", { name: `Pay ${formatCents(cents)}` });

/** This phone joined table 4 before, and remembers it. */
export const joinedBefore = (token = guestToken()) => {
  localStorage.setItem("guestToken:qr-table-4", token);
  localStorage.setItem("tableNumber:qr-table-4", "4");
};

/** The table's Checkout at its own address, as after a reload or on the way back from a bank. */
export const openCheckout = () => {
  const user = userEvent.setup();
  const realtime = createMockRealtime();
  render(
    <ContextProvider>
      <RealtimeTestProviders realtime={realtime} path={`${TABLE_PATH}/checkout`}>
        <Routes>
          <Route path="/r/:slug/t/:qrCode" element={<TableProbe />} />
          <Route path="/r/:slug/t/:qrCode/checkout" element={<TableCheckoutPage />} />
          <Route path="/receipt/:receiptToken" element={<ReceiptProbe />} />
        </Routes>
      </RealtimeTestProviders>
    </ContextProvider>
  );
  return { user, realtime };
};

export const fillFields = async (user: ReturnType<typeof userEvent.setup>, card: string) => {
  await user.type(await screen.findByLabelText("Email"), "mira@example.test");
  await user.clear(screen.getByLabelText("Card number"));
  await user.type(screen.getByLabelText("Card number"), card);
};
