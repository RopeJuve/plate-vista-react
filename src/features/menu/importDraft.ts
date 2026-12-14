import type { VatRate } from "../../shared/api/payments";
import type { Category, Station } from "./categoriesApi";
import type { MenuSourceKind } from "./menuSourceFiles";

/** `reading` until the API has read the Menu Sources; then `ready`, or `failed`. */
export type ImportDraftStatus = "reading" | "ready" | "failed";

/** One uploaded file of the menu: a photo, a PDF or a spreadsheet. */
export type MenuSource = { url: string; kind: MenuSourceKind; bytes: number; name: string };

/** `skip` or `update` a menu item already on the menu; `restore` an archived one. */
export type DuplicateAction = "skip" | "update" | "restore";

/**
 * The menu item whose title matches a draft item's (ignoring case and
 * surrounding whitespace), archived ones included. An active match is skipped
 * by default; an archived one is always restored.
 */
export type DraftDuplicate = { menuItemId: string; archived: boolean; action: DuplicateAction };

/** A menu item the import found; the price is null when the menu prints none. */
export type ImportDraftItem = {
  id: string;
  title: string;
  description: string | null;
  priceCents: number | null;
  categoryId: string | null;
  /** False when the owner left the item out: confirming does not add it. */
  included: boolean;
  /** The menu item with the same title, or null when the item is new to the menu. */
  duplicate: DraftDuplicate | null;
};

/** `PATCH /menu-imports/current/items/:itemId`: any of these, saved at once. */
export type DraftItemChanges = Partial<
  Pick<ImportDraftItem, "title" | "description" | "categoryId" | "included"> & {
    priceCents: number;
    duplicate: { action: DuplicateAction };
  }
>;

/**
 * A menu heading that fits none of the restaurant's categories. Confirming the
 * import creates it, once the owner has confirmed it, if an included item is in it.
 */
export type ProposedCategory = {
  id: string;
  name: string;
  station: Station;
  vatRate: VatRate;
  /** True once the owner has confirmed its name, Station and VAT Rate. */
  confirmed: boolean;
};

/** `PATCH /menu-imports/current/categories/:categoryId`: any of these; saving also confirms it. */
export type ProposedCategoryChanges = Partial<Pick<ProposedCategory, "name" | "station" | "vatRate">>;

/** `GET /menu-imports/current` (plate-vista-api `serializeDraft`). */
export type ImportDraft = {
  id: string;
  status: ImportDraftStatus;
  sources: MenuSource[];
  items: ImportDraftItem[];
  proposedCategories: ProposedCategory[];
  createdAt: string;
  expiresAt: string;
};

/** A category a draft item can go into: one of the restaurant's, or one the import proposes. */
export type DraftCategoryOption = { id: string; name: string; proposed: boolean };

/** The restaurant's categories in menu order, then the draft's proposed new ones in menu-card order. */
export const draftCategoryOptions = (categories: Category[], proposed: ProposedCategory[]): DraftCategoryOption[] => [
  ...categories.map((category) => ({ id: category._id, name: category.name, proposed: false })),
  ...proposed.map((category) => ({ id: category.id, name: category.name, proposed: true })),
];

export type DraftGroup = DraftCategoryOption & { items: ImportDraftItem[] };

export const UNCATEGORISED = "No category yet";

/**
 * Draft items under their categories in menu order, then under the proposed
 * new ones; items with no known category come last.
 */
export const groupDraftItems = (
  items: ImportDraftItem[],
  categories: Category[],
  proposed: ProposedCategory[] = []
): DraftGroup[] => {
  const options = draftCategoryOptions(categories, proposed);
  const known = new Set(options.map((option) => option.id));
  const groups = options.map((option) => ({ ...option, items: items.filter((item) => item.categoryId === option.id) }));
  const rest = items.filter((item) => !item.categoryId || !known.has(item.categoryId));
  return [...groups, { id: "", name: UNCATEGORISED, proposed: false, items: rest }].filter(
    (group) => group.items.length > 0
  );
};

/** How often the dashboard asks again while a draft is `reading`. */
export const READING_POLL_MS = 3000;

/** A new import can start when no draft is open: none at all, or only a failed one. */
export const canStartImport = (draft: ImportDraft | null) => !draft || draft.status === "failed";

/** `POST /menu-imports/current/confirm`: what happened to the draft's items. */
export type ConfirmCounts = { added: number; updated: number; restored: number; skipped: number };

/** "12 added, 2 updated, 3 skipped"; archived items brought back are named only when there are any. */
export const confirmSummary = ({ added, updated, restored, skipped }: ConfirmCounts) =>
  [`${added} added`, `${updated} updated`, restored > 0 && `${restored} restored`, `${skipped} skipped`]
    .filter(Boolean)
    .join(", ");
