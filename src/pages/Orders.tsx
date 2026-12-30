import { useMemo, useState } from "react";
import { Header } from "../Components/AdminComponents";
import { orderColumns } from "../features/orders/orderColumns";
import { ORDERS_PAGE_SIZE } from "../features/orders/orderRows";
import { useOrderHistory } from "../features/orders/hooks/useOrderHistory";
import PickupRefundsDialog from "../features/refunds/PickupRefundsDialog";
import type { OrderRow } from "../types";
import { DataTable } from "@/components/ui/data-table";

/** Every order from every table and every Pickup, newest page first. A Pickup is refunded from here. */
const Orders = () => {
  const { rows, total, pageCount, pagination, setPagination, reload } = useOrderHistory();
  const [opened, setOpened] = useState<OrderRow | null>(null);
  const columns = useMemo(() => orderColumns(setOpened), []);

  return (
    <div>
      <Header title="Orders" description={total ? `${total} orders in total.` : "Every order the restaurant has taken."} />
      <DataTable
        columns={columns}
        data={rows}
        searchPlaceholder="Search orders"
        pageSize={ORDERS_PAGE_SIZE}
        manualPagination
        pageCount={pageCount}
        pagination={pagination}
        onPaginationChange={setPagination}
      />
      {opened?.pickupSessionId && (
        <PickupRefundsDialog
          sessionId={opened.pickupSessionId}
          title={String(opened.location)}
          onClose={() => setOpened(null)}
          onRefunded={reload}
        />
      )}
    </div>
  );
};

export default Orders;
