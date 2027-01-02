import { useCallback, useEffect } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import CheckoutPage from "../checkout/CheckoutPage";
import { useCheckout } from "../checkout/hooks/useCheckout";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { pickupOrderPath, pickupStatusPath } from "./guestPickupPaths";
import { forgetEndedPickup } from "./pickupDraft";
import PickupCheckoutStopped from "./PickupCheckoutStopped";
import PickupMessagePage from "./PickupMessagePage";
import PickupNotFound from "./PickupNotFound";
import { readPickupCheckout } from "./readPickupCheckout";

type PickupCheckoutProps = { slug: string; pickupToken: string; profile: PublicProfileState };

/**
 * One Pickup on our own Checkout. Once there is nothing left to do here the guest goes on to the
 * Pickup's page, which says that the payment is being confirmed until the server says it is paid.
 */
const PickupCheckout = ({ slug, pickupToken, profile }: PickupCheckoutProps) => {
  const navigate = useNavigate();
  const read = useCallback((signal: AbortSignal) => readPickupCheckout(pickupToken, signal), [pickupToken]);
  const { state, report, retry } = useCheckout(read);
  const hostedUrl = state.stage === "hosted" ? state.url : null;
  const expired = state.stage === "expired";

  useEffect(() => {
    if (hostedUrl) {
      window.location.assign(hostedUrl);
    }
  }, [hostedUrl]);

  useEffect(() => {
    // The same cart needs a new Pickup now.
    if (expired) {
      forgetEndedPickup(slug, pickupToken);
    }
  }, [expired, pickupToken, slug]);

  switch (state.stage) {
    case "loading":
    case "open":
      return (
        <CheckoutPage
          title="Pay for your order"
          hint="The kitchen starts once you've paid."
          restaurant={profile}
          checkout={state}
          onReport={report}
          backLabel="Back to your order"
          onBack={() => navigate(pickupOrderPath(slug), { replace: true })}
        />
      );
    case "confirming":
    case "paid":
    case "over":
      return <Navigate to={pickupStatusPath(slug, pickupToken)} replace />;
    case "hosted":
      return <PickupMessagePage profile={profile} title="Opening the payment page…" text="This only takes a moment." />;
    case "notFound":
      return <PickupNotFound slug={slug} profile={profile} />;
    default:
      return <PickupCheckoutStopped slug={slug} profile={profile} state={state} onRetry={retry} />;
  }
};

export default PickupCheckout;
