import { useState, type ReactNode } from "react";
import CheckHeader from "./CheckHeader";
import { cn } from "@/lib/utils";

/** The paper check beside the menu. On a phone it is a sheet at the bottom, with its lines folded away until asked for. */
const CheckSheet = ({
  title,
  capacity,
  joinCode,
  lines,
  children,
}: {
  title: string;
  capacity?: number;
  joinCode?: string;
  /** What is on the check: the part that folds away. */
  lines: ReactNode;
  /** The foot, always in sight. */
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <section
      aria-labelledby="check-title"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 flex max-h-[88dvh] flex-col rounded-t-2xl bg-paper text-ink shadow-[0_-12px_40px_-8px_rgb(0_0_0/0.6)]",
        "lg:static lg:z-auto lg:max-h-none lg:min-h-0 lg:rounded-xl lg:shadow-[0_10px_30px_-10px_rgb(0_0_0/0.6)]"
      )}
    >
      <CheckHeader
        title={title}
        capacity={capacity}
        joinCode={joinCode}
        sheetOpen={open}
        onToggleSheet={() => setOpen((current) => !current)}
      />
      <div className="perf mx-5" />
      <div
        id="check-lines"
        className={cn("min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4", !open && "hidden lg:block")}
      >
        {lines}
      </div>
      {children}
    </section>
  );
};

export default CheckSheet;
