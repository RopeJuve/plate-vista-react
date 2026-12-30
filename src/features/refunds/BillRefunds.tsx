import type { Refund } from "../../shared/api/payments";
import type { SessionBill } from "../../shared/realtime/protocol";
import { useRefundEvents } from "./hooks/useRefundEvents";
import RefundRow from "./RefundRow";
import { canRetryRefund } from "./refunds";
import StartRefundSection from "./StartRefundSection";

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
  useRefundEvents(sessionId, { onRefunded: handleRefunded, onOutdated });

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
      {canRefund && payment && (
        <StartRefundSection bill={bill} method={payment.method} onRefunded={handleRefunded} onOutdated={onOutdated} />
      )}
    </div>
  );
};

export default BillRefunds;
