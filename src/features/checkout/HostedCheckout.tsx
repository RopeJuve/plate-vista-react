import { useEffect } from "react";
import GuestMessagePage from "../../Components/Customer/GuestMessagePage";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";

/** A payment that was started on Stripe's hosted page goes on there. */
const HostedCheckout = ({ url, profile }: { url: string; profile: PublicProfileState }) => {
  useEffect(() => window.location.assign(url), [url]);

  return (
    <GuestMessagePage
      profile={profile}
      title="Opening the payment page…"
      text="This only takes a moment."
      // For a guest who comes back here, and finds the page as they left it.
      action={
        <a href={url} className="inline-flex h-11 items-center px-3 text-sm font-semibold underline underline-offset-4">
          Open the payment page
        </a>
      }
    />
  );
};

export default HostedCheckout;
