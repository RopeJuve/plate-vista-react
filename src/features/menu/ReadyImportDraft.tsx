import { Check, LoaderCircle, Trash2 } from "lucide-react";
import type { Category } from "./categoriesApi";
import type { ConfirmMenuImport } from "./hooks/useConfirmMenuImport";
import { useEditDraftItem } from "./hooks/useEditDraftItem";
import { useEditProposedCategory } from "./hooks/useEditProposedCategory";
import type { ImportDraft } from "./importDraft";
import { confirmBlocker } from "./importDraftReview";
import ImportDraftItems from "./ImportDraftItems";
import ProposedCategories from "./ProposedCategories";
import { Button } from "@/components/ui/button";

const BLOCKER_ID = "import-confirm-blocker";

/** A `ready` Import Draft: its items to correct, and confirming or discarding it. */
const ReadyImportDraft = ({
  draft,
  categories,
  confirmImport,
  onDiscard,
  onSaved,
}: {
  draft: ImportDraft;
  categories: Category[];
  confirmImport: ConfirmMenuImport;
  onDiscard: () => void;
  onSaved: (draft: ImportDraft) => void;
}) => {
  const { editItem } = useEditDraftItem(onSaved);
  const { editCategory } = useEditProposedCategory(onSaved);
  const blocker = confirmBlocker(draft.items, draft.proposedCategories);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">
          Import draft: {draft.items.length} {draft.items.length === 1 ? "item" : "items"} found
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="border-ink/15"
            disabled={confirmImport.confirming}
            onClick={onDiscard}
          >
            <Trash2 aria-hidden="true" />
            Discard import
          </Button>
          <Button
            type="button"
            disabled={confirmImport.confirming || blocker !== null}
            aria-describedby={blocker ? BLOCKER_ID : undefined}
            onClick={() => void confirmImport.confirm()}
          >
            {confirmImport.confirming ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Check aria-hidden="true" />
            )}
            Confirm import
          </Button>
        </div>
      </div>
      {blocker && (
        <p id={BLOCKER_ID} className="mb-4 text-sm font-semibold text-alert-ink">
          {blocker}
        </p>
      )}
      {confirmImport.error && (
        <p role="alert" className="mb-4 text-sm font-semibold text-alert-ink">
          {confirmImport.error}
        </p>
      )}
      {draft.proposedCategories.length > 0 && (
        <ProposedCategories categories={draft.proposedCategories} items={draft.items} onEdit={editCategory} />
      )}
      <ImportDraftItems
        items={draft.items}
        categories={categories}
        proposedCategories={draft.proposedCategories}
        onEdit={editItem}
      />
    </>
  );
};

export default ReadyImportDraft;
