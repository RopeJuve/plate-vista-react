import { Link } from "react-router-dom";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { latestPickupToken } from "./pickupDraft";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import { pickupStatusPath } from "./guestPickupPaths";
import { pickupNotice } from "./pickupUnavailable";
import { Button } from "@/components/ui/button";

/** A restaurant without pickup has no menu to order ahead from. Who ordered before it was switched off still finds that order. */
const NotTakingOrders = ({ slug, profile }: { slug: string; profile: PublicProfileState }) => {
  const lastPickup = latestPickupToken(slug);
  const { title, text } = pickupNotice("PICKUP_DISABLED");

  return (
    <GuestMessagePage
      profile={profile}
      title={title}
      text={text}
      action={
        lastPickup && (
          <Button asChild className="h-11 px-6">
            <Link to={pickupStatusPath(slug, lastPickup)}>See your last order</Link>
          </Button>
        )
      }
    />
  );
};

export default NotTakingOrders;
