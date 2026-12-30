import { useRestaurantSettings } from "../../shared/restaurant-settings/RestaurantSettingsProvider";
import { useChangeSettings } from "./hooks/useChangeSettings";
import OnlinePickupPause from "./OnlinePickupPause";
import RestaurantTypeChoice from "./RestaurantTypeChoice";
import SettingSwitch from "./SettingSwitch";

/** The type of business and the ways guests can order. Each change is saved straight away. */
const OrderingSettings = () => {
  const { settings } = useRestaurantSettings();
  const { saving, change, problemWith } = useChangeSettings();
  const typeProblem = problemWith("type");

  return (
    <div className="space-y-6" aria-busy={saving}>
      <div className="space-y-2">
        <RestaurantTypeChoice value={settings.type} onChange={(type) => change("type", type)} />
        {typeProblem && (
          <p role="alert" className="rounded-md bg-alert/10 px-3 py-2 text-sm font-semibold text-alert-ink">
            {typeProblem}
          </p>
        )}
        <p className="text-sm text-ink-soft">Changing the type leaves the switches below as they are.</p>
      </div>
      <div className="border-t border-paper-line pt-5">
        <h2 className="text-lg font-bold text-ink">Ways to order</h2>
        <div className="divide-y divide-paper-line">
          <SettingSwitch
            label="Tables"
            hint="Guests scan the QR code on their table and order from there."
            enabled={settings.tablesEnabled}
            problem={problemWith("tablesEnabled")}
            onChange={(enabled) => change("tablesEnabled", enabled)}
          />
          <SettingSwitch
            label="Pickup"
            hint="Guests order ahead or at the counter, and collect when it's ready."
            enabled={settings.pickupEnabled}
            problem={problemWith("pickupEnabled")}
            onChange={(enabled) => change("pickupEnabled", enabled)}
          />
        </div>
      </div>
      {settings.pickupEnabled && (
        <div className="border-t border-paper-line pt-5">
          <OnlinePickupPause explained />
        </div>
      )}
    </div>
  );
};

export default OrderingSettings;
