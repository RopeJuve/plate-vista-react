import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** What the owner typed: the value to save, or why it cannot be saved. */
export type FieldReading<T> = { value: T } | { error: string };

type DraftFieldProps<T> = {
  label: string;
  /** The saved value, as the API last sent it. */
  saved: T;
  show: (value: T) => string;
  read: (text: string) => FieldReading<T>;
  onSave: (value: T) => void;
  /** Marks the field as needing attention even before the owner types. */
  flagged?: boolean;
  className?: string;
  inputMode?: "decimal";
  placeholder?: string;
};

/** One field of an Import Draft item that saves when the owner leaves it or presses Enter. */
const DraftField = <T,>({ label, saved, show, read, onSave, flagged, className, ...input }: DraftFieldProps<T>) => {
  const [text, setText] = useState(() => show(saved));
  const [error, setError] = useState("");
  const errorId = useId();

  useEffect(() => {
    setText(show(saved));
    setError("");
  }, [saved, show]);

  const handleCommit = () => {
    if (text === show(saved)) {
      setError("");
      return;
    }
    const reading = read(text);
    if ("error" in reading) {
      setError(reading.error);
      return;
    }
    setError("");
    if (show(reading.value) !== show(saved)) {
      onSave(reading.value);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleCommit();
    }
  };

  return (
    <div className={className}>
      <Input
        {...input}
        aria-label={label}
        aria-invalid={Boolean(error) || flagged}
        aria-describedby={error ? errorId : undefined}
        className={cn("h-9", (error || flagged) && "border-alert")}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={handleCommit}
        onKeyDown={handleKeyDown}
      />
      {error && (
        <p id={errorId} className="mt-1 text-xs font-semibold text-alert-ink">
          {error}
        </p>
      )}
    </div>
  );
};

export default DraftField;
