import { Link, type To } from "react-router-dom";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { endsByGoingBack } from "./checkoutState";
import type { StoppedMessage, StoppedState } from "./stoppedMessage";
import { Button } from "@/components/ui/button";

type WayOn = { label: string; to: To; state?: unknown };

type CheckoutStoppedProps = {
  profile: PublicProfileState;
  state: StoppedState;
  message: StoppedMessage;
  /** To what the guest was paying for. */
  back: WayOn;
  /** To the proof of a payment someone else made. */
  paid: WayOn;
  onRetry: () => void;
  onBack: () => void;
};

/** The Checkout when the guest can't pay on it now: why, and the way on. The same page for a Pickup and a table. */
const CheckoutStopped = ({ profile, state, message, back, paid, onRetry, onBack }: CheckoutStoppedProps) => {
  const failed = state.stage === "failed";
  // The page changes by itself then; the guest may still leave.
  const waiting = state.stage === "beingConfirmed" || state.stage === "settling";
  const way = state.stage === "alreadyPaid" ? paid : back;

  return (
    <GuestMessagePage
      profile={profile}
      {...message}
      busy={waiting}
      takesFocus
      action={
        <div className="flex flex-col items-center gap-2">
          {failed && (
            <Button type="button" className="h-11 px-6" onClick={onRetry}>
              Try again
            </Button>
          )}
          {endsByGoingBack(state) ? (
            <Button type="button" variant={failed ? "ghost" : "default"} className="h-11 px-6" onClick={onBack}>
              {back.label}
            </Button>
          ) : (
            <Button asChild variant={failed || waiting ? "ghost" : "default"} className="h-11 px-6">
              <Link to={way.to} state={way.state}>
                {way.label}
              </Link>
            </Button>
          )}
        </div>
      }
    />
  );
};

export default CheckoutStopped;
