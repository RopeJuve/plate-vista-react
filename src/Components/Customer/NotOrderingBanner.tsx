import type { ReactNode } from "react";
import { Clock } from "lucide-react";

/** Why the menu is for looking only right now, and what the guest can do instead. */
const NotOrderingBanner = ({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  /** The ways on, when there are any. */
  children?: ReactNode;
}) => (
  <div className="mx-auto mt-3 w-full max-w-3xl px-4 sm:px-6">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-signal/10 px-4 py-3 text-ink">
      <Clock className="h-5 w-5 shrink-0 text-signal-ink" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-48" role="status">
        <h2 className="font-bold">{title}</h2>
        <p className="text-sm text-ink-soft">{text}</p>
      </div>
      {children}
    </div>
  </div>
);

export default NotOrderingBanner;
