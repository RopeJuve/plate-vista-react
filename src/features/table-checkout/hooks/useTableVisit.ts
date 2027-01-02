import { useState } from "react";
import { useGuestAuth } from "../../guest-ordering/GuestAuthContext";
import { storedGuestSession } from "../../guest-ordering/guestSession";

/**
 * The guest's visit at this table: the one they come from, or after a reload or a bank's page the one
 * their phone remembers. Read once, as it is forgotten when the table closes.
 */
export const useTableVisit = (slug: string, qrCode: string) => {
  const { session } = useGuestAuth();
  const [visit] = useState(() => (session?.qrCode === qrCode ? session : storedGuestSession(slug, qrCode)));
  return visit;
};
