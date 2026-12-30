import type { RefundExtent } from "./refunds";
import { cn } from "@/lib/utils";

/** Marks a Pickup whose money was given back, in full or in part. */
const RefundMark = ({ extent, className }: { extent: RefundExtent | null; className?: string }) =>
  extent && (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded bg-alert/15 px-2 text-[0.7rem] font-bold uppercase tracking-[0.08em] text-alert-ink",
        className
      )}
    >
      {extent === "full" ? "Refunded" : "Partly refunded"}
    </span>
  );

export default RefundMark;
