import { useState } from "react";
import { useGuestAuth } from "../../features/guest-ordering/GuestAuthContext";
import { useGuestBill } from "../../features/guest-ordering/GuestBillProvider";
import { JoinCodeBanner } from "../../features/guest-ordering/JoinCode";
import GuestFooter from "../../features/restaurant-profile/GuestFooter";
import { useOpenNow } from "../../features/restaurant-profile/hooks/useOpenNow";
import type { PublicProfileState } from "../../features/restaurant-profile/hooks/usePublicProfile";
import CallWaiterButton from "./CallWaiterButton";
import Cart from "./Cart";
import MenuBrowser from "./MenuBrowser";
import NavBarCustomer from "./NavBarCustomer";
import CardReaderBillBanner from "./CardReaderBillBanner";
import CardReaderEndedBanner from "./CardReaderEndedBanner";
import FrozenBillBanner from "./FrozenBillBanner";
import NotOrderingBanner from "./NotOrderingBanner";
import PaidBillBanner from "./PaidBillBanner";
import PaymentNotCompletedBanner from "./PaymentNotCompletedBanner";
import TableIcon from "./TableIcon";

/** The menu a seated guest orders from: search, categories, dishes, and their cart. */
const GuestMenu = ({
  profile,
  paymentNotCompleted = false,
}: {
  profile?: PublicProfileState;
  /** The guest came back from an online payment that didn't go through. */
  paymentNotCompleted?: boolean;
}) => {
  const { session } = useGuestAuth();
  const { paid, frozen, payingOnCardReader, cardReaderEndedNote, dismissCardReaderEndedNote } = useGuestBill();
  const closed = useOpenNow(profile?.profile) === false;
  // The guest who opened the table sees the code up front; anyone can bring it back.
  const [showCode, setShowCode] = useState(() => Boolean(session?.opened));

  return (
    <MenuBrowser
      // A paid bill takes nothing more; a frozen one nothing until the online payment ends.
      // Outside Opening Hours only staff can still order for the table.
      locked={Boolean(paid) || frozen || closed}
      header={
        <>
          <NavBarCustomer
            profile={profile}
            badge={<TableIcon tableNum={session?.tableNumber} />}
            joinCode={showCode ? undefined : session?.joinCode}
            onShowCode={() => setShowCode(true)}
            action={session?.sessionId ? <CallWaiterButton sessionId={session.sessionId} /> : undefined}
          />
          {paid && <PaidBillBanner paid={paid} />}
          {frozen && !paid && (payingOnCardReader ? <CardReaderBillBanner /> : <FrozenBillBanner />)}
          {closed && !paid && !frozen && (
            <NotOrderingBanner title="Closed right now" text="Please ask your staff if you need anything." />
          )}
          {cardReaderEndedNote && !paid && !frozen && (
            <CardReaderEndedBanner note={cardReaderEndedNote} onDismiss={dismissCardReaderEndedNote} />
          )}
          {paymentNotCompleted && !paid && !frozen && <PaymentNotCompletedBanner />}
          {showCode && session?.joinCode && !paid && !frozen && (
            <JoinCodeBanner code={session.joinCode} onDismiss={() => setShowCode(false)} />
          )}
        </>
      }
    >
      <GuestFooter state={profile} />
      <Cart closed={closed} />
    </MenuBrowser>
  );
};

export default GuestMenu;
