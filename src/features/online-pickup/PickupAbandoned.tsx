import { Link } from "react-router-dom";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import { pickupOrderPath } from "./guestPickupPaths";
import { Button } from "@/components/ui/button";

/** A Pickup that ended unpaid. */
const PickupAbandoned = ({ slug, profile }: { slug: string; profile: PublicProfileState }) => (
  <GuestMessagePage
    profile={profile}
    title="Payment not completed"
    text="This order ended before a payment was confirmed, so nothing was ordered and the restaurant isn't making it."
    action={
      <Button asChild className="h-11 px-6">
        <Link to={pickupOrderPath(slug)}>Back to the menu</Link>
      </Button>
    }
  />
);

export default PickupAbandoned;
