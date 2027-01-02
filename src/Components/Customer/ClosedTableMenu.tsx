import { CartProvider } from "../../contexts/CartContext";
import { MenuProvider } from "../../features/guest-ordering/MenuProvider";
import GuestFooter from "../../features/restaurant-profile/GuestFooter";
import { useAskAgainByHours } from "../../features/restaurant-profile/hooks/useAskAgainByHours";
import { usePublicProfile } from "../../features/restaurant-profile/hooks/usePublicProfile";
import { orderAgainText } from "../../features/restaurant-profile/nextOpening";
import MenuBrowser from "./MenuBrowser";
import NavBarCustomer from "./NavBarCustomer";
import NotOrderingBanner from "./NotOrderingBanner";

/** The menu for a guest who scanned a free table while the restaurant is closed: to read, with no table opened for them. */
const ClosedTableMenu = ({
  slug,
  qrCode,
  nextOpensAt,
  onJoinAgain,
}: {
  slug: string;
  qrCode: string;
  nextOpensAt: string | null;
  /** Called once the restaurant opens. Stable, as it is asked for again whenever it changes. */
  onJoinAgain: () => void;
}) => {
  const profile = usePublicProfile(slug);
  useAskAgainByHours(profile.profile, false, onJoinAgain);

  return (
    <MenuProvider slug={slug}>
      {/* The dishes read a cart; nothing gets into this one. */}
      <CartProvider cartId={`closed:${qrCode}`}>
        <MenuBrowser
          locked
          header={
            <>
              <NavBarCustomer profile={profile} />
              <NotOrderingBanner
                title="Closed right now"
                text={orderAgainText("You can order", { nextOpensAt, timezone: profile.profile?.timezone })}
              />
            </>
          }
        >
          <GuestFooter state={profile} />
        </MenuBrowser>
      </CartProvider>
    </MenuProvider>
  );
};

export default ClosedTableMenu;
