import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Chit } from "../../Components/rail";
import { fetchBill } from "../../shared/api/bill";
import { formatCents } from "../../shared/money/formatCents";
import type { SessionBill } from "../../shared/realtime/protocol";
import GuestFooter from "../restaurant-profile/GuestFooter";
import RestaurantLogo from "../restaurant-profile/RestaurantLogo";
import type { PublicProfileState } from "../restaurant-profile/hooks/usePublicProfile";
import { mergeBillLines } from "./billLines";
import { useGuestAuth } from "./GuestAuthContext";

export const ThankYou = ({
  sessionId,
  profile,
  takesFocus = false,
}: {
  sessionId?: string;
  profile?: PublicProfileState;
  takesFocus?: boolean;
}) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const { session } = useGuestAuth();
  const token = session?.token;
  const [bill, setBill] = useState<SessionBill | null>(null);

  useLayoutEffect(() => {
    if (takesFocus) {
      heading.current?.focus();
    }
  }, [takesFocus]);

  useEffect(() => {
    if (!sessionId || !token) {
      return;
    }
    let cancelled = false;
    fetchBill(sessionId, token)
      .then((next) => {
        if (!cancelled) {
          setBill(next);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sessionId, token]);

  const lines = bill ? mergeBillLines(bill.orders.flatMap(({ items }) => items)) : [];

  return (
    <div className="flex min-h-dvh flex-col items-center bg-paper pt-12 text-ink">
      <div className="mb-8">
        <RestaurantLogo state={profile} />
      </div>
      <Chit printed lift="paper" className="w-[calc(100%-3rem)] max-w-sm" innerClassName="bg-white px-6 pt-8 text-center">
        <h1
          ref={heading}
          tabIndex={takesFocus ? -1 : undefined}
          aria-describedby={takesFocus ? "table-closed" : undefined}
          className="text-4xl font-black tracking-[-0.03em] outline-none"
        >
          Thank you
        </h1>
        <div className="perf my-5" />
        <p id="table-closed" className="text-ink-soft">This table is closed. Ask the staff if you need anything else.</p>
        {bill && lines.length > 0 && (
          <section aria-label="Your bill" className="mt-6 text-left">
            <ul className="space-y-1.5 text-sm">
              {lines.map((line) => (
                <li key={`${line.title}:${line.lineTotalCents}`} className="flex items-baseline gap-2">
                  <span className="font-mono tabular text-ink-soft">{line.quantity}×</span>
                  <span className="min-w-0 flex-1 truncate">{line.title}</span>
                  <span className="font-mono tabular">{formatCents(line.lineTotalCents)}</span>
                </li>
              ))}
            </ul>
            <div className="perf my-3" />
            <p className="flex items-baseline justify-between font-bold">
              <span>Total</span>
              <span className="font-mono text-lg tabular">{formatCents(bill.totalCents)}</span>
            </p>
          </section>
        )}
        <p className="mt-6 pb-2 font-mono text-xs uppercase tracking-[0.2em] text-ink-soft">Check closed</p>
      </Chit>
      <GuestFooter state={profile} />
    </div>
  );
};
