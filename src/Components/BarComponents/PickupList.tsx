import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { listPickups, type ListedPickup } from "../../features/pickup/pickupList";
import { COUNTER_PATH } from "../../features/pickup/pickupPaths";
import OnlinePickupPause from "../../features/restaurant-settings/OnlinePickupPause";
import { useStaffBoard } from "../../features/staff-board/StaffBoardProvider";
import { isPickup } from "../../shared/realtime/billLabel";
import BoardLoadFailed from "./BoardLoadFailed";
import PickupCard from "./PickupCard";
import RecentlyClosed from "./RecentlyClosed";
import WaitingPickupCard from "./WaitingPickupCard";
import { Button } from "@/components/ui/button";

const PickupGroup = ({
  id,
  title,
  pickups,
  children,
}: {
  id: string;
  title: string;
  pickups: ListedPickup[];
  children: (pickup: ListedPickup) => ReactNode;
}) =>
  pickups.length === 0 ? null : (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-sm font-extrabold uppercase tracking-[0.12em] text-paper">
        {title} <span className="ml-1 font-mono tabular text-steel-300" aria-hidden="true">{pickups.length}</span>
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] items-start gap-4">
        {pickups.map((pickup) => (
          <li key={pickup.sessionId}>{children(pickup)}</li>
        ))}
      </ul>
    </section>
  );

/** The counter's Pickups: what to hand over, who still has to pay, what the stations are busy with, and what was handed over. */
const PickupList = ({ canOrder }: { canOrder: boolean }) => {
  const { state } = useStaffBoard();
  const { ready, waiting, inProgress } = listPickups(state);
  const empty = ready.length + waiting.length + inProgress.length === 0;

  return (
    <>
      <BoardLoadFailed />
      <div className="mx-auto w-full max-w-[1920px] space-y-8 px-3 py-5 sm:px-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-black tracking-[-0.02em] text-paper">Pickups</h1>
          {canOrder && (
            <Button asChild size="lg">
              <Link to={COUNTER_PATH}>
                <Plus aria-hidden="true" />
                New order
              </Link>
            </Button>
          )}
        </div>
        <OnlinePickupPause />
        {!state.ready && <p className="sr-only">Connecting…</p>}
        {state.ready && empty && (
          <div className="grid place-items-center rounded-xl border border-dashed border-steel-700 px-6 py-16 text-center">
            <p className="text-lg font-bold text-paper">No Pickups right now</p>
            <p className="mt-1 max-w-sm text-sm text-steel-300">
              Orders from the counter and paid online orders show up here until they are handed over.
            </p>
          </div>
        )}
        <PickupGroup id="pickups-ready" title="Ready" pickups={ready}>
          {(pickup) => <PickupCard pickup={pickup} />}
        </PickupGroup>
        <PickupGroup id="pickups-waiting" title="Waiting for payment" pickups={waiting}>
          {(pickup) => <WaitingPickupCard pickup={pickup} />}
        </PickupGroup>
        <PickupGroup id="pickups-in-progress" title="In progress" pickups={inProgress}>
          {(pickup) => <PickupCard pickup={pickup} />}
        </PickupGroup>
        {state.ready && <RecentlyClosed entries={state.recentlyClosed.filter(isPickup)} />}
      </div>
    </>
  );
};

export default PickupList;
