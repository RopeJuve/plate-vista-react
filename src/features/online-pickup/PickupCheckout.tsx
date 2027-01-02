import { useCallback, useEffect } from "react";
import { Navigate } from "react-router-dom";
import CheckoutPage from "../checkout/CheckoutPage";
import { useCheckout } from "../checkout/hooks/useCheckout";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { cancelPickupCheckout } from "./cancelPickupCheckout";
import { pickupOrderPath, pickupStatusPath } from "./guestPickupPaths";
import { forgetEndedPickup, forgetPaidCart } from "./pickupDraft";
import PickupCheckoutStopped from "./PickupCheckoutStopped";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import PickupNotFound from "./PickupNotFound";
import { readPickupCheckout } from "./readPickupCheckout";

type PickupCheckoutProps = { slug: string; pickupToken: string; profile: PublicProfileState };

/**
 * One Pickup on our own Checkout. Once it is paid the guest goes on to the Pickup's page, which says
 * that the payment is being confirmed until the server says it is paid. Going back ends the Pickup and
 * leads to the cart.
 */
const PickupCheckout = ({ slug, pickupToken, profile }: PickupCheckoutProps) => {
  const read = useCallback((signal: AbortSignal) => readPickupCheckout(pickupToken, signal), [pickupToken]);
  const cancel = useCallback(() => cancelPickupCheckout(pickupToken), [pickupToken]);
  const { state, report, retry, goBack } = useCheckout({ read, cancel });
  const { stage } = state;
  const hostedUrl = stage === "hosted" ? state.url : null;

  useEffect(() => {
    if (hostedUrl) {
      window.location.assign(hostedUrl);
    }
  }, [hostedUrl]);

  useEffect(() => {
    if (stage === "expired" || stage === "stopped" || stage === "cancelled") {
      // The same cart needs a new Pickup now.
      forgetEndedPickup(slug, pickupToken);
    } else if (stage === "alreadyPaid") {
      forgetPaidCart(slug, pickupToken);
    }
  }, [pickupToken, slug, stage]);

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
          onBack={goBack}
        />
      );
    case "leaving":
      return (
        <GuestMessagePage
          profile={profile}
          title="Going back to your order…"
          text="We're cancelling the payment. This only takes a moment."
          busy
          takesFocus
        />
      );
    case "cancelled":
      return <Navigate to={pickupOrderPath(slug)} replace />;
    case "confirming":
    case "paid":
    case "over":
      return <Navigate to={pickupStatusPath(slug, pickupToken)} replace />;
    case "hosted":
      return <GuestMessagePage profile={profile} title="Opening the payment page…" text="This only takes a moment." />;
    case "notFound":
      return <PickupNotFound slug={slug} profile={profile} />;
    default:
      return (
        <PickupCheckoutStopped
          slug={slug}
          pickupToken={pickupToken}
          profile={profile}
          state={state}
          onRetry={retry}
          onBack={goBack}
        />
      );
  }
};

export default PickupCheckout;
