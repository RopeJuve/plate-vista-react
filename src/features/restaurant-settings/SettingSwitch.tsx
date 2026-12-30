import { useId } from "react";
import { Switch } from "@/components/ui/switch";

type SettingSwitchProps = {
  label: string;
  hint: string;
  enabled: boolean;
  /** Why the last change was refused. */
  problem: string | null;
  onChange: (enabled: boolean) => void;
};

/** One way of ordering, switched on or off. */
const SettingSwitch = ({ label, hint, enabled, problem, onChange }: SettingSwitchProps) => {
  const id = useId();
  return (
    <div className="py-3">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="block cursor-pointer text-sm font-bold text-ink">
            {label}
          </label>
          <p id={`${id}-hint`} className="text-sm text-ink-soft">
            {hint}
          </p>
        </div>
        <Switch id={id} checked={enabled} onCheckedChange={onChange} aria-describedby={`${id}-hint`} />
      </div>
      {problem && (
        <p role="alert" className="mt-2 rounded-md bg-alert/10 px-3 py-2 text-sm font-semibold text-alert-ink">
          {problem}
        </p>
      )}
    </div>
  );
};

export default SettingSwitch;
