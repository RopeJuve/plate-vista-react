import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { PlateMark } from "../rail";
import GuestFooter from "../../features/restaurant-profile/GuestFooter";
import RestaurantLogo from "../../features/restaurant-profile/RestaurantLogo";
import type { PublicProfileState } from "../../features/restaurant-profile/hooks/usePublicProfile";

/** A page with one thing to say to a guest, and where and when to find the restaurant instead. */
const GuestMessagePage = ({
  profile,
  title,
  text,
  action,
  busy = false,
  takesFocus = false,
}: {
  profile?: PublicProfileState;
  title: string;
  text: ReactNode;
  /** The way on, when there is one. */
  action?: ReactNode;
  /** Something is still going on, and the page will change by itself. */
  busy?: boolean;
  /** It took the place of what the guest was using, so whoever listens or uses a keyboard goes on from here. */
  takesFocus?: boolean;
}) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const textId = useId();

  // Before anyone hears or sees the page. Also when one message follows another.
  useLayoutEffect(() => {
    if (takesFocus) {
      heading.current?.focus();
    }
  }, [takesFocus, title]);

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-14 text-center">
        <div className="mb-8">
          <RestaurantLogo state={profile} />
        </div>
        {busy && <PlateMark className="mb-5 h-10 w-10 animate-spin [animation-duration:1.8s]" />}
        <div role="status">
          <h1
            ref={heading}
            tabIndex={takesFocus ? -1 : undefined}
            aria-describedby={takesFocus ? textId : undefined}
            className="outline-none text-balance text-2xl font-extrabold leading-tight tracking-[-0.02em]"
          >
            {title}
          </h1>
          <p id={textId} className="mt-3 text-pretty text-ink-soft">{text}</p>
        </div>
        {action && <div className="mt-7">{action}</div>}
      </main>
      <GuestFooter state={profile} />
    </div>
  );
};

export default GuestMessagePage;
