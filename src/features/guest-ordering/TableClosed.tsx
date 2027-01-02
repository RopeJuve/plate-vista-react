import { useEffect } from "react";
import { useRealtime } from "../../shared/realtime/RealtimeProvider";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { clearGuestStorage } from "./guestSession";
import { ThankYou } from "./ThankYou";

/** The end of a guest's visit, once staff closed the table: this phone forgets it, and they are thanked. */
const TableClosed = ({
  sessionId,
  qrCode,
  profile,
  takesFocus,
}: {
  sessionId: string;
  qrCode: string;
  profile: PublicProfileState;
  /** It took the place of what the guest was using, so whoever listens or uses a keyboard goes on from here. */
  takesFocus?: boolean;
}) => {
  const { disconnect } = useRealtime();

  useEffect(() => {
    clearGuestStorage(sessionId, qrCode);
    disconnect();
  }, [disconnect, qrCode, sessionId]);

  return <ThankYou takesFocus={takesFocus} sessionId={sessionId} profile={profile} />;
};

export default TableClosed;
