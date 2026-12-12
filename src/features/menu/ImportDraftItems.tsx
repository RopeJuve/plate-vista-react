import type { Category } from "./categoriesApi";
import DraftItemRow from "./DraftItemRow";
import type { EditDraftItem } from "./hooks/useEditDraftItem";
import { draftCategoryOptions, groupDraftItems, type ImportDraftItem, type ProposedCategory } from "./importDraft";

/** The menu items an import found, under their categories, for the owner to correct. */
const ImportDraftItems = ({
  items,
  categories,
  proposedCategories,
  onEdit,
}: {
  items: ImportDraftItem[];
  categories: Category[];
  proposedCategories: ProposedCategory[];
  onEdit: EditDraftItem;
}) => {
  const options = draftCategoryOptions(categories, proposedCategories);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {groupDraftItems(items, categories, proposedCategories).map((group) => (
        <section key={group.id || "none"} aria-labelledby={`draft-group-${group.id || "none"}`}>
          <h3
            id={`draft-group-${group.id || "none"}`}
            className="flex items-center gap-2 border-b border-ink/10 pb-1 text-xs font-bold uppercase tracking-[0.08em] text-ink-soft"
          >
            {group.name}
            {group.proposed && (
              <span className="rounded bg-paper-deep px-1.5 py-0.5 text-[0.65rem] text-ink">
                <span className="sr-only">, </span>New
              </span>
            )}
          </h3>
          <ul aria-label={group.name} className="divide-y divide-ink/[0.07]">
            {group.items.map((item) => (
              <DraftItemRow
                key={item.id}
                item={item}
                categoryOptions={options}
                onEdit={(changes) => void onEdit(item.id, changes)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

export default ImportDraftItems;
