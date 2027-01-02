import { useState } from "react";
import { useLocation } from "react-router-dom";
import { ReceiptText } from "lucide-react";
import { useCart } from "../../contexts/CartContext";
import CartBarButton from "./CartBarButton";
import CartDock from "./CartDock";
import CartModal from "./CartModal";
import { useMenu } from "../../features/guest-ordering/MenuProvider";
import { useGuestBill } from "../../features/guest-ordering/GuestBillProvider";
import { payableOrders } from "../../features/guest-ordering/billState";
import { countItems, linesTotalCents } from "../../features/guest-ordering/cartLines";
import { showsBill } from "../../features/guest-ordering/guestTablePaths";
import { formatCents } from "../../shared/money/formatCents";

/** The bar along the bottom of the menu that opens the guest's order and bill. */
const Cart = ({ closed }: { /** Outside Opening Hours: the order can't be sent, the bill can be paid. */ closed: boolean }) => {
  const { cart } = useCart();
  const { itemsById } = useMenu();
  const { orders } = useGuestBill();
  const { state } = useLocation();
  /** Back from paying, the guest finds the bill as they left it. */
  const [atBill, setAtBill] = useState(() => showsBill(state));
  const [showCart, setShowCart] = useState(atBill);
  const count = countItems(cart);
  const totalCents = linesTotalCents(cart, itemsById);
  const hasBill = payableOrders(orders).length > 0;

  const closeModal = (open: boolean) => {
    setShowCart(open);
    setAtBill(false);
  };

  return (
    <>
      <CartDock>
        {count > 0 ? (
          <CartBarButton count={count} totalCents={totalCents} onOpen={() => setShowCart(true)} />
        ) : (
          <button
            type="button"
            className="pointer-events-auto flex h-12 items-center gap-2 rounded-full bg-ink px-5 text-sm font-bold text-paper shadow-[0_12px_30px_-10px_rgb(0_0_0/0.5)]"
            onClick={() => setShowCart(true)}
            aria-label={`Open cart, ${count} items, ${formatCents(totalCents)}`}
          >
            <ReceiptText className="h-4 w-4" aria-hidden="true" />
            {hasBill ? "Your bill" : "Your order"}
          </button>
        )}
      </CartDock>
      {showCart && <CartModal closeModal={closeModal} closed={closed} startAtBill={atBill} />}
    </>
  );
};

export default Cart;
