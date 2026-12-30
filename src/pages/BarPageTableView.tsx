import { useSearchParams } from "react-router-dom";
import BarPageNav from "../Components/BarComponents/BarPageNav";
import TableView from "../Components/BarComponents/TableView";
import OrdersView from "../Components/BarComponents/OrdersView";
import PickupList from "../Components/BarComponents/PickupList";
import { listPickups } from "../features/pickup/pickupList";
import { barViews, chosenView, type BarView } from "../features/staff-board/barViews";
import { openOrderCount } from "../features/staff-board/boardLanes";
import { useStaffBoard } from "../features/staff-board/StaffBoardProvider";
import { useRestaurantSettings } from "../shared/restaurant-settings/RestaurantSettingsProvider";

/** The staff home screen: the floor of tables, the Pickups, or the order rail. */
const BarPageTableView = () => {
  const [params, setParams] = useSearchParams();
  const { settings } = useRestaurantSettings();
  const { state } = useStaffBoard();
  const { ready, waiting, inProgress } = listPickups(state);
  const openPickups = ready.length + waiting.length + inProgress.length;
  const views = barViews(settings, openPickups > 0);
  const selected = chosenView(params.get("view"), views, settings);
  const handleSelect = (view: BarView) => setParams({ view }, { replace: true });

  return (
    <div className="steel steel-ground flex min-h-dvh flex-col text-paper">
      <BarPageNav
        views={views}
        selected={selected}
        setSelected={handleSelect}
        counts={{ pickups: openPickups, orders: openOrderCount(state) }}
      />
      <main className="flex min-h-0 flex-1 flex-col">
        {selected === "tables" && <TableView />}
        {selected === "pickups" && <PickupList canOrder={settings.pickupEnabled} />}
        {selected === "orders" && <OrdersView />}
      </main>
    </div>
  );
};

export default BarPageTableView;
