import { Navigate, useParams } from "react-router-dom";
import { guestTablePath } from "../guest-ordering/guestTablePaths";
import { useTableVisit } from "./hooks/useTableVisit";
import TableCheckout from "./TableCheckout";

/** The Checkout for a guest who joined the table; anyone else joins it first, on the table's page. */
const TableCheckoutOrJoin = ({ slug, qrCode }: { slug: string; qrCode: string }) => {
  const visit = useTableVisit(slug, qrCode);
  return visit ? <TableCheckout session={visit} /> : <Navigate to={guestTablePath({ slug, qrCode })} replace />;
};

/** Where a guest pays their table's bill in the app, and comes back to from their bank or PayPal. */
const TableCheckoutPage = () => {
  const { slug = "", qrCode = "" } = useParams();

  // Keyed: nothing of one table may show on another's page.
  return <TableCheckoutOrJoin key={qrCode} slug={slug} qrCode={qrCode} />;
};

export default TableCheckoutPage;
