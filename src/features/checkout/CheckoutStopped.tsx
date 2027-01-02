import type { ReactNode } from "react";
import { Link, type To } from "react-router-dom";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { endsByGoingBack, type CheckoutState } from "./checkoutState";
import { Button } from "@/components/ui/button";

export type StoppedState = Extract<
  CheckoutState,
  { stage: "expired" | "stopped" | "alreadyPaid" | "none" | "failed" }
>;

type Failed = Extract<StoppedState, { stage: "failed" }>;

/** What the guest reads for each reason they can't pay now. */
export type StoppedTexts = Record<
  Exclude<StoppedState["stage"], "failed"> | Failed["why"],
  { title: string; text: ReactNode }
>;

type WayOn = { label: string; to: To; state?: unknown };

type CheckoutStoppedProps = {
  profile: PublicProfileState;
  state: StoppedState;
  texts: StoppedTexts;
  /** To what the guest was paying for. */
  back: WayOn;
  /** To the proof of a payment someone else made. */
  paid: WayOn;
  onRetry: () => void;
  onBack: () => void;
};

/** The Checkout when the guest can't pay on it now: why, and the way on. The same page for a Pickup and a table. */
const CheckoutStopped = ({ profile, state, texts, back, paid, onRetry, onBack }: CheckoutStoppedProps) => {
  const failed = state.stage === "failed";
  const way = state.stage === "alreadyPaid" ? paid : back;

  return (
    <GuestMessagePage
      profile={profile}
      {...texts[state.stage === "failed" ? state.why : state.stage]}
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
              {back.label}
            </Button>
          ) : (
            <Button asChild variant={failed ? "ghost" : "default"} className="h-11 px-6">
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
