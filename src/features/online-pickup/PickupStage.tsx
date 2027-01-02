import Loading from "../../pages/Loading";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import type { PickupStatusState } from "./hooks/usePickupStatus";
import LatePaymentRefunded from "./LatePaymentRefunded";
import PaidPickup from "./PaidPickup";
import PickupAbandoned from "./PickupAbandoned";
import PickupConfirming from "./PickupConfirming";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import { Button } from "@/components/ui/button";

/** The screen for where a Pickup stands. */
const PickupStage = ({
  slug,
  profile,
  state,
}: {
  slug: string;
  profile: PublicProfileState;
  state: PickupStatusState;
}) => {
  const { pickup, problem, takesLong, refresh } = state;

  if (problem === "NOT_FOUND") {
    return (
      <GuestMessagePage
        profile={profile}
        title="Order not found"
        text="There is no pickup order behind this link. Check that you opened the whole link, or ask at the counter."
      />
    );
  }
  if (!pickup) {
    return problem ? (
      <GuestMessagePage
        profile={profile}
        title="We couldn't load your order"
        text="Check your connection. We keep trying."
        action={
          <Button type="button" variant="ink" className="h-11 px-6" onClick={refresh}>
            Try again
          </Button>
        }
      />
    ) : (
      <Loading />
    );
  }
  switch (pickup.status) {
    case "awaiting_payment":
      return <PickupConfirming slug={slug} profile={profile} takesLong={takesLong} />;
    case "abandoned":
      return pickup.latePaymentRefund ? (
        <LatePaymentRefunded slug={slug} profile={profile} refund={pickup.latePaymentRefund} />
      ) : (
        <PickupAbandoned slug={slug} profile={profile} />
      );
    default:
      return <PaidPickup slug={slug} profile={profile} pickup={pickup} state={state} />;
  }
};

export default PickupStage;
