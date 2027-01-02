import { useState } from "react";
import { useCart } from "../../contexts/CartContext";
import { payableOrders } from "../../features/guest-ordering/billState";
import { countItems } from "../../features/guest-ordering/cartLines";
import { useMenu } from "../../features/guest-ordering/MenuProvider";
import { useGuestBill } from "../../features/guest-ordering/GuestBillProvider";
import { usePlaceOrder } from "../../features/guest-ordering/hooks/usePlaceOrder";
import { useGuestAuth } from "../../features/guest-ordering/GuestAuthContext";
import BillTab from "./BillTab";
import CartSheet from "./CartSheet";
import CartTab from "./CartTab";
import { cn } from "@/lib/utils";

const CartModal = ({
  closeModal,
  closed,
  startAtBill = false,
}: {
  closeModal: (open: boolean) => void;
  /** Outside Opening Hours guests can't order. */
  closed: boolean;
  startAtBill?: boolean;
}) => {
  const { session } = useGuestAuth();
  const { cart, clearCart } = useCart();
  const { itemsById } = useMenu();
  const { orders, rememberOrder, markPaid, markFrozen } = useGuestBill();
  // The order being placed lives here, not in the cart tab, so a send or a
  // retry in flight survives a look at the bill.
  const placeOrder = usePlaceOrder({
    storageKey: `guest:${session?.sessionId || "unknown"}`,
    lines: cart,
    menuById: itemsById,
    onPlaced: (order) => {
      rememberOrder(order);
      clearCart();
    },
    onFailed: (error) => {
      if (error.code === "BILL_PAID") {
        markPaid();
      }
      if (error.code === "BILL_FROZEN") {
        markFrozen();
      }
    },
  });
  const [selectedTab, setSelectedTab] = useState<"cart" | "bill">(startAtBill ? "bill" : "cart");
  const cartCount = countItems(cart);
  const billCount = payableOrders(orders).length;

  const tabs = [
    { id: "cart", label: "Cart", count: cartCount },
    { id: "bill", label: "Bill", count: billCount },
  ] as const;

  return (
    <CartSheet
      label="Cart"
      onClose={() => closeModal(false)}
      heading={
        <div className="flex flex-1 rounded-lg bg-ink/[0.06] p-1" role="group" aria-label="Order and bill">
          {tabs.map((tab) => {
            const active = selectedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedTab(tab.id)}
                className={cn(
                  "flex h-10 flex-1 items-center justify-center gap-2 rounded-md text-sm font-bold transition-colors",
                  active ? "bg-white text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12)]" : "text-ink/60 hover:text-ink"
                )}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "min-w-[1.25rem] rounded-full px-1.5 font-mono text-xs tabular",
                      active ? "bg-signal text-ink" : "bg-ink/10"
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      }
    >
      {selectedTab === "cart" ? <CartTab placeOrder={placeOrder} closed={closed} /> : <BillTab closed={closed} />}
    </CartSheet>
  );
};

export default CartModal;
