import { useCart } from "../../contexts/CartContext";
import { useGuestBill } from "../../features/guest-ordering/GuestBillProvider";
import { useMenu } from "../../features/guest-ordering/MenuProvider";
import type { PlaceOrder } from "../../features/guest-ordering/hooks/usePlaceOrder";
import { PLACE_ORDER_LABEL } from "../../features/guest-ordering/placeOrderStatus";
import { errorMessage } from "../../shared/realtime/errorMessages";
import CartLines from "./CartLines";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** What the guest is about to order, and the button that sends it to the kitchen. */
const CartTab = ({ placeOrder, closed }: { placeOrder: PlaceOrder; /** Outside Opening Hours. */ closed: boolean }) => {
  const { cart, clearCart } = useCart();
  const { itemsById } = useMenu();
  const { paid, frozen } = useGuestBill();
  const { phase, blocking, canSend, canPlace, fieldErrors, unavailableIds, place } = placeOrder;
  // A paid or frozen bill takes no orders, nor does a closed restaurant, whatever else the cart has to say.
  const locked = Boolean(paid) || frozen || closed;
  const message = paid
    ? errorMessage("BILL_PAID")
    : frozen
      ? errorMessage("BILL_FROZEN")
      : closed
        ? errorMessage("RESTAURANT_CLOSED")
        : placeOrder.message;

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
        {message && (
          <p
            className={cn(
              "mb-3 rounded-md px-3 py-2 text-center text-sm font-semibold",
              phase === "success" ? "bg-pass/10 text-pass-ink" : phase === "error" || blocking || locked ? "bg-alert/10 text-alert-ink" : "bg-ink/[0.05] text-ink-soft"
            )}
            role="status"
          >
            {message}
          </p>
        )}
        {Object.keys(fieldErrors).length > 0 && (
          <ul className="mb-3 list-disc rounded-md bg-alert/10 py-2 pl-8 pr-3 text-sm text-alert-ink">
            {Object.entries(fieldErrors).map(([field, error]) => (
              <li key={field}>{error}</li>
            ))}
          </ul>
        )}
        {cart.length === 0 && !message && (
          <div className="py-10 text-center">
            <p className="text-lg font-bold">Cart is empty</p>
            <p className="mt-1 text-sm text-ink-soft">Add dishes from the menu, then send them to the kitchen from here.</p>
          </div>
        )}
        {cart.length > 0 && (
          <CartLines
            lines={cart}
            itemsById={itemsById}
            unavailableIds={unavailableIds}
            fieldErrors={fieldErrors}
            noMore={closed}
          />
        )}
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2 border-t border-ink/10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <Button type="button" size="xl" onClick={place} disabled={!canPlace || locked} title={canSend ? "" : "Connecting…"}>
          {PLACE_ORDER_LABEL.guest[phase]}
        </Button>
        <Button
          type="button"
          size="xl"
          variant="ghost"
          className="px-4 text-ink-soft"
          onClick={clearCart}
          disabled={cart.length === 0 || phase === "sending"}
        >
          Clear cart
        </Button>
      </div>
    </>
  );
};

export default CartTab;
