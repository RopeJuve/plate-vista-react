import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import BarHeader from "../Components/BarComponents/BarHeader";
import CounterCheck from "../Components/BarComponents/CounterCheck";
import OrderPadLayout from "../Components/BarComponents/OrderPadLayout";
import { OrderProvider, useOrder } from "../contexts/OrderContext";
import { checkCart } from "../features/guest-ordering/cartLimits";
import { useMenu } from "../features/guest-ordering/MenuProvider";
import { toOrderItems } from "../features/guest-ordering/pendingOrder";
import { usePickupActions } from "../features/pickup/hooks/usePickupActions";
import { pickupPath } from "../features/pickup/pickupPaths";
import { BEING_PAID } from "../features/pickup/pickupProblem";
import { isBillFrozen } from "../features/staff-board/boardState";
import { useStaffBoard } from "../features/staff-board/StaffBoardProvider";
import Loading from "./Loading";

const EditCheck = ({
  sessionId,
  orderId,
  guestName,
  frozen,
}: {
  sessionId: string;
  orderId: string;
  guestName: string;
  frozen: boolean;
}) => {
  const { pad } = useOrder();
  const { itemsById } = useMenu();
  const { canSend, saveHeldOrder } = usePickupActions();
  const navigate = useNavigate();
  const [name, setName] = useState(guestName);
  const [saving, setSaving] = useState(false);
  const check = checkCart(pad, itemsById);

  const handleSave = async () => {
    setSaving(true);
    const saved = await saveHeldOrder(orderId, toOrderItems(pad), name.trim());
    setSaving(false);
    if (saved) {
      navigate(pickupPath(sessionId), { replace: true });
    }
  };

  return (
    <CounterCheck
      title="Edit order"
      name={name}
      onNameChange={setName}
      issue={frozen ? BEING_PAID : (check.messages[0] ?? "")}
      action={saving ? "Saving…" : "Save and take payment"}
      canSend={canSend}
      disabled={saving || frozen || !canSend || pad.length === 0 || check.blocking}
      onSubmit={handleSave}
    />
  );
};

/** Changing a counter order that is not paid yet. Once it is paid or discarded there is nothing to change, so its own page opens. */
const EditCounterOrderPage = () => {
  const { sessionId = "" } = useParams();
  const { state } = useStaffBoard();
  const session = state.sessionsById[sessionId];
  const order = session?.heldOrder;

  if (!state.ready) {
    return (
      <div className="steel steel-ground min-h-dvh text-paper">
        <BarHeader back="pickups" />
        <Loading fullScreen={false} />
      </div>
    );
  }
  if (!order) {
    return <Navigate to={pickupPath(sessionId)} replace />;
  }
  const lines = order.items.map(({ productId, quantity, notes }) => ({ productId, quantity, notes }));
  return (
    <OrderProvider initialLines={lines}>
      <OrderPadLayout header={<BarHeader back="pickups" />}>
        <EditCheck
          sessionId={sessionId}
          orderId={order._id}
          guestName={session.guestName ?? ""}
          frozen={isBillFrozen(state, sessionId)}
        />
      </OrderPadLayout>
    </OrderProvider>
  );
};

export default EditCounterOrderPage;
