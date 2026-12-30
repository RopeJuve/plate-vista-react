import BarHeader from "../Components/BarComponents/BarHeader";
import CounterCheck from "../Components/BarComponents/CounterCheck";
import OrderPadLayout from "../Components/BarComponents/OrderPadLayout";
import { OrderProvider } from "../contexts/OrderContext";
import { PLACE_ORDER_LABEL } from "../features/guest-ordering/placeOrderStatus";
import { useCounterOrder } from "../features/pickup/hooks/useCounterOrder";

const NewOrderCheck = () => {
  const { name, setName, placeOrder } = useCounterOrder();
  return (
    <CounterCheck
      title="New order"
      name={name}
      onNameChange={setName}
      issue={placeOrder.cartIssue}
      action={PLACE_ORDER_LABEL.counter[placeOrder.phase]}
      canSend={placeOrder.canSend}
      disabled={!placeOrder.canPlace}
      onSubmit={placeOrder.place}
    />
  );
};

/** Taking an order at the counter, for a guest without a table. */
const CounterPage = () => (
  <OrderProvider>
    <OrderPadLayout header={<BarHeader back="pickups" />}>
      <NewOrderCheck />
    </OrderPadLayout>
  </OrderProvider>
);

export default CounterPage;
