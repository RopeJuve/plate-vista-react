import { Chit, TotalLine } from "../../Components/rail";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import SlipLines from "./SlipLines";
import type { CheckoutSlipContent } from "./types";

/** What the guest is about to pay for, printed by the restaurant like any other slip. */
const CheckoutSlip = ({
  restaurant,
  slip: { owner, lines },
  totalCents,
}: {
  restaurant: PublicProfileState;
  slip: CheckoutSlipContent;
  totalCents: number;
}) => (
  <Chit printed lift="paper" innerClassName="bg-white px-5 pt-5">
    <div className="text-center">
      {restaurant.profile && (
        <p className="text-balance break-words text-xl font-extrabold leading-tight tracking-[-0.02em]">
          {restaurant.profile.name}
        </p>
      )}
      <p className="mt-1 break-words font-mono text-sm text-ink-soft">{owner}</p>
    </div>
    <div className="perf mt-4" />
    <SlipLines lines={lines} />
    <div className="perf mb-3" />
    <TotalLine label="Total" cents={totalCents} strong className="pb-1 text-2xl" />
  </Chit>
);

export default CheckoutSlip;
