import { Camera, LoaderCircle, Trash2 } from "lucide-react";
import type { Category } from "./categoriesApi";
import type { ImportDraftState } from "./hooks/useImportDraft";
import type { StartMenuImport } from "./hooks/useStartMenuImport";
import ImportDraftItems from "./ImportDraftItems";
import MenuPhotoPicker from "./MenuPhotoPicker";
import { Button } from "@/components/ui/button";

const Reading = ({ text }: { text: string }) => (
  <p role="status" className="flex items-center gap-2 font-semibold">
    <LoaderCircle className="h-5 w-5 animate-spin text-signal-ink" aria-hidden="true" />
    {text}
  </p>
);

/**
 * The menu page's import area: the main call to action on an empty menu,
 * then the photos being read, then the Import Draft read-only.
 */
const MenuImportSection = ({
  importDraft,
  startImport,
  categories,
  menuIsEmpty,
}: {
  importDraft: ImportDraftState;
  startImport: StartMenuImport;
  categories: Category[];
  menuIsEmpty: boolean;
}) => {
  const { draft, discard } = importDraft;
  const offerImport = menuIsEmpty && (!draft || draft.status === "failed");
  if (!draft && !offerImport && !startImport.uploading && !startImport.error) {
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
          <h2 className="text-lg font-bold">Import your menu from photos</h2>
          <p className="max-w-xl text-sm text-ink-soft">
            Take or choose photos of your menu card. We read the dishes and prices, and you check them before anything
            goes on your menu.
          </p>
          <MenuPhotoPicker variant="default" size="lg" disabled={startImport.uploading} onPhotos={startImport.start}>
            <Camera aria-hidden="true" />
            Take or choose photos of your menu
          </MenuPhotoPicker>
        </div>
      )}
      {startImport.uploading && <Reading text="Uploading your photos…" />}
      {startImport.error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-alert-ink">
          {startImport.error}
        </p>
      )}
      {draft?.status === "failed" && !startImport.uploading && (
        <p className="mt-2 text-sm text-ink-soft">We couldn&rsquo;t read a menu from these photos.</p>
      )}
      {draft?.status === "reading" && <Reading text="Reading your menu…" />}
      {draft?.status === "ready" && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">
              Import draft: {draft.items.length} {draft.items.length === 1 ? "item" : "items"} found
            </h2>
            <Button type="button" variant="outline" className="border-ink/15" onClick={handleDiscard}>
              <Trash2 aria-hidden="true" />
              Discard import
            </Button>
          </div>
          <ImportDraftItems items={draft.items} categories={categories} />
        </>
      )}
    </section>
  );
};

export default MenuImportSection;
