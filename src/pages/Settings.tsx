import { Header } from "../Components/AdminComponents";
import OrderPageSection from "../features/order-page-link/OrderPageSection";
import OrderingSettings from "../features/restaurant-settings/OrderingSettings";
import { useRestaurantSettings } from "../shared/restaurant-settings/RestaurantSettingsProvider";
import { Button } from "@/components/ui/button";

/** The restaurant's settings: what kind of business it is and how guests can order. */
const Settings = () => {
  const { settings, loadFailed, reload } = useRestaurantSettings();

  return (
    <div>
      <Header title="Settings" description="What kind of business you run, and how guests can order." />
      <div className="max-w-2xl rounded-xl bg-white p-5 ring-1 ring-ink/[0.07] md:p-6">
        {loadFailed ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm font-semibold text-alert-ink">
              Could not load the settings.
            </p>
            <Button type="button" variant="outline" onClick={reload} className="w-full sm:w-auto">
              Reload
            </Button>
          </div>
        ) : (
          <OrderingSettings />
        )}
      </div>
      {settings.pickupEnabled && <OrderPageSection />}
    </div>
  );
};

export default Settings;
