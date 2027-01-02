import { useRef, type FormEvent } from "react";
import { formatCents } from "../../shared/money/formatCents";
import type { OpenCheckout } from "./checkoutState";
import type { PaymentFieldsHandle, PaymentReport } from "./paymentReport";
import StripePaymentFields from "./StripePaymentFields";
import TrustLine from "./TrustLine";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const buttonText = ({ activity, totalCents }: OpenCheckout) => {
  if (activity) {
    return activity === "paying" ? "Paying…" : "Checking your payment…";
  }
  return `Pay ${formatCents(totalCents)}`;
};

/** The guest's side of the payment: Stripe's fields, the button with the exact amount, and who handles their card. */
const CheckoutPayment = ({
  checkout,
  onReport,
}: {
  checkout: OpenCheckout;
  onReport: (report: PaymentReport) => void;
}) => {
  const fields = useRef<PaymentFieldsHandle>(null);
  const { activity, canPay, fieldsReady, message, stripeFields, totalCents } = checkout;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // Enter in a field asks for the same as the button.
    if (canPay && !activity) {
      fields.current?.pay();
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={!fieldsReady || activity !== null}>
      <StripePaymentFields
        key={stripeFields.clientSecret}
        ref={fields}
        fields={stripeFields}
        totalCents={totalCents}
        onReport={onReport}
      />
      <p className="sr-only" role="status">
        {!fieldsReady && "Loading the payment fields…"}
        {activity && buttonText(checkout)}
      </p>
      {message && (
        <p className="mt-5 text-balance rounded-md bg-alert/10 px-3 py-2 text-center text-sm font-semibold text-alert-ink" role="alert">
          {message}
        </p>
      )}
      <Button type="submit" size="xl" className={cn("w-full tabular", message ? "mt-3" : "mt-6")} disabled={!canPay || activity !== null}>
        {buttonText(checkout)}
      </Button>
      <TrustLine />
    </form>
  );
};

export default CheckoutPayment;
