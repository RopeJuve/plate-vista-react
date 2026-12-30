import { Navigate, useParams } from "react-router-dom";
import BarHeader from "../Components/BarComponents/BarHeader";
import EditCounterCheck from "../Components/BarComponents/EditCounterCheck";
import OrderPadLayout from "../Components/BarComponents/OrderPadLayout";
import { OrderProvider } from "../contexts/OrderContext";
import { pickupPath } from "../features/pickup/pickupPaths";
import { isBillFrozen } from "../features/staff-board/boardState";
import { useStaffBoard } from "../features/staff-board/StaffBoardProvider";
import Loading from "./Loading";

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
        <EditCounterCheck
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
