import { useLocation } from "react-router-dom";

/** Stands in for the table's own page, and says how the guest got there. */
const TableProbe = () => {
  const { search, state } = useLocation();
  return (
    <p>
      The table{search} {state?.showBill && "with the bill"}
    </p>
  );
};

export default TableProbe;
