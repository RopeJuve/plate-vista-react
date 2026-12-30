import { Pause, Play } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { isOwnerOrAdmin } from "../../shared/auth/roles";
import { useRestaurantSettings } from "../../shared/restaurant-settings/RestaurantSettingsProvider";
import { useChangeSettings } from "./hooks/useChangeSettings";
import { useSettingsRefresh } from "./hooks/useSettingsRefresh";
import OnlinePickupLamp from "./OnlinePickupLamp";
import { Button } from "@/components/ui/button";

/**
 * Whether online orders are coming in, for everyone; and for owner and admin the button that stops
 * them while the kitchen catches up. Works on paper and on steel. Nothing while pickup is off.
 */
const OnlinePickupPause = ({ explained = false }: { /** Also says what pausing does. */ explained?: boolean }) => {
  const { user } = useAuth();
  const { settings } = useRestaurantSettings();
  const { saving, change, problemWith } = useChangeSettings();
  useSettingsRefresh();
  const paused = settings.onlinePickupPaused;
  const problem = problemWith("onlinePickupPaused");
  const Icon = paused ? Play : Pause;

  if (!settings.pickupEnabled) {
    return null;
  }
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-[1_1_16rem]">
          <OnlinePickupLamp paused={paused} />
          {explained && (
            <p className="mt-1 text-sm text-muted-foreground">
              {paused
                ? "Guests can't start an online order until you resume. Orders already placed, tables and the counter carry on."
                : "Pause it when the kitchen needs to catch up. Only new online orders stop."}
            </p>
          )}
        </div>
        {isOwnerOrAdmin(user) && (
          <Button
            type="button"
            // Among orders to work on, the one bright button is the next order's.
            variant={paused && explained ? "default" : "outline"}
            className="h-11 w-full sm:w-auto"
            disabled={saving}
            onClick={() => change("onlinePickupPaused", !paused)}
          >
            <Icon aria-hidden="true" />
            {paused ? "Resume online ordering" : "Pause online ordering"}
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="mt-3 rounded-md bg-paper px-3 py-2 text-sm font-semibold text-alert-ink">
          {problem}
        </p>
      )}
    </div>
  );
};

export default OnlinePickupPause;
