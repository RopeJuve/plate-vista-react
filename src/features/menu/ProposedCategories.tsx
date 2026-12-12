import type { EditProposedCategory } from "./hooks/useEditProposedCategory";
import type { ImportDraftItem, ProposedCategory } from "./importDraft";
import { inUse } from "./importDraftReview";
import ProposedCategoryRow from "./ProposedCategoryRow";

const HEADING_ID = "import-new-categories";

/** The new categories the import proposes, each to be checked and confirmed before the import can be. */
const ProposedCategories = ({
  categories,
  items,
  onEdit,
}: {
  categories: ProposedCategory[];
  items: ImportDraftItem[];
  onEdit: EditProposedCategory;
}) => (
  <section aria-labelledby={HEADING_ID} className="mb-6">
    <h3 id={HEADING_ID} className="text-base font-bold">
      New categories
    </h3>
    <p className="mb-3 max-w-2xl text-sm text-ink-soft">
      Your menu has sections you don&rsquo;t have yet. Check where their orders go and their VAT rate, then confirm
      each one.
    </p>
    <ul aria-label="New categories" className="grid gap-3 md:grid-cols-2">
      {categories.map((category) => (
        <ProposedCategoryRow
          key={category.id}
          category={category}
          used={inUse(category, items)}
          onEdit={(changes) => void onEdit(category.id, changes)}
        />
      ))}
    </ul>
  </section>
);

export default ProposedCategories;
