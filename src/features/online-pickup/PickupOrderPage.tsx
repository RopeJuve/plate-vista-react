import { useState } from "react";
import { useParams } from "react-router-dom";
import { CartProvider } from "../../contexts/CartContext";
import { MenuProvider } from "../guest-ordering/MenuProvider";
import { useLastPaidPickup } from "./hooks/useLastPaidPickup";
import { pickupCartId } from "./pickupDraft";
import PickupOrdering from "./PickupOrdering";

/** The cart after the last paid Pickup. When that is paid in another tab, this one goes on with a new cart. */
const PickupOrderingWithCart = ({ slug }: { slug: string }) => {
  const lastPaid = useLastPaidPickup(slug);
  const [paidOnArrival] = useState(lastPaid);
  const cartId = pickupCartId(slug, lastPaid);

  return (
    <CartProvider key={cartId} cartId={cartId}>
      <PickupOrdering slug={slug} lastPaid={lastPaid} justPaid={lastPaid !== paidOnArrival} />
    </CartProvider>
  );
};

/** Where a guest orders ahead, from the restaurant's website, a link or the QR code on its window. */
const PickupOrderPage = () => {
  const { slug = "" } = useParams();

  // The menu loads while the page asks whether guests can order at all. Keyed: each restaurant has its own cart.
  return (
    <MenuProvider key={slug} slug={slug}>
      <PickupOrderingWithCart slug={slug} />
    </MenuProvider>
  );
};

export default PickupOrderPage;
