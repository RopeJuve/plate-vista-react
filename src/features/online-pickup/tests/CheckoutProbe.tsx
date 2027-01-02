import { useParams } from "react-router-dom";

/** Stands in for a Pickup's Checkout page, and says whose it is. */
const CheckoutProbe = () => <p>Checkout of {useParams().pickupToken}</p>;

export default CheckoutProbe;
