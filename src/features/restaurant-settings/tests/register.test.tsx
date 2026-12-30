import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import App from "../../../App";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { server } from "../../../mocks/server";
import { clearTokens } from "../../../shared/api/tokens";

/** Opens /register and records what it sends; the answer has the shape of `POST /auth/register`. */
const openRegister = () => {
  const bodies: Record<string, unknown>[] = [];
  server.use(
    http.post("*/auth/register", async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      bodies.push(body);
      return HttpResponse.json(
        {
          message: "Registered",
          accessToken: "test-token",
          restaurant: { id: "r1", name: body.restaurantName, slug: body.slug },
          employee: { _id: "u1", employee: body.employee, position: "owner", role: "owner" },
        },
        { status: 201 }
      );
    }),
    http.get("*/auth/user", () => HttpResponse.json({ user: { _id: "u1", role: "owner" } })),
    http.get("*/statistics/*", () => HttpResponse.json([]))
  );
  window.history.pushState({}, "", "/register");
  render(
    <ContextProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ContextProvider>
  );
  return { bodies, user: userEvent.setup() };
};

const fillAndSend = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText("Restaurant name"), "Pizza Eck");
  await user.type(screen.getByLabelText("URL slug"), "pizza-eck");
  await user.type(screen.getByLabelText("Your name"), "Ada Eck");
  await user.type(screen.getByLabelText("Email"), "ada@eck.test");
  await user.type(screen.getByLabelText("Password"), "secret12");
  await user.click(screen.getByRole("button", { name: "Create restaurant" }));
};

afterEach(() => {
  clearTokens();
  localStorage.clear();
  sessionStorage.clear();
  window.history.pushState({}, "", "/");
});

describe("Registration", () => {
  it("starts on Restaurant and registers one", async () => {
    const { bodies, user } = openRegister();
    expect(await screen.findByRole("radio", { name: "Restaurant" }, { timeout: 5000 })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Imbiss" })).not.toBeChecked();

    await fillAndSend(user);
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({
      type: "restaurant",
      restaurantName: "Pizza Eck",
      slug: "pizza-eck",
      employee: "Ada Eck",
      email: "ada@eck.test",
      password: "secret12",
    });
  });

  it("registers an Imbiss, without talking about tables", async () => {
    const { bodies, user } = openRegister();
    expect(await screen.findByText(/Add tables, menu and staff next/, {}, { timeout: 5000 })).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Imbiss" }));
    expect(screen.queryByText(/Add tables/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\/t\//)).not.toBeInTheDocument();

    await fillAndSend(user);
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ type: "imbiss" });
  });
});
