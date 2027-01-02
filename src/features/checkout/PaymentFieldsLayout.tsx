import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The order the guest meets Stripe's fields in: wallets when their phone has one, then their email and how they pay. */
const PaymentFieldsLayout = ({
  wallets,
  walletsShown,
  contact,
  methods,
}: {
  wallets: ReactNode;
  /** Until a wallet is there, its place takes no room. It stays mounted, as only then Stripe looks for one. */
  walletsShown: boolean;
  contact: ReactNode;
  methods: ReactNode;
}) => (
  <div>
    <div className={cn(!walletsShown && "invisible h-0 overflow-hidden")}>
      {wallets}
      <p className="my-5 flex items-center gap-3 text-sm text-ink-soft">
        <span className="perf flex-1" aria-hidden="true" />
        or pay another way
        <span className="perf flex-1" aria-hidden="true" />
      </p>
    </div>
    <div className="space-y-4">
      {contact}
      {methods}
    </div>
  </div>
);

export default PaymentFieldsLayout;
