import { Link } from "react-router-dom";
import type { CheckoutState } from "../checkout/checkoutState";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import PickupMessagePage from "./PickupMessagePage";
import { pickupOrderPath } from "./guestPickupPaths";
import { Button } from "@/components/ui/button";

type PickupCheckoutStoppedProps = {
  slug: string;
  profile: PublicProfileState;
  state: Extract<CheckoutState, { stage: "expired" | "none" | "failed" }>;
  onRetry: () => void;
};

const textOf = (state: PickupCheckoutStoppedProps["state"]) => {
  if (state.stage === "expired") {
    return {
      title: "Time to pay ran out",
      text: "Nothing was ordered. Your cart is still here, so you can go back and pay again.",
    };
  }
  if (state.stage === "none") {
    return {
      title: "There is no payment to continue",
      text: "Go back to your order and press pay to open it again. Your cart is still here.",
    };
  }
  return state.unsure
    ? {
        title: "We couldn't check your payment",
        text: "Check your connection and try again before you pay again, so you know for sure where it stands.",
      }
    : {
        title: "The payment couldn't be loaded",
        text: "You haven't been charged. Check your connection and try again.",
      };
};

/** The Checkout when the guest can't pay on it now: why, and the way on. */
const PickupCheckoutStopped = ({ slug, profile, state, onRetry }: PickupCheckoutStoppedProps) => {
  const failed = state.stage === "failed";

  return (
    <PickupMessagePage
      profile={profile}
      {...textOf(state)}
      action={
        <div className="flex flex-col items-center gap-2">
          {failed && (
            <Button type="button" className="h-11 px-6" onClick={onRetry}>
              Try again
            </Button>
          )}
          <Button asChild variant={failed ? "ghost" : "default"} className="h-11 px-6">
            <Link to={pickupOrderPath(slug)}>Back to your order</Link>
          </Button>
        </div>
      }
    />
  );
};

export default PickupCheckoutStopped;
