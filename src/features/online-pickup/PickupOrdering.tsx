import MenuBrowser from "../../Components/Customer/MenuBrowser";
import NavBarCustomer from "../../Components/Customer/NavBarCustomer";
import Loading from "../../pages/Loading";
import GuestFooter from "../restaurant-profile/GuestFooter";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import { usePickupAvailability } from "./hooks/usePickupAvailability";
import NotTakingOrders from "./NotTakingOrders";
import PickupBadge from "./PickupBadge";
import PickupCart from "./PickupCart";
import PickupMessagePage from "./PickupMessagePage";
import { Button } from "@/components/ui/button";

type PickupOrderingProps = {
  slug: string;
  /** The Pickup this device paid for last, before this cart. */
  lastPaid: string | null;
  /** It was paid in another tab while this page was open. */
  justPaid: boolean;
};

/** One restaurant's page to order ahead: its menu while it takes online Pickups, else why it doesn't. */
const PickupOrdering = ({ slug, lastPaid, justPaid }: PickupOrderingProps) => {
  const profile = usePublicProfile(slug);
  const { state, retry } = usePickupAvailability(slug);

  if (state.status === "loading") {
    return <Loading />;
  }
  if (state.status === "notFound") {
    return (
      <PickupMessagePage title="Restaurant not found" text="Check the link, or ask the restaurant for the right one." />
    );
  }
  if (state.status === "failed") {
    return (
      <PickupMessagePage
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
  if (state.status === "unavailable") {
    return <NotTakingOrders slug={slug} availability={state} profile={profile} onRetry={retry} />;
  }
  return (
    <MenuBrowser header={<NavBarCustomer profile={profile} badge={<PickupBadge />} />}>
      <GuestFooter state={profile} />
      <PickupCart slug={slug} timezone={profile.profile?.timezone} lastPaid={lastPaid} justPaid={justPaid} />
    </MenuBrowser>
  );
};

export default PickupOrdering;
