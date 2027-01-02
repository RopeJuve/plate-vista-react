import { useCallback, useEffect, useRef, useState } from "react";
import { useGuestAuth } from "../GuestAuthContext";
import { joinTable, type JoinTableResult } from "../guestSession";
import { joinFailureMessage } from "../joinMessages";

export type JoinState = "loading" | "needsCode" | "wrongCode" | "joining" | "joined" | "closed";

/**
 * Getting a guest from a QR scan to a seat at the table. Joins as soon as the
 * scan's slug and code are known; `join(code)` retries with a join code.
 * `error` is set when no code can help and the guest must ask for help.
 * A free table stays free outside Opening Hours (`closed`); `joinAgain` tries
 * once more without taking the menu off the screen.
 */
export const useJoinTable = (slug: string, qrCode: string) => {
  const { setSession } = useGuestAuth();
  const [error, setError] = useState("");
  const [joinState, setJoinState] = useState<JoinState>("loading");
  const [nextOpensAt, setNextOpensAt] = useState<string | null>(null);
  const cancelledRef = useRef(false);

  const settle = useCallback(
    (result: JoinTableResult) => {
      if (result.status === "joined") {
        setSession(result.session);
        setJoinState("joined");
        return;
      }
      if (result.status === "needsCode" || result.status === "wrongCode") {
        setJoinState(result.status);
        return;
      }
      if (result.status === "closed") {
        setNextOpensAt(result.nextOpensAt);
        setJoinState("closed");
        return;
      }
      setError(joinFailureMessage(result));
    },
    [setSession]
  );

  const join = useCallback(
    async (joinCode?: string) => {
      setError("");
      setJoinState(joinCode ? "joining" : "loading");
      const result = await joinTable(slug, qrCode, joinCode);
      if (!cancelledRef.current) {
        settle(result);
      }
    },
    [qrCode, settle, slug]
  );

  const joinAgain = useCallback(async () => {
    const result = await joinTable(slug, qrCode);
    // No answer, or none that helps: the menu stays, and the next minute tries again.
    if (!cancelledRef.current && result.status !== "error" && result.status !== "tooManyTries") {
      settle(result);
    }
  }, [qrCode, settle, slug]);

  useEffect(() => {
    cancelledRef.current = false;
    if (slug && qrCode) {
      void join();
    }
    return () => {
      cancelledRef.current = true;
    };
  }, [join, qrCode, slug]);

  return { joinState, error, nextOpensAt, join, joinAgain };
};
