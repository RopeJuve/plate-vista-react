import type { DraftDuplicate as Duplicate, DuplicateAction } from "./importDraft";
import { cn } from "@/lib/utils";

const CHOICES: Array<{ action: DuplicateAction; label: string }> = [
  { action: "skip", label: "Skip" },
  { action: "update", label: "Update" },
];

/**
 * What confirming does with an item whose title is already on the menu: skip
 * it or update that menu item's price and description; one removed from the
 * menu is brought back.
 */
const DraftDuplicate = ({
  title,
  duplicate,
  onChoose,
}: {
  title: string;
  duplicate: Duplicate;
  onChoose: (action: DuplicateAction) => void;
}) => {
  if (duplicate.archived) {
    return <p className="text-sm font-semibold text-ink-soft">Removed from the menu: confirming brings it back</p>;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-semibold text-ink">Already on the menu</p>
      <div
        role="radiogroup"
        aria-label={`What to do with ${title}, already on the menu`}
        className="flex rounded-full bg-paper-deep p-0.5"
      >
        {CHOICES.map(({ action, label }) => {
          const active = duplicate.action === action;
          return (
            <button
              key={action}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => !active && onChoose(action)}
              className={cn(
                "h-10 rounded-full px-4 text-sm font-bold transition-colors",
                active ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default DraftDuplicate;
