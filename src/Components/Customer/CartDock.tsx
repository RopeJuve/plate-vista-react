import type { ReactNode } from "react";

/** Where the cart floats: along the bottom of the menu, clear of the phone's edge. */
const CartDock = ({ children }: { children?: ReactNode }) => (
  <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
    <div className="mx-auto flex max-w-3xl justify-end px-3 sm:px-6">{children}</div>
  </div>
);

export default CartDock;
