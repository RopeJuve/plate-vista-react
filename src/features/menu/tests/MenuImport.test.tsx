import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ToastProvider from "../../../Components/ToastProvider";
import { AuthProvider } from "../../../contexts/AuthContext";
import { importDrafts, menuItems } from "../../../mocks/fixtures/menuImports";
import { apiPaths } from "../../../mocks/handlers/paths";
import {
  mockConfirmImportResponse,
  mockCurrentImportResponse,
  mockResponse,
  mockStartImportResponse,
} from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import Menu from "../../../pages/Menu";

// The category filter measures and scrolls its row, which jsdom cannot.
beforeEach(() => {
  Element.prototype.scrollIntoView ??= () => undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const renderMenu = (options: Parameters<typeof userEvent.setup>[0] = {}) => {
  const user = userEvent.setup(options);
  render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter>
          <Menu />
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>
  );
  return user;
};

const photo = (name: string, type = "image/jpeg", size = 1024) => {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
};

/** Where the signed upload puts a Menu Source. */
const uploaded = /^https:\/\/res\.cloudinary\.com\/demo\/image\/upload\/v1\/plate-vista\/r1\/imports\//;

const importSection = () => screen.getByRole("region", { name: "Menu import" });

describe("Menu import entry points", () => {
  it("offers Import menu on a menu that has items", async () => {
    renderMenu();

    expect(await screen.findByText("Cola")).toBeInTheDocument();
    expect(await screen.findByLabelText("Import menu")).toHaveAttribute("multiple");
  });

  it("makes importing the main call to action while the menu is empty", async () => {
    mockResponse("get", "menuItems", 200, []);
    renderMenu();

    const section = await screen.findByRole("region", { name: "Menu import" });
    expect(within(section).getByRole("heading", { name: "Import your menu from photos" })).toBeInTheDocument();
    expect(within(section).getByLabelText("Import menu")).toHaveAttribute(
      "accept",
      "image/jpeg,image/png,image/webp"
    );
  });
});

describe("Uploading menu photos", () => {
  it("uploads several photos with the signed upload and shows that the menu is being read", async () => {
    const starts: unknown[] = [];
    server.use(
      http.post(apiPaths.menuImports, async ({ request }) => {
        const body = (await request.json()) as { sources: unknown[] };
        starts.push(body);
        return HttpResponse.json({ ...importDrafts.reading, sources: body.sources }, { status: 202 });
      })
    );
    const user = renderMenu();

    await user.upload(await screen.findByLabelText("Import menu"), [
      photo("page-1.jpg", "image/jpeg", 2048),
      photo("drinks.png", "image/png", 4096),
    ]);

    expect(await screen.findByText("Reading your menu…")).toBeInTheDocument();
    expect(starts).toEqual([
      {
        sources: [
          {
            url: expect.stringMatching(uploaded),
            kind: "photo",
            bytes: 2048,
            name: "page-1.jpg",
          },
          {
            url: expect.stringMatching(uploaded),
            kind: "photo",
            bytes: 4096,
            name: "drinks.png",
          },
        ],
      },
    ]);
  });

  it("refuses a file that is not a JPG, PNG or WebP photo before uploading anything", async () => {
    const starts: unknown[] = [];
    server.use(
      http.post(apiPaths.menuImports, () => {
        starts.push(true);
        return HttpResponse.json(importDrafts.reading, { status: 202 });
      })
    );
    const user = renderMenu({ applyAccept: false });

    await user.upload(await screen.findByLabelText("Import menu"), [
      photo("page-1.jpg"),
      photo("menu.pdf", "application/pdf"),
    ]);

    expect(await screen.findByText("menu.pdf: use a JPG, PNG or WebP photo")).toBeInTheDocument();
    expect(starts).toEqual([]);
    expect(screen.queryByText("Reading your menu…")).not.toBeInTheDocument();
  });

  it("explains why the API refused to start the import", async () => {
    mockStartImportResponse(409, {
      code: "IMPORT_DRAFT_OPEN",
      message: "A menu import is already open; discard it to start another",
    });
    const user = renderMenu();

    await user.upload(await screen.findByLabelText("Import menu"), [photo("page-1.jpg")]);

    expect(await screen.findByText("A menu import is already open; discard it to start another")).toBeInTheDocument();
    expect(screen.queryByText("Reading your menu…")).not.toBeInTheDocument();
  });
});

describe("An Import Draft being read", () => {
  it("shows the draft still being read when the owner comes back, and the items once it is ready", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let draft = importDrafts.reading;
    server.use(http.get(apiPaths.currentMenuImport, () => HttpResponse.json(draft)));
    renderMenu({ advanceTimers: vi.advanceTimersByTime });

    expect(await screen.findByText("Reading your menu…")).toBeInTheDocument();

    draft = importDrafts.ready;
    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(await screen.findByText("Schnitzel")).toBeInTheDocument();
    expect(screen.queryByText("Reading your menu…")).not.toBeInTheDocument();
  });
});

describe("A ready Import Draft", () => {
  it("lists the items grouped by category with title, price and description", async () => {
    mockCurrentImportResponse(200, importDrafts.ready);
    renderMenu();

    const mains = await screen.findByRole("list", { name: "Mains" });
    expect(within(mains).getByText("Schnitzel")).toBeInTheDocument();
    expect(within(mains).getByText(/14,90\s€/)).toBeInTheDocument();
    expect(within(mains).getByText("Mit Pommes und Salat")).toBeInTheDocument();

    const drinks = screen.getByRole("list", { name: "Drinks" });
    expect(within(drinks).getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Pils 0,3 l.*3,50\s€/),
      expect.stringMatching(/Pils 0,5 l.*4,80\s€/),
    ]);

    const rest = screen.getByRole("list", { name: "No category yet" });
    expect(within(rest).getByText("Tagessuppe")).toBeInTheDocument();
    expect(within(rest).getByText("No price")).toBeInTheDocument();
  });

  it("is discarded after a confirmation, returning to the empty import state", async () => {
    mockCurrentImportResponse(200, importDrafts.ready);
    const deletes: string[] = [];
    server.use(
      http.delete(apiPaths.currentMenuImport, ({ request }) => {
        deletes.push(request.url);
        return new HttpResponse(null, { status: 204 });
      })
    );
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    const user = renderMenu();

    await user.click(await within(await screen.findByRole("region", { name: "Menu import" })).findByRole("button", { name: "Discard import" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(deletes).toEqual([]);
    expect(screen.getByText("Schnitzel")).toBeInTheDocument();

    await user.click(within(importSection()).getByRole("button", { name: "Discard import" }));

    await waitFor(() => expect(deletes).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText("Schnitzel")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Import menu")).toBeInTheDocument();
  });
});

describe("Confirming a ready Import Draft", () => {
  it("adds the items to the menu and says how many were added, updated and skipped", async () => {
    mockCurrentImportResponse(200, importDrafts.ready);
    let confirmed = false;
    server.use(
      http.post(apiPaths.confirmMenuImport, () => {
        confirmed = true;
        return HttpResponse.json({ added: 3, updated: 1, restored: 0, skipped: 0 });
      }),
      http.get(apiPaths.menuItems, () =>
        HttpResponse.json(
          confirmed
            ? [
                ...menuItems,
                { _id: "item-schnitzel", title: "Schnitzel", priceCents: 1490, categoryId: "cat-mains", category: "Mains" },
              ]
            : menuItems
        )
      )
    );
    const user = renderMenu();

    await user.click(await within(await screen.findByRole("region", { name: "Menu import" })).findByRole("button", { name: "Confirm import" }));

    expect(await within(importSection()).findByText("3 added, 1 updated, 0 skipped")).toBeInTheDocument();
    expect(within(importSection()).queryByRole("list", { name: "Mains" })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByRole("article").map((card) => card.textContent)).toContainEqual(
        expect.stringContaining("Schnitzel")
      )
    );
    expect(screen.getByText("2 items on the menu.")).toBeInTheDocument();
  });

  it("explains a failed confirm and keeps the draft to try again", async () => {
    mockCurrentImportResponse(200, importDrafts.ready);
    mockConfirmImportResponse(400, {
      code: "VALIDATION",
      message: "Some items cannot be added to the menu yet",
    });
    const user = renderMenu();

    await user.click(await within(await screen.findByRole("region", { name: "Menu import" })).findByRole("button", { name: "Confirm import" }));

    expect(await within(importSection()).findByRole("alert")).toHaveTextContent(
      "Some items cannot be added to the menu yet"
    );
    expect(within(importSection()).getByText("Schnitzel")).toBeInTheDocument();
    expect(within(importSection()).getByRole("button", { name: "Confirm import" })).toBeEnabled();
  });
});

describe("A failed Import Draft", () => {
  it("says the menu could not be read and lets the owner try again", async () => {
    mockCurrentImportResponse(200, importDrafts.failed);
    renderMenu();

    expect(await screen.findByText("We couldn’t read a menu from these photos.")).toBeInTheDocument();
    expect(screen.getByLabelText("Import menu")).toBeInTheDocument();
  });
});
