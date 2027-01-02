import { useEffect } from "react";
import { Link, Navigate } from "react-router-dom";
import { PAYMENT_PARAM } from "../guest-ordering/paymentReturn";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { useCancelPickup } from "./hooks/useCancelPickup";
import LatePaymentRefunded from "./LatePaymentRefunded";
import NothingOrdered from "./NothingOrdered";
import { forgetEndedPickup, forgetPaidCart } from "./pickupDraft";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import PickupNotFound from "./PickupNotFound";
import { pickupOrderPath, pickupStatusPath } from "./guestPickupPaths";
import { Button } from "@/components/ui/button";

type CancelledPaymentProps = { slug: string; pickupToken: string; profile?: PublicProfileState };

/**
 * Where the guest lands after going back from the payment page. It ends their Pickup on the server
 * and tells them what became of it, or takes them to its page when they did pay.
 */
const CancelledPayment = ({ slug, pickupToken, profile }: CancelledPaymentProps) => {
  const { state, askAgain } = useCancelPickup(pickupToken);
  const paid = state.status === "paid";
  const ended = state.status === "nothingOrdered" || state.status === "refunded";

  useEffect(() => {
    if (paid) {
      forgetPaidCart(slug, pickupToken);
    } else if (ended) {
      forgetEndedPickup(slug, pickupToken);
    }
  }, [ended, paid, pickupToken, slug]);

  switch (state.status) {
    case "asking":
      return <GuestMessagePage profile={profile} title="Checking your payment…" text="This only takes a moment." />;
    case "nothingOrdered":
      return <NothingOrdered slug={slug} profile={profile} />;
    case "refunded":
      return <LatePaymentRefunded slug={slug} profile={profile} refund={state.refund} />;
    case "paid":
      return <Navigate to={pickupStatusPath(slug, pickupToken)} replace />;
    // They did pay, so the Pickup's page waits for it as it does after any payment.
    case "processing":
      return <Navigate to={`${pickupStatusPath(slug, pickupToken)}?${PAYMENT_PARAM}=return`} replace />;
    case "notFound":
      return <PickupNotFound slug={slug} profile={profile} />;
    case "failed":
      return (
        <GuestMessagePage
          profile={profile}
          title="We couldn't check your payment"
          text="Please try again, so you know for sure whether your order was placed. Your cart is still here."
          action={
            <div className="flex flex-col items-center gap-2">
              <Button type="button" className="h-11 px-6" onClick={askAgain}>
                Try again
              </Button>
              <Button asChild variant="ghost" className="h-11 px-6">
                <Link to={pickupOrderPath(slug)}>Back to your order</Link>
              </Button>
            </div>
          }
        />
      );
  }
};

export default CancelledPayment;
