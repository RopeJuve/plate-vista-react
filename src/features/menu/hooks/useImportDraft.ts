import { useCallback, useEffect, useState } from "react";
import { apiMessage, notify } from "../../../utils/notify";
import { READING_POLL_MS, type ImportDraft } from "../importDraft";
import { discardCurrentDraft, fetchCurrentDraft } from "../menuImportApi";

/**
 * The restaurant's current Import Draft, asked for again every few seconds
 * while it is `reading`, so the owner can leave and come back at any time.
 */
export const useImportDraft = () => {
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(
    () =>
      fetchCurrentDraft()
        .then(setDraft)
        .catch((error) => notify(apiMessage(error, "Could not load the menu import"))),
    []
  );

  useEffect(() => {
    void refresh().finally(() => setLoaded(true));
  }, [refresh]);

  const reading = draft?.status === "reading";
  useEffect(() => {
    if (!reading) {
      return undefined;
    }
    const timer = window.setInterval(() => void refresh(), READING_POLL_MS);
    return () => window.clearInterval(timer);
  }, [reading, refresh]);

  /** Resolves false when nothing was discarded; the reason is shown as a toast. */
  const discard = async () => {
    try {
      await discardCurrentDraft();
      setDraft(null);
      notify("Menu import discarded", "success");
      return true;
    } catch (error) {
      notify(apiMessage(error, "Could not discard the menu import"));
      return false;
    }
  };

  return { draft, loaded, setDraft, discard, refresh };
};

export type ImportDraftState = ReturnType<typeof useImportDraft>;
