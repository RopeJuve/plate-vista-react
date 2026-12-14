import { expect, test } from "@playwright/test";

/**
 * An owner imports their menu from a photo and a PDF: a Word file is refused,
 * the two upload and are read, they check and correct the Import Draft and
 * confirm it, and the items are on the menu. The mock API reads every import as the same four beers, Radler without a
 * price, and a Riesling under "Wein", a category the restaurant does not have
 * yet; Lager is already on the menu, and the owner chooses to update it.
 */
test("an owner imports menu items from a photo and a PDF, corrects them and confirms them", async ({ page }) => {
  // Cloudinary is outside the mock API: answer the signed upload here.
  const uploads: string[] = [];
  await page.route("https://api.cloudinary.com/v1_1/e2e/image/upload", async (route) => {
    uploads.push(route.request().url());
    await route.fulfill({
      json: { secure_url: "https://res.cloudinary.com/e2e/image/upload/v1/plate-vista/rest-1/imports/card.jpg" },
    });
  });

  await page.goto("/register");
  await page.getByLabel("Restaurant name").fill("Reef");
  await page.getByLabel("URL slug").fill("reef");
  await page.getByLabel("Your name").fill("Mara");
  await page.getByLabel("Email").fill("mara@reef.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();
  await expect(page).toHaveURL(/\/admin/);

  await page.goto("/admin/menu");
  await expect(page.getByText("1 item on the menu.")).toBeVisible();

  // A Word file is refused before anything is uploaded.
  await page.getByLabel("Import menu").setInputFiles({
    name: "menu.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: Buffer.from("not a menu the import reads"),
  });
  const importArea = page.getByRole("region", { name: "Menu import" });
  await expect(importArea.getByRole("list", { name: "Files that cannot be imported" })).toContainText(
    "menu.docx: choose a photo (JPG, PNG, WebP or HEIC), a PDF, or an XLSX or CSV spreadsheet"
  );
  expect(uploads).toHaveLength(0);

  // A photo and a PDF of the menu card go up together.
  await page.getByLabel("Import menu").setInputFiles([
    { name: "menu-card.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not really a photo") },
    { name: "menu-card.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 not really a PDF") },
  ]);

  await expect(importArea.getByText("Reading your menu…")).toBeVisible();
  await expect(importArea.getByRole("list", { name: "Files that cannot be imported" })).toHaveCount(0);
  expect(uploads).toHaveLength(2);

  // The draft is ready on the next poll: the owner checks it.
  await expect(importArea.getByRole("heading", { name: "Import draft: 5 items found" })).toBeVisible();
  const beers = importArea.getByRole("list", { name: "beer" });
  await expect(beers.getByRole("listitem")).toHaveCount(4);
  await expect(beers.getByRole("textbox", { name: "Description of Weizen" })).toHaveValue("Hefeweizen vom Fass");
  await expect(beers.getByRole("textbox", { name: "Price of Weizen" })).toHaveValue("5,20");

  // Wein is a new category: Confirm waits until the owner has checked it.
  const confirm = importArea.getByRole("button", { name: "Confirm import" });
  await expect(confirm).toBeDisabled();
  const wein = importArea.getByRole("list", { name: "New categories" }).getByRole("listitem");
  await expect(wein.getByText("Needs confirming")).toBeVisible();
  await expect(wein.getByRole("combobox", { name: "Station for Wein" })).toHaveText("Bar");
  await expect(wein.getByRole("combobox", { name: "VAT rate for Wein" })).toHaveText("Drinks, 19 %");
  await expect(importArea.getByRole("list", { name: "Wein" }).getByRole("textbox", { name: "Title of Riesling 0,2 l" })).toBeVisible();
  await wein.getByRole("textbox", { name: "Name of new category Wein" }).fill("Weine");
  await wein.getByRole("textbox", { name: "Name of new category Wein" }).press("Enter");
  await expect(wein.getByText("Confirmed")).toBeVisible();
  await expect(importArea.getByRole("list", { name: "Weine" }).getByRole("listitem")).toHaveCount(1);

  // Radler has no price: Confirm waits until it has one.
  await expect(confirm).toBeDisabled();
  await expect(importArea.getByText("Radler has no price: add one or leave it out.")).toBeVisible();
  await beers.getByRole("textbox", { name: "Price of Radler" }).fill("4.20");
  await beers.getByRole("textbox", { name: "Price of Radler" }).press("Enter");
  await expect(confirm).toBeEnabled();
  await expect(beers.getByRole("textbox", { name: "Price of Radler" })).toHaveValue("4,20");

  // The owner fixes a title and leaves the small Pils out.
  await beers.getByRole("textbox", { name: "Title of Weizen" }).fill("Hefeweizen 0,5 l");
  await beers.getByRole("textbox", { name: "Title of Weizen" }).press("Tab");
  await expect(beers.getByRole("textbox", { name: "Title of Hefeweizen 0,5 l" })).toBeVisible();
  const pils = beers.getByRole("listitem").filter({ has: page.getByRole("textbox", { name: "Title of Pils 0,3 l" }) });
  await pils.getByRole("button", { name: "Leave out" }).click();
  await expect(pils.getByText("Left out")).toBeVisible();

  // Lager is already on the menu: skipped unless the owner chooses to update it.
  const lager = beers.getByRole("listitem").filter({ has: page.getByRole("textbox", { name: "Title of Lager" }) });
  await expect(lager.getByText("Already on the menu")).toBeVisible();
  await expect(lager.getByRole("radio", { name: "Skip" })).toBeChecked();
  await lager.getByRole("radio", { name: "Update" }).click();
  await expect(lager.getByRole("radio", { name: "Update" })).toBeChecked();

  // The changes are saved: they are still there after a reload.
  await page.reload();
  await expect(importArea.getByRole("textbox", { name: "Price of Radler" })).toHaveValue("4,20");
  await expect(lager.getByRole("radio", { name: "Update" })).toBeChecked();
  await expect(pils.getByText("Left out")).toBeVisible();
  await expect(wein.getByText("Confirmed")).toBeVisible();

  await confirm.click();

  await expect(importArea.getByText("3 added, 1 updated, 0 skipped")).toBeVisible();
  await expect(confirm).toBeHidden();
  await expect(page.getByText("4 items on the menu.")).toBeVisible();
  for (const title of ["Lager", "Hefeweizen 0,5 l", "Radler", "Riesling 0,2 l"]) {
    await expect(page.getByRole("article").filter({ hasText: title })).toHaveCount(1);
  }
  await expect(page.getByRole("article").filter({ hasText: "Pils 0,3 l" })).toHaveCount(0);
  // Weine is now one of the restaurant's categories, with Riesling in it.
  await page.getByRole("tab", { name: "Weine" }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("Riesling 0,2 l");

  // The draft is gone: a new import can start.
  await page.reload();
  await expect(page.getByLabel("Import menu")).toBeVisible();
  await expect(page.getByRole("region", { name: "Menu import" })).toHaveCount(0);
});

test("an owner whose files have no menu on them is told so and imports other files", async ({ page }) => {
  await page.route("https://api.cloudinary.com/v1_1/e2e/image/upload", (route) =>
    route.fulfill({
      json: { secure_url: "https://res.cloudinary.com/e2e/image/upload/v1/plate-vista/rest-1/imports/page.jpg" },
    })
  );

  await page.goto("/register");
  await page.getByLabel("Restaurant name").fill("Dune");
  await page.getByLabel("URL slug").fill("dune");
  await page.getByLabel("Your name").fill("Ines");
  await page.getByLabel("Email").fill("ines@dune.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();
  await expect(page).toHaveURL(/\/admin/);

  await page.goto("/admin/menu");
  const importArea = page.getByRole("region", { name: "Menu import" });

  await page.getByLabel("Import menu").setInputFiles({
    name: "blank-page.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("a photo of a wall"),
  });
  await expect(importArea.getByText("We couldn’t find any menu items in these files.")).toBeVisible();

  // The failed draft does not block a new import.
  await page.getByLabel("Import menu").setInputFiles({
    name: "menu-card.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not really a photo"),
  });
  await expect(importArea.getByRole("heading", { name: "Import draft: 5 items found" })).toBeVisible();
  await expect(importArea.getByText("We couldn’t find any menu items in these files.")).toHaveCount(0);
});
