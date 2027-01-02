import { Lock } from "lucide-react";

/** Who handles the guest's card, right below the button they pay with. */
const TrustLine = () => (
  <div className="mt-4 text-center text-sm text-ink-soft">
    <p className="flex items-center justify-center gap-1.5 font-semibold text-ink">
      <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
      Payment processed securely by Stripe
    </p>
    {/*
      Stripe's official badge goes here, as an <img> of the unaltered file from
      https://stripe.com/newsroom/brand-assets ("Download badges"), served from `public/`.
      Don't redraw, recolour or crop it: Stripe's marks terms don't allow that.
    */}
    <p className="mt-1">
      {/* On a narrow phone each sentence has its own line. */}
      <span className="inline-block">Your card details go straight to Stripe.</span>{" "}
      <span className="inline-block">Plate Vista never sees them.</span>
    </p>
  </div>
);

export default TrustLine;
