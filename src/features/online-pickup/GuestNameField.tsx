import type { Ref } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_GUEST_NAME } from "./types";

/** The name the order is for, which staff call out at the counter. */
const GuestNameField = ({
  value,
  error,
  onChange,
  inputRef,
}: {
  value: string;
  error: string;
  onChange: (name: string) => void;
  inputRef?: Ref<HTMLInputElement>;
}) => (
  <div className="mt-6">
    <Label htmlFor="pickup-guest-name" className="font-bold">
      Your name
    </Label>
    <Input
      ref={inputRef}
      id="pickup-guest-name"
      className="mt-2 text-base"
      value={value}
      maxLength={MAX_GUEST_NAME}
      autoComplete="given-name"
      enterKeyHint="done"
      aria-invalid={Boolean(error)}
      aria-describedby="pickup-guest-name-hint"
      onChange={(event) => onChange(event.target.value)}
    />
    <p id="pickup-guest-name-hint" className={error ? "mt-1.5 text-sm font-semibold text-alert-ink" : "mt-1.5 text-sm text-ink-soft"}>
      {error || "So the staff can hand your order to the right person."}
    </p>
  </div>
);

export default GuestNameField;
