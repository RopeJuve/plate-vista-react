import { useEffect } from "react";
import { Link } from "react-router-dom";
import NotOrderingBanner from "../../Components/Customer/NotOrderingBanner";
import { useCart } from "../../contexts/CartContext";
import { pickupStatusPath } from "./guestPickupPaths";
import { keepCartPast } from "../guest-ordering/cartStorage";
import { lastPaidToken, latestPickupToken, pickupCartId } from "./pickupDraft";
import { pickupNotice } from "./pickupUnavailable";
import type { PickupAvailability } from "./types";
import { Button } from "@/components/ui/button";

type PickupNotNowBannerProps = {
  slug: string;
  availability: Pick<PickupAvailability, "reason" | "nextOpensAt">;
  timezone?: string;
  onRetry: () => void;
};

/**
 * Above the menu while guests can't order ahead: why, and when they can again. One who was ordering
 * already finds the order they were paying for from here.
 */
const PickupNotNowBanner = ({ slug, availability: { reason, nextOpensAt }, timezone, onRetry }: PickupNotNowBannerProps) => {
  const { cart } = useCart();
  const lastPickup = latestPickupToken(slug);

  // A cart is not kept overnight otherwise, and this one is promised to be.
  useEffect(() => {
    if (nextOpensAt) {
      keepCartPast(pickupCartId(slug, lastPaidToken(slug)), nextOpensAt);
    }
  }, [nextOpensAt, slug]);

  const { title, text, passing } = pickupNotice(reason, { nextOpensAt, timezone });

  return (
    <NotOrderingBanner title={title} text={passing && cart.length > 0 ? `${text} Your cart stays on this device.` : text}>
      {lastPickup && (
        <Button asChild variant="ink" className="h-10">
          <Link to={pickupStatusPath(slug, lastPickup)}>See your last order</Link>
        </Button>
      )}
      {passing && (
        <Button type="button" variant="outline" className="h-10" onClick={onRetry}>
          Check again
        </Button>
      )}
    </NotOrderingBanner>
  );
};

export default PickupNotNowBanner;
