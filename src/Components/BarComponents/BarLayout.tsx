import { Suspense, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { MenuProvider } from "../../features/guest-ordering/MenuProvider";
import { StaffBoardProvider } from "../../features/staff-board/StaffBoardProvider";
import Loading from "../../pages/Loading";
import { useRealtime } from "../../shared/realtime/RealtimeProvider";
import { useRestaurantSettings } from "../../shared/restaurant-settings/RestaurantSettingsProvider";
import ErrorBoundary from "../ErrorBoundary";

/** What every bar and kitchen screen shares: the menu, the live board, and a net for what goes wrong on one of them. */
const BarLayout = () => {
  const location = useLocation();
  const { status } = useRealtime();
  const { loadFailed, reload } = useRestaurantSettings();

  // The connection is back: ask now, instead of at the next round.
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

export default BarLayout;
