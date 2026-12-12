import { UNCATEGORISED, type DraftCategoryOption } from "./importDraft";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Which category an imported item goes into: one of the restaurant's, or a new one the import proposes. */
const DraftCategorySelect = ({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | null;
  options: DraftCategoryOption[];
  onChange: (categoryId: string) => void;
}) => {
  const known = options.some((option) => option.id === value);
  return (
    <Select value={known && value ? value : ""} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-9 w-44">
        <SelectValue placeholder={UNCATEGORISED} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id}>
            {option.proposed ? `${option.name} (new)` : option.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export default DraftCategorySelect;
