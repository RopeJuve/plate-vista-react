import { useState, type ReactNode } from "react";
import BarMenuItems from "./BarMenuItems";
import Categories from "./Categories";

/** Where staff tap in an order: the menu, with the check beside it, or as a sheet over it on a phone. */
const OrderPadLayout = ({ header, children }: { header: ReactNode; children: ReactNode }) => {
  const [category, setCategory] = useState("");
  return (
    <div className="steel steel-ground flex h-dvh flex-col overflow-hidden text-paper">
      {header}
      <div className="mx-auto grid min-h-0 w-full max-w-[1920px] flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,26rem)] lg:gap-5 lg:p-5">
        <section aria-label="Menu" className="flex min-h-0 flex-col">
          <Categories category={category} setCategory={setCategory} />
          <BarMenuItems category={category} />
        </section>
        {children}
      </div>
    </div>
  );
};

export default OrderPadLayout;
