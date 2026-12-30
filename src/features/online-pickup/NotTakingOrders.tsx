import { Link } from "react-router-dom";
import { useCart } from "../../contexts/CartContext";
import Loading from "../../pages/Loading";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { latestPickupToken } from "./pickupDraft";
import PickupMessagePage from "./PickupMessagePage";
import { pickupStatusPath } from "./guestPickupPaths";
import { pickupNotice } from "./pickupUnavailable";
import type { PickupAvailability } from "./types";
import { Button } from "@/components/ui/button";

type NotTakingOrdersProps = {
  slug: string;
  availability: Pick<PickupAvailability, "reason" | "nextOpensAt">;
  profile: PublicProfileState;
  onRetry: () => void;
};

/**
 * Why guests can't order ahead now, told before they fill a cart, and when they can again. One who was
 * ordering already finds their cart and the order they were paying for from here.
 */
const NotTakingOrders = ({ slug, availability: { reason, nextOpensAt }, profile, onRetry }: NotTakingOrdersProps) => {
  const { cart } = useCart();
  const lastPickup = latestPickupToken(slug);
  // The next opening is told by the restaurant's clock, which comes with its profile.
  if (nextOpensAt && profile.status === "loading") {
    return <Loading />;
  }
  const { title, text, passing } = pickupNotice(reason, { nextOpensAt, timezone: profile.profile?.timezone });
  return (
    <PickupMessagePage
      profile={profile}
      title={title}
      text={passing && cart.length > 0 ? `${text} Your cart stays on this device.` : text}
      action={
        (passing || lastPickup) && (
          <div className="flex flex-col items-center gap-2">
            {lastPickup && (
              <Button asChild className="h-11 px-6">
                <Link to={pickupStatusPath(slug, lastPickup)}>See your last order</Link>
              </Button>
            )}
            {passing && (
              <Button type="button" variant="outline" className="h-11 px-6" onClick={onRetry}>
                Check again
              </Button>
            )}
          </div>
        )
      }
    />
  );
};

export default NotTakingOrders;
