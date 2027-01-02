import { useEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import CheckoutPayment from "./CheckoutPayment";
import type { CheckoutState, OpenCheckout } from "./checkoutState";
import CheckoutSlip from "./CheckoutSlip";
import PaymentPlaceholder from "./PaymentPlaceholder";
import type { PaymentReport } from "./paymentReport";
import SlipPlaceholder from "./SlipPlaceholder";
import TimeNotice from "./TimeNotice";
import { Button } from "@/components/ui/button";

type CheckoutPageProps = {
  /** "Pay for your order", or a table's "Pay your bill". */
  title: string;
  /** What the guest should know before they pay. */
  hint?: string;
  restaurant: PublicProfileState;
  checkout: OpenCheckout | Extract<CheckoutState, { stage: "loading" }>;
  onReport: (report: PaymentReport) => void;
  backLabel: string;
  /** The guest gives up paying. Also while a payment is under way: what becomes of it is the server's to say. */
  onBack: () => void;
};

/** Our own Checkout: the slip the guest pays for, next to or above Stripe's fields. The same page for a Pickup and a table. */
const CheckoutPage = ({ title, hint, restaurant, checkout, onReport, backLabel, onBack }: CheckoutPageProps) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const open = checkout.stage === "open" ? checkout : null;

  // The guest comes from a sheet that is gone now: whoever listens or uses a keyboard starts at the title.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md bg-paper px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-3 text-ink lg:max-w-4xl lg:px-8 lg:pt-8">
      <Button
        type="button"
        variant="ghost"
        className="-ml-3 h-11 px-3"
        onClick={onBack}
      >
        <ArrowLeft aria-hidden="true" />
        {backLabel}
      </Button>
      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-3 text-balance text-[1.75rem] font-extrabold leading-tight tracking-[-0.025em] outline-none lg:text-[2.125rem]"
      >
        {title}
      </h1>
      {hint && <p className="mt-1 text-ink-soft">{hint}</p>}
      {open && <TimeNotice expiresAt={open.expiresAt} />}
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-7 lg:mt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-12">
        <div className="lg:sticky lg:top-16">
          {open ? (
            <CheckoutSlip restaurant={restaurant} slip={open.slip} totalCents={open.totalCents} />
          ) : (
            <SlipPlaceholder />
          )}
        </div>
        <section aria-label="Payment">
          {open ? (
            <CheckoutPayment checkout={open} onReport={onReport} />
          ) : (
            <>
              <p className="sr-only" role="status">
                Loading your payment…
              </p>
              <PaymentPlaceholder />
            </>
          )}
        </section>
      </div>
    </main>
  );
};

export default CheckoutPage;
