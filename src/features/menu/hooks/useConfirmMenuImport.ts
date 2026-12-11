import { useState } from "react";
import { apiMessage } from "../../../utils/notify";
import type { ConfirmCounts } from "../importDraft";
import { confirmCurrentDraft } from "../menuImportApi";

/**
 * Confirms the `ready` Import Draft and hands the counts to `onConfirmed`,
 * which also keeps them in `counts`. On a problem it keeps the API's reason
 * in `error` and the draft stays as it was.
 */
export const useConfirmMenuImport = (onConfirmed: (counts: ConfirmCounts) => void) => {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [counts, setCounts] = useState<ConfirmCounts | null>(null);

  const confirm = async () => {
    setError("");
    setConfirming(true);
    try {
      const confirmed = await confirmCurrentDraft();
      setCounts(confirmed);
      onConfirmed(confirmed);
    } catch (confirmError) {
      setError(apiMessage(confirmError, "The menu import could not be confirmed"));
    } finally {
      setConfirming(false);
    }
  };

  return { confirming, error, counts, confirm };
};

export type ConfirmMenuImport = ReturnType<typeof useConfirmMenuImport>;
