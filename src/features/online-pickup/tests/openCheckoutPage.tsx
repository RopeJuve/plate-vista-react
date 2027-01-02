import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";
import PickupCheckoutPage from "../PickupCheckoutPage";
import StatusProbe from "./StatusProbe";

/** The Checkout of one Pickup at its own address, as after a reload or on the way back from a bank. */
export const openCheckout = (pickupToken: string) => {
  const user = userEvent.setup();
  render(
    <RealtimeTestProviders realtime={createMockRealtime()} path={`/r/pizza-eck/pickup/${pickupToken}/checkout`}>
      <Routes>
        <Route path="/r/:slug/pickup" element={<p>The order page</p>} />
        <Route path="/r/:slug/pickup/:pickupToken" element={<StatusProbe />} />
        <Route path="/r/:slug/pickup/:pickupToken/checkout" element={<PickupCheckoutPage />} />
      </Routes>
    </RealtimeTestProviders>
  );
  return user;
};

export const fillFields = async (user: ReturnType<typeof openCheckout>, card: string) => {
  await user.type(await screen.findByLabelText("Email"), "mira@example.test");
  await user.clear(screen.getByLabelText("Card number"));
  await user.type(screen.getByLabelText("Card number"), card);
};
