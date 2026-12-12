import { http, HttpResponse } from "msw";
import type { ImportDraftItem, MenuSource } from "../../features/menu/importDraft";
import { confirmCounts, importDrafts, menuItems, menuSourceSignature } from "../fixtures/menuImports";
import { apiPaths } from "./paths";

/**
 * Menu Import (plate-vista-api `menuImport.routes.js`). No draft is open by
 * default; starting one answers 202 with a `reading` draft of the sent sources.
 * Editing an item answers `importDrafts.ready` with that one change applied.
 */
export const menuImportHandlers = [
  http.get(apiPaths.menuItems, () => HttpResponse.json(menuItems)),
  http.post(apiPaths.menuImportSignature, () => HttpResponse.json(menuSourceSignature)),
  // The body is not read: jsdom's File never finishes streaming into a fetch body.
  http.post(apiPaths.cloudinaryUpload, () =>
    HttpResponse.json({
      secure_url: `https://res.cloudinary.com/demo/image/upload/v1/plate-vista/r1/imports/${crypto.randomUUID()}.jpg`,
    })
  ),
  http.post(apiPaths.menuImports, async ({ request }) => {
    const { sources } = (await request.json()) as { sources: MenuSource[] };
    return HttpResponse.json({ ...importDrafts.reading, sources }, { status: 202 });
  }),
  http.get(apiPaths.currentMenuImport, () =>
    HttpResponse.json({ code: "NOT_FOUND", message: "No menu import is open" }, { status: 404 })
  ),
  http.patch(apiPaths.menuImportItem, async ({ request, params }) => {
    const changes = (await request.json()) as Partial<ImportDraftItem>;
    const items = importDrafts.ready.items.map((item) => (item.id === params.itemId ? { ...item, ...changes } : item));
    return HttpResponse.json({ ...importDrafts.ready, items });
  }),
  http.post(apiPaths.confirmMenuImport, () => HttpResponse.json(confirmCounts)),
  http.delete(apiPaths.currentMenuImport, () => new HttpResponse(null, { status: 204 })),
];
