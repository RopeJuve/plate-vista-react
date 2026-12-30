import { useState } from "react";
import { useParams } from "react-router-dom";
import MenuBrowser from "../../Components/Customer/MenuBrowser";
import NavBarCustomer from "../../Components/Customer/NavBarCustomer";
import { CartProvider } from "../../contexts/CartContext";
import Loading from "../../pages/Loading";
import { MenuProvider } from "../guest-ordering/MenuProvider";
import GuestFooter from "../restaurant-profile/GuestFooter";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import { useLastPaidPickup } from "./hooks/useLastPaidPickup";
import { usePickupAvailability } from "./hooks/usePickupAvailability";
import PickupBadge from "./PickupBadge";
import PickupCart from "./PickupCart";
import { pickupCartId } from "./pickupDraft";
import PickupMessagePage from "./PickupMessagePage";
import NotTakingOrders from "./NotTakingOrders";
import { Button } from "@/components/ui/button";

/** One restaurant's page to order ahead: its menu while it takes online Pickups, else why it doesn't. */
const PickupOrdering = ({ slug, lastPaid, justPaid }: { slug: string; lastPaid: string | null; justPaid: boolean }) => {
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

/** The cart after the last paid Pickup. When that is paid in another tab, this one goes on with a new cart. */
const PickupOrderingWithCart = ({ slug }: { slug: string }) => {
  const lastPaid = useLastPaidPickup(slug);
  const [paidOnArrival] = useState(lastPaid);
  const cartId = pickupCartId(slug, lastPaid);

  return (
    <CartProvider key={cartId} cartId={cartId}>
      <PickupOrdering slug={slug} lastPaid={lastPaid} justPaid={lastPaid !== paidOnArrival} />
    </CartProvider>
  );
};

/** Where a guest orders ahead, from the restaurant's website, a link or the QR code on its window. */
const PickupOrderPage = () => {
  const { slug = "" } = useParams();

  // The menu loads while the page asks whether guests can order at all. Keyed: each restaurant has its own cart.
  return (
    <MenuProvider key={slug} slug={slug}>
      <PickupOrderingWithCart slug={slug} />
    </MenuProvider>
  );
};

export default PickupOrderPage;
