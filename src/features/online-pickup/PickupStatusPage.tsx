import { useParams, useSearchParams } from "react-router-dom";
import { paymentArrival } from "../guest-ordering/paymentReturn";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import CancelledPayment from "./CancelledPayment";
import FollowedPickup from "./FollowedPickup";

/** One Pickup's own page, where Stripe sends the guest back to and where they watch their order. */
const PickupStatusPage = () => {
  const { slug = "", pickupToken = "" } = useParams();
  const [searchParams] = useSearchParams();
  const profile = usePublicProfile(slug);

  // Both are keyed: nothing of one Pickup may show on another's page.
  if (paymentArrival(searchParams) === "CANCELLED") {
    return <CancelledPayment key={pickupToken} slug={slug} pickupToken={pickupToken} profile={profile} />;
  }
  return <FollowedPickup key={pickupToken} slug={slug} pickupToken={pickupToken} profile={profile} />;
};

export default PickupStatusPage;
