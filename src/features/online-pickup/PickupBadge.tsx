import { ShoppingBag } from "lucide-react";

/** Where a table guest sees their table: this order is collected at the counter. */
const PickupBadge = () => (
  <div className="inline-flex h-10 items-center gap-2 rounded-md bg-ink px-3 text-paper">
    <ShoppingBag className="h-4 w-4 text-paper/70" aria-hidden="true" />
    <span className="text-[0.7rem] font-bold uppercase tracking-[0.12em]">Pickup</span>
  </div>
);

export default PickupBadge;
