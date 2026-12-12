/** What a Menu Source is: a photo of the menu card, a PDF of it, or a spreadsheet of the dishes. */
export type MenuSourceKind = "photo" | "pdf" | "spreadsheet";

const MB = 1024 * 1024;

/** The largest file one Menu Source can be. */
export const MAX_MENU_SOURCE_BYTES = 10 * MB;

/** How many files one menu import takes. */
export const MAX_MENU_SOURCES = 10;

type FileFormat = { kind: MenuSourceKind; extensions: string[]; types: string[] };

const FORMATS: FileFormat[] = [
  { kind: "photo", extensions: [".jpg", ".jpeg"], types: ["image/jpeg"] },
  { kind: "photo", extensions: [".png"], types: ["image/png"] },
  { kind: "photo", extensions: [".webp"], types: ["image/webp"] },
  { kind: "photo", extensions: [".heic", ".heif"], types: ["image/heic", "image/heif"] },
  { kind: "pdf", extensions: [".pdf"], types: ["application/pdf"] },
  {
    kind: "spreadsheet",
    extensions: [".xlsx"],
    types: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  },
  { kind: "spreadsheet", extensions: [".csv"], types: ["text/csv"] },
];

/**
 * What the file picker offers. Extensions as well as types, because phones
 * and Windows often give HEIC and CSV files no type or a vague one.
 */
export const MENU_SOURCE_ACCEPT = FORMATS.flatMap((format) => [...format.extensions, ...format.types]).join(",");

type ChosenFile = { name: string; type: string; size: number };

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot).toLowerCase();
};

/** What kind of Menu Source a file is, by its type or else its name; null when the import cannot read it. */
export const menuSourceKind = (file: ChosenFile): MenuSourceKind | null => {
  const byType = FORMATS.find((format) => format.types.includes(file.type));
  const extension = extensionOf(file.name);
  const byName = FORMATS.find((format) => format.extensions.includes(extension));
  return (byType ?? byName)?.kind ?? null;
};

/** Rounded up, so a file just over the limit never reads as exactly the limit. */
const megabytes = (bytes: number) => `${Math.ceil((bytes / MB) * 10) / 10} MB`;

const fileProblem = (file: ChosenFile, index: number, maxBytes: number) => {
  if (index >= MAX_MENU_SOURCES) {
    return `${file.name}: one import takes at most ${MAX_MENU_SOURCES} files`;
  }
  if (!menuSourceKind(file)) {
    return `${file.name}: choose a photo (JPG, PNG, WebP or HEIC), a PDF, or an XLSX or CSV spreadsheet`;
  }
  if (file.size > maxBytes) {
    return `${file.name}: the file is ${megabytes(file.size)}, a file can be at most ${megabytes(maxBytes)}`;
  }
  return null;
};

/**
 * One reason per file the import cannot take, in the order they were chosen;
 * empty when every file can be uploaded. `maxBytes` lowers the size limit
 * when the signed upload allows less.
 */
export const menuSourceProblems = (files: ChosenFile[], maxBytes = MAX_MENU_SOURCE_BYTES): string[] => {
  const limit = Math.min(maxBytes, MAX_MENU_SOURCE_BYTES);
  return files.map((file, index) => fileProblem(file, index, limit)).filter((problem) => problem !== null);
};
