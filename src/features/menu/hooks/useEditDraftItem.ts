import { useCallback } from "react";
import { apiMessage, notify } from "../../../utils/notify";
import type { DraftItemChanges, ImportDraft } from "../importDraft";
import { editDraftItem } from "../menuImportApi";

/**
 * Saves each correction to an Import Draft item as it is made, and hands the
 * draft the API answers with to `onSaved`. Resolves false when nothing was
 * saved; the API's reason is shown as a toast.
 */
export const useEditDraftItem = (onSaved: (draft: ImportDraft) => void) => {
  const editItem = useCallback(
    async (itemId: string, changes: DraftItemChanges) => {
      try {
        onSaved(await editDraftItem(itemId, changes));
        return true;
      } catch (error) {
        notify(apiMessage(error, "The change could not be saved"));
        return false;
      }
    },
    [onSaved]
  );

  return { editItem };
};

export type EditDraftItem = ReturnType<typeof useEditDraftItem>["editItem"];
