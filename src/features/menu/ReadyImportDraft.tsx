import { Check, LoaderCircle, Trash2 } from "lucide-react";
import type { Category } from "./categoriesApi";
import type { ConfirmMenuImport } from "./hooks/useConfirmMenuImport";
import type { ImportDraft } from "./importDraft";
import ImportDraftItems from "./ImportDraftItems";
import { Button } from "@/components/ui/button";

/** A `ready` Import Draft: its items, and confirming or discarding it. */
const ReadyImportDraft = ({
  draft,
  categories,
  confirmImport,
  onDiscard,
}: {
  draft: ImportDraft;
  categories: Category[];
  confirmImport: ConfirmMenuImport;
  onDiscard: () => void;
}) => (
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
        <Button type="button" disabled={confirmImport.confirming} onClick={() => void confirmImport.confirm()}>
          {confirmImport.confirming ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Check aria-hidden="true" />
          )}
          Confirm import
        </Button>
      </div>
    </div>
    {confirmImport.error && (
      <p role="alert" className="mb-4 text-sm font-semibold text-alert-ink">
        {confirmImport.error}
      </p>
    )}
    <ImportDraftItems items={draft.items} categories={categories} />
  </>
);

export default ReadyImportDraft;
