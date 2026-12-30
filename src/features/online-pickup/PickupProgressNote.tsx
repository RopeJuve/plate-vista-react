import { BellRing } from "lucide-react";
import type { PickupProgress } from "./pickupStatus";
import { cn } from "@/lib/utils";

/** Where the order stands, in words. Ready takes the slip's whole width and a bell, so it is seen from afar. */
const PickupProgressNote = ({ progress: { stage, title, text } }: { progress: PickupProgress }) =>
  stage === "ready" ? (
    <div className="print-in -mx-5 my-5 bg-pass px-5 py-5 text-center text-ink">
      <BellRing className="mx-auto h-9 w-9" strokeWidth={2.5} aria-hidden="true" />
      <h2 className="mt-2 text-balance text-4xl font-black leading-none tracking-[-0.03em]">{title}</h2>
      <p className="mt-2 font-semibold">{text}</p>
    </div>
  ) : (
    <div className="mb-4 mt-5 text-center">
      <h2 className={cn("text-2xl font-extrabold tracking-[-0.02em]", stage === "cancelled" && "text-alert-ink")}>
        {title}
      </h2>
      <p className="mt-1 text-pretty text-ink-soft">{text}</p>
    </div>
  );

export default PickupProgressNote;
