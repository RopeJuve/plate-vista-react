import { Check } from "lucide-react";
import DraftField, { type FieldReading } from "./DraftField";
import type { ProposedCategory, ProposedCategoryChanges } from "./importDraft";
import StationSelect from "./StationSelect";
import VatRateSelect from "./VatRateSelect";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const readName = (text: string): FieldReading<string> =>
  text.trim() ? { value: text.trim() } : { error: "Add a name" };

type State = "needs-confirming" | "confirmed" | "unused";

const STATE_LABEL: Record<State, string> = {
  "needs-confirming": "Needs confirming",
  confirmed: "Confirmed",
  unused: "No items: it will not be added",
};

const StateLabel = ({ state }: { state: State }) => (
  <span
    className={cn(
      "inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.08em]",
      state === "confirmed" ? "text-pass-ink" : state === "unused" ? "text-ink-soft" : "text-ink"
    )}
  >
    <span
      aria-hidden="true"
      className={cn(
        "h-2.5 w-2.5 rounded-full",
        state === "needs-confirming" && "bg-amber",
        state === "confirmed" && "bg-pass",
        state === "unused" && "border border-ink/30"
      )}
    />
    {STATE_LABEL[state]}
  </span>
);

/** A new category the import proposes: its name, Station and VAT Rate for the owner to check and confirm. */
const ProposedCategoryRow = ({
  category,
  used,
  onEdit,
}: {
  category: ProposedCategory;
  /** True when an included item is in it, so confirming the import creates it. */
  used: boolean;
  onEdit: (changes: ProposedCategoryChanges) => void;
}) => {
  const state: State = !used ? "unused" : category.confirmed ? "confirmed" : "needs-confirming";

  return (
    <li
      className={cn(
        "grid gap-2 rounded-lg border px-3 py-3",
        state === "needs-confirming" ? "border-dashed border-amber" : "border-ink/10"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StateLabel state={state} />
        {!category.confirmed && (
          <Button type="button" size="sm" variant="outline" className="border-ink/15" onClick={() => onEdit({})}>
            <Check aria-hidden="true" />
            Confirm {category.name}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <DraftField
          label={`Name of new category ${category.name}`}
          saved={category.name}
          show={String}
          read={readName}
          onSave={(name) => onEdit({ name })}
          className="min-w-0 flex-1 basis-40 font-semibold"
        />
        <StationSelect
          label={`Station for ${category.name}`}
          value={category.station}
          onChange={(station) => onEdit({ station })}
        />
        <VatRateSelect
          label={`VAT rate for ${category.name}`}
          value={category.vatRate}
          onChange={(vatRate) => onEdit({ vatRate })}
        />
      </div>
    </li>
  );
};

export default ProposedCategoryRow;
