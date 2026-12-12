import { useCallback } from "react";
import { apiMessage, notify } from "../../../utils/notify";
import type { ImportDraft, ProposedCategoryChanges } from "../importDraft";
import { editProposedCategory } from "../menuImportApi";

/**
 * Saves a proposed category's name, Station or VAT Rate (or none of them, to
 * confirm it as suggested), and hands the draft the API answers with to
 * `onSaved`. Resolves false when nothing was saved; the API's reason is shown
 * as a toast.
 */
export const useEditProposedCategory = (onSaved: (draft: ImportDraft) => void) => {
  const editCategory = useCallback(
    async (categoryId: string, changes: ProposedCategoryChanges) => {
      try {
        onSaved(await editProposedCategory(categoryId, changes));
        return true;
      } catch (error) {
        notify(apiMessage(error, "The category could not be saved"));
        return false;
      }
    },
    [onSaved]
  );

  return { editCategory };
};

export type EditProposedCategory = ReturnType<typeof useEditProposedCategory>["editCategory"];
