import { Clock } from "lucide-react";
import { useTimeNotice } from "./hooks/useTimeNotice";
import { cn } from "@/lib/utils";

/** Tells a guest who takes long that their time to pay runs out. It stays in sight while they scroll to the fields. */
const TimeNotice = ({ expiresAt }: { expiresAt: string }) => {
  const { text, announcement, lastMinute } = useTimeNotice(expiresAt);

  return (
    <>
      {/* There from the start: a screen reader only announces a change in a region it already knows. */}
      <p className="sr-only" role="status">
        {announcement}
      </p>
      {text && (
        // On paper of its own, as the slip and the fields scroll away under it.
        <div className="sticky top-0 z-10 -mx-4 mt-2 bg-paper px-4 py-2">
          <p
            className={cn(
              "flex items-center justify-center gap-2 rounded-md px-3 py-2.5 text-center text-sm font-semibold text-ink",
              lastMinute ? "bg-amber" : "bg-amber/20"
            )}
          >
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="tabular">{text}</span>
          </p>
        </div>
      )}
    </>
  );
};

export default TimeNotice;
