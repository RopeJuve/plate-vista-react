import type { Refund } from "../../shared/api/payments";
import { billLabelText } from "../../shared/realtime/billLabel";
import type { SessionBill } from "../../shared/realtime/protocol";
import { useRefundEvents } from "./hooks/useRefundEvents";
import { useStartRefund } from "./hooks/useStartRefund";
import RefundDialog from "./RefundDialog";
import RefundRow from "./RefundRow";
import { canRefundBill, canRetryRefund, refundableLines } from "./refunds";
import { Button } from "@/components/ui/button";

/**
 * The refunds of a paid Pickup, and for an owner or admin (`canRefund`) the way to refund what is left of it.
 * `onRefunded` hears a Refund the server made or changed; `onOutdated` asks for the bill to be read again.
 */
const BillRefunds = ({
  bill,
  canRefund,
  onRefunded,
  onOutdated,
}: {
  bill: SessionBill;
  canRefund: boolean;
  onRefunded: (refund: Refund) => void;
  onOutdated: () => void;
}) => {
  const { sessionId, payment, refunds = [] } = bill;
  const handleRefunded = (refund: Refund) => {
    onRefunded(refund);
    onOutdated();
  };
  const starting = useStartRefund({ sessionId, onRefunded: handleRefunded, onOutdated });
  useRefundEvents(sessionId, { onRefunded: handleRefunded, onOutdated });
  const refundable = canRefund && canRefundBill(bill);

  return (
    <div className="space-y-3">
      <div aria-live="polite">
        {refunds.length > 0 && (
          <ul aria-label="Refunds" className="divide-y divide-dashed divide-ink/15 border-y border-dashed border-ink/15">
            {refunds.map((refund) => (
              <RefundRow
                key={refund.id}
                refund={refund}
                canRetry={canRefund && canRetryRefund(bill, refund)}
                withMoney={canRefund}
                onRefunded={handleRefunded}
                onOutdated={onOutdated}
              />
            ))}
          </ul>
        )}
      </div>
      {refundable && starting.unanswered && !starting.open && (
        <p role="alert" className="text-sm font-semibold text-alert-ink">
          The last refund got no answer. It may have gone through.
        </p>
      )}
      {refundable && (
        <Button type="button" variant="outline" className="w-full" onClick={() => starting.begin(refundableLines(bill))}>
          {starting.unanswered ? "Send the refund again" : "Refund"}
        </Button>
      )}
      {canRefund && payment && (
        <RefundDialog refund={starting} label={billLabelText({ ...bill.session, kind: "pickup" })} method={payment.method} />
      )}
    </div>
  );
};

export default BillRefunds;
