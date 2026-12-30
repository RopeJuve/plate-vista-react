import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import BarHeader from "../Components/BarComponents/BarHeader";
import DiscardOrderButton from "../Components/BarComponents/DiscardOrderButton";
import ItemLines from "../Components/BarComponents/ItemLines";
import PickupNumber from "../Components/BarComponents/PickupNumber";
import { useAuth } from "../contexts/AuthContext";
import { isBillBeingPaid } from "../features/payments/billPayment";
import PayBillPanel from "../features/payments/PayBillPanel";
import { pickupCheck } from "../features/pickup/pickupCheck";
import { COUNTER_PATH, editPickupPath, PICKUPS_PATH } from "../features/pickup/pickupPaths";
import BillRefunds from "../features/refunds/BillRefunds";
import RefundMark from "../features/refunds/RefundMark";
import { billRefundExtent, withRefund } from "../features/refunds/refunds";
import { isBillFrozen, lastUnfrozenReason, sessionPayment } from "../features/staff-board/boardState";
import { useStaffBoard } from "../features/staff-board/StaffBoardProvider";
import type { Refund } from "../shared/api/payments";
import { isOwnerOrAdmin } from "../shared/auth/roles";
import type { SessionBill } from "../shared/realtime/protocol";
import { useRestaurantSettings } from "../shared/restaurant-settings/RestaurantSettingsProvider";
import { Button } from "@/components/ui/button";

/** One Pickup: taking its payment, then the number to read out and the receipt. It outlives the Pickup's time on the board. */
const PickupPage = () => {
  const { sessionId = "" } = useParams();
  const { state } = useStaffBoard();
  const { settings } = useRestaurantSettings();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [bill, setBill] = useState<SessionBill | null>(null);
  // A reload that fails keeps the bill that was read before.
  const handleBill = useCallback((next: SessionBill | null | undefined) => setBill((current) => next ?? current), []);
  const [billReads, setBillReads] = useState(0);
  const handleRefunded = (refund: Refund) => setBill((current) => current && withRefund(current, refund));

  const session = state.sessionsById[sessionId];
  const boardOrder = state.ordersById[state.orderIdsBySession[sessionId]?.[0]];
  const { stage, number, guestName, order } = pickupCheck(session, boardOrder, bill);
  const payment = sessionPayment(state, sessionId);
  const frozen = isBillFrozen(state, sessionId);
  // The bill hears first of a card reader started here, and alone knows after a reload until the board is back.
  const beingPaid = frozen || Boolean(bill && isBillBeingPaid(bill));
  const paymentKey = payment ? `${payment.paymentId}:${payment.signed}` : "";

  return (
    <div className="steel steel-ground flex min-h-dvh flex-col text-paper">
      <BarHeader back="pickups" />
      <main className="mx-auto w-full max-w-lg px-3 py-5 sm:py-8">
        {/* A panel like a table's check, not a chit: staff take the payment on it, and it hangs on no rail. */}
        <div className="space-y-5 rounded-xl bg-paper p-5 text-ink shadow-[0_10px_30px_-10px_rgb(0_0_0/0.6)] sm:p-6">
          {stage === "paid" && number !== null && <PickupNumber number={number} />}
          <div className={stage === "paid" ? "text-center" : undefined}>
            <h1 className="break-words text-2xl font-black tracking-[-0.02em]">{guestName ?? "Counter order"}</h1>
            {stage === "waiting" && <p className="mt-0.5 text-sm font-semibold text-signal-ink">Waiting for payment</p>}
            {bill && <RefundMark extent={billRefundExtent(bill)} className="mt-1.5" />}
          </div>
          {stage === "discarded" ? (
            <p role="alert" className="font-semibold">
              This order was discarded
            </p>
          ) : (
            <>
              {order && <ItemLines items={order.items} amounts />}
              <div className="perf" />
              {/* Bar and kitchen staff cannot open the till settings, so a missing TSE goes to the owner. */}
              <PayBillPanel
                sessionId={sessionId}
                refreshKey={`${session?.heldOrder?.rev ?? ""}:${paymentKey}:${frozen}:${Boolean(session)}:${billReads}`}
                canActivateTse={false}
                canUnfreeze={isOwnerOrAdmin(user)}
                onBillChange={handleBill}
                unfrozenReason={lastUnfrozenReason(state, sessionId)}
              />
              {bill?.payment && (
                <BillRefunds
                  bill={bill}
                  canRefund={isOwnerOrAdmin(user)}
                  onRefunded={handleRefunded}
                  onOutdated={() => setBillReads((reads) => reads + 1)}
                />
              )}
            </>
          )}
          {stage === "waiting" && order && (
            <div className="grid auto-cols-fr grid-flow-col gap-2">
              {!beingPaid && (
                <Button asChild variant="outline">
                  <Link to={editPickupPath(sessionId)}>Edit</Link>
                </Button>
              )}
              <DiscardOrderButton
                orderId={order._id}
                name={guestName}
                disabled={beingPaid}
                onDiscarded={() => navigate(PICKUPS_PATH, { replace: true })}
              />
            </div>
          )}
          {(stage === "paid" || stage === "discarded") && settings.pickupEnabled && (
            <Button asChild size="xl" className="w-full">
              <Link to={COUNTER_PATH}>New order</Link>
            </Button>
          )}
        </div>
      </main>
    </div>
  );
};

export default PickupPage;
