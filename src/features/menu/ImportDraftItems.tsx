import { formatCents } from "../../shared/money/formatCents";
import type { Category } from "./categoriesApi";
import { groupDraftItems, type ImportDraftItem } from "./importDraft";

const DraftItemRow = ({ item }: { item: ImportDraftItem }) => (
  <li className="py-3">
    <div className="flex items-baseline justify-between gap-4">
      <span className="font-semibold">{item.title}</span>
      {item.priceCents === null ? (
        <span className="text-sm font-semibold text-alert-ink">No price</span>
      ) : (
        <span className="font-mono font-bold tabular">{formatCents(item.priceCents)}</span>
      )}
    </div>
    {item.description && <p className="mt-0.5 text-sm text-ink-soft">{item.description}</p>}
  </li>
);

/** The menu items an import found, under their categories, as read from the photos. */
const ImportDraftItems = ({ items, categories }: { items: ImportDraftItem[]; categories: Category[] }) => (
  <div className="grid gap-6 md:grid-cols-2">
    {groupDraftItems(items, categories).map((group) => (
      <section key={group.id || "none"} aria-labelledby={`draft-group-${group.id || "none"}`}>
        <h3
          id={`draft-group-${group.id || "none"}`}
          className="border-b border-ink/10 pb-1 text-xs font-bold uppercase tracking-[0.08em] text-ink-soft"
        >
          {group.name}
        </h3>
        <ul aria-label={group.name} className="divide-y divide-ink/[0.07]">
          {group.items.map((item, index) => (
            <DraftItemRow key={`${item.title}-${index}`} item={item} />
          ))}
        </ul>
      </section>
    ))}
  </div>
);

export default ImportDraftItems;
