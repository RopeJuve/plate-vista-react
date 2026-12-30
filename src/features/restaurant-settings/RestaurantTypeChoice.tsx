import { useId } from "react";
import { cn } from "@/lib/utils";
import { RESTAURANT_TYPES, type RestaurantType } from "../../shared/restaurant-settings/restaurantSettings";

const CHOICES: Record<RestaurantType, { name: string; hint: string }> = {
  restaurant: { name: "Restaurant", hint: "Guests sit at tables and order from there." },
  imbiss: { name: "Imbiss", hint: "Guests order and collect at the counter." },
};

type RestaurantTypeChoiceProps = {
  value: RestaurantType;
  onChange: (type: RestaurantType) => void;
};

/** Restaurant or Imbiss: the owner picks one when registering and can correct it later. */
const RestaurantTypeChoice = ({ value, onChange }: RestaurantTypeChoiceProps) => {
  const id = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold leading-none">Type of business</legend>
      <div className="grid grid-cols-2 gap-3">
        {RESTAURANT_TYPES.map((type) => (
          <label
            key={type}
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-md border bg-white p-3 transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
              value === type ? "border-ink ring-1 ring-ink" : "border-paper-line hover:border-ink/30"
            )}
          >
            <input
              type="radio"
              name={`${id}-type`}
              value={type}
              checked={value === type}
              onChange={() => onChange(type)}
              aria-labelledby={`${id}-${type}`}
              aria-describedby={`${id}-${type}-hint`}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--ink))] focus-visible:outline-none"
            />
            <span className="min-w-0">
              <span id={`${id}-${type}`} className="block text-sm font-bold leading-5 text-ink">
                {CHOICES[type].name}
              </span>
              <span id={`${id}-${type}-hint`} className="mt-0.5 block text-xs leading-4 text-ink-soft">
                {CHOICES[type].hint}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};

export default RestaurantTypeChoice;
