import type { Refund } from "../../shared/api/payments";
import { TotalLine } from "../../Components/rail";
import BillLoadFailed from "../payments/BillLoadFailed";
import { methodLabel } from "../payments/billPayment";
import BillRefunds from "./BillRefunds";
import { useRefundBill } from "./hooks/useRefundBill";
import { formatRefundTime } from "./refundStatus";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** A Pickup's payment and refunds on the dashboard, for an owner or admin who can't open the staff screens. */
const PickupRefundsDialog = ({
  sessionId,
  title,
  onClose,
  onRefunded,
}: {
  sessionId: string;
  title: string;
  onClose: () => void;
  onRefunded: () => void;
}) => {
  const { bill, loadFailed, reload, showRefund } = useRefundBill(sessionId);
  const handleRefunded = (refund: Refund) => {
    showRefund(refund);
    onRefunded();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Its payment, and what was refunded of it.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[70dvh] space-y-4 overflow-y-auto">
          {!bill && (loadFailed ? <BillLoadFailed onReload={reload} /> : <p className="text-sm text-ink-soft">Loading…</p>)}
          {bill?.payment && (
            <>
              <div>
                <p className="font-mono text-sm font-bold uppercase tracking-[0.1em]">
                  Paid · {methodLabel(bill.payment.method)} · {formatRefundTime(bill.payment.paidAt)}
                </p>
                <TotalLine label="Paid" cents={bill.payment.amountCents} strong className="mt-2" />
              </div>
              <BillRefunds bill={bill} canRefund onRefunded={handleRefunded} onOutdated={() => void reload()} />
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PickupRefundsDialog;
