import { Camera, LoaderCircle } from "lucide-react";
import type { Category } from "./categoriesApi";
import type { ConfirmMenuImport } from "./hooks/useConfirmMenuImport";
import type { ImportDraftState } from "./hooks/useImportDraft";
import type { StartMenuImport } from "./hooks/useStartMenuImport";
import { confirmSummary } from "./importDraft";
import { IMPORT_FAILED_MESSAGES } from "./menuImportFailures";
import MenuPhotoPicker from "./MenuPhotoPicker";
import ReadyImportDraft from "./ReadyImportDraft";
import RefusedMenuSources from "./RefusedMenuSources";

const Reading = ({ text }: { text: string }) => (
  <p role="status" className="flex items-center gap-2 font-semibold">
    <LoaderCircle className="h-5 w-5 animate-spin text-signal-ink" aria-hidden="true" />
    {text}
  </p>
);

/**
 * The menu page's import area: the main call to action on an empty menu,
 * then the photos being read, then the Import Draft to confirm, then what
 * the confirmed import added.
 */
const MenuImportSection = ({
  importDraft,
  startImport,
  confirmImport,
  categories,
  menuIsEmpty,
}: {
  importDraft: ImportDraftState;
  startImport: StartMenuImport;
  confirmImport: ConfirmMenuImport;
  categories: Category[];
  menuIsEmpty: boolean;
}) => {
  const { draft, discard, setDraft } = importDraft;
  const offerImport = menuIsEmpty && (!draft || draft.status === "failed");
  const confirmed = !draft && confirmImport.counts;
  const refused = startImport.refused.length > 0;
  if (!draft && !offerImport && !startImport.uploading && !startImport.error && !refused && !confirmed) {
    return null;
  }

  const handleDiscard = () => {
    if (window.confirm("Discard this menu import? The items it found will be lost.")) {
      void discard();
    }
  };

  return (
    <section aria-label="Menu import" className="mb-6 rounded-xl bg-white p-5 ring-1 ring-ink/[0.07]">
      {offerImport && (
        <div className="flex flex-col items-start gap-3">
          <h2 className="text-lg font-bold">Import your menu from photos or files</h2>
          <p className="max-w-xl text-sm text-ink-soft">
            Take or choose photos of your menu card, or choose a PDF or a spreadsheet (XLSX or CSV): up to 10 files,
            10 MB each. We read the dishes and prices, and you check them before anything goes on your menu.
          </p>
          <MenuPhotoPicker variant="default" size="lg" disabled={startImport.uploading} onPhotos={startImport.start}>
            <Camera aria-hidden="true" />
            Import menu
          </MenuPhotoPicker>
        </div>
      )}
      {startImport.uploading && <Reading text="Uploading your menu…" />}
      {refused && <RefusedMenuSources reasons={startImport.refused} />}
      {startImport.error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-alert-ink">
          {startImport.error}
        </p>
      )}
      {draft?.status === "failed" && !startImport.uploading && (
        <p className="mt-2 text-sm text-ink-soft">{IMPORT_FAILED_MESSAGES.noItems}</p>
      )}
      {draft?.status === "reading" && <Reading text="Reading your menu…" />}
      {draft?.status === "ready" && (
        <ReadyImportDraft
          draft={draft}
          categories={categories}
          confirmImport={confirmImport}
          onDiscard={handleDiscard}
          onSaved={setDraft}
        />
      )}
      {confirmed && (
        <div role="status">
          <h2 className="text-lg font-bold">Menu import confirmed</h2>
          <p className="mt-1 text-sm text-ink-soft">{confirmSummary(confirmed)}</p>
        </div>
      )}
    </section>
  );
};

export default MenuImportSection;
