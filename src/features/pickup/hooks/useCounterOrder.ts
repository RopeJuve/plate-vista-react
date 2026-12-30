import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useOrder } from "../../../contexts/OrderContext";
import { ProtocolError, type Order } from "../../../shared/realtime/protocol";
import { notify } from "../../../utils/notify";
import { usePlaceOrder } from "../../guest-ordering/hooks/usePlaceOrder";
import { useMenu } from "../../guest-ordering/MenuProvider";
import { pickupPath } from "../pickupPaths";
import { pickupProblem } from "../pickupProblem";

/** Entering an order at the counter. Once the server has it, the screen moves on to its payment. */
export const useCounterOrder = () => {
  const { pad } = useOrder();
  const { itemsById } = useMenu();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  // An answer that comes after staff went elsewhere must not pull them back.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  const handlePlaced = (order: Order) => {
    if (!onScreen.current) {
      return;
    }
    if (order.status === "cancelled") {
      // A resend of an order that got through the first time and was discarded since.
      notify(pickupProblem(new ProtocolError("SESSION_CLOSED", ""), ""));
      return;
    }
    navigate(pickupPath(order.sessionId), { replace: true });
  };

  const guestName = name.trim();
  const placeOrder = usePlaceOrder({
    storageKey: "counter",
    lines: pad,
    menuById: itemsById,
    pickup: guestName ? { guestName } : {},
    onPlaced: handlePlaced,
    onFailed: (error) => notify(pickupProblem(error, "Could not save the order")),
  });

  return { name, setName, placeOrder };
};
