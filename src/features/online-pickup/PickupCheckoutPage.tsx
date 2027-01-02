import { useParams } from "react-router-dom";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import PickupCheckout from "./PickupCheckout";

/** Where a guest pays for one Pickup in the app, and comes back to from their bank or PayPal. */
const PickupCheckoutPage = () => {
  const { slug = "", pickupToken = "" } = useParams();
  const profile = usePublicProfile(slug);

  // Keyed: nothing of one Pickup may show on another's page.
  return <PickupCheckout key={pickupToken} slug={slug} pickupToken={pickupToken} profile={profile} />;
};

export default PickupCheckoutPage;
