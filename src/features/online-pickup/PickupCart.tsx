import { useState } from "react";
import CartBarButton from "../../Components/Customer/CartBarButton";
import CartDock from "../../Components/Customer/CartDock";
import CartSheet from "../../Components/Customer/CartSheet";
import { useCart } from "../../contexts/CartContext";
import { countItems, linesTotalCents } from "../guest-ordering/cartLines";
import { useMenu } from "../guest-ordering/MenuProvider";
import { usePickupCheckout } from "./hooks/usePickupCheckout";
import { usePickupDraft } from "./hooks/usePickupDraft";
import OrderPaidNote from "./OrderPaidNote";
import PickupOrder from "./PickupOrder";

type PickupCartProps = {
  slug: string;
  timezone?: string;
  /** The Pickup this device paid for last, before this cart. */
  lastPaid: string | null;
  /** It was paid in another tab while this page was open. */
  justPaid: boolean;
  /** No order can be started now: the cart stays, but doesn't open. */
  locked: boolean;
};

/** The bar with the guest's pickup order, and the sheet they pay from. */
const PickupCart = ({ slug, timezone, lastPaid, justPaid, locked }: PickupCartProps) => {
  const { cart } = useCart();
  const { items, loading, error } = useMenu();
  const draft = usePickupDraft(slug);
  // The checkout lives here, not in the sheet, so closing it loses nothing.
  const checkout = usePickupCheckout({
    slug,
    timezone,
    lastPaid,
    guestName: draft.guestName,
    shownTotalCents: linesTotalCents(cart, draft.dishesById),
  });
  const [open, setOpen] = useState(false);
  const count = countItems(cart);

  // Without the menu every dish would look unavailable. A reload keeps the one there is.
  if (!items.length && (loading || error)) {
    return null;
  }

  return (
    <>
      {count > 0 && (
        <CartDock>
          <CartBarButton
            count={count}
            totalCents={linesTotalCents(cart, draft.dishesById)}
            onOpen={() => setOpen(true)}
            disabled={locked}
          />
        </CartDock>
      )}
      {count === 0 && justPaid && lastPaid && <OrderPaidNote slug={slug} pickupToken={lastPaid} />}
      {/* A guest already on their way to the payment page goes on. */}
      {open && (!locked || checkout.pending) && (
        <CartSheet
          label="Your order"
          heading={<h2 className="flex-1 text-xl font-extrabold tracking-[-0.02em]">Your order</h2>}
          onClose={() => {
            if (!checkout.pending) {
              setOpen(false);
            }
          }}
        >
          <PickupOrder draft={draft} checkout={checkout} />
        </CartSheet>
      )}
    </>
  );
};

export default PickupCart;
