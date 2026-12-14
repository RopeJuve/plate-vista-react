import type { ImportDraft } from "../../features/menu/importDraft";
import type { MenuItem } from "../../types";

const MB = 1024 * 1024;

/** What `POST /menu-imports/upload-signature` answers: photos, PDFs and spreadsheets, 10 MB each. */
export const menuSourceSignature = {
  cloudName: "demo",
  apiKey: "key-1",
  folder: "plate-vista/r1/imports",
  timestamp: 1765382400,
  allowedFormats: "jpg,png,webp,heic,pdf,xlsx,csv",
  maxBytes: 10 * MB,
  signature: "signed",
};

const base = {
  id: "draft-1",
  sources: [
    {
      url: "https://res.cloudinary.com/demo/image/upload/v1/plate-vista/r1/imports/card.jpg",
      kind: "photo" as const,
      bytes: MB,
      name: "card.jpg",
    },
  ],
  createdAt: "2026-12-10T10:00:00.000Z",
  expiresAt: "2026-12-17T10:00:00.000Z",
  proposedCategories: [],
};

/** One Import Draft in each status the API sends (categories match `fixtures/categories`). */
export const importDrafts: Record<"reading" | "ready" | "failed", ImportDraft> = {
  reading: { ...base, status: "reading", items: [] },
  ready: {
    ...base,
    status: "ready",
    items: [
      { id: "draft-item-pils-03", title: "Pils 0,3 l", description: null, priceCents: 350, categoryId: "cat-drinks" },
      {
        id: "draft-item-schnitzel",
        title: "Schnitzel",
        description: "Mit Pommes und Salat",
        priceCents: 1490,
        categoryId: "cat-mains",
      },
      { id: "draft-item-pils-05", title: "Pils 0,5 l", description: null, priceCents: 480, categoryId: "cat-drinks" },
      { id: "draft-item-soup", title: "Tagessuppe", description: null, priceCents: null, categoryId: null },
    ].map((item) => ({ ...item, included: true, duplicate: null })),
  },
  failed: { ...base, status: "failed", items: [] },
};

/**
 * A ready draft whose menu card had two headings the restaurant has no
 * category for: Desserts (with Tiramisu in it) and Wine (nothing in it).
 * Neither is confirmed yet.
 */
export const draftWithNewCategories: ImportDraft = {
  ...base,
  status: "ready",
  items: [
    { id: "draft-item-schnitzel", title: "Schnitzel", description: null, priceCents: 1490, categoryId: "cat-mains" },
    { id: "draft-item-tiramisu", title: "Tiramisu", description: null, priceCents: 650, categoryId: "new-desserts" },
  ].map((item) => ({ ...item, included: true, duplicate: null })),
  proposedCategories: [
    { id: "new-desserts", name: "Desserts", station: "kitchen", vatRate: "REDUCED_1", confirmed: false },
    { id: "new-wine", name: "Wine", station: "bar", vatRate: "NORMAL", confirmed: false },
  ],
};

/**
 * A ready draft with Cola, which is already on the menu (`menuItems`) and so
 * skipped, and Apfelschorle, which matches an archived menu item and so is
 * brought back. Schnitzel is new.
 */
export const draftWithDuplicates: ImportDraft = {
  ...base,
  status: "ready",
  items: [
    {
      id: "draft-item-cola",
      title: "Cola",
      description: null,
      priceCents: 320,
      categoryId: "cat-drinks",
      duplicate: { menuItemId: "item-cola", archived: false, action: "skip" as const },
    },
    {
      id: "draft-item-schorle",
      title: "Apfelschorle",
      description: null,
      priceCents: 350,
      categoryId: "cat-drinks",
      duplicate: { menuItemId: "item-schorle", archived: true, action: "restore" as const },
    },
    {
      id: "draft-item-schnitzel",
      title: "Schnitzel",
      description: null,
      priceCents: 1490,
      categoryId: "cat-mains",
      duplicate: null,
    },
  ].map((item) => ({ ...item, included: true })),
};

/** `POST /menu-imports/current/confirm` for `importDrafts.ready`: every item is new. */
export const confirmCounts = { added: 4, updated: 0, restored: 0, skipped: 0 };

/** `GET /menu-items` for a restaurant that has some of its menu already. */
export const menuItems: MenuItem[] = [
  {
    _id: "item-cola",
    title: "Cola",
    priceCents: 300,
    categoryId: "cat-drinks",
    category: "Drinks",
  },
];
