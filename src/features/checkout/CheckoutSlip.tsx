import { Chit, TotalLine } from "../../Components/rail";
import { formatCents } from "../../shared/money/formatCents";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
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
    <ul aria-label="What you pay for" className="py-2">
      {lines.map(({ title, quantity, notes, lineTotalCents }, index) => (
        <li key={index} className="flex gap-2 py-1.5 font-mono text-[0.95rem] leading-snug">
          <span className="w-8 shrink-0 font-bold tabular">{quantity}×</span>
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{title}</p>
            {notes && <p className="mt-0.5 break-words text-sm text-ink-soft">{notes}</p>}
          </div>
          <span className="shrink-0 font-semibold tabular">{formatCents(lineTotalCents)}</span>
        </li>
      ))}
    </ul>
    <div className="perf mb-3" />
    <TotalLine label="Total" cents={totalCents} strong className="pb-1 text-2xl" />
  </Chit>
);

export default CheckoutSlip;
