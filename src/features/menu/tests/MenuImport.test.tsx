import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ToastProvider from "../../../Components/ToastProvider";
import { AuthProvider } from "../../../contexts/AuthContext";
import { draftWithDuplicates, draftWithNewCategories, importDrafts, menuItems } from "../../../mocks/fixtures/menuImports";
import type { DraftItemChanges, ImportDraft, ImportDraftItem } from "../importDraft";
import { apiPaths } from "../../../mocks/handlers/paths";
import {
  mockConfirmImportResponse,
  mockCurrentImportResponse,
  mockResponse,
  mockStartImportResponse,
} from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import Menu from "../../../pages/Menu";

// The category filter measures and scrolls its row, which jsdom cannot;
// Radix Select also uses pointer capture.
beforeEach(() => {
  Element.prototype.scrollIntoView ??= () => undefined;
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => undefined;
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
    expect(within(section).getByRole("heading", { name: "Import your menu from photos or files" })).toBeInTheDocument();
    const accepted = within(section).getByLabelText("Import menu").getAttribute("accept")?.split(",");
    expect(accepted).toEqual(expect.arrayContaining([".jpg", ".png", ".webp", ".heic", ".pdf", ".xlsx", ".csv"]));
  });
});

describe("Uploading menu files", () => {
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

  it("uploads a PDF and a spreadsheet alongside a photo, a spreadsheet as a raw file", async () => {
    const starts: { sources: unknown[] }[] = [];
    const uploads: string[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.url.startsWith("https://api.cloudinary.com/")) {
        uploads.push(request.url);
      }
    });
    server.use(
      http.post(apiPaths.menuImports, async ({ request }) => {
        const body = (await request.json()) as { sources: unknown[] };
        starts.push(body);
        return HttpResponse.json({ ...importDrafts.reading, sources: body.sources }, { status: 202 });
      })
    );
    const user = renderMenu();

    await user.upload(await screen.findByLabelText("Import menu"), [
      photo("IMG_0001.heic", "image/heic"),
      photo("menu.pdf", "application/pdf"),
      photo("drinks.csv", "text/csv"),
      photo("wine.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ]);

    expect(await screen.findByText("Reading your menu…")).toBeInTheDocument();
    server.events.removeAllListeners();
    expect(starts[0].sources).toEqual([
      expect.objectContaining({ kind: "photo", name: "IMG_0001.heic" }),
      expect.objectContaining({ kind: "pdf", name: "menu.pdf" }),
      expect.objectContaining({ kind: "spreadsheet", name: "drinks.csv" }),
      expect.objectContaining({ kind: "spreadsheet", name: "wine.xlsx" }),
    ]);
    expect([...uploads].sort()).toEqual([
      "https://api.cloudinary.com/v1_1/demo/image/upload",
      "https://api.cloudinary.com/v1_1/demo/image/upload",
      "https://api.cloudinary.com/v1_1/demo/raw/upload",
      "https://api.cloudinary.com/v1_1/demo/raw/upload",
    ]);
  });

  it("refuses wrong types, files over 10 MB and an 11th file before uploading anything, saying why for each", async () => {
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST") {
        requests.push(request.url);
      }
    });
    const user = renderMenu({ applyAccept: false });

    await user.upload(await screen.findByLabelText("Import menu"), [
      photo("menu.docx", "application/msword"),
      photo("huge.pdf", "application/pdf", 12 * 1024 * 1024),
      ...Array.from({ length: 9 }, (_, index) => photo(`page-${index + 3}.jpg`)),
    ]);

    const refused = await screen.findByRole("list", { name: "Files that cannot be imported" });
    server.events.removeAllListeners();
    expect(within(refused).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "menu.docx: choose a photo (JPG, PNG, WebP or HEIC), a PDF, or an XLSX or CSV spreadsheet",
      "huge.pdf: the file is 12 MB, a file can be at most 10 MB",
      "page-11.jpg: one import takes at most 10 files",
    ]);
    expect(requests).toEqual([]);
    expect(screen.queryByText("Reading your menu…")).not.toBeInTheDocument();
  });

  it("shows the API's reason when it refuses a file over its limits", async () => {
    mockStartImportResponse(400, {
      code: "MENU_SOURCE_TOO_LARGE",
      message: "menu.pdf has 31 pages; a PDF can have at most 30",
    });
    const user = renderMenu();

    await user.upload(await screen.findByLabelText("Import menu"), [photo("menu.pdf", "application/pdf")]);

    expect(await screen.findByRole("alert")).toHaveTextContent("menu.pdf has 31 pages; a PDF can have at most 30");
    expect(screen.queryByText("Reading your menu…")).not.toBeInTheDocument();
  });

  it("says a menu import is already open, and shows it to finish or discard", async () => {
    const user = renderMenu();
    const picker = await screen.findByLabelText("Import menu");
    mockStartImportResponse(409, {
      code: "IMPORT_DRAFT_OPEN",
      message: "A menu import is already open; discard it to start another",
    });
    mockCurrentImportResponse(200, importDrafts.ready);

    await user.upload(picker, [photo("page-1.jpg")]);

    expect(await within(importSection()).findByRole("alert")).toHaveTextContent(
      "A menu import is already open. Finish or discard it before you start a new one."
    );
    expect(await within(importSection()).findByDisplayValue("Schnitzel")).toBeInTheDocument();
    expect(screen.queryByText("Reading your menu…")).not.toBeInTheDocument();
  });

  it("says when today's menu imports are used up", async () => {
    mockStartImportResponse(429, { code: "RATE_LIMITED", message: "Too many requests" });
    const user = renderMenu();

    await user.upload(await screen.findByLabelText("Import menu"), [photo("page-1.jpg")]);

    expect(await within(importSection()).findByRole("alert")).toHaveTextContent(
      "You have reached today’s limit for menu imports. Try again tomorrow, or add items by hand."
    );
    expect(screen.queryByText("Reading your menu…")).not.toBeInTheDocument();
  });

  it("says when menu import is unavailable and the owner can add items by hand", async () => {
    mockStartImportResponse(503, { code: "INTERNAL", message: "Menu import is not configured" });
    const user = renderMenu();

    await user.upload(await screen.findByLabelText("Import menu"), [photo("page-1.jpg")]);

    expect(await within(importSection()).findByRole("alert")).toHaveTextContent(
      "Menu import is unavailable right now. Add items by hand, or try again later."
    );
    expect(screen.getByRole("button", { name: "Add New Item" })).toBeEnabled();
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

    expect(await screen.findByDisplayValue("Schnitzel")).toBeInTheDocument();
    expect(screen.queryByText("Reading your menu…")).not.toBeInTheDocument();
  });
});

describe("A ready Import Draft", () => {
  it("lists the items grouped by category with title, price and description", async () => {
    mockCurrentImportResponse(200, importDrafts.ready);
    renderMenu();

    const mains = await screen.findByRole("list", { name: "Mains" });
    expect(within(mains).getByRole("textbox", { name: "Title of Schnitzel" })).toHaveValue("Schnitzel");
    expect(within(mains).getByRole("textbox", { name: "Price of Schnitzel" })).toHaveValue("14,90");
    expect(within(mains).getByRole("textbox", { name: "Description of Schnitzel" })).toHaveValue("Mit Pommes und Salat");

    const drinks = screen.getByRole("list", { name: "Drinks" });
    const fields = (item: HTMLElement) => within(item).getAllByRole("textbox").map((field) => (field as HTMLInputElement).value);
    expect(within(drinks).getAllByRole("listitem").map(fields)).toEqual([
      ["Pils 0,3 l", "3,50", ""],
      ["Pils 0,5 l", "4,80", ""],
    ]);

    const rest = screen.getByRole("list", { name: "No category yet" });
    expect(within(rest).getByDisplayValue("Tagessuppe")).toBeInTheDocument();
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
    expect(screen.getByDisplayValue("Schnitzel")).toBeInTheDocument();

    await user.click(within(importSection()).getByRole("button", { name: "Discard import" }));

    await waitFor(() => expect(deletes).toHaveLength(1));
    await waitFor(() => expect(screen.queryByDisplayValue("Schnitzel")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Import menu")).toBeInTheDocument();
  });
});

/** An item as the API saves an edit: a chosen duplicate action keeps the match it is for. */
const withChanges = (item: ImportDraftItem, { duplicate, ...changes }: DraftItemChanges): ImportDraftItem => ({
  ...item,
  ...changes,
  duplicate: duplicate && item.duplicate ? { ...item.duplicate, ...duplicate } : item.duplicate,
});

/**
 * Answers `GET /menu-imports/current` with `draft` and applies every
 * `PATCH /menu-imports/current/items/:itemId` and
 * `PATCH /menu-imports/current/categories/:categoryId` to it, as the API does.
 * Returns the bodies of the edits, by item or category id.
 */
const serveDraft = (draft: ImportDraft) => {
  let current = draft;
  const edits: Array<[string, Record<string, unknown>]> = [];
  server.use(
    http.get(apiPaths.currentMenuImport, () => HttpResponse.json(current)),
    http.patch(apiPaths.menuImportItem, async ({ request, params }) => {
      const changes = (await request.json()) as Record<string, unknown>;
      edits.push([String(params.itemId), changes]);
      current = {
        ...current,
        items: current.items.map((item) =>
          item.id === params.itemId ? withChanges(item, changes as DraftItemChanges) : item
        ),
      };
      return HttpResponse.json(current);
    }),
    http.patch(apiPaths.menuImportCategory, async ({ request, params }) => {
      const changes = (await request.json()) as Record<string, unknown>;
      edits.push([String(params.categoryId), changes]);
      current = {
        ...current,
        proposedCategories: current.proposedCategories.map((category) =>
          category.id === params.categoryId ? { ...category, ...changes, confirmed: true } : category
        ),
      };
      return HttpResponse.json(current);
    })
  );
  return edits;
};

/** Renders the menu and waits for the draft's items to sit under the restaurant's categories. */
const renderReview = async () => {
  const user = renderMenu();
  await screen.findByRole("list", { name: "Mains" });
  return user;
};

const row = (title: string) =>
  within(importSection())
    .getAllByRole("listitem")
    .find((item) => within(item).queryByDisplayValue(title))!;

describe("Reviewing an Import Draft", () => {
  it("saves a corrected title and description as soon as the owner leaves the field", async () => {
    const edits = serveDraft(importDrafts.ready);
    const user = await renderReview();

    const title = await screen.findByRole("textbox", { name: "Title of Schnitzel" });
    await user.clear(title);
    await user.type(title, "Wiener Schnitzel");
    await user.tab();
    await waitFor(() => expect(edits).toEqual([["draft-item-schnitzel", { title: "Wiener Schnitzel" }]]));

    const description = screen.getByRole("textbox", { name: "Description of Wiener Schnitzel" });
    await user.clear(description);
    await user.tab();
    await waitFor(() => expect(edits).toHaveLength(2));
    expect(edits[1]).toEqual(["draft-item-schnitzel", { description: null }]);
  });

  it("does not save a field the owner only passed through", async () => {
    const edits = serveDraft(importDrafts.ready);
    const user = await renderReview();

    await user.click(await screen.findByRole("textbox", { name: "Title of Schnitzel" }));
    await user.tab();
    await user.tab();

    expect(edits).toEqual([]);
  });

  it("accepts a price with a comma or a point and saves it in cents", async () => {
    const edits = serveDraft(importDrafts.ready);
    const user = await renderReview();

    const pils = await screen.findByRole("textbox", { name: "Price of Pils 0,3 l" });
    expect(pils).toHaveValue("3,50");
    await user.clear(pils);
    await user.type(pils, "3.80{Enter}");
    await waitFor(() => expect(edits).toEqual([["draft-item-pils-03", { priceCents: 380 }]]));

    const soup = screen.getByRole("textbox", { name: "Price of Tagessuppe" });
    await user.type(soup, "4,50");
    await user.tab();
    await waitFor(() => expect(edits).toHaveLength(2));
    expect(edits[1]).toEqual(["draft-item-soup", { priceCents: 450 }]);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Price of Tagessuppe" })).toHaveValue("4,50"));
  });

  it("explains a price it cannot read and does not save it", async () => {
    const edits = serveDraft(importDrafts.ready);
    const user = await renderReview();

    const pils = await screen.findByRole("textbox", { name: "Price of Pils 0,3 l" });
    await user.clear(pils);
    await user.type(pils, "free");
    await user.tab();

    expect(pils).toHaveAccessibleDescription("Enter a price like 4,50");
    expect(pils).toBeInvalid();
    expect(edits).toEqual([]);
  });

  it("shows the API's reason when a change is not saved", async () => {
    mockCurrentImportResponse(200, importDrafts.ready);
    mockResponse("patch", "menuImportItem", 400, { code: "VALIDATION", message: "Title is too long" });
    const user = await renderReview();

    const title = await screen.findByRole("textbox", { name: "Title of Schnitzel" });
    await user.type(title, "!");
    await user.tab();

    expect(await screen.findByText("Title is too long")).toBeInTheDocument();
  });

  it("moves an item to another category", async () => {
    const edits = serveDraft(importDrafts.ready);
    const user = await renderReview();

    await user.click(await screen.findByRole("combobox", { name: "Category of Tagessuppe" }));
    await user.click(await screen.findByRole("option", { name: "Mains" }));

    await waitFor(() => expect(edits).toEqual([["draft-item-soup", { categoryId: "cat-mains" }]]));
    const mains = await screen.findByRole("list", { name: "Mains" });
    await waitFor(() => expect(within(mains).getByDisplayValue("Tagessuppe")).toBeInTheDocument());
    expect(screen.queryByRole("list", { name: "No category yet" })).not.toBeInTheDocument();
  });

  it("leaves an item out and includes it again", async () => {
    const edits = serveDraft(importDrafts.ready);
    const user = await renderReview();

    await user.click(within(await waitFor(() => row("Pils 0,5 l"))).getByRole("button", { name: "Leave out" }));
    await waitFor(() => expect(edits).toEqual([["draft-item-pils-05", { included: false }]]));
    expect(await within(row("Pils 0,5 l")).findByText("Left out")).toBeInTheDocument();

    await user.click(within(row("Pils 0,5 l")).getByRole("button", { name: "Include again" }));
    await waitFor(() => expect(edits).toHaveLength(2));
    expect(edits[1]).toEqual(["draft-item-pils-05", { included: true }]);
    await waitFor(() => expect(within(row("Pils 0,5 l")).queryByText("Left out")).not.toBeInTheDocument());
  });

  it("flags an item without a price and keeps Confirm disabled, saying why, until it has one", async () => {
    serveDraft(importDrafts.ready);
    const user = await renderReview();

    const confirm = await within(await screen.findByRole("region", { name: "Menu import" })).findByRole("button", {
      name: "Confirm import",
    });
    expect(within(row("Tagessuppe")).getByText("No price")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Price of Tagessuppe" })).toBeInvalid();
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAccessibleDescription("Tagessuppe has no price: add one or leave it out.");

    await user.type(screen.getByRole("textbox", { name: "Price of Tagessuppe" }), "5{Enter}");

    await waitFor(() => expect(confirm).toBeEnabled());
    expect(within(row("Tagessuppe")).queryByText("No price")).not.toBeInTheDocument();
    expect(screen.queryByText(/has no price/)).not.toBeInTheDocument();
  });

  it("lets the draft be confirmed once the item without a price is left out", async () => {
    serveDraft(importDrafts.ready);
    const user = await renderReview();

    const confirm = await within(await screen.findByRole("region", { name: "Menu import" })).findByRole("button", {
      name: "Confirm import",
    });
    expect(confirm).toBeDisabled();

    await user.click(within(row("Tagessuppe")).getByRole("button", { name: "Leave out" }));

    await waitFor(() => expect(confirm).toBeEnabled());
    expect(within(row("Tagessuppe")).queryByText("No price")).not.toBeInTheDocument();
  });
});

const newCategories = () => within(importSection()).getByRole("list", { name: "New categories" });

const proposal = (name: string) =>
  within(newCategories())
    .getAllByRole("listitem")
    .find((entry) => within(entry).queryByDisplayValue(name))!;

const confirmButton = async () =>
  within(await screen.findByRole("region", { name: "Menu import" })).findByRole("button", { name: "Confirm import" });

/** Renders the menu and waits for the draft's proposed categories. */
const renderNewCategories = async () => {
  const user = renderMenu();
  await screen.findByRole("list", { name: "New categories" });
  return user;
};

describe("Items already on the menu", () => {
  it("flags an item already on the menu and skips it by default", async () => {
    serveDraft(draftWithDuplicates);
    await renderReview();

    const cola = row("Cola");
    expect(within(cola).getByText("Already on the menu")).toBeInTheDocument();
    expect(within(cola).getByRole("radio", { name: "Skip" })).toBeChecked();
    expect(within(cola).getByRole("radio", { name: "Update" })).not.toBeChecked();
    expect(within(row("Schnitzel")).queryByText("Already on the menu")).not.toBeInTheDocument();
    expect(within(row("Schnitzel")).queryByRole("radio")).not.toBeInTheDocument();
  });

  it("saves updating the menu item instead, and skipping it again", async () => {
    const edits = serveDraft(draftWithDuplicates);
    const user = await renderReview();

    await user.click(within(row("Cola")).getByRole("radio", { name: "Update" }));

    await waitFor(() => expect(edits).toEqual([["draft-item-cola", { duplicate: { action: "update" } }]]));
    await waitFor(() => expect(within(row("Cola")).getByRole("radio", { name: "Update" })).toBeChecked());

    await user.click(within(row("Cola")).getByRole("radio", { name: "Skip" }));

    await waitFor(() => expect(edits).toHaveLength(2));
    expect(edits[1]).toEqual(["draft-item-cola", { duplicate: { action: "skip" } }]);
    await waitFor(() => expect(within(row("Cola")).getByRole("radio", { name: "Skip" })).toBeChecked());
  });

  it("labels an item that matches one removed from the menu as brought back", async () => {
    serveDraft(draftWithDuplicates);
    await renderReview();

    const schorle = row("Apfelschorle");
    expect(within(schorle).getByText("Removed from the menu: confirming brings it back")).toBeInTheDocument();
    expect(within(schorle).queryByText("Already on the menu")).not.toBeInTheDocument();
    expect(within(schorle).queryByRole("radio")).not.toBeInTheDocument();
  });
});

describe("New categories an Import Draft proposes", () => {
  it("shows each one with its suggested station and VAT rate, waiting to be confirmed", async () => {
    serveDraft(draftWithNewCategories);
    await renderNewCategories();

    const desserts = proposal("Desserts");
    expect(within(desserts).getByRole("textbox", { name: "Name of new category Desserts" })).toHaveValue("Desserts");
    expect(within(desserts).getByRole("combobox", { name: "Station for Desserts" })).toHaveTextContent("Kitchen");
    expect(within(desserts).getByRole("combobox", { name: "VAT rate for Desserts" })).toHaveTextContent("Food, 7 %");
    expect(within(desserts).getByText("Needs confirming")).toBeInTheDocument();

    const wine = proposal("Wine");
    expect(within(wine).getByRole("combobox", { name: "Station for Wine" })).toHaveTextContent("Bar");
    expect(within(wine).getByRole("combobox", { name: "VAT rate for Wine" })).toHaveTextContent("Drinks, 19 %");
    expect(within(wine).getByText("No items: it will not be added")).toBeInTheDocument();

    const dessertItems = within(importSection()).getByRole("list", { name: "Desserts" });
    expect(within(dessertItems).getByDisplayValue("Tiramisu")).toBeInTheDocument();
  });

  it("keeps Confirm import disabled, saying why, until a used new category is confirmed as suggested", async () => {
    const edits = serveDraft(draftWithNewCategories);
    const user = await renderNewCategories();

    const confirm = await confirmButton();
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAccessibleDescription("Confirm the new category Desserts: check its station and VAT rate.");

    await user.click(within(proposal("Desserts")).getByRole("button", { name: "Confirm Desserts" }));

    await waitFor(() => expect(edits).toEqual([["new-desserts", {}]]));
    expect(await within(proposal("Desserts")).findByText("Confirmed")).toBeInTheDocument();
    expect(within(proposal("Desserts")).queryByRole("button", { name: "Confirm Desserts" })).not.toBeInTheDocument();
    await waitFor(() => expect(confirm).toBeEnabled());
  });

  it("saves a changed station and VAT rate, which confirms the category", async () => {
    const edits = serveDraft(draftWithNewCategories);
    const user = await renderNewCategories();

    await user.click(within(proposal("Desserts")).getByRole("combobox", { name: "Station for Desserts" }));
    await user.click(await screen.findByRole("option", { name: "Bar" }));
    await waitFor(() => expect(edits).toEqual([["new-desserts", { station: "bar" }]]));

    await user.click(within(proposal("Desserts")).getByRole("combobox", { name: "VAT rate for Desserts" }));
    await user.click(await screen.findByRole("option", { name: "Drinks, 19 %" }));
    await waitFor(() => expect(edits).toHaveLength(2));
    expect(edits[1]).toEqual(["new-desserts", { vatRate: "NORMAL" }]);

    expect(await within(proposal("Desserts")).findByText("Confirmed")).toBeInTheDocument();
    expect(within(proposal("Desserts")).getByRole("combobox", { name: "Station for Desserts" })).toHaveTextContent("Bar");
    await waitFor(async () => expect(await confirmButton()).toBeEnabled());
  });

  it("renames a new category, and its items are listed under the new name", async () => {
    const edits = serveDraft(draftWithNewCategories);
    const user = await renderNewCategories();

    const name = within(proposal("Desserts")).getByRole("textbox", { name: "Name of new category Desserts" });
    await user.clear(name);
    await user.type(name, "Nachspeisen{Enter}");

    await waitFor(() => expect(edits).toEqual([["new-desserts", { name: "Nachspeisen" }]]));
    const renamed = await within(importSection()).findByRole("list", { name: "Nachspeisen" });
    expect(within(renamed).getByDisplayValue("Tiramisu")).toBeInTheDocument();
    expect(within(proposal("Nachspeisen")).getByText("Confirmed")).toBeInTheDocument();
  });

  it("does not save an empty name", async () => {
    const edits = serveDraft(draftWithNewCategories);
    const user = await renderNewCategories();

    const name = within(proposal("Desserts")).getByRole("textbox", { name: "Name of new category Desserts" });
    await user.clear(name);
    await user.tab();

    expect(name).toHaveAccessibleDescription("Add a name");
    expect(edits).toEqual([]);
  });

  it("shows the API's reason when a name is already taken", async () => {
    serveDraft(draftWithNewCategories);
    mockResponse("patch", "menuImportCategory", 409, {
      code: "VALIDATION",
      message: "A category with this name already exists",
    });
    const user = await renderNewCategories();

    const desserts = proposal("Desserts");
    const name = within(desserts).getByRole("textbox", { name: "Name of new category Desserts" });
    await user.clear(name);
    await user.type(name, "Mains{Enter}");

    expect(await screen.findByText("A category with this name already exists")).toBeInTheDocument();
    expect(within(desserts).getByText("Needs confirming")).toBeInTheDocument();
  });

  it("moves an item into a new category, which then has to be confirmed too", async () => {
    const edits = serveDraft(draftWithNewCategories);
    const user = await renderNewCategories();

    await user.click(within(importSection()).getByRole("combobox", { name: "Category of Schnitzel" }));
    await user.click(await screen.findByRole("option", { name: "Wine (new)" }));

    await waitFor(() => expect(edits).toEqual([["draft-item-schnitzel", { categoryId: "new-wine" }]]));
    const wineItems = await within(importSection()).findByRole("list", { name: "Wine" });
    expect(within(wineItems).getByDisplayValue("Schnitzel")).toBeInTheDocument();
    expect(within(proposal("Wine")).getByText("Needs confirming")).toBeInTheDocument();
    expect(await confirmButton()).toHaveAccessibleDescription(
      "Confirm the 2 new categories: check their station and VAT rate."
    );
  });

  it("lets the draft be confirmed once no included item is in the unconfirmed category", async () => {
    serveDraft(draftWithNewCategories);
    const user = await renderNewCategories();

    const confirm = await confirmButton();
    expect(confirm).toBeDisabled();

    await user.click(within(row("Tiramisu")).getByRole("button", { name: "Leave out" }));

    await waitFor(() => expect(confirm).toBeEnabled());
    expect(within(proposal("Desserts")).getByText("No items: it will not be added")).toBeInTheDocument();
  });
});

/** `importDrafts.ready` with a price on the soup, so it can be confirmed. */
const pricedDraft: ImportDraft = {
  ...importDrafts.ready,
  items: importDrafts.ready.items.map((item) => ({ ...item, priceCents: item.priceCents ?? 450 })),
};

describe("Confirming a ready Import Draft", () => {
  it("adds the items to the menu and says how many were added, updated and skipped", async () => {
    mockCurrentImportResponse(200, pricedDraft);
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

  it("says how many items were updated and brought back", async () => {
    mockCurrentImportResponse(200, draftWithDuplicates);
    mockConfirmImportResponse(200, { added: 1, updated: 1, restored: 1, skipped: 0 });
    const user = renderMenu();

    await user.click(await within(await screen.findByRole("region", { name: "Menu import" })).findByRole("button", { name: "Confirm import" }));

    expect(await within(importSection()).findByText("1 added, 1 updated, 1 restored, 0 skipped")).toBeInTheDocument();
  });

  it("explains a failed confirm and keeps the draft to try again", async () => {
    mockCurrentImportResponse(200, pricedDraft);
    mockConfirmImportResponse(400, {
      code: "VALIDATION",
      message: "Some items cannot be added to the menu yet",
    });
    const user = renderMenu();

    await user.click(await within(await screen.findByRole("region", { name: "Menu import" })).findByRole("button", { name: "Confirm import" }));

    expect(await within(importSection()).findByRole("alert")).toHaveTextContent(
      "Some items cannot be added to the menu yet"
    );
    expect(within(importSection()).getByDisplayValue("Schnitzel")).toBeInTheDocument();
    expect(within(importSection()).getByRole("button", { name: "Confirm import" })).toBeEnabled();
  });
});

describe("A failed Import Draft", () => {
  it("says no menu items were found and lets the owner try again", async () => {
    mockCurrentImportResponse(200, importDrafts.failed);
    renderMenu();

    expect(await screen.findByText("We couldn’t find any menu items in these files.")).toBeInTheDocument();
    expect(screen.getByLabelText("Import menu")).toBeInTheDocument();
  });

  it("starts a new import after a failed one", async () => {
    mockResponse("get", "menuItems", 200, []);
    mockCurrentImportResponse(200, importDrafts.failed);
    const user = renderMenu();

    expect(await screen.findByText("We couldn’t find any menu items in these files.")).toBeInTheDocument();
    await user.upload(screen.getByLabelText("Import menu"), [photo("page-1.jpg")]);

    expect(await screen.findByText("Reading your menu…")).toBeInTheDocument();
    expect(screen.queryByText("We couldn’t find any menu items in these files.")).not.toBeInTheDocument();
  });
});
