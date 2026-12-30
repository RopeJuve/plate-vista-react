import { Link } from "react-router-dom";
import CartDock from "../../Components/Customer/CartDock";
import { pickupStatusPath } from "./guestPickupPaths";
import { Button } from "@/components/ui/button";

/** Where the cart was, once it has been paid for in another tab: the guest is not to order it again. */
const OrderPaidNote = ({ slug, pickupToken }: { slug: string; pickupToken: string }) => (
  <CartDock>
    <div
      className="pointer-events-auto flex w-full items-center justify-between gap-4 rounded-2xl bg-ink py-2.5 pl-4 pr-3 text-paper shadow-[0_16px_40px_-10px_rgb(0_0_0/0.55)] sm:w-auto"
      role="status"
    >
      <p className="text-base font-bold">Your order is paid.</p>
      <Button asChild className="h-11 px-4">
        <Link to={pickupStatusPath(slug, pickupToken)}>See your order</Link>
      </Button>
    </div>
  </CartDock>
);

export default OrderPaidNote;
