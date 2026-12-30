import { cn } from "@/lib/utils";

const COLOR = {
  on: "bg-pass shadow-[0_0_0_3px_hsl(var(--pass)/0.22)]",
  waiting: "bg-amber shadow-[0_0_0_3px_hsl(var(--amber)/0.22)]",
  off: "bg-alert shadow-[0_0_0_3px_hsl(var(--alert)/0.22)]",
};

/** The light of a lamp. The words next to it say what it means. */
const LampDot = ({ color, className }: { color: keyof typeof COLOR; className?: string }) => (
  <span className={cn("h-2.5 w-2.5 rounded-full", COLOR[color], className)} aria-hidden="true" />
);

export default LampDot;
