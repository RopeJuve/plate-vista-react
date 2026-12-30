import type { Payment, Refund } from "../../shared/api/payments";
import { billLabelText } from "../../shared/realtime/billLabel";
import type { SessionBill } from "../../shared/realtime/protocol";
import { useStartRefund } from "./hooks/useStartRefund";
import RefundDialog from "./RefundDialog";
import { canRefundBill } from "./refunds";
import { Button } from "@/components/ui/button";

const ENDED = {
  ARRIVED: "The refund that got no answer did reach the server. It is in the list above.",
  ITEMS_TAKEN: "The refund that got no answer is over: its items are in another refund by now. See the list above.",
};

/** An owner's or admin's way to refund items of a paid Pickup, or to repeat a refund that got no answer. */
const StartRefundSection = ({
  bill,
  method,
  onRefunded,
  onOutdated,
}: {
  bill: SessionBill;
  method: Payment["method"];
  onRefunded: (refund: Refund) => void;
  onOutdated: () => void;
}) => {
  const refund = useStartRefund({ bill, onRefunded, onOutdated });
  const { unanswered, othersSince, ended, open, begin } = refund;

  return (
    <>
      {unanswered && !open && (
        <div role="alert" className="text-sm font-semibold text-alert-ink">
          <p>The last refund got no answer. It may have gone through.</p>
          {othersSince && <p>The bill has a newer refund, which may be this one. Check the list above before you send it again.</p>}
        </div>
      )}
      {ended && (
        <p role="status" className="text-sm font-semibold">
          {ENDED[ended]}
        </p>
      )}
      {(unanswered || canRefundBill(bill)) && (
        <Button type="button" variant="outline" className="w-full" onClick={begin}>
          {unanswered ? "Send the refund again" : "Refund"}
        </Button>
      )}
      <RefundDialog refund={refund} label={billLabelText({ ...bill.session, kind: "pickup" })} method={method} />
    </>
  );
};

export default StartRefundSection;
