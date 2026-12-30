import { choiceProblem, everythingLeft, type Quantities, type RefundChoice } from "./refundChoice";
import RefundPickerRow from "./RefundPickerRow";
import { Button } from "@/components/ui/button";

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
