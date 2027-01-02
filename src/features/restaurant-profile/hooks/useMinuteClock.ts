import { useEffect, useState } from "react";

const MINUTE = 60_000;

/**
 * The current time, refreshed as each minute starts, so "Open · until 19:00" turns to Closed on its own.
 * It stands still while nobody looks at the page, and catches up once someone does.
 */
export const useMinuteClock = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer = 0;
    const refresh = () => {
      if (!document.hidden) {
        setNow(new Date());
      }
    };
    const wait = () => {
      timer = window.setTimeout(() => {
        refresh();
        wait();
      }, MINUTE - (Date.now() % MINUTE));
    };
    wait();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return now;
};
