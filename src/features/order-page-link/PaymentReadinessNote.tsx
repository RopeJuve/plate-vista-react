import { useId } from "react";
import { Link } from "react-router-dom";
import type { PaymentReadiness } from "./hooks/usePaymentReadiness";

/** Why guests can't order on the order page yet, and where to change that. Silent when they can. */
const PaymentReadinessNote = ({ readiness }: { readiness: PaymentReadiness }) => {
  const titleId = useId();

  if (readiness.status === "unknown") {
    return <p className="text-sm text-ink-soft">We couldn&apos;t check whether guests can pay online right now.</p>;
  }
  if (readiness.status === "serverNotReady") {
    return (
      <p role="status" className="rounded-md bg-amber/20 px-3 py-3 text-sm font-bold text-ink">
        Guests can&apos;t order here yet. The server still has to be set up for pickup orders.
      </p>
    );
  }
  if (readiness.status !== "missing") {
    return null;
  }
  return (
    <div role="status" className="rounded-md bg-amber/20 px-3 py-3 text-sm text-ink">
      <p className="font-bold">Guests can&apos;t order here yet. They pay online, and that isn&apos;t ready.</p>
      <p id={titleId} className="sr-only">
        What is missing
      </p>
      <ul aria-labelledby={titleId} className="mt-1.5 list-disc space-y-1 pl-5">
        {readiness.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ul>
      <Link
        to="/admin/kasse"
        className="mt-1 inline-flex min-h-10 items-center font-semibold underline underline-offset-2"
      >
        Open Till &amp; payments
      </Link>
    </div>
  );
};

export default PaymentReadinessNote;
