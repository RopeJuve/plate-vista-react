import { formatCents } from "../../shared/money/formatCents";
import { QtyStepper } from "../../Components/rail";
import { choiceProblem, everythingLeft, type Quantities, type RefundChoice } from "./refundChoice";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** What was taken off an item already: "1 of 2 refunded", or "Refunded" when nothing is left of it. */
const takenText = ({ quantity, refunded, pending }: RefundChoice) => {
  const part = (count: number, what: string) =>
    count === 0 ? [] : [count === quantity ? `${what[0].toUpperCase()}${what.slice(1)}` : `${count} of ${quantity} ${what}`];
  return [...part(refunded, "refunded"), ...part(pending, "being refunded")].join(", ");
};

const RefundPickerRow = ({
  choice,
  chosen,
  onChoose,
}: {
  choice: RefundChoice;
  chosen: number;
  onChoose: (quantity: number) => void;
}) => {
  const { title, unitPriceCents, left } = choice;
  const taken = takenText(choice);
  return (
    <li className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1 font-mono text-sm">
        <p className={cn("break-words font-medium leading-snug", left === 0 && "text-ink-soft line-through")}>{title}</p>
        <p className="text-ink-soft tabular">{unitPriceCents === 0 ? "Free" : formatCents(unitPriceCents)}</p>
        {taken && <p className="font-bold text-alert-ink">{taken}</p>}
        {chosen > left && <p className="font-bold text-alert-ink">{left === 0 ? "None left" : `Only ${left} left`}</p>}
      </div>
      {(left > 0 || chosen > 0) && (
        <QtyStepper
          value={chosen}
          min={0}
          max={left}
          label={title}
          onDecrease={() => onChoose(chosen - 1)}
          onIncrease={() => onChoose(chosen + 1)}
        />
      )}
    </li>
  );
};

/** Choosing which items of a paid Pickup to refund, and how many of each, up to what is left of them. */
const RefundPicker = ({
  choices,
  quantities,
  onChoose,
}: {
  choices: RefundChoice[];
  quantities: Quantities;
  onChoose: (quantities: Quantities) => void;
}) => {
  const everything = everythingLeft(choices);
  const allChosen = choices.every(({ productId, left }) => (quantities[productId] ?? 0) === left);

  return (
    <div className="space-y-2">
      <ul aria-label="Items to refund" className="max-h-[35dvh] divide-y divide-dashed divide-ink/15 overflow-y-auto">
        {choices.map((choice) => (
          <RefundPickerRow
            key={choice.productId}
            choice={choice}
            chosen={quantities[choice.productId] ?? 0}
            onChoose={(quantity) => onChoose({ ...quantities, [choice.productId]: quantity })}
          />
        ))}
      </ul>
      <Button type="button" variant="outline" className="w-full" disabled={allChosen} onClick={() => onChoose(everything)}>
        Choose all
      </Button>
      {choiceProblem(choices, quantities) === "ONLY_FREE" && (
        <p className="text-sm font-semibold">Free items can only be refunded together with paid ones.</p>
      )}
    </div>
  );
};

export default RefundPicker;
