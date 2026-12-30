import { Switch } from "@/components/ui/switch";

type OnlinePaymentsSwitchProps = {
  enabled: boolean;
  saving: boolean;
  /** The value a failed save tried to set, so the message can say what did not happen. */
  failedTo: boolean | null;
  onChange: (enabled: boolean) => void;
};

/** The owner's switch that lets guests pay their bill online, or stops it. */
const OnlinePaymentsSwitch = ({ enabled, saving, failedTo, onChange }: OnlinePaymentsSwitchProps) => (
  <div className="space-y-3">
    <p className="text-sm font-bold text-ink">Online payments are ready</p>
    <div className="flex min-h-11 items-center justify-between gap-4">
      {/* The text is part of the click target, as a label would make it; the button stays the keyboard control. */}
      <span
        id="online-payments-switch-label"
        onClick={() => !saving && onChange(!enabled)}
        className="flex min-h-11 flex-1 cursor-pointer items-center text-sm text-ink"
      >
        Let guests pay online
      </span>
      <Switch
        checked={enabled}
        onCheckedChange={onChange}
        disabled={saving}
        aria-labelledby="online-payments-switch-label"
      />
    </div>
    {!enabled && <p className="text-sm text-ink-soft">{"Guests can't pay online right now."}</p>}
    {failedTo !== null && (
      <p role="alert" className="text-sm text-red-700">
        {`We couldn't switch online payments ${failedTo ? "on" : "off"}. Please try again.`}
      </p>
    )}
  </div>
);

export default OnlinePaymentsSwitch;
