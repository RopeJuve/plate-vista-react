import { useEffect, useState } from "react";
import { NO_NOTICE, timeNotice } from "../timeToPay";

/** What to tell the guest about the time they have left until `expiresAt`. */
export const useTimeNotice = (expiresAt: string) => {
  const [notice, setNotice] = useState(NO_NOTICE);

  useEffect(() => {
    const update = () => setNotice((before) => timeNotice(before, Date.parse(expiresAt) - Date.now()));
    update();
    const timer = setInterval(update, 1_000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  return notice;
};
