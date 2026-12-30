import { useCallback, useEffect, useState } from "react";
import { fetchPickupAvailability } from "../onlinePickupApi";
import type { PickupAvailability } from "../types";

export type PickupAvailabilityState =
  | { status: "loading" }
  | { status: "available" }
  | { status: "unavailable"; reason: PickupAvailability["reason"] }
  /** There is no such restaurant. */
  | { status: "notFound" }
  | { status: "failed" };

/** Whether guests can order ahead here, asked before they fill a cart. */
export const usePickupAvailability = (slug: string) => {
  const [state, setState] = useState<PickupAvailabilityState>({ status: "loading" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    fetchPickupAvailability(slug, controller.signal)
      .then(({ available, reason }) => setState(available ? { status: "available" } : { status: "unavailable", reason }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ status: error?.response?.status === 404 ? "notFound" : "failed" });
        }
      });
    return () => controller.abort();
  }, [slug, round]);

  const retry = useCallback(() => setRound((current) => current + 1), []);

  return { state, retry };
};
