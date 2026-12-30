import { useCallback, useEffect, useState } from "react";
import { cancelAnswer, refusedCancelAnswer, type CancelAnswer } from "../cancelAnswer";
import { cancelPickup } from "../onlinePickupApi";

/**
 * Tells the server that the guest gave up paying, and says where that leaves their Pickup. It asks
 * as soon as it is used; asking again, as after a reload, changes nothing more.
 */
export const useCancelPickup = (pickupToken: string) => {
  const [state, setState] = useState<{ status: "asking" } | CancelAnswer>({ status: "asking" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    let current = true;
    setState({ status: "asking" });
    cancelPickup(pickupToken)
      .then(cancelAnswer, refusedCancelAnswer)
      .then((answer) => {
        if (current) {
          setState(answer);
        }
      });
    return () => {
      current = false;
    };
  }, [pickupToken, round]);

  const askAgain = useCallback(() => setRound((value) => value + 1), []);

  return { state, askAgain };
};
