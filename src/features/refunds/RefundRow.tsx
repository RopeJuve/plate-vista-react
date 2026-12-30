import type { ReactNode } from "react";
import type { Refund } from "../../shared/api/payments";
import { formatCents } from "../../shared/money/formatCents";
import { useRetryRefund } from "./hooks/useRetryRefund";
import { refundReceiptPath, tookEffect } from "./refunds";
import { formatRefundTime, refundStatus } from "./refundStatus";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TONE = { done: "text-pass-ink", waiting: "text-signal-ink", alert: "text-alert-ink" };

/** One refund: where its money is, what it gave back and why, and the way on when it is not done. */
const RefundRow = ({
  refund,
  title,
  canRetry,
  withMoney = true,
  onRefunded,
  onOutdated,
}: {
  refund: Refund;
  /** Whose it is, where refunds of several bills are listed. */
  title?: ReactNode;
  canRetry: boolean;
  /** Off for bar and kitchen staff, who need to know what was refunded, not why or how much was given back. */
  withMoney?: boolean;
  onRefunded: (refund: Refund) => void;
  onOutdated: () => void;
}) => {
  const { retry, sending, problem } = useRetryRefund(refund, { onRefunded, onOutdated });
  const { label, tone, cause, note } = refundStatus(refund);
  const amount = formatCents(refund.amountCents);

  return (
    <li aria-label={withMoney ? `Refund of ${amount}` : "Refund"} className="space-y-1.5 py-3 text-sm">
      {title}
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 font-mono font-bold uppercase tracking-[0.1em]">
          <span className={TONE[tone]}>{label}</span>
          <span className="font-normal text-ink-soft"> · {formatRefundTime(refund.refundedAt ?? refund.createdAt)}</span>
        </p>
        {withMoney && <span className="font-mono font-bold tabular">{amount}</span>}
      </div>
      {withMoney && cause && <p className="font-semibold text-alert-ink">{cause}</p>}
      {withMoney && <p className={cn("text-ink-soft", tone !== "done" && "text-ink")}>{note}</p>}
      <p className="break-words text-ink-soft">
        {refund.lines.map(({ quantity, title: item }) => `${quantity}× ${item}`).join(", ")}
        {withMoney && `. Reason: ${refund.reason}`}
      </p>
      {refund.signature?.waitsFor === "PAYMENT" && (
        <p className="text-ink-soft">
          Its TSE signature waits for the payment&apos;s own signature.
          {withMoney && " If that one failed, it is retried under Till & payments."}
        </p>
      )}
      {problem && (
        <p role="alert" className="font-semibold text-alert-ink">
          {problem.message}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {canRetry && (
          <Button type="button" variant="outline" onClick={() => void retry()} disabled={sending} aria-busy={sending}>
            {sending ? "Asking Stripe…" : refund.status === "failed" ? "Retry refund" : "Check now"}
          </Button>
        )}
        {withMoney && tookEffect(refund) && (
          <a
            href={refundReceiptPath(refund.receiptToken)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-10 items-center font-bold text-ink underline underline-offset-2"
          >
            Show refund receipt
          </a>
        )}
      </div>
    </li>
  );
};

export default RefundRow;
