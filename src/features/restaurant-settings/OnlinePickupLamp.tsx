import { cn } from "@/lib/utils";

/** Whether guests can start an online Pickup, in one line. Reads on paper and on steel. */
const OnlinePickupLamp = ({ paused }: { paused: boolean }) => (
  <p className="flex items-center gap-2.5 text-sm font-bold text-foreground" role="status">
    <span
      className={cn(
        "ml-[3px] h-2.5 w-2.5 shrink-0 rounded-full",
        paused
          ? "bg-amber shadow-[0_0_0_3px_hsl(var(--amber)/0.22)]"
          : "bg-pass shadow-[0_0_0_3px_hsl(var(--pass)/0.22)]"
      )}
      aria-hidden="true"
    />
    {paused ? "Online ordering is paused" : "Online ordering is on"}
  </p>
);

export default OnlinePickupLamp;
