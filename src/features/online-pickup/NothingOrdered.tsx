import { Link } from "react-router-dom";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import { pickupOrderPath } from "./guestPickupPaths";
import { Button } from "@/components/ui/button";

/** For a guest whose payment was not completed: no food is on its way, and their cart is where it was. */
const NothingOrdered = ({ slug, profile }: { slug: string; profile?: PublicProfileState }) => (
  <GuestMessagePage
    profile={profile}
    title="Payment not completed"
    text="Nothing was ordered and you haven't been charged. Your cart is still here, so you can change it or try again."
    action={
      <Button asChild className="h-11 px-6">
        <Link to={pickupOrderPath(slug)}>Back to your order</Link>
      </Button>
    }
  />
);

export default NothingOrdered;
