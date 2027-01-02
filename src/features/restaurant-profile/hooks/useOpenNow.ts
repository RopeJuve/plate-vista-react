import { isOpenAt } from "../openingHours";
import type { PublicProfile } from "../types";
import { useMinuteClock } from "./useMinuteClock";

/** Whether the restaurant is within its Opening Hours, kept up to date; null while they are not known. */
export const useOpenNow = (profile: PublicProfile | null | undefined): boolean | null => {
  const now = useMinuteClock();
  return profile ? isOpenAt(profile.openingHours, profile.timezone, now) : null;
};
