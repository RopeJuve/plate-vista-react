import { lazy, Suspense, useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import ErrorBoundary from "../Components/ErrorBoundary";
import { MenuProvider } from "../features/guest-ordering/MenuProvider";
import { StaffBoardProvider } from "../features/staff-board/StaffBoardProvider";
import { useRealtime } from "../shared/realtime/RealtimeProvider";
import {
  RestaurantSettingsProvider,
  useRestaurantSettings,
} from "../shared/restaurant-settings/RestaurantSettingsProvider";
import Loading from "./Loading";

const BarPage = lazy(() => import("./BarPage"));
const CounterPage = lazy(() => import("./CounterPage"));
const EditCounterOrderPage = lazy(() => import("./EditCounterOrderPage"));
const PickupPage = lazy(() => import("./PickupPage"));
const BarPageTableView = lazy(() => import("./BarPageTableView"));

const BarLayout = () => {
  const location = useLocation();
  const { status } = useRealtime();
  const { loadFailed, reload } = useRestaurantSettings();

  // Without the settings the board only assumes tables, so it asks again as soon as it is connected.
  useEffect(() => {
    if (loadFailed && status === "open") {
      void reload();
    }
  }, [loadFailed, reload, status]);

  return (
    <ErrorBoundary key={location.pathname}>
      <MenuProvider>
        <StaffBoardProvider>
          <Suspense fallback={<Loading fullScreen={false} />}>
            <Outlet />
          </Suspense>
        </StaffBoardProvider>
      </MenuProvider>
    </ErrorBoundary>
  );
};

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
