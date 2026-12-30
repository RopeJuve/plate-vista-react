import { useParams } from "react-router-dom";
import MenuBrowser from "../../Components/Customer/MenuBrowser";
import NavBarCustomer from "../../Components/Customer/NavBarCustomer";
import { CartProvider } from "../../contexts/CartContext";
import Loading from "../../pages/Loading";
import { MenuProvider } from "../guest-ordering/MenuProvider";
import GuestFooter from "../restaurant-profile/GuestFooter";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import { usePickupAvailability } from "./hooks/usePickupAvailability";
import PickupBadge from "./PickupBadge";
import PickupCart from "./PickupCart";
import { pickupCartId } from "./pickupDraft";
import PickupMessagePage from "./PickupMessagePage";
import NotTakingOrders from "./NotTakingOrders";
import { Button } from "@/components/ui/button";

/** One restaurant's page to order ahead: its menu while it takes online Pickups, else why it doesn't. */
const PickupOrdering = ({ slug }: { slug: string }) => {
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
    return <NotTakingOrders availability={state} profile={profile} onRetry={retry} />;
  }
  return (
    <MenuBrowser header={<NavBarCustomer profile={profile} badge={<PickupBadge />} />}>
      <GuestFooter state={profile} />
      <PickupCart slug={slug} timezone={profile.profile?.timezone} />
    </MenuBrowser>
  );
};

/** Where a guest orders ahead, from the restaurant's website, a link or the QR code on its window. */
const PickupOrderPage = () => {
  const { slug = "" } = useParams();

  // The menu loads while the page asks whether guests can order at all. Keyed: each restaurant has its own cart.
  return (
    <MenuProvider key={slug} slug={slug}>
      <CartProvider cartId={pickupCartId(slug)}>
        <PickupOrdering slug={slug} />
      </CartProvider>
    </MenuProvider>
  );
};

export default PickupOrderPage;
