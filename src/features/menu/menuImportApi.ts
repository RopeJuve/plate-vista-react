import api from "../../services/api";
import type { ConfirmCounts, DraftItemChanges, ImportDraft, MenuSource, ProposedCategoryChanges } from "./importDraft";
import { menuSourceKind, type MenuSourceKind } from "./menuSourceFiles";

/** What the browser needs to upload one Menu Source straight to Cloudinary. */
export type MenuSourceSignature = {
  cloudName: string;
  apiKey: string;
  folder: string;
  timestamp: number;
  allowedFormats: string;
  maxBytes: number;
  signature: string;
};

const quiet = { skipErrorToast: true };

export const fetchMenuSourceSignature = async () =>
  (await api.post<MenuSourceSignature>("/menu-imports/upload-signature", undefined, quiet)).data;

/** Cloudinary keeps photos and PDFs as images; a spreadsheet goes up as a raw file. */
const RESOURCE_TYPES: Record<MenuSourceKind, "image" | "raw"> = { photo: "image", pdf: "image", spreadsheet: "raw" };

/** Uploads one file with the signature; resolves to the Menu Source the API takes. */
export const uploadMenuSource = async (file: File, signature: MenuSourceSignature): Promise<MenuSource> => {
  const kind = menuSourceKind(file);
  if (!kind) {
    throw new Error(`${file.name} is not a file a menu import can read`);
  }
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("signature", signature.signature);
  form.append("folder", signature.folder);
  form.append("allowed_formats", signature.allowedFormats);
  const url = `https://api.cloudinary.com/v1_1/${signature.cloudName}/${RESOURCE_TYPES[kind]}/upload`;
  const response = await fetch(url, {
    method: "POST",
    body: form,
  });
  const body = (await response.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!response.ok || !body.secure_url) {
    throw new Error(body.error?.message || `${file.name} could not be uploaded`);
  }
  return { url: body.secure_url, kind, bytes: file.size, name: file.name };
};

/** Answers at once with a `reading` draft; the API reads the files in the background. */
export const startMenuImport = async (sources: MenuSource[]) =>
  (await api.post<ImportDraft>("/menu-imports", { sources }, quiet)).data;

/** The open draft (or the last failed one), or null when there is none. */
export const fetchCurrentDraft = async (): Promise<ImportDraft | null> => {
  try {
    return (await api.get<ImportDraft>("/menu-imports/current", quiet)).data;
  } catch (error) {
    if ((error as { response?: { status?: number } }).response?.status === 404) {
      return null;
    }
    throw error;
  }
};

export const discardCurrentDraft = async () => {
  await api.delete("/menu-imports/current", quiet);
};

/** Adds the `ready` draft's items to the menu in one go; on any error the menu is unchanged. */
export const confirmCurrentDraft = async () =>
  (await api.post<ConfirmCounts>("/menu-imports/current/confirm", undefined, quiet)).data;

/** Saves one correction to an item of the `ready` draft; resolves to the whole draft as it now is. */
export const editDraftItem = async (itemId: string, changes: DraftItemChanges) =>
  (await api.patch<ImportDraft>(`/menu-imports/current/items/${encodeURIComponent(itemId)}`, changes, quiet)).data;

/** Renames a proposed category or sets its Station and VAT Rate, and marks it confirmed; resolves to the whole draft. */
export const editProposedCategory = async (categoryId: string, changes: ProposedCategoryChanges) =>
  (await api.patch<ImportDraft>(`/menu-imports/current/categories/${encodeURIComponent(categoryId)}`, changes, quiet))
    .data;
