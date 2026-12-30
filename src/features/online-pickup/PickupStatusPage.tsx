import { Link, useParams, useSearchParams } from "react-router-dom";
import { paymentArrival } from "../guest-ordering/paymentReturn";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import PickupMessagePage from "./PickupMessagePage";
import { pickupOrderPath } from "./pickupPaths";
import { Button } from "@/components/ui/button";

/**
 * One Pickup's own page, where Stripe sends the guest back to. It doesn't ask the server yet, so it
 * only says what is true whatever became of the payment: the live status (#149) and what follows a
 * cancelled payment (#150) go here.
 */
const PickupStatusPage = () => {
  const { slug = "" } = useParams();
  const [searchParams] = useSearchParams();
  const profile = usePublicProfile(slug);
  const cancelled = paymentArrival(searchParams) === "CANCELLED";

  return (
    <PickupMessagePage
      profile={profile}
      title={cancelled ? "Payment not completed" : "Your pickup order"}
      text={
        cancelled
          ? "Your cart is still here, so you can change it or try again."
          : "The restaurant starts on it as soon as your payment is confirmed. Give your name at the counter to collect it."
      }
      action={
        <Button asChild variant={cancelled ? "default" : "outline"} className="h-11 px-6">
          <Link to={pickupOrderPath(slug)}>{cancelled ? "Back to your order" : "Back to the menu"}</Link>
        </Button>
      }
    />
  );
};

export default PickupStatusPage;
