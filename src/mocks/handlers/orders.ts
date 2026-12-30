import { http, HttpResponse } from "msw";
import { orderHistory } from "../fixtures/orders";
import { apiPaths } from "./paths";

export const orderHandlers = [http.get(apiPaths.orders, () => HttpResponse.json(orderHistory))];
