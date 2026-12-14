import { Ban, Undo2 } from "lucide-react";
import DraftCategorySelect from "./DraftCategorySelect";
import DraftDuplicate from "./DraftDuplicate";
import DraftField, { type FieldReading } from "./DraftField";
import type { DraftCategoryOption, DraftItemChanges, ImportDraftItem } from "./importDraft";
import { needsPrice, parsePrice, priceText } from "./importDraftReview";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const asText = (value: string | null) => value ?? "";

const readTitle = (text: string): FieldReading<string> =>
  text.trim() ? { value: text.trim() } : { error: "Add a title" };

const readDescription = (text: string): FieldReading<string | null> => ({ value: text.trim() || null });

const readPrice = (text: string): FieldReading<number | null> => {
  const cents = parsePrice(text);
  return cents === null ? { error: "Enter a price like 4,50" } : { value: cents };
};

/** One menu item the import found, corrected in place before it goes on the menu. */
const DraftItemRow = ({
  item,
  categoryOptions,
  onEdit,
}: {
  item: ImportDraftItem;
  categoryOptions: DraftCategoryOption[];
  onEdit: (changes: DraftItemChanges) => void;
}) => {
  const noPrice = needsPrice(item);

  return (
    <li className="grid gap-2 py-3">
      <div className={cn("grid gap-2", !item.included && "opacity-55")}>
        <div className="flex items-start gap-2">
          <DraftField
            label={`Title of ${item.title}`}
            saved={item.title}
            show={String}
            read={readTitle}
            onSave={(title) => onEdit({ title })}
            className="min-w-0 flex-1 font-semibold"
          />
          <DraftField
            label={`Price of ${item.title}`}
            saved={item.priceCents}
            show={priceText}
            read={readPrice}
            onSave={(priceCents) => priceCents !== null && onEdit({ priceCents })}
            flagged={noPrice}
            inputMode="decimal"
            placeholder="0,00"
            className="w-24 shrink-0 font-mono tabular"
          />
        </div>
        {noPrice && <p className="text-right text-xs font-bold uppercase tracking-[0.06em] text-alert-ink">No price</p>}
        <DraftField
          label={`Description of ${item.title}`}
          saved={item.description}
          show={asText}
          read={readDescription}
          onSave={(description) => onEdit({ description })}
          placeholder="No description"
          className="text-sm"
        />
      </div>
      {item.duplicate && (
        <DraftDuplicate
          title={item.title}
          duplicate={item.duplicate}
          onChoose={(action) => onEdit({ duplicate: { action } })}
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <DraftCategorySelect
          label={`Category of ${item.title}`}
          value={item.categoryId}
          options={categoryOptions}
          onChange={(categoryId) => onEdit({ categoryId })}
        />
        {!item.included && <span className="text-sm font-semibold text-ink-soft">Left out</span>}
        <Button type="button" variant="ghost" size="sm" onClick={() => onEdit({ included: !item.included })}>
          {item.included ? <Ban aria-hidden="true" /> : <Undo2 aria-hidden="true" />}
          {item.included ? "Leave out" : "Include again"}
        </Button>
      </div>
    </li>
  );
};

export default DraftItemRow;
