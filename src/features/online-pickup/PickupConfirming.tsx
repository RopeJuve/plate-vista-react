import { Link } from "react-router-dom";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import PickupMessagePage from "./PickupMessagePage";
import { pickupOrderPath } from "./guestPickupPaths";
import { Button } from "@/components/ui/button";

/** Between paying and the restaurant hearing of it. It promises neither the payment nor the order. */
const PickupConfirming = ({
  slug,
  profile,
  takesLong,
}: {
  slug: string;
  profile: PublicProfileState;
  takesLong: boolean;
}) =>
  takesLong ? (
    <PickupMessagePage
      profile={profile}
      title="Your payment isn't confirmed yet"
      text="Some payments take longer. The restaurant starts once yours is confirmed, and your pickup number shows up here. If you haven't paid yet, go back to your order."
      action={
        <Button asChild variant="outline" className="h-11 px-6">
          <Link to={pickupOrderPath(slug)}>Back to your order</Link>
        </Button>
      }
    />
  ) : (
    <PickupMessagePage
      busy
      profile={profile}
      title="Confirming your payment…"
      text="This usually takes a few seconds. Your pickup number will show up here."
    />
  );

export default PickupConfirming;
