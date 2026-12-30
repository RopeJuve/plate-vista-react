import { useEffect } from "react";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { usePickupStatus } from "./hooks/usePickupStatus";
import { forgetEndedPickup, forgetPaidCart } from "./pickupDraft";
import PickupStage from "./PickupStage";
import { isPaid, pickupProgress } from "./pickupStatus";
import type { PickupStatus } from "./types";

const announcement = (pickup: PickupStatus) => {
  const { title, text } = pickupProgress(pickup);
  return `Pickup ${pickup.pickupNumber}: ${title}. ${text}`;
};

/** One Pickup from paying to handing over, whatever state the guest finds it in. */
const FollowedPickup = ({
  slug,
  pickupToken,
  profile,
}: {
  slug: string;
  pickupToken: string;
  profile: PublicProfileState;
}) => {
  const state = usePickupStatus(pickupToken);
  const { pickup } = state;
  const paid = pickup !== null && isPaid(pickup);
  const ended = pickup?.status === "abandoned";

  useEffect(() => {
    if (paid) {
      forgetPaidCart(slug, pickupToken);
    } else if (ended) {
      forgetEndedPickup(slug, pickupToken);
    }
  }, [ended, paid, pickupToken, slug]);

  return (
    <>
      {/* There in every state: a screen reader only announces a change in a region it already knows. */}
      <p className="sr-only" role="status">
        {paid && announcement(pickup)}
      </p>
      <PickupStage slug={slug} profile={profile} state={state} />
    </>
  );
};

export default FollowedPickup;
