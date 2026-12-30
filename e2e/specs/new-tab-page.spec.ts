/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BookmarkListing, ClosedPageListing, HistoryListing, KeptTabGroupListing } from "@noldova/browser.protocol";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";

const AGENT = "Scout";
const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const ICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\"><rect width=\"16\" height=\"16\" fill=\"green\"/></svg>";
const GROUP_NAME = "button.nol-tab-set-button";
const NEW_TAB_PAGE = "nol-browser-new-page";
const NEW_TAB_KEY = "ControlOrMeta+KeyT";
const REOPEN_KEY = "ControlOrMeta+Shift+KeyT";

async function titlesAsync(app: TestApp): Promise<readonly string[]> {
  return (await app.viewPages.listAsync()).map(t => t.title).filter(t => t !== "").sort();
}

// Opens the address in the person's own browsing. The tab is shared, which changes nothing until the agent acts.
async function openAsync(app: TestApp, url: string, title: string): Promise<void> {
  await app.requestAsync("agent-double.shareTab", { url, agentName: AGENT });
  await expect.poll(() => titlesAsync(app), { message: `The tab never showed ${title}.` }).toContain(title);
}

function pageOf(title: string): string {
  return `<!doctype html><title>${title}</title><h1>${title}</h1>`;
}

function tabOf(app: TestApp, title: string): Locator {
  return app.window.getByRole("tab", { name: title });
}

async function closeTabAsync(app: TestApp, title: string): Promise<void> {
  await tabOf(app, title).click({ button: "middle" });
  await expect(tabOf(app, title)).toHaveCount(0);
}

async function pressInFieldAsync(app: TestApp, key: string): Promise<void> {
  await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).focus();
  await app.window.keyboard.press(key);
}

async function closedAsync(app: TestApp): Promise<readonly string[]> {
  return ClosedPageListing.fromJson(await app.requestAsync("browser.readClosedPages", null)).pages.map(t => t.title);
}

// The name of the group Plan before its tabs.
function groupNameOf(app: TestApp): Locator {
  return app.window.getByRole("button", { name: /^Group Plan,/u }).and(app.window.locator(GROUP_NAME));
}

// Each kept group by its name and its tabs' titles, the one closed last first.
async function groupsAsync(app: TestApp): Promise<readonly (readonly string[])[]> {
  return KeptTabGroupListing.fromJson(await app.requestAsync("browser.readTabGroups", null)).groups.map(t => [t.name, ...t.pages.map(u => u.title)]);
}

async function addToGroupAsync(app: TestApp, title: string, group: string): Promise<void> {
  await tabOf(app, title).click({ button: "right" });
  await app.window.getByRole("menuitem", { name: "Add to group", exact: true }).click();
  await app.window.getByRole("menuitem", { name: group, exact: true }).click();
}

async function favoritesAsync(app: TestApp): Promise<readonly boolean[]> {
  return BookmarkListing.fromJson(await app.requestAsync("browser.readBookmarks", null)).bookmarks.map(t => t.isFavorite);
}

test.describe("the person's new tab page", () => {
  test("shows a page marked in the star's box, also after a restart, and opens it in the same tab", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Garden") });
    await openAsync(app, garden.url("/"), "Garden");
    await app.window.getByRole("button", { name: "Add to bookmarks", exact: true }).filter({ visible: true }).click();
    const box = app.window.locator("nol-browser-bookmark-box");
    const choice = box.getByRole("checkbox", { name: "Show on the new tab page" });
    const words = box.getByText("Show on the new tab page", { exact: true });
    await words.click();
    await expect(choice, "A click on the words didn't turn the choice on.").toBeChecked();
    await expect.poll(() => favoritesAsync(app), { message: "The first choice wasn't kept." }).toEqual([true]);
    await words.click();
    await expect(choice, "A click on the words didn't turn the choice off.").not.toBeChecked();
    await expect.poll(() => favoritesAsync(app), { message: "The second choice wasn't kept." }).toEqual([false]);
    await choice.click();
    await expect.poll(() => favoritesAsync(app), { message: "The last choice wasn't kept." }).toEqual([true]);
    await expect(choice, "The box doesn't show the kept choice.").toBeChecked();
    await box.getByRole("button", { name: "Done", exact: true }).click();
    await expect(box).toHaveCount(0);

    await app.restartAsync();
    await expect.poll(() => titlesAsync(app), { message: "The tab didn't come back after the restart." }).toEqual(["Garden"]);
    await pressInFieldAsync(app, NEW_TAB_KEY);
    const favorite = app.window.locator(NEW_TAB_PAGE).getByRole("region", { name: "Favorites" }).getByRole("button");
    await expect(favorite).toHaveAccessibleName("Garden");
    await expect(app.window.locator(`${ADDRESS_FIELD}:focus`), "The new tab's address field doesn't have the focus.").toHaveValue("");
    const tabs = await app.window.getByRole("tab").count();
    await favorite.click();

    await expect.poll(() => titlesAsync(app), { message: "The favorite didn't open." }).toEqual(["Garden", "Garden"]);
    await expect(app.window.getByRole("tab")).toHaveCount(tabs);
    await expect(app.window.locator(NEW_TAB_PAGE)).toHaveCount(0);
  });

  test("comes back when the first load of a new tab is stopped or brings no page", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Garden"), "/slow": pageOf("Slow") });
    garden.serve("/nothing", "", {}, 204);
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf("Shop") });
    await openAsync(app, shop.url("/"), "Shop");
    await openAsync(app, garden.url("/"), "Garden");
    await closeTabAsync(app, "Shop");
    await tabOf(app, "Garden").click();
    await pressInFieldAsync(app, NEW_TAB_KEY);
    const page = app.window.locator(NEW_TAB_PAGE);
    const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    await expect(page).toBeVisible();
    const release = garden.hold("/slow");

    await field.fill(garden.url("/slow"));
    await EntryKey.pressAsync(app.window);
    await expect.poll(() => garden.pagePaths, { message: "The slow page was never asked for." }).toContain("/slow");
    await expect(page, "The new tab page stayed while the page loads.").toHaveCount(0);
    await app.window.getByRole("button", { name: "Stop", exact: true }).filter({ visible: true }).click();

    await expect(page, "The new tab page didn't come back after Stop.").toBeVisible();
    release();
    const answer = garden.hold("/nothing");
    await field.fill(garden.url("/nothing"));
    await EntryKey.pressAsync(app.window);
    await expect.poll(() => garden.pagePaths, { message: "The address without a page was never asked for." }).toContain("/nothing");
    await expect(page, "The new tab page stayed while the address without a page loads.").toHaveCount(0);
    answer();
    await expect(page, "The new tab page didn't come back after an answer without a page.").toBeVisible();
    await field.fill(garden.url("/"));
    await EntryKey.pressAsync(app.window);
    await expect.poll(() => titlesAsync(app), { message: "The tab didn't open the next address." }).toEqual(["Garden", "Garden"]);
    await expect(page).toHaveCount(0);
  });

  test("lists tabs closed behind another one by their titles", async ({ app, servers }) => {
    for (const title of ["Garden", "Shop", "Bank"]) {
      const server = await servers.startAsync(`${title.toLowerCase()}.open.test`, { "/": pageOf(title) });
      await openAsync(app, server.url("/"), title);
    }
    await tabOf(app, "Bank").click();

    await closeTabAsync(app, "Garden");
    await closeTabAsync(app, "Shop");

    await expect.poll(() => closedAsync(app), { message: "The closed tabs aren't on the list with their titles." }).toEqual(["Shop", "Garden"]);
  });

  test("lists a tab closed after a restart, before it came to the front, by its title and icon", async ({ app, servers }) => {
    // The app looks up a site's address itself before it reads the icon, which only a name on this computer has here.
    const garden = await servers.startAsync("garden.localhost", { "/": `<!doctype html><title>Garden</title><link rel="icon" href="/icon.svg"><h1>Garden</h1>` });
    garden.serve("/icon.svg", ICON, { "content-type": "image/svg+xml" });
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf("Shop") });
    await app.allowLocalSitesAsync([garden.origin]);
    await openAsync(app, garden.url("/"), "Garden");
    await expect.poll(async () => HistoryListing.fromJson(await app.requestAsync("browser.readHistory", { text: "", before: null })).icons.length, { message: "The site's icon wasn't kept." }).toBe(1);
    await openAsync(app, shop.url("/"), "Shop");

    await app.restartAsync();
    await expect.poll(() => titlesAsync(app), { message: "The tab in front didn't come back after the restart." }).toEqual(["Shop"]);
    await closeTabAsync(app, "Garden");

    await expect.poll(() => closedAsync(app), { message: "The closed tab isn't on the list with its title." }).toEqual(["Garden"]);
    const [kept] = ClosedPageListing.fromJson(await app.requestAsync("browser.readClosedPages", null)).pages;
    expect(kept?.image, "The closed tab isn't on the list with its icon.").toMatch(/^data:image\/png;base64,/u);
  });

  test("lists a tab the person closed, by its title, which comes back from its key and in place of the new tab, and not after a restart", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Garden") });
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf("Shop") });
    await openAsync(app, garden.url("/"), "Garden");
    await openAsync(app, shop.url("/"), "Shop");
    await closeTabAsync(app, "Shop");
    await expect.poll(() => closedAsync(app), { message: "The closed tab isn't on the list with its title." }).toEqual(["Shop"]);

    await pressInFieldAsync(app, REOPEN_KEY);
    await expect.poll(() => titlesAsync(app), { message: "The key didn't open the closed tab again." }).toEqual(["Garden", "Shop"]);
    await expect.poll(() => closedAsync(app), { message: "The tab that came back is still on the list." }).toEqual([]);

    await closeTabAsync(app, "Shop");
    await expect.poll(() => closedAsync(app)).toEqual(["Shop"]);
    await pressInFieldAsync(app, NEW_TAB_KEY);
    const row = app.window.locator(NEW_TAB_PAGE).getByRole("region", { name: "Recently closed" }).getByRole("button");
    await expect(row).toContainText(["Shop"]);
    const tabs = await app.window.getByRole("tab").count();
    await row.click();
    await expect.poll(() => titlesAsync(app), { message: "The row didn't open the closed tab again." }).toEqual(["Garden", "Shop"]);
    await expect(app.window.getByRole("tab"), "The tab that came back didn't take the new tab's place.").toHaveCount(tabs);
    await expect.poll(() => app.window.evaluate(() => document.activeElement?.matches("webview") ?? false),
      { message: "The page that came back didn't take the focus." }).toBe(true);

    await closeTabAsync(app, "Shop");
    await expect.poll(() => closedAsync(app)).toEqual(["Shop"]);
    await app.restartAsync();
    expect(await closedAsync(app), "The closed tab was kept through the restart.").toEqual([]);
  });

  test("opens a closed tab from a new tab between two others in that tab's place", async ({ app, servers }) => {
    for (const title of ["Garden", "Shop"]) {
      const server = await servers.startAsync(`${title.toLowerCase()}.open.test`, { "/": pageOf(title) });
      await openAsync(app, server.url("/"), title);
    }
    await closeTabAsync(app, "Shop");
    await expect.poll(() => closedAsync(app), { message: "The closed tab isn't on the list with its title." }).toEqual(["Shop"]);
    await pressInFieldAsync(app, NEW_TAB_KEY);
    const row = app.window.locator(NEW_TAB_PAGE).getByRole("region", { name: "Recently closed" }).getByRole("button");
    await expect(row).toContainText(["Shop"]);
    const bank = await servers.startAsync("bank.open.test", { "/": pageOf("Bank") });
    await openAsync(app, bank.url("/"), "Bank");
    const tabs = app.window.getByRole("tab", { name: /Garden|New tab|Shop|Bank/u });
    await expect(tabs).toContainText(["Garden", "New tab", "Bank"]);

    await tabOf(app, "New tab").click();
    await row.click();

    await expect(tabs, "The closed tab didn't come back in the new tab's place.").toContainText(["Garden", "Shop", "Bank"]);
    await expect(tabs, "The new tab stayed open.").toHaveCount(3);
  });
});

// Tab groups are the browser style's, which only Noldova Browser has.
browserAppTest.describe("the person's new tab page in an app that is a browser", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  browserAppTest("keeps a group of tabs the person closed through a restart, and opens one of its tabs, or all of it with its name", async ({ app, servers }) => {
    await app.setSettingAsync("browser.startTabs", "LastTabs");
    for (const title of ["Garden", "Shop", "Bank"]) {
      const server = await servers.startAsync(`${title.toLowerCase()}.open.test`, { "/": pageOf(title) });
      if (title !== "Garden")
        await pressInFieldAsync(app, NEW_TAB_KEY);
      const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
      await expect(field, "The new tab doesn't show.").toHaveValue("");
      await field.fill(server.url("/"));
      await EntryKey.pressAsync(app.window);
      await expect(tabOf(app, title), `The tab never showed ${title}.`).toHaveCount(1);
    }
    await addToGroupAsync(app, "Garden", "New group");
    // A new group asks for its name at once.
    const field = app.window.getByRole("textbox", { name: "Name of the group" });
    await field.fill("Plan");
    await field.press("Enter");
    await expect(groupNameOf(app)).toHaveCount(1);
    await addToGroupAsync(app, "Shop", "Plan");
    await groupNameOf(app).click({ button: "right" });
    await app.window.locator("[data-action=close]").click();
    await expect(groupNameOf(app), "The group didn't close.").toHaveCount(0);
    await expect.poll(() => groupsAsync(app), { message: "The closed group wasn't kept with its tabs." }).toEqual([["Plan", "Garden", "Shop"]]);
    expect(await closedAsync(app), "The group's tabs are among the closed tabs too.").toEqual([]);

    await app.restartAsync();
    await expect.poll(() => titlesAsync(app), { message: "The tab didn't come back after the restart." }).toEqual(["Bank"]);
    await pressInFieldAsync(app, NEW_TAB_KEY);
    const list = app.window.locator(NEW_TAB_PAGE).getByRole("list", { name: "Closed groups" });
    await list.getByRole("button", { name: "Plan, 2 tabs" }).click();
    await list.getByRole("button", { name: "Shop", exact: true }).click();
    await expect.poll(() => titlesAsync(app), { message: "The group's tab didn't open on its own." }).toEqual(["Bank", "Shop"]);
    expect(await groupsAsync(app), "Opening one tab changed the kept group.").toEqual([["Plan", "Garden", "Shop"]]);

    await pressInFieldAsync(app, NEW_TAB_KEY);
    await list.getByRole("button", { name: "Plan, 2 tabs" }).focus();
    await list.getByRole("button", { name: "Open all tabs of the group Plan" }).click();
    await expect(groupNameOf(app), "The group didn't come back with its name.").toHaveCount(1);
    await expect(app.window.getByRole("tab", { name: /Garden|Shop|Bank|New tab/u }), "The group's tabs didn't come back in their order, in the new tab's place.").toContainText(["Bank", "Shop", "Garden", "Shop"]);
    await expect.poll(() => groupsAsync(app), { message: "The group that came back is still kept." }).toEqual([]);
  });
});
