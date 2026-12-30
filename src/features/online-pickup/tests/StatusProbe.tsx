import { useParams } from "react-router-dom";

/** Stands in for a Pickup's own page, and says whose it is. */
const StatusProbe = () => <p>Status of {useParams().pickupToken}</p>;

export default StatusProbe;
