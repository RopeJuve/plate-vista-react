import { LampDot } from "../../Components/rail";

/** Whether guests can start an online Pickup, in one line. Reads on paper and on steel. */
const OnlinePickupLamp = ({ paused }: { paused: boolean }) => (
  <p className="flex items-center gap-2.5 text-sm font-bold text-foreground" role="status">
    <LampDot color={paused ? "waiting" : "on"} className="ml-[3px] shrink-0" />
    {paused ? "Online ordering is paused" : "Online ordering is on"}
  </p>
);

export default OnlinePickupLamp;
