import { Link } from "react-router-dom";
import { formatCents } from "../../shared/money/formatCents";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import { pickupOrderPath } from "./guestPickupPaths";
import type { LatePaymentRefund } from "./types";
import { Button } from "@/components/ui/button";

/** For a guest whose Late Payment was given back: no food is on its way, and neither is their money lost. */
const LatePaymentRefunded = ({
  slug,
  profile,
  refund,
}: {
  slug: string;
  profile?: PublicProfileState;
  refund: LatePaymentRefund;
}) => (
  <GuestMessagePage
    profile={profile}
    title="Your payment was refunded"
    text={
      <>
        Your payment of <span className="tabular whitespace-nowrap font-mono text-ink">{formatCents(refund.amountCents)}</span>{" "}
        arrived too late, so nothing was ordered. We gave all of it back; your bank may take a few days to show it.
      </>
    }
    action={
      <Button asChild className="h-11 px-6">
        <Link to={pickupOrderPath(slug)}>Order again</Link>
      </Button>
    }
  />
);

export default LatePaymentRefunded;
