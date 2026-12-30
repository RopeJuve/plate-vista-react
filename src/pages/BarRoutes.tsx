import { lazy } from "react";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import BarLayout from "../Components/BarComponents/BarLayout";
import {
  RestaurantSettingsProvider,
  useRestaurantSettings,
} from "../shared/restaurant-settings/RestaurantSettingsProvider";

const BarPage = lazy(() => import("./BarPage"));
const CounterPage = lazy(() => import("./CounterPage"));
const EditCounterOrderPage = lazy(() => import("./EditCounterOrderPage"));
const PickupPage = lazy(() => import("./PickupPage"));
const BarPageTableView = lazy(() => import("./BarPageTableView"));

/** A screen for a way of ordering that may be switched off; then the start screen opens instead. */
const OnlyWith = ({ setting }: { setting: "tablesEnabled" | "pickupEnabled" }) => {
  const { settings } = useRestaurantSettings();
  return settings[setting] ? <Outlet /> : <Navigate to="/bar" replace />;
};

/** The screens of the bar and kitchen, under /bar. */
const BarRoutes = () => (
  <RestaurantSettingsProvider>
    <Routes>
      <Route element={<BarLayout />}>
        <Route index element={<BarPageTableView />} />
        <Route element={<OnlyWith setting="tablesEnabled" />}>
          <Route path="table/:tableId" element={<BarPage />} />
        </Route>
        <Route element={<OnlyWith setting="pickupEnabled" />}>
          <Route path="counter" element={<CounterPage />} />
        </Route>
        {/* Pickups entered before the switch went off are still changed, paid and handed over. */}
        <Route path="counter/:sessionId" element={<EditCounterOrderPage />} />
        <Route path="pickup/:sessionId" element={<PickupPage />} />
      </Route>
    </Routes>
  </RestaurantSettingsProvider>
);

export default BarRoutes;
