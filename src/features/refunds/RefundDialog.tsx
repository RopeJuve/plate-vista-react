import type { FormEvent } from "react";
import type { PaymentMethod } from "../../shared/api/payments";
import { formatCents } from "../../shared/money/formatCents";
import { TotalLine } from "../../Components/rail";
import type { StartRefund } from "./hooks/useStartRefund";
import RefundLines from "./RefundLines";
import RefundPicker from "./RefundPicker";
import { choiceProblem, chosenLines } from "./refundChoice";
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

/** Asks an owner or admin what to refund and why, and to confirm how much goes back which way. */
const RefundDialog = ({ refund, label, method }: { refund: StartRefund; label: string; method: PaymentMethod }) => {
  const { choices, draft, attempt, open, sending, unanswered, othersSince, problem, choose, close, setReason, send } = refund;
  // What was sent stays as it was confirmed, whatever the bill says by now.
  const total = linesTotal(attempt?.lines ?? chosenLines(choices, draft.quantities));
  const amount = formatCents(total);
  const nothingLeft = problem?.kind === "NOTHING_LEFT" || (!attempt && choices.every(({ left }) => left === 0));
  const canSend = Boolean(attempt || (draft.reason.trim() && !choiceProblem(choices, draft.quantities)));
  const confirmLabel = unanswered ? "Send again" : isGivenBackByHand(method) ? `I gave back ${amount}` : `Refund ${amount}`;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (canSend && !nothingLeft) {
      void send();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Refund {label}?</DialogTitle>
          <DialogDescription>
            {total > 0 ? howItGoesBack(method, amount) : "Choose the items to give the money back for."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          {attempt ? (
            <RefundLines lines={attempt.lines} />
          ) : (
            <RefundPicker choices={choices} quantities={draft.quantities} onChoose={choose} />
          )}
          <TotalLine label="To refund" cents={total} strong className="border-t border-ink/10 pt-3" />
          <div className="space-y-1.5">
            <label htmlFor="refund-reason" className="text-sm font-semibold">
              Reason
            </label>
            <Textarea
              id="refund-reason"
              value={attempt?.reason ?? draft.reason}
              onChange={(event) => setReason(event.target.value)}
              readOnly={attempt !== null}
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
          {nothingLeft && !problem && (
            <p role="alert" className="text-sm font-semibold">
              Nothing is left to refund any more.
            </p>
          )}
          {othersSince && (
            <p className="text-sm font-semibold">
              The bill has a newer refund, which may be this one. Check it before you send this again.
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
              <Button type="submit" size="lg" disabled={!canSend || sending}>
                {sending ? "Refunding…" : confirmLabel}
              </Button>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default RefundDialog;
