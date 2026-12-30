import { useParams, useSearchParams } from "react-router-dom";
import { paymentArrival } from "../guest-ordering/paymentReturn";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import FollowedPickup from "./FollowedPickup";
import PickupPaymentCancelled from "./PickupPaymentCancelled";

/** One Pickup's own page, where Stripe sends the guest back to and where they watch their order. */
const PickupStatusPage = () => {
  const { slug = "", pickupToken = "" } = useParams();
  const [searchParams] = useSearchParams();
  const profile = usePublicProfile(slug);

  if (paymentArrival(searchParams) === "CANCELLED") {
    return <PickupPaymentCancelled slug={slug} profile={profile} />;
  }
  // Keyed: nothing of one Pickup may show on another's page.
  return <FollowedPickup key={pickupToken} slug={slug} pickupToken={pickupToken} profile={profile} />;
};

export default PickupStatusPage;
