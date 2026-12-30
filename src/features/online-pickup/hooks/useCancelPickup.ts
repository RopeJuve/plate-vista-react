import { useCallback, useEffect, useState } from "react";
import type { CancelAnswer } from "../cancelAnswer";
import { endPickup } from "../endPickup";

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
    void endPickup(pickupToken).then((answer) => {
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
