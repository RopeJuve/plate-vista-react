import type { Category } from "./categoriesApi";
import { UNCATEGORISED } from "./importDraft";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Which of the restaurant's categories an imported item goes into. */
const DraftCategorySelect = ({
  label,
  value,
  categories,
  onChange,
}: {
  label: string;
  value: string | null;
  categories: Category[];
  onChange: (categoryId: string) => void;
}) => {
  const known = categories.some((category) => category._id === value);
  return (
    <Select value={known && value ? value : ""} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-9 w-44">
        <SelectValue placeholder={UNCATEGORISED} />
      </SelectTrigger>
      <SelectContent>
        {categories.map((category) => (
          <SelectItem key={category._id} value={category._id}>
            {category.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export default DraftCategorySelect;
