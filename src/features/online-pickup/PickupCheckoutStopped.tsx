import { Link } from "react-router-dom";
import { endsByGoingBack, type CheckoutState } from "../checkout/checkoutState";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import { pickupOrderPath, pickupStatusPath } from "./guestPickupPaths";
import { Button } from "@/components/ui/button";

type StoppedState = Extract<CheckoutState, { stage: "expired" | "stopped" | "alreadyPaid" | "none" | "failed" }>;

type PickupCheckoutStoppedProps = {
  slug: string;
  pickupToken: string;
  profile: PublicProfileState;
  state: StoppedState;
  onRetry: () => void;
  onBack: () => void;
};

const TEXT = {
  expired: {
    title: "Time to pay ran out",
    text: "Nothing was ordered. Your cart is still here, so you can go back and pay again.",
  },
  stopped: {
    title: "This payment was stopped",
    text: "It was cancelled in another tab or on another device. Nothing was ordered, and your cart is still here.",
  },
  alreadyPaid: {
    title: "This order is already paid",
    text: "It was paid in another tab or on another device, so you don't need to pay again.",
  },
  none: {
    title: "There is no payment to continue",
    text: "Go back to your order and press pay to open it again. Your cart is still here.",
  },
  notLoaded: {
    title: "The payment couldn't be loaded",
    text: "You haven't been charged. Check your connection and try again.",
  },
  unsure: {
    title: "We couldn't check your payment",
    text: "Check your connection and try again before you pay again, so you know for sure where it stands.",
  },
  notCancelled: {
    title: "We couldn't check your payment",
    text: "Please try again, so you know for sure whether your order was placed. Your cart is still here.",
  },
};

/** The Checkout when the guest can't pay on it now: why, and the way on. */
const PickupCheckoutStopped = ({ slug, pickupToken, profile, state, onRetry, onBack }: PickupCheckoutStoppedProps) => {
  const failed = state.stage === "failed";
  const paid = state.stage === "alreadyPaid";

  return (
    <GuestMessagePage
      profile={profile}
      {...TEXT[state.stage === "failed" ? state.why : state.stage]}
      takesFocus
      action={
        <div className="flex flex-col items-center gap-2">
          {failed && (
            <Button type="button" className="h-11 px-6" onClick={onRetry}>
              Try again
            </Button>
          )}
          {endsByGoingBack(state) ? (
            <Button type="button" variant="ghost" className="h-11 px-6" onClick={onBack}>
              Back to your order
            </Button>
          ) : (
            <Button asChild variant={failed ? "ghost" : "default"} className="h-11 px-6">
              <Link to={paid ? pickupStatusPath(slug, pickupToken) : pickupOrderPath(slug)}>
                {paid ? "See your order" : "Back to your order"}
              </Link>
            </Button>
          )}
        </div>
      }
    />
  );
};

export default PickupCheckoutStopped;
