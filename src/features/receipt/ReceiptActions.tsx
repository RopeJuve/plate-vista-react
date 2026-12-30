import { Check, Link2, Printer, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCopyLink } from "../../shared/links/hooks/useCopyLink";

/** Puts the link in focus, selected, so the guest only has to copy it. */
const selectOnMount = (input: HTMLInputElement | null) => {
  input?.focus();
  input?.select();
};

/** The browser's own share sheet (mail, messengers, ...), where it has one. */
const canShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

const share = async (url: string) => {
  try {
    await navigator.share({ title: "Beleg", url });
  } catch {
    // The guest closed the share sheet, or the browser refused: nothing to do.
  }
};

/** Print/PDF, share and copy-link buttons under the receipt; never printed themselves. */
const ReceiptActions = ({ className }: { className?: string }) => {
  const url = window.location.href;
  const { state, copy } = useCopyLink(url);

  return (
    <div role="group" aria-label="Beleg teilen" className={cn("print:hidden space-y-3", className)}>
      <div className="grid gap-2">
        <Button type="button" variant="ink" onClick={() => window.print()}>
          <Printer aria-hidden="true" />
          Drucken / als PDF speichern
        </Button>
        {canShare() && (
          <Button type="button" variant="outline" onClick={() => void share(url)}>
            <Share2 aria-hidden="true" />
            Teilen
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => void copy()}>
          <Link2 aria-hidden="true" />
          Link kopieren
        </Button>
      </div>
      {state === "copied" && (
        <p role="status" className="flex items-center justify-center gap-1.5 text-sm font-semibold text-pass-ink">
          <Check className="h-4 w-4" aria-hidden="true" />
          Link kopiert
        </p>
      )}
      {state === "manual" && (
        <label className="block space-y-1 text-sm">
          <span className="text-ink-soft">Link zum Beleg</span>
          <input
            readOnly
            value={url}
            ref={selectOnMount}
            onFocus={(event) => event.currentTarget.select()}
            className="w-full rounded-md border border-input bg-white px-3 py-2 font-mono text-xs"
          />
        </label>
      )}
    </div>
  );
};

export default ReceiptActions;
