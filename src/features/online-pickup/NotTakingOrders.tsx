import Loading from "../../pages/Loading";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import PickupMessagePage from "./PickupMessagePage";
import { pickupNotice } from "./pickupUnavailable";
import type { PickupAvailability } from "./types";
import { Button } from "@/components/ui/button";

type NotTakingOrdersProps = {
  availability: Pick<PickupAvailability, "reason" | "nextOpensAt">;
  profile: PublicProfileState;
  onRetry: () => void;
};

/** Why guests can't order ahead now, told before they fill a cart, and when they can again. */
const NotTakingOrders = ({ availability: { reason, nextOpensAt }, profile, onRetry }: NotTakingOrdersProps) => {
  // The next opening is told by the restaurant's clock, which comes with its profile.
  if (nextOpensAt && profile.status === "loading") {
    return <Loading />;
  }
  const { title, text, passing } = pickupNotice(reason, { nextOpensAt, timezone: profile.profile?.timezone });
  return (
    <PickupMessagePage
      profile={profile}
      title={title}
      text={text}
      action={
        passing && (
          <Button type="button" variant="outline" className="h-11 px-6" onClick={onRetry}>
            Check again
          </Button>
        )
      }
    />
  );
};

export default NotTakingOrders;
