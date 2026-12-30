import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import ToastProvider from "../../../Components/ToastProvider";
import { pickupBoards, pickupMenu } from "../../../mocks/fixtures/pickups";
import { restaurantSettings } from "../../../mocks/fixtures/restaurantSettings";
import { mockRestaurantSettings, mockStaffBoardResponse } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import BarRoutes from "../../../pages/BarRoutes";
// The routes load these lazily; loaded up front, the first test does not wait for them.
import "../../../pages/BarPageTableView";
import "../../../pages/CounterPage";
import "../../../pages/EditCounterOrderPage";
import "../../../pages/PickupPage";
import type { RestaurantSettings } from "../../../shared/restaurant-settings/restaurantSettings";
import type { StaffBoard } from "../../../shared/realtime/protocol";
import { saveTokens } from "../../../shared/api/tokens";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";
import SignedInAs from "../../../test/SignedInAs";

/** The staff screens under /bar as the app routes them, for someone who works at the bar; `role` says what else they are. */
export const renderBar = ({
  path = "/bar",
  board = pickupBoards.none,
  settings = restaurantSettings.imbiss,
  role = "bar",
}: { path?: string; board?: StaffBoard; settings?: RestaurantSettings; role?: string } = {}) => {
  saveTokens({ accessToken: "staff-token" });
  mockRestaurantSettings(settings);
  mockStaffBoardResponse(200, board);
  server.use(
    http.get("*/menu-items", () => HttpResponse.json(pickupMenu)),
    http.get("*/menu-items/category", () => HttpResponse.json(["Pizza", "Drinks"]))
  );
  const realtime = createMockRealtime();
  const user = userEvent.setup();
  render(
    <ToastProvider>
      <RealtimeTestProviders realtime={realtime} path={path}>
        <SignedInAs role={role} position="bar">
          <Routes>
            <Route path="/bar/*" element={<BarRoutes />} />
          </Routes>
        </SignedInAs>
      </RealtimeTestProviders>
    </ToastProvider>
  );
  return { user, realtime };
};
