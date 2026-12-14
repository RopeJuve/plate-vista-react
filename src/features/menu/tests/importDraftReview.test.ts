import { describe, expect, it } from "vitest";
import type { ImportDraftItem, ProposedCategory } from "../importDraft";
import { confirmBlocker, needsConfirming, needsPrice, parsePrice, priceText } from "../importDraftReview";

const item = (title: string, priceCents: number | null, included = true, categoryId = "cat-mains"): ImportDraftItem => ({
  id: title,
  title,
  description: null,
  priceCents,
  categoryId,
  included,
  duplicate: null,
});

const proposal = (id: string, confirmed = false): ProposedCategory => ({
  id,
  name: id,
  station: "kitchen",
  vatRate: "REDUCED_1",
  confirmed,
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

describe("needsConfirming", () => {
  it("asks to confirm a proposed category an included item is in", () => {
    expect(needsConfirming(proposal("Desserts"), [item("Tiramisu", 650, true, "Desserts")])).toBe(true);
  });

  it("does not ask once it is confirmed", () => {
    expect(needsConfirming(proposal("Desserts", true), [item("Tiramisu", 650, true, "Desserts")])).toBe(false);
  });

  it("does not ask for a proposed category no included item is in: it is not created", () => {
    expect(needsConfirming(proposal("Desserts"), [item("Tiramisu", 650, false, "Desserts"), item("Soup", 450)])).toBe(
      false
    );
  });
});

describe("confirmBlocker with proposed categories", () => {
  it("names the one new category that still needs confirming", () => {
    expect(confirmBlocker([item("Tiramisu", 650, true, "Desserts")], [proposal("Desserts")])).toBe(
      "Confirm the new category Desserts: check its station and VAT rate."
    );
  });

  it("counts several new categories that need confirming", () => {
    const items = [item("Tiramisu", 650, true, "Desserts"), item("Riesling", 590, true, "Wine")];
    expect(confirmBlocker(items, [proposal("Desserts"), proposal("Wine")])).toBe(
      "Confirm the 2 new categories: check their station and VAT rate."
    );
  });

  it("ignores new categories that are confirmed or that no included item is in", () => {
    const items = [item("Tiramisu", 650, true, "Desserts"), item("Riesling", 590, false, "Wine")];
    expect(confirmBlocker(items, [proposal("Desserts", true), proposal("Wine")])).toBeNull();
  });

  it("gives both reasons when an item has no price and a new category needs confirming", () => {
    expect(confirmBlocker([item("Tiramisu", null, true, "Desserts")], [proposal("Desserts")])).toBe(
      "Tiramisu has no price: add one or leave it out. Confirm the new category Desserts: check its station and VAT rate."
    );
  });
});
