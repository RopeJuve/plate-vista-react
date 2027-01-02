import MenuBrowser from "../../Components/Customer/MenuBrowser";
import NavBarCustomer from "../../Components/Customer/NavBarCustomer";
import Loading from "../../pages/Loading";
import GuestFooter from "../restaurant-profile/GuestFooter";
import { useAskAgainByHours } from "../restaurant-profile/hooks/useAskAgainByHours";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import { usePickupAvailability } from "./hooks/usePickupAvailability";
import NotTakingOrders from "./NotTakingOrders";
import PickupBadge from "./PickupBadge";
import PickupCart from "./PickupCart";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import PickupNotNowBanner from "./PickupNotNowBanner";
import { saysOpen } from "./pickupUnavailable";
import { Button } from "@/components/ui/button";

type PickupOrderingProps = {
  slug: string;
  /** The Pickup this device paid for last, before this cart. */
  lastPaid: string | null;
  /** It was paid in another tab while this page was open. */
  justPaid: boolean;
};

/** One restaurant's page to order ahead: its menu, to order from while it takes online Pickups and only to read while it doesn't. */
const PickupOrdering = ({ slug, lastPaid, justPaid }: PickupOrderingProps) => {
  const profile = usePublicProfile(slug);
  const { state, retry, recheck } = usePickupAvailability(slug);
  useAskAgainByHours(profile.profile, saysOpen(state), recheck);

  if (state.status === "loading") {
    return <Loading />;
  }
  if (state.status === "notFound") {
    return (
      <GuestMessagePage title="Restaurant not found" text="Check the link, or ask the restaurant for the right one." />
    );
  }
  if (state.status === "failed") {
    return (
      <GuestMessagePage
        profile={profile}
        title="We couldn't load this page"
        text="Check your connection and try again."
        action={
          <Button type="button" variant="ink" className="h-11 px-6" onClick={retry}>
            Try again
          </Button>
        }
      />
    );
  }
  const notNow = state.status === "unavailable" ? state : null;
  if (notNow?.reason === "PICKUP_DISABLED") {
    return <NotTakingOrders slug={slug} profile={profile} />;
  }
  // The next opening is told by the restaurant's clock, which comes with its profile.
  if (notNow?.nextOpensAt && profile.status === "loading") {
    return <Loading />;
  }
  return (
    <MenuBrowser
      locked={Boolean(notNow)}
      header={
        <>
          <NavBarCustomer profile={profile} badge={<PickupBadge />} />
          {notNow && (
            <PickupNotNowBanner slug={slug} availability={notNow} timezone={profile.profile?.timezone} onRetry={retry} />
          )}
        </>
      }
    >
      <GuestFooter state={profile} />
      <PickupCart
        slug={slug}
        timezone={profile.profile?.timezone}
        lastPaid={lastPaid}
        justPaid={justPaid}
        locked={Boolean(notNow)}
      />
    </MenuBrowser>
  );
};

export default PickupOrdering;
