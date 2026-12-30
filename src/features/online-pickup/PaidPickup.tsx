import { Link } from "react-router-dom";
import { Chit, Lamp, StepRow, TicketSteps } from "../../Components/rail";
import { receiptPath } from "../payments/billPayment";
import GuestFooter from "../restaurant-profile/GuestFooter";
import RestaurantLogo from "../restaurant-profile/RestaurantLogo";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import type { PickupStatusState } from "./hooks/usePickupStatus";
import PickupItems from "./PickupItems";
import PickupMoney from "./PickupMoney";
import { pickupOrderPath } from "./guestPickupPaths";
import PickupProgressNote from "./PickupProgressNote";
import { asTicketed, PICKUP_STATUS_LABEL, pickupProgress } from "./pickupStatus";
import type { PickupStatus } from "./types";
import { Button } from "@/components/ui/button";

/** The guest's own slip: the number they are called by, where their order stands, and what is in it. */
const PaidPickup = ({
  slug,
  profile,
  pickup,
  state: { problem, following, connection },
}: {
  slug: string;
  profile: PublicProfileState;
  pickup: PickupStatus;
  state: PickupStatusState;
}) => {
  const order = asTicketed(pickup);

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 sm:pt-10">
        <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
          <div className="min-w-0">
            <RestaurantLogo state={profile} />
          </div>
          {following && <Lamp status={connection} className="shrink-0" />}
        </div>
        <Chit printed lift="paper" innerClassName="bg-white px-5 pt-6">
          <h1 className="text-center">
            <span className="block text-sm font-bold uppercase tracking-[0.08em] text-ink-soft">Pickup</span>{" "}
            <span className="block text-[7.5rem] font-black leading-[0.9] tracking-[-0.03em] [font-variation-settings:'wdth'_78]">
              {pickup.pickupNumber}
            </span>
          </h1>
          {pickup.guestName && (
            <p className="mt-2 break-words text-center text-lg font-bold">for {pickup.guestName}</p>
          )}
          <PickupProgressNote progress={pickupProgress(pickup)} />
          {pickup.tickets.length > 1 ? (
            <TicketSteps order={order} audience="guest" labels={PICKUP_STATUS_LABEL} />
          ) : (
            <StepRow status={order.status} labels={PICKUP_STATUS_LABEL} showLabel={false} />
          )}
          {problem && following && (
            <p className="mt-4 rounded-md bg-amber/20 px-3 py-2 text-center text-sm font-semibold" role="alert">
              No connection, so this may be out of date. We keep trying.
            </p>
          )}
          <div className="perf mt-5" />
          <PickupItems pickup={pickup} />
          <div className="perf mb-3" />
          <PickupMoney pickup={pickup} />
        </Chit>
        <div className="mt-6 grid gap-2">
          {pickup.receiptToken && (
            <Button asChild variant="ink" className="h-12">
              <Link to={receiptPath(pickup.receiptToken)}>View receipt</Link>
            </Button>
          )}
          {!following && (
            <Button asChild variant="outline" className="h-12">
              <Link to={pickupOrderPath(slug)}>Order again</Link>
            </Button>
          )}
        </div>
      </main>
      <GuestFooter state={profile} />
    </div>
  );
};

export default PaidPickup;
