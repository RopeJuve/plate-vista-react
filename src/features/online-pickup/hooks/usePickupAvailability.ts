import { useCallback, useEffect, useRef, useState } from "react";
import { errorAnswer } from "../../../shared/api/errorAnswer";
import { fetchPickupAvailability } from "../onlinePickupApi";
import type { PickupAvailability } from "../types";

export type PickupAvailabilityState =
  | { status: "loading" }
  | { status: "available" }
  | ({ status: "unavailable" } & Pick<PickupAvailability, "reason" | "nextOpensAt">)
  /** There is no such restaurant. */
  | { status: "notFound" }
  | { status: "failed" };

const stateOf = ({ available, reason, nextOpensAt }: PickupAvailability): PickupAvailabilityState =>
  available ? { status: "available" } : { status: "unavailable", reason, nextOpensAt };

/**
 * Whether guests can order ahead here, asked before they fill a cart. `retry` starts over;
 * `recheck` keeps what is on screen until there is a new answer.
 */
export const usePickupAvailability = (slug: string) => {
  const [state, setState] = useState<PickupAvailabilityState>({ status: "loading" });
  const [round, setRound] = useState(0);
  const currentSlug = useRef(slug);
  currentSlug.current = slug;

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    fetchPickupAvailability(slug, controller.signal)
      .then((availability) => setState(stateOf(availability)))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ status: errorAnswer(error)?.status === 404 ? "notFound" : "failed" });
        }
      });
    return () => controller.abort();
  }, [slug, round]);

  const retry = useCallback(() => setRound((current) => current + 1), []);

  const recheck = useCallback(() => {
    const askedFor = slug;
    fetchPickupAvailability(slug)
      .then((availability) => {
        if (currentSlug.current === askedFor) {
          setState(stateOf(availability));
        }
      })
      // The last answer stands.
      .catch(() => undefined);
  }, [slug]);

  return { state, retry, recheck };
};
