import { useOrder } from "../../contexts/OrderContext";
import { linesTotalCents } from "../../features/guest-ordering/cartLines";
import { useMenu } from "../../features/guest-ordering/MenuProvider";
import { LIMITS } from "../../shared/realtime/protocol";
import { TotalLine } from "../rail";
import CheckSheet from "./CheckSheet";
import UnsentLines from "./UnsentLines";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type CounterCheckProps = {
  title: string;
  name: string;
  onNameChange: (name: string) => void;
  /** What is wrong with the lines, so they cannot be sent. */
  issue: string;
  /** Tells an order that is being sent from one that is not. */
  action: string;
  canSend: boolean;
  disabled: boolean;
  onSubmit: () => void;
};

/** The check of a counter order: who it is for, what is on it, and the way to the payment. */
const CounterCheck = ({ title, name, onNameChange, issue, action, canSend, disabled, onSubmit }: CounterCheckProps) => {
  const { pad } = useOrder();
  const { itemsById, loading } = useMenu();

  return (
    <CheckSheet
      title={title}
      lines={
        <>
          {pad.length === 0 && (
            <p className="py-8 text-center text-sm text-ink-soft">
              Nothing on this order yet. Tap items on the menu to start it.
            </p>
          )}
          <UnsentLines title="Order" />
          {/* Until the menu is there, every line looks unavailable. */}
          {issue && !loading && <p className="text-sm font-semibold text-alert-ink">{issue}</p>}
        </>
      }
    >
      <footer className="space-y-3 border-t border-dashed border-ink/20 px-5 pb-5 pt-3">
        <div className="flex items-center gap-3">
          <label htmlFor="pickup-name" className="shrink-0 text-sm font-semibold">
            Name <span className="font-normal text-ink-soft">(optional)</span>
          </label>
          <Input
            id="pickup-name"
            value={name}
            maxLength={LIMITS.MAX_GUEST_NAME_LENGTH}
            autoComplete="off"
            // The page around the check is steel; the field sits on paper.
            className="border-ink/25 bg-white text-ink"
            onChange={(event) => onNameChange(event.target.value)}
          />
        </div>
        <TotalLine label="Total" cents={linesTotalCents(pad, itemsById)} strong className="text-xl" />
        {!canSend && (
          <p className="text-sm font-semibold text-signal-ink" role="status">
            Connecting…
          </p>
        )}
        <Button type="button" size="xl" className="w-full" onClick={onSubmit} disabled={disabled}>
          {action}
        </Button>
      </footer>
    </CheckSheet>
  );
};

export default CounterCheck;
