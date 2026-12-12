import { describe, expect, it } from "vitest";
import { MENU_SOURCE_ACCEPT, menuSourceKind, menuSourceProblems } from "../menuSourceFiles";

const MB = 1024 * 1024;

const file = (name: string, type = "", size = MB) => ({ name, type, size });

describe("menuSourceKind", () => {
  it("reads JPG, PNG, WebP and HEIC files as photos", () => {
    expect(menuSourceKind(file("a.jpg", "image/jpeg"))).toBe("photo");
    expect(menuSourceKind(file("a.png", "image/png"))).toBe("photo");
    expect(menuSourceKind(file("a.webp", "image/webp"))).toBe("photo");
    expect(menuSourceKind(file("a.heic", "image/heic"))).toBe("photo");
    expect(menuSourceKind(file("a.heif", "image/heif"))).toBe("photo");
  });

  it("reads a PDF as a PDF", () => {
    expect(menuSourceKind(file("menu.pdf", "application/pdf"))).toBe("pdf");
  });

  it("reads XLSX and CSV files as spreadsheets", () => {
    expect(menuSourceKind(file("menu.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))).toBe(
      "spreadsheet"
    );
    expect(menuSourceKind(file("menu.csv", "text/csv"))).toBe("spreadsheet");
  });

  it("goes by the file name when the browser gives no type or a vague one", () => {
    expect(menuSourceKind(file("IMG_0001.HEIC"))).toBe("photo");
    expect(menuSourceKind(file("menu.csv", "application/vnd.ms-excel"))).toBe("spreadsheet");
    expect(menuSourceKind(file("menu.xlsx", "application/octet-stream"))).toBe("spreadsheet");
  });

  it("reads nothing else", () => {
    expect(menuSourceKind(file("menu.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"))).toBeNull();
    expect(menuSourceKind(file("menu.gif", "image/gif"))).toBeNull();
    expect(menuSourceKind(file("menu"))).toBeNull();
  });
});

describe("MENU_SOURCE_ACCEPT", () => {
  it("lets the picker offer photos, PDFs and spreadsheets", () => {
    for (const accepted of [".jpg", ".png", ".webp", ".heic", ".pdf", ".xlsx", ".csv"]) {
      expect(MENU_SOURCE_ACCEPT.split(",")).toContain(accepted);
    }
  });
});

describe("menuSourceProblems", () => {
  it("accepts photos, PDFs and spreadsheets up to 10 MB each", () => {
    expect(
      menuSourceProblems([
        file("page.jpg", "image/jpeg", 10 * MB),
        file("menu.pdf", "application/pdf"),
        file("drinks.csv", "text/csv"),
        file("IMG_1.heic", "image/heic"),
      ])
    ).toEqual([]);
  });

  it("refuses a file of another type, naming it", () => {
    expect(menuSourceProblems([file("page.jpg", "image/jpeg"), file("menu.docx", "application/msword")])).toEqual([
      "menu.docx: choose a photo (JPG, PNG, WebP or HEIC), a PDF, or an XLSX or CSV spreadsheet",
    ]);
  });

  it("refuses a file over 10 MB", () => {
    expect(menuSourceProblems([file("big.pdf", "application/pdf", 10 * MB + 1)])).toEqual([
      "big.pdf: the file is 10.1 MB, a file can be at most 10 MB",
    ]);
  });

  it("says how large a file too large is", () => {
    expect(menuSourceProblems([file("big.jpg", "image/jpeg", 12.5 * MB)])).toEqual([
      "big.jpg: the file is 12.5 MB, a file can be at most 10 MB",
    ]);
  });

  it("takes a lower size limit when the upload allows less", () => {
    expect(menuSourceProblems([file("big.jpg", "image/jpeg", 6 * MB)], 5 * MB)).toEqual([
      "big.jpg: the file is 6 MB, a file can be at most 5 MB",
    ]);
  });

  it("refuses the 11th file and every one after it", () => {
    const files = Array.from({ length: 12 }, (_, index) => file(`page-${index + 1}.jpg`, "image/jpeg"));
    expect(menuSourceProblems(files)).toEqual([
      "page-11.jpg: one import takes at most 10 files",
      "page-12.jpg: one import takes at most 10 files",
    ]);
  });

  it("gives one reason per refused file", () => {
    expect(
      menuSourceProblems([file("menu.docx", "application/msword"), file("big.png", "image/png", 11 * MB)])
    ).toEqual([
      "menu.docx: choose a photo (JPG, PNG, WebP or HEIC), a PDF, or an XLSX or CSV spreadsheet",
      "big.png: the file is 11 MB, a file can be at most 10 MB",
    ]);
  });
});
