import { Navigate, Outlet } from "react-router-dom";
import { useRestaurantSettings } from "../../shared/restaurant-settings/RestaurantSettingsProvider";

/** The pages about tables. With tables switched off, a link to one opens the overview instead. */
const TablesRoute = () => {
  const { settings } = useRestaurantSettings();
  return settings.tablesEnabled ? <Outlet /> : <Navigate to="/admin/overview" replace />;
};

export default TablesRoute;
