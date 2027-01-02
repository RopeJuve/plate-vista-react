import { useEffect } from "react";
import { isOpenAt } from "../openingHours";
import type { PublicProfile } from "../types";
import { useMinuteClock } from "./useMinuteClock";

/**
 * Asks the server again when the restaurant opens or closes while the page is open, and each minute for as
 * long as its answer differs from the hours (the phone's clock can be ahead). `serverSaysOpen` is its last
 * answer, null when that was not about the hours.
 */
export const useAskAgainByHours = (
  profile: PublicProfile | null,
  serverSaysOpen: boolean | null,
  askAgain: () => void
) => {
  const now = useMinuteClock();
  const differs =
    profile !== null &&
    serverSaysOpen !== null &&
    isOpenAt(profile.openingHours, profile.timezone, now) !== serverSaysOpen;

  useEffect(() => {
    if (differs) {
      askAgain();
    }
  }, [askAgain, differs, now]);
};
