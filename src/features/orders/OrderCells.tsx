import type { OrderRow } from "../../types";
import RefundMark from "../refunds/RefundMark";
import { orderStatusBadge } from "./orderStatusBadge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** What was on an order: the one dish by name, or a dropdown when there are several. */
export const OrderItemsCell = ({ items }: { items: OrderRow["menuItems"] }) => {
  if (items.length === 0) {
    return <span>Unavailable item</span>;
  }
  if (items.length === 1) {
    return <span>{items[0].title}</span>;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          See products
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {items.map((item, index) => (
          <DropdownMenuItem key={`${item.title}-${index}`}>
            {item.title} ({item.quantity})
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** Where an order stands, coloured the way the staff board colours it. */
export const OrderStatusCell = ({ status }: { status?: string }) => {
  const { className, label } = orderStatusBadge(status);
  return (
    <span
      className={cn("inline-flex h-6 items-center rounded px-2 text-[0.7rem] font-bold uppercase tracking-[0.08em]", className)}
    >
      {label}
    </span>
  );
};

/** What of an order was refunded, and for a Pickup the way to its refunds. */
export const OrderRefundCell = ({ order, onOpen }: { order: OrderRow; onOpen: () => void }) => (
  <span className="flex items-center gap-2">
    <RefundMark extent={order.refunded ?? null} />
    {order.pickupSessionId && (
      <Button type="button" variant="outline" size="sm" onClick={onOpen} aria-label={`Refunds of ${order.location}`}>
        Refunds
      </Button>
    )}
  </span>
);
