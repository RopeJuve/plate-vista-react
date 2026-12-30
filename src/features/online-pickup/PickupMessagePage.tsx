import type { ReactNode } from "react";
import { PlateMark } from "../../Components/rail";
import GuestFooter from "../restaurant-profile/GuestFooter";
import RestaurantLogo from "../restaurant-profile/RestaurantLogo";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";

/** A page with one thing to say about ordering ahead, and where and when to find the restaurant instead. */
const PickupMessagePage = ({
  profile,
  title,
  text,
  action,
  busy = false,
}: {
  profile?: PublicProfileState;
  title: string;
  text: ReactNode;
  /** The way on, when there is one. */
  action?: ReactNode;
  /** Something is still going on, and the page will change by itself. */
  busy?: boolean;
}) => (
  <div className="flex min-h-dvh flex-col bg-paper text-ink">
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-8">
        <RestaurantLogo state={profile} />
      </div>
      {busy && <PlateMark className="mb-5 h-10 w-10 animate-spin [animation-duration:1.8s]" />}
      <div role="status">
        <h1 className="text-balance text-2xl font-extrabold leading-tight tracking-[-0.02em]">{title}</h1>
        <p className="mt-3 text-pretty text-ink-soft">{text}</p>
      </div>
      {action && <div className="mt-7">{action}</div>}
    </main>
    <GuestFooter state={profile} />
  </div>
);

export default PickupMessagePage;
