import { billLabelText } from "../../shared/realtime/billLabel";
import { useRefundsAttention } from "./hooks/useRefundsAttention";
import RefundRow from "./RefundRow";
import { Button } from "@/components/ui/button";

/** Refunds whose guest may still wait for the money: failed or pending, of any Pickup. Not there while there are none. */
const RefundsAttentionSection = () => {
  const { rows, loadFailed, reload, showRefund } = useRefundsAttention();

  if (rows.length === 0 && !loadFailed) {
    return null;
  }

  return (
    <section
      aria-labelledby="refunds-attention-title"
      className="mb-6 max-w-2xl rounded-xl bg-white p-5 ring-1 ring-ink/[0.07] md:p-6"
    >
      <h2 id="refunds-attention-title" className="text-lg font-bold text-ink">
        Refunds that need attention
      </h2>
      <p className="mb-2 mt-1 text-sm text-ink-soft">These guests may not have their money back yet.</p>
      {loadFailed && (
        <div className="space-y-3 py-2">
          <p role="alert" className="text-sm text-alert-ink">
            Could not load the refunds that need attention.
          </p>
          <Button type="button" variant="outline" onClick={() => void reload()} className="w-full sm:w-auto">
            Reload list
          </Button>
        </div>
      )}
      {rows.length > 0 && (
        <ul aria-label="Refunds that need attention" className="divide-y divide-paper-line">
          {rows.map((row) => (
            <RefundRow
              key={row.id}
              refund={row}
              title={
                <h3 className="font-semibold text-ink">
                  {[billLabelText(row), row.pickupNumber !== null && row.guestName].filter(Boolean).join(" · ")}
                </h3>
              }
              canRetry
              onRefunded={(refund) => showRefund(row, refund)}
              onOutdated={() => void reload()}
            />
          ))}
        </ul>
      )}
    </section>
  );
};

export default RefundsAttentionSection;
