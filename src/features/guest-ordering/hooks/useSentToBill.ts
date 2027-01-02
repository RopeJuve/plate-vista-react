import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { showsBill } from "../guestTablePaths";

/**
 * Whether the guest was sent here to see their bill (`SHOW_BILL`), as on the way back from paying. The
 * browser keeps that with the page, also over a reload, so it is taken off once it is read.
 */
export const useSentToBill = () => {
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const [sentToBill] = useState(() => showsBill(state));
  const isSet = showsBill(state);

  useEffect(() => {
    if (isSet) {
      navigate({ pathname, search, hash }, { replace: true, state: null });
    }
  }, [hash, isSet, navigate, pathname, search]);

  return sentToBill;
};
