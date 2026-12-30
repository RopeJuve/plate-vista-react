import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useOrder } from "../../contexts/OrderContext";
import { checkCart } from "../../features/guest-ordering/cartLimits";
import { useMenu } from "../../features/guest-ordering/MenuProvider";
import { toOrderItems } from "../../features/guest-ordering/pendingOrder";
import { usePickupActions } from "../../features/pickup/hooks/usePickupActions";
import { pickupPath } from "../../features/pickup/pickupPaths";
import { BEING_PAID } from "../../features/pickup/pickupProblem";
import CounterCheck from "./CounterCheck";

/** The check of a counter order that was entered before and is not paid yet, to change it. */
const EditCounterCheck = ({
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

export default EditCounterCheck;
