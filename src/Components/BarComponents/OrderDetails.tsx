import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useOrder } from "../../contexts/OrderContext";
import { useMenu } from "../../features/guest-ordering/MenuProvider";
import { usePlaceOrder } from "../../features/guest-ordering/hooks/usePlaceOrder";
import PayBillPanel from "../../features/payments/PayBillPanel";
import { useOrderAmendment } from "../../features/order-amendment/hooks/useOrderAmendment";
import { isBillFrozen, lastUnfrozenReason, sessionPayment, tableCheck } from "../../features/staff-board/boardState";
import { canCloseUnpaid } from "../../features/staff-board/closeTable";
import { useCloseTable } from "../../features/staff-board/hooks/useCloseTable";
import { useCloseWaiterCallOnOpen } from "../../features/staff-board/hooks/useCloseWaiterCallOnOpen";
import { useOrderActions } from "../../features/staff-board/hooks/useOrderActions";
import { useStaffBoard } from "../../features/staff-board/StaffBoardProvider";
import { isOwnerOrAdmin } from "../../shared/auth/roles";
import { errorMessage } from "../../shared/realtime/errorMessages";
import { notify } from "../../utils/notify";
import CheckFooter from "./CheckFooter";
import CheckOrder from "./CheckOrder";
import CheckSheet from "./CheckSheet";
import CloseTableDialog from "./CloseTableDialog";
import CloseUnpaidDialog from "./CloseUnpaidDialog";
import UnsentLines from "./UnsentLines";

/** A table's check on the staff screen: what was sent, what is about to be, settling the bill, and closing the table. */
const OrderDetails = () => {
  const { tableId = "" } = useParams();
  const { pad, clearPad } = useOrder();
  const { itemsById } = useMenu();
  const { state } = useStaffBoard();
  const { user } = useAuth();
  const { canSend, closeSession, updateOrder } = useOrderActions();
  const placeOrder = usePlaceOrder({
    storageKey: `staff:${tableId}`,
    lines: pad,
    menuById: itemsById,
    tableId,
    onPlaced: () => {
      clearPad();
      notify("Order placed", "success");
    },
    onFailed: (error) => notify(errorMessage(error.code, error.details, error.message)),
  });
  const amendment = useOrderAmendment(updateOrder);
  useCloseWaiterCallOnOpen(tableId);

  const { table, sessionId, joinCode, orders, totalCents } = useMemo(() => tableCheck(state, tableId), [state, tableId]);
  const payment = sessionPayment(state, sessionId);
  // A payment, signature, or online or card reader payment heard live reloads the bill, so the panel shows it as it is.
  const paymentKey = payment ? `${payment.paymentId}:${payment.signed}` : "";
  const frozen = isBillFrozen(state, sessionId);
  const closing = useCloseTable(sessionId, closeSession);
  const handleDialogChange = (dialog: "confirm" | "unpaid") => (open: boolean) =>
    closing.setDialog(open ? dialog : null);

  return (
    <CheckSheet
      title={`Table ${table?.tableNumber ?? ""}`.trim()}
      capacity={table?.capacity}
      joinCode={joinCode}
      lines={
        <>
          {orders.length === 0 && pad.length === 0 && (
            <p className="py-8 text-center text-sm text-ink-soft">
              Nothing on this check yet. Tap items on the menu to start it.
            </p>
          )}
          {orders.map((order) => (
            <CheckOrder key={order._id} order={order} amendment={amendment} canSend={canSend} />
          ))}
          <UnsentLines />
          {placeOrder.cartIssue && <p className="text-sm font-semibold text-alert-ink">{placeOrder.cartIssue}</p>}
        </>
      }
    >

      {sessionId && (
        <div className="border-t border-dashed border-ink/20 px-5 py-3">
          {/* Bar and kitchen staff cannot open the till settings, so a missing TSE goes to the owner. */}
          <PayBillPanel
            key={sessionId}
            sessionId={sessionId}
            refreshKey={`${totalCents}:${closing.billReloads}:${paymentKey}:${frozen}`}
            canActivateTse={false}
            canUnfreeze={isOwnerOrAdmin(user)}
            onBillChange={closing.setBill}
            unfrozenReason={lastUnfrozenReason(state, sessionId)}
          />
        </div>
      )}

      <CheckFooter
        totalCents={totalCents}
        canSend={canSend}
        canClose={Boolean(sessionId)}
        closeBlock={closing.block}
        canCloseUnpaid={canCloseUnpaid(user)}
        closeNotice={closing.notice}
        placeOrder={placeOrder}
        onCloseTable={() => closing.setDialog("confirm")}
        onCloseUnpaid={() => closing.setDialog("unpaid")}
      />

      <CloseTableDialog
        tableNumber={table?.tableNumber}
        totalCents={totalCents}
        open={closing.dialog === "confirm"}
        onOpenChange={handleDialogChange("confirm")}
        onConfirm={() => closing.close()}
      />
      <CloseUnpaidDialog
        tableNumber={table?.tableNumber}
        totalCents={totalCents}
        open={closing.dialog === "unpaid"}
        onOpenChange={handleDialogChange("unpaid")}
        onConfirm={closing.close}
      />
    </CheckSheet>
  );
};

export default OrderDetails;
