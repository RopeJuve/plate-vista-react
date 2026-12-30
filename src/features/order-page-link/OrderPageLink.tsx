import { Check, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCopyLink } from "../../shared/links/hooks/useCopyLink";

/** The order page's address, to put on the restaurant's own website. */
const OrderPageLink = ({ url }: { url: string }) => {
  const { state, copy } = useCopyLink(url);

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-bold text-ink">Link for your website</h3>
      {state === "manual" ? (
        <input
          readOnly
          autoFocus
          aria-label="Copy this address"
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          className="w-full rounded-md border border-input bg-white px-3 py-2 font-mono text-xs"
        />
      ) : (
        <p className="break-all rounded-md bg-paper p-3 font-mono text-xs text-ink">{url}</p>
      )}
      <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => void copy()}>
        <Link2 aria-hidden="true" />
        Copy link
      </Button>
      <p role="status" className="text-sm font-semibold text-pass-ink">
        {state === "copied" && (
          <span className="flex items-center gap-1.5">
            <Check className="h-4 w-4" aria-hidden="true" />
            Link copied
          </span>
        )}
      </p>
    </div>
  );
};

export default OrderPageLink;
