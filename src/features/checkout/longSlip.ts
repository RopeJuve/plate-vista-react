import { sumCents } from "../../shared/money/formatCents";
import type { CheckoutSlipContent } from "./types";

type Line = CheckoutSlipContent["lines"][number];

/** More lines than this put the fields too far down a phone. */
const MOST_LINES = 8;
const LINES_OF_A_LONG_SLIP = 5;

/** What is left off a long slip until the guest asks for it, as one amount: what they see still adds up to the total. */
export type FoldedLines = { items: number; cents: number };

export const foldSlip = (lines: Line[]): { shown: Line[]; folded: FoldedLines | null } => {
  if (lines.length <= MOST_LINES) {
    return { shown: lines, folded: null };
  }
  const rest = lines.slice(LINES_OF_A_LONG_SLIP);
  return {
    shown: lines.slice(0, LINES_OF_A_LONG_SLIP),
    folded: {
      items: rest.reduce((count, { quantity }) => count + quantity, 0),
      cents: sumCents(rest.map(({ lineTotalCents }) => lineTotalCents)),
    },
  };
};
