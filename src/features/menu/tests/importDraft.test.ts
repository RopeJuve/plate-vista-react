import { describe, expect, it } from "vitest";
import type { Category } from "../categoriesApi";
import {
  confirmSummary,
  draftCategoryOptions,
  groupDraftItems,
  type ImportDraftItem,
  type ProposedCategory,
} from "../importDraft";

const categories: Category[] = [
  { _id: "cat-mains", name: "Mains", station: "kitchen", position: 0, vatRate: "REDUCED_1" },
  { _id: "cat-drinks", name: "Drinks", station: "bar", position: 1, vatRate: "NORMAL" },
];

const item = (title: string, categoryId: string | null): ImportDraftItem => ({
  id: title,
  title,
  description: null,
  priceCents: 500,
  categoryId,
  included: true,
  duplicate: null,
});

describe("groupDraftItems", () => {
  it("groups items by category in menu order, keeping their order inside a group", () => {
    const groups = groupDraftItems(
      [item("Cola", "cat-drinks"), item("Schnitzel", "cat-mains"), item("Pils 0,3 l", "cat-drinks")],
      categories
    );

    expect(groups.map((group) => [group.name, group.items.map((entry) => entry.title)])).toEqual([
      ["Mains", ["Schnitzel"]],
      ["Drinks", ["Cola", "Pils 0,3 l"]],
    ]);
  });

  it("puts items without a known category last, under their own heading", () => {
    const groups = groupDraftItems([item("Tiramisu", null), item("Soup", "cat-gone"), item("Cola", "cat-drinks")], categories);

    expect(groups.map((group) => [group.name, group.items.map((entry) => entry.title)])).toEqual([
      ["Drinks", ["Cola"]],
      ["No category yet", ["Tiramisu", "Soup"]],
    ]);
  });

  it("has no groups for a draft without items", () => {
    expect(groupDraftItems([], categories)).toEqual([]);
  });

  it("puts items in a proposed new category after the restaurant's own, marked as new", () => {
    const groups = groupDraftItems(
      [item("Tiramisu", "new-desserts"), item("Cola", "cat-drinks"), item("Soup", null)],
      categories,
      [desserts]
    );

    expect(groups.map((group) => [group.name, group.proposed, group.items.map((entry) => entry.title)])).toEqual([
      ["Drinks", false, ["Cola"]],
      ["Desserts", true, ["Tiramisu"]],
      ["No category yet", false, ["Soup"]],
    ]);
  });
});

const desserts: ProposedCategory = {
  id: "new-desserts",
  name: "Desserts",
  station: "kitchen",
  vatRate: "REDUCED_1",
  confirmed: false,
};

describe("draftCategoryOptions", () => {
  it("offers the restaurant's categories in menu order, then the proposed new ones", () => {
    expect(draftCategoryOptions(categories, [desserts])).toEqual([
      { id: "cat-mains", name: "Mains", proposed: false },
      { id: "cat-drinks", name: "Drinks", proposed: false },
      { id: "new-desserts", name: "Desserts", proposed: true },
    ]);
  });
});

describe("confirmSummary", () => {
  it("says how many items were added, updated and skipped", () => {
    expect(confirmSummary({ added: 12, updated: 2, restored: 0, skipped: 3 })).toBe("12 added, 2 updated, 3 skipped");
  });

  it("names items brought back from the archive only when there are any", () => {
    expect(confirmSummary({ added: 1, updated: 0, restored: 2, skipped: 0 })).toBe(
      "1 added, 0 updated, 2 restored, 0 skipped"
    );
  });
});
