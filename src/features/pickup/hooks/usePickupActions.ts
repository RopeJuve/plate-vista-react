import { useCallback } from "react";
import { useRealtime } from "../../../shared/realtime/RealtimeProvider";
import type { OrderCreateItemInput } from "../../../shared/realtime/protocol";
import { notify } from "../../../utils/notify";
import { pickupProblem } from "../pickupProblem";

/** Changing and discarding a counter order nobody has paid yet. Both report their own errors and resolve false when nothing changed. */
export const usePickupActions = () => {
  const { request, status } = useRealtime();

  const saveHeldOrder = useCallback(
    async (orderId: string, items: OrderCreateItemInput[], guestName: string) => {
      try {
        await request("order.update", { orderId, items, pickup: { guestName } });
        return true;
      } catch (error) {
        notify(pickupProblem(error, "Could not change the order"));
        return false;
      }
    },
    [request]
  );

  const discardHeldOrder = useCallback(
    async (orderId: string) => {
      try {
        await request("order.cancel", { orderId });
        notify("Order discarded", "success");
        return true;
      } catch (error) {
        notify(pickupProblem(error, "Could not discard the order"));
        return false;
      }
    },
    [request]
  );

  return { canSend: status === "open", saveHeldOrder, discardHeldOrder };
};
