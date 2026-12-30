import type { RealtimeStatus } from "../../shared/realtime/protocol";
import LampDot from "./LampDot";
import { cn } from "@/lib/utils";

const LABEL: Record<RealtimeStatus, string> = {
  open: "Live",
  connecting: "Connecting",
  reconnecting: "Reconnecting",
  closed: "Offline",
};

/** The connection lamp: green and steady when live, amber and pulsing otherwise. */
const Lamp = ({
  status,
  className,
  showLabel = true,
}: {
  status: RealtimeStatus;
  className?: string;
  showLabel?: boolean;
}) => {
  const live = status === "open";
  const dead = status === "closed";
  return (
    <span
      className={cn("inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em]", className)}
      role="status"
      aria-live="polite"
    >
      <LampDot
        color={live ? "on" : dead ? "off" : "waiting"}
        className={live || dead ? undefined : "animate-lamp"}
      />
      <span className={showLabel ? "" : "sr-only"}>{LABEL[status]}</span>
    </span>
  );
};

export default Lamp;
