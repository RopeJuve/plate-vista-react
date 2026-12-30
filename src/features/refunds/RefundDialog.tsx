import type { FormEvent } from "react";
import type { PaymentMethod } from "../../shared/api/payments";
import { formatCents } from "../../shared/money/formatCents";
import { TotalLine } from "../../Components/rail";
import type { StartRefund } from "./hooks/useStartRefund";
import RefundLines from "./RefundLines";
import { isGivenBackByHand, linesTotal } from "./refunds";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const MAX_REASON_LENGTH = 500;

const howItGoesBack = (method: PaymentMethod, amount: string) => {
  if (method === "CASH") {
    return `Give the guest ${amount} in cash, then confirm it here.`;
  }
  return method === "CARD_TERMINAL"
    ? `Give the guest ${amount} back on the card terminal, then confirm it here.`
    : `${amount} goes back to the card the guest paid with.`;
};

/** Asks an owner or admin why, and to confirm how much goes back which way, before anything is refunded. */
const RefundDialog = ({ refund, label, method }: { refund: StartRefund; label: string; method: PaymentMethod }) => {
  const { attempt, open, sending, unanswered, problem, close, setReason, send } = refund;
  const amount = formatCents(linesTotal(attempt?.lines ?? []));
  const nothingLeft = problem?.kind === "NOTHING_LEFT";
  const confirmLabel = unanswered ? "Send again" : isGivenBackByHand(method) ? `I gave back ${amount}` : `Refund ${amount}`;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (attempt?.reason.trim() && !nothingLeft) {
      void send();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Refund {label}?</DialogTitle>
          <DialogDescription>{howItGoesBack(method, amount)}</DialogDescription>
        </DialogHeader>
        {attempt && (
          <form onSubmit={handleSubmit} className="space-y-3">
            <RefundLines lines={attempt.lines} />
            <TotalLine label="To refund" cents={linesTotal(attempt.lines)} strong className="border-t border-ink/10 pt-3" />
            <div className="space-y-1.5">
              <label htmlFor="refund-reason" className="text-sm font-semibold">
                Reason
              </label>
              <Textarea
                id="refund-reason"
                value={attempt.reason}
                onChange={(event) => setReason(event.target.value)}
                readOnly={unanswered || sending}
                maxLength={MAX_REASON_LENGTH}
                placeholder="Item ran out"
                required
              />
            </div>
            {problem && (
              <p role="alert" className="text-sm font-semibold text-alert-ink">
                {problem.message}
              </p>
            )}
            {nothingLeft ? (
              <Button type="button" size="lg" className="w-full" onClick={close}>
                OK
              </Button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" size="lg" onClick={close} disabled={sending}>
                  {unanswered ? "Not now" : "Cancel"}
                </Button>
                <Button type="submit" size="lg" disabled={!attempt.reason.trim() || sending}>
                  {sending ? "Refunding…" : confirmLabel}
                </Button>
              </div>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RefundDialog;
