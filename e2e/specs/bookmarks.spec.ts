/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BookmarkListing } from "@noldova/browser.protocol";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServers } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";

const AGENT = "Scout";
const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const SUGGESTION = ".nol-browser-toolbar-suggestions [role=option]";
const BOX = "nol-browser-bookmark-box";
const BOOKMARKS = "nol-browser-bookmarks";

// Opens the address in the person's own browsing. The tab is shared, which changes nothing until the agent acts.
async function openAsync(app: TestApp, url: string, title: string): Promise<void> {
  await app.requestAsync("agent-double.shareTab", { url, agentName: AGENT });
  await expect.poll(async () => (await app.viewPages.listAsync()).filter(t => !t.isLoading).map(t => t.title), { message: `The tab never showed ${title}.` }).toContain(title);
}

// Each bookmark as its folders' names and its own, in order.
async function keptAsync(app: TestApp): Promise<readonly string[]> {
  const { bookmarks } = BookmarkListing.fromJson(await app.requestAsync("browser.readBookmarks", null));
  const pathOf = (id: number | null): string => bookmarks.filter(t => t.id === id).map(t => `${pathOf(t.folder)}${t.name}/`).join("");
  const walk = (folder: number | null): readonly string[] => bookmarks.filter(t => t.folder === folder).flatMap(t => [`${pathOf(folder)}${t.name}`, ...walk(t.id)]);
  return walk(null);
}

async function idAsync(app: TestApp, name: string): Promise<number> {
  const found = BookmarkListing.fromJson(await app.requestAsync("browser.readBookmarks", null)).bookmarks.find(t => t.name === name);
  if (Object.isUndefined(found))
    throw new Error(`There is no bookmark ${name}.`);
  return found.id;
}

async function openBookmarksAsync(app: TestApp): Promise<Locator> {
  await app.window.getByRole("button", { name: "More", exact: true }).filter({ visible: true }).click();
  await app.window.getByRole("menuitem", { name: "Bookmarks" }).click();
  return app.window.locator(BOOKMARKS);
}

async function addPageAsync(app: TestApp, servers: FixtureServers, name: string): Promise<void> {
  const site = await servers.startAsync(`${name.toLowerCase()}.open.test`, { "/": `<!doctype html><title>${name}</title><h1>${name}</h1>` });
  await app.requestAsync("browser.addBookmark", { url: site.url("/"), name, image: null });
}

test.describe("the person's bookmarks", () => {
  test("keep a page at a press on the star, with the name and folder chosen in its box, in the address field and after a restart", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.open.test", { "/": "<!doctype html><title>Garden</title><h1>Garden</h1>" });
    await app.requestAsync("browser.addBookmarkFolder", { folder: null, name: "Reading" });
    await openAsync(app, garden.url("/"), "Garden");
    await app.window.getByRole("button", { name: "Add to bookmarks", exact: true }).filter({ visible: true }).click();
    const box = app.window.locator(BOX);
    await expect(box.getByRole("textbox")).toHaveValue("Garden");
    await expect(box.getByRole("textbox"), "The box's name doesn't have the focus.").toBeFocused();

    await app.window.keyboard.type("Roses");
    await box.locator(".nol-select-button").click();
    await app.window.getByRole("option", { name: "Reading" }).click();
    await box.getByRole("button", { name: "Done", exact: true }).click();
    await expect(box).toHaveCount(0);
    await expect.poll(() => keptAsync(app), { message: "The box's name or folder wasn't kept." }).toEqual(["Reading", "Reading/Roses"]);
    await expect(app.window.getByRole("button", { name: "Edit bookmark", exact: true }).filter({ visible: true })).toHaveCount(1);

    await app.restartAsync();
    expect(await keptAsync(app)).toEqual(["Reading", "Reading/Roses"]);
    const page = await openBookmarksAsync(app);
    await page.getByRole("treeitem", { name: "Reading", exact: true }).click();
    const open = (await app.viewPages.listAsync()).length;
    await page.getByRole("treeitem", { name: "Roses", exact: true }).click();
    await expect.poll(async () => (await app.viewPages.listAsync()).length, { message: "The bookmark didn't open in a tab of its own." }).toBe(open + 1);
  });

  test("offer a kept page in the address field, where no tab shows it", async ({ app, servers }) => {
    const shop = await servers.startAsync("shop.open.test", { "/": "<!doctype html><title>Shop</title><h1>Shop</h1>" });
    await addPageAsync(app, servers, "Garden");
    await openAsync(app, shop.url("/"), "Shop");

    await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).fill("garden");
    await expect(app.window.locator(SUGGESTION).filter({ hasText: "Bookmark" }), "The address field doesn't offer the bookmark.").toContainText("garden.open.test");
  });

  test("move by the mouse into a folder and by Alt and an arrow, and a folder goes with its pages only after the question", { tag: TestProjects.FOREGROUND_FOCUS_TAG }, async ({ app, servers }) => {
    const shop = await servers.startAsync("shop.open.test", { "/": "<!doctype html><title>Shop</title><h1>Shop</h1>" });
    await app.requestAsync("browser.addBookmarkFolder", { folder: null, name: "Reading" });
    for (const name of ["Garden", "Tools"])
      await addPageAsync(app, servers, name);
    await openAsync(app, shop.url("/"), "Shop");
    const page = await openBookmarksAsync(app);
    const rowOf = (name: string): Locator => page.getByRole("treeitem", { name, exact: true });
    await expect(page.getByRole("treeitem")).toHaveCount(3);

    await rowOf("Tools").focus();
    await app.window.keyboard.press("Alt+ArrowUp");
    await expect.poll(() => keptAsync(app), { message: "Alt and the arrow didn't move the bookmark." }).toEqual(["Reading", "Tools", "Garden"]);
    await expect(rowOf("Tools")).toBeFocused();
    // The window draws the new order after the runtime part has it, and until then another row stands where the drag begins.
    await expect(page.getByRole("treeitem").locator(".name"), "The window doesn't show the new order.").toHaveText(["Reading", "Tools", "Garden"]);

    const from = await rowOf("Garden").boundingBox();
    const to = await rowOf("Reading").boundingBox();
    if (Object.isNull(from) || Object.isNull(to))
      throw new Error("A bookmark's row has no box.");
    await app.window.mouse.move(from.x + 60, from.y + from.height / 2);
    await app.window.mouse.down();
    await app.window.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 5 });
    await app.window.mouse.up();
    await expect.poll(() => keptAsync(app), { message: "The drag didn't move the bookmark into the folder." }).toEqual(["Reading", "Reading/Garden", "Tools"]);

    await expect(rowOf("Reading"), "The folder that took the bookmark doesn't have the focus.").toBeFocused();
    await app.window.keyboard.press("Delete");
    const dialog = app.window.getByRole("dialog").or(app.window.getByRole("alertdialog"));
    await expect(dialog).toContainText("Reading");
    expect(await keptAsync(app), "The folder went before the question was answered.").toHaveLength(3);
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    await expect.poll(() => keptAsync(app), { message: "The folder or its page is still there." }).toEqual(["Tools"]);
  });

  test("ask again when another window put a page into a folder that is about to be removed", async ({ app, servers }) => {
    const shop = await servers.startAsync("shop.open.test", { "/": "<!doctype html><title>Shop</title><h1>Shop</h1>" });
    await app.requestAsync("browser.addBookmarkFolder", { folder: null, name: "Reading" });
    for (const name of ["Garden", "Tools"])
      await addPageAsync(app, servers, name);
    const reading = await idAsync(app, "Reading");
    await app.requestAsync("browser.moveBookmark", { id: await idAsync(app, "Garden"), folder: reading, place: 0 });
    await openAsync(app, shop.url("/"), "Shop");
    const page = await openBookmarksAsync(app);
    await page.getByRole("treeitem", { name: "Reading", exact: true }).focus();
    await app.window.keyboard.press("Delete");
    const dialog = app.window.getByRole("dialog").or(app.window.getByRole("alertdialog"));
    await expect(dialog).toContainText("the bookmark in it");

    // The app's own main process asks for a window, so this is the change of another one.
    await app.requestAsync("browser.moveBookmark", { id: await idAsync(app, "Tools"), folder: reading, place: 0 });
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(dialog, "The question didn't come again with what lies in the folder now.").toContainText("the 2 bookmarks in it");
    expect(await keptAsync(app), "A page went that the question didn't name.").toEqual(["Reading", "Reading/Tools", "Reading/Garden"]);
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    await expect.poll(() => keptAsync(app), { message: "The folder is still there after the second answer." }).toEqual([]);
  });

  test("keep the folder another window gave a bookmark while its name was being changed", async ({ app, servers }) => {
    const shop = await servers.startAsync("shop.open.test", { "/": "<!doctype html><title>Shop</title><h1>Shop</h1>" });
    await app.requestAsync("browser.addBookmarkFolder", { folder: null, name: "Reading" });
    await addPageAsync(app, servers, "Garden");
    await openAsync(app, shop.url("/"), "Shop");
    const page = await openBookmarksAsync(app);
    await page.getByRole("treeitem", { name: "Garden", exact: true }).focus();
    await app.window.keyboard.press("F2");
    const dialog = app.window.getByRole("dialog");
    await dialog.getByRole("textbox").first().fill("Roses");

    await app.requestAsync("browser.moveBookmark", { id: await idAsync(app, "Garden"), folder: await idAsync(app, "Reading"), place: 0 });
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(await keptAsync(app), "The new name took the bookmark out of its folder.").toEqual(["Reading", "Reading/Roses"]);
  });
});
