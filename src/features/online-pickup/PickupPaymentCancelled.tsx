import { Link } from "react-router-dom";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import PickupMessagePage from "./PickupMessagePage";
import { pickupOrderPath } from "./pickupPaths";
import { Button } from "@/components/ui/button";

/** The guest went back from the payment page. It doesn't ask the server, so it doesn't say what became of the order. */
const PickupPaymentCancelled = ({ slug, profile }: { slug: string; profile: PublicProfileState }) => (
  <PickupMessagePage
    profile={profile}
    title="Payment not completed"
    text="Your cart is still here, so you can change it or try again."
    action={
      <Button asChild className="h-11 px-6">
        <Link to={pickupOrderPath(slug)}>Back to your order</Link>
      </Button>
    }
  />
);

export default PickupPaymentCancelled;
