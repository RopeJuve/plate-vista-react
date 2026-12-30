import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** The sheet a guest's cart opens in: from the bottom on a phone, in the middle on a larger screen. */
const CartSheet = ({
  label,
  heading,
  onClose,
  children,
}: {
  label: string;
  /** Beside the close button. */
  heading: ReactNode;
  onClose: () => void;
  children?: ReactNode;
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  // Kept in a ref: running the effect again would take the focus away from a note being typed.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheetRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-steel-950/55 backdrop-blur-[2px] animate-in fade-in-0"
        onClick={onClose}
        role="presentation"
      />
      <div
        ref={sheetRef}
        tabIndex={-1}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl bg-paper text-ink shadow-[0_-20px_50px_-12px_rgb(0_0_0/0.45)] outline-none",
          "animate-in slide-in-from-bottom-8 fade-in-0 duration-300",
          "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[28rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:slide-in-from-bottom-4"
        )}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-ink/15 sm:hidden" aria-hidden="true" />
        <div className="flex items-center gap-3 px-4 pb-2 pt-3">
          {heading}
          <button
            type="button"
            onClick={onClose}
            className="grid h-10 w-10 place-items-center rounded-md text-ink/60 hover:bg-ink/[0.06] hover:text-ink"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </>
  );
};

export default CartSheet;
