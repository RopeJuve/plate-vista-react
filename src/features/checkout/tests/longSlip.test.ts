import { describe, expect, it } from "vitest";
import { foldSlip } from "../longSlip";

const lines = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ title: `Dish ${index + 1}`, quantity: 2, notes: "", lineTotalCents: 100 }));

describe("a slip on a small screen", () => {
  it("shows every line of an ordinary order", () => {
    expect(foldSlip(lines(8))).toEqual({ shown: lines(8), folded: null });
  });

  it("folds the rest of a long one away, and says how much that is", () => {
    const { shown, folded } = foldSlip(lines(9));

    expect(shown).toEqual(lines(5));
    expect(folded).toEqual({ items: 8, cents: 400 });
  });
});
