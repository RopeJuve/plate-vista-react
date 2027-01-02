import { Clock } from "lucide-react";
import { useTimeNotice } from "./hooks/useTimeNotice";

/** Tells a guest who takes long that their time to pay runs out. It stays in sight while they scroll to the fields. */
const TimeNotice = ({ expiresAt }: { expiresAt: string }) => {
  const { text, announcement } = useTimeNotice(expiresAt);

  return (
    <>
      {/* There from the start: a screen reader only announces a change in a region it already knows. */}
      <p className="sr-only" role="status">
        {announcement}
      </p>
      {text && (
        <p className="sticky top-2 z-10 mt-4 flex items-center justify-center gap-2 rounded-md bg-amber px-3 py-2.5 text-center text-sm font-semibold text-ink">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="tabular">{text}</span>
        </p>
      )}
    </>
  );
};

export default TimeNotice;
