import { useParams } from "react-router-dom";
import { OrderProvider } from "../contexts/OrderContext";
import BarHeader from "../Components/BarComponents/BarHeader";
import OrderDetails from "../Components/BarComponents/OrderDetails";
import OrderPadLayout from "../Components/BarComponents/OrderPadLayout";

const BarPage = () => {
  const { tableId = "" } = useParams();
  return (
    // The order pad belongs to the open table: `key` discards it on every table
    // change so lines never follow the waiter to the next table.
    <OrderProvider key={tableId}>
      <OrderPadLayout header={<BarHeader />}>
        <OrderDetails />
      </OrderPadLayout>
    </OrderProvider>
  );
};

export default BarPage;
