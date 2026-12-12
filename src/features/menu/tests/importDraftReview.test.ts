import { describe, expect, it } from "vitest";
import type { ImportDraftItem } from "../importDraft";
import { confirmBlocker, needsPrice, parsePrice, priceText } from "../importDraftReview";

const item = (title: string, priceCents: number | null, included = true): ImportDraftItem => ({
  id: title,
  title,
  description: null,
  priceCents,
  categoryId: "cat-mains",
  included,
});

describe("parsePrice", () => {
  it("reads a price written with a comma or a point", () => {
    expect(parsePrice("4,50")).toBe(450);
    expect(parsePrice("4.50")).toBe(450);
  });

  it("reads whole euros, one decimal, spaces and a euro sign", () => {
    expect(parsePrice("12")).toBe(1200);
    expect(parsePrice("4,5")).toBe(450);
    expect(parsePrice(" 3,80 € ")).toBe(380);
  });

  it("refuses what is not a price above zero", () => {
    for (const text of ["", "  ", "abc", "4,505", "0", "0,00", "-2", "4,50,1", "1.234,50"]) {
      expect(parsePrice(text)).toBeNull();
    }
  });
});

describe("priceText", () => {
  it("writes cents the way a German menu prints them, and nothing for no price", () => {
    expect(priceText(450)).toBe("4,50");
    expect(priceText(1200)).toBe("12,00");
    expect(priceText(null)).toBe("");
  });
});

describe("needsPrice", () => {
  it("flags an item still in the import that has no price", () => {
    expect(needsPrice(item("Soup", null))).toBe(true);
    expect(needsPrice(item("Soup", 450))).toBe(false);
  });

  it("does not flag an item that is left out", () => {
    expect(needsPrice(item("Soup", null, false))).toBe(false);
  });
});

describe("confirmBlocker", () => {
  it("lets a draft whose included items all have prices be confirmed", () => {
    expect(confirmBlocker([item("Cola", 300), item("Soup", null, false)])).toBeNull();
  });

  it("names the one included item without a price", () => {
    expect(confirmBlocker([item("Cola", 300), item("Soup", null)])).toBe(
      "Soup has no price: add one or leave it out."
    );
  });

  it("counts several included items without a price", () => {
    expect(confirmBlocker([item("Soup", null), item("Cola", 300), item("Salad", null)])).toBe(
      "2 items have no price: add prices or leave them out."
    );
  });
});
