import type { Category } from "./categoriesApi";
import DraftItemRow from "./DraftItemRow";
import type { EditDraftItem } from "./hooks/useEditDraftItem";
import { groupDraftItems, type ImportDraftItem } from "./importDraft";

/** The menu items an import found, under their categories, for the owner to correct. */
const ImportDraftItems = ({
  items,
  categories,
  onEdit,
}: {
  items: ImportDraftItem[];
  categories: Category[];
  onEdit: EditDraftItem;
}) => (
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
          {group.items.map((item) => (
            <DraftItemRow
              key={item.id}
              item={item}
              categories={categories}
              onEdit={(changes) => void onEdit(item.id, changes)}
            />
          ))}
        </ul>
      </section>
    ))}
  </div>
);

export default ImportDraftItems;
