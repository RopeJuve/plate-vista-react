import { linesTotalCents } from "../../features/guest-ordering/cartLines";
import type { MenuRecord } from "../../features/guest-ordering/menu";
import type { CartLine } from "../../features/guest-ordering/types";
import { Chit, TotalLine } from "../rail";
import CartLineRow from "./CartLineRow";

/** The order as it stands, printed like the slip it will become: every line, then what it adds up to. */
const CartLines = ({
  lines,
  itemsById,
  unavailableIds,
  fieldErrors,
  noMore,
}: {
  lines: CartLine[];
  itemsById: Record<string, MenuRecord | undefined>;
  unavailableIds: string[];
  /** What the server refused, by field: `items.0.notes`. */
  fieldErrors: Record<string, string>;
  /** Lines can be made smaller, not bigger. */
  noMore?: boolean;
}) => (
  <Chit lift="paper" innerClassName="bg-white px-4 pt-3">
    <ul>
      {lines.map((line, index) => (
        <CartLineRow
          key={line.productId}
          line={line}
          menuItem={itemsById[line.productId]}
          noMore={noMore}
          unavailable={unavailableIds.includes(line.productId)}
          errors={[fieldErrors[`items.${index}.quantity`], fieldErrors[`items.${index}.notes`]].filter(Boolean)}
        />
      ))}
    </ul>
    <div className="perf mb-3 mt-1" />
    <TotalLine label="Total" cents={linesTotalCents(lines, itemsById)} strong />
  </Chit>
);

export default CartLines;
