import { Link } from "react-router-dom";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import { pickupOrderPath } from "./guestPickupPaths";
import { Button } from "@/components/ui/button";

/** For a guest who was about to pay, or went back from it, with a link that leads to no order. */
const PickupNotFound = ({ slug, profile }: { slug: string; profile?: PublicProfileState }) => (
  <GuestMessagePage
    profile={profile}
    title="Order not found"
    text="This link doesn't lead to an order. If you were ordering here, your cart is still on this device."
    action={
      <Button asChild variant="outline" className="h-11 px-6">
        <Link to={pickupOrderPath(slug)}>Back to the menu</Link>
      </Button>
    }
  />
);

export default PickupNotFound;
