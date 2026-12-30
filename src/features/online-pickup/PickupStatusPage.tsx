import { Link, useParams, useSearchParams } from "react-router-dom";
import { paymentArrival } from "../guest-ordering/paymentReturn";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import CancelledPayment from "./CancelledPayment";
import PickupMessagePage from "./PickupMessagePage";
import { pickupOrderPath } from "./pickupPaths";
import { Button } from "@/components/ui/button";

/**
 * One Pickup's own page, where Stripe sends the guest back to. It doesn't read the status yet, so it
 * only says what is true whatever became of the payment: the live status (#149) goes here.
 */
const PickupStatusPage = () => {
  const { slug = "", pickupToken = "" } = useParams();
  const [searchParams] = useSearchParams();
  const profile = usePublicProfile(slug);

  if (paymentArrival(searchParams) === "CANCELLED") {
    return <CancelledPayment key={pickupToken} slug={slug} pickupToken={pickupToken} profile={profile} />;
  }
  return (
    <PickupMessagePage
      profile={profile}
      title="Your pickup order"
      text="The restaurant starts on it as soon as your payment is confirmed. Give your name at the counter to collect it."
      action={
        <Button asChild variant="outline" className="h-11 px-6">
          <Link to={pickupOrderPath(slug)}>Back to the menu</Link>
        </Button>
      }
    />
  );
};

export default PickupStatusPage;
