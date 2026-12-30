import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRestaurantSettings } from "../../shared/restaurant-settings/RestaurantSettingsProvider";
import { consumeOnboarding, dismissOnboarding } from "./onboarding";

/** What a new owner does first: a table, if the restaurant has any, and a menu item. */
const OnboardingCard = () => {
  const { tablesEnabled } = useRestaurantSettings().settings;
  const [show, setShow] = useState(() => consumeOnboarding());
  const navigate = useNavigate();

  const handleDismiss = () => {
    dismissOnboarding();
    setShow(false);
  };

  if (!show) {
    return null;
  }

  return (
    <div className="mb-6 flex items-start gap-4 rounded-xl bg-ink p-5 text-paper">
      <div className="flex-1">
        <p className="text-lg font-bold">Your restaurant is ready.</p>
        <p className="mt-1 text-sm text-paper/75">
          {tablesEnabled
            ? "Create your first table and menu item, then print its QR code so guests can order."
            : "Create your first menu item, so guests have something to order."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {tablesEnabled && (
            <button
              type="button"
              className="h-9 rounded-md bg-signal px-3 text-sm font-semibold text-ink hover:bg-signal-deep"
              onClick={() => navigate("/admin/tables")}
            >
              Add a table
            </button>
          )}
          <button
            type="button"
            className={cn(
              "h-9 rounded-md px-3 text-sm font-semibold",
              tablesEnabled ? "bg-white/10 hover:bg-white/15" : "bg-signal text-ink hover:bg-signal-deep"
            )}
            onClick={() => navigate("/admin/menu")}
          >
            Add a menu item
          </button>
        </div>
      </div>
      <button
        type="button"
        className="grid h-9 w-9 place-items-center rounded-md text-paper/70 hover:bg-white/10 hover:text-paper"
        aria-label="Dismiss"
        onClick={handleDismiss}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

export default OnboardingCard;
