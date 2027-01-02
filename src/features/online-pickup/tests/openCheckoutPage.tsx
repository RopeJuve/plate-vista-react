import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { imbissMenu } from "../../../mocks/fixtures/onlinePickup";
import { mockOnlinePickups } from "../../../mocks/overrides";
import { formatCents } from "../../../shared/money/formatCents";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";
import PickupCheckoutPage from "../PickupCheckoutPage";
import StatusProbe from "./StatusProbe";

const [margherita, , , , lemonade] = imbissMenu;

/** Mira's two slices and a lemonade, waiting to be paid in the app. */
export const waitingPickup = () => {
  const restaurant = mockOnlinePickups();
  const pickupToken = restaurant.place({
    checkout: "in_app",
    items: [
      { productId: margherita._id, quantity: 2, notes: "Extra hot" },
      { productId: lemonade._id, quantity: 1, notes: "" },
    ],
  });
  return { ...restaurant, pickupToken };
};

export const payButton = () => screen.findByRole("button", { name: `Pay ${formatCents(2 * 350 + 320)}` });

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
