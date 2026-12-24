/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClosedPageListing } from "@noldova/browser.protocol";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { TestApp } from "../fixtures/test-app.ts";

const AGENT = "Scout";
const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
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
    await words.click();
    await expect(choice, "A click on the words didn't turn the choice off.").not.toBeChecked();
    await choice.click();
    await expect(choice, "The choice wasn't kept.").toBeChecked();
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

    await closeTabAsync(app, "Shop");
    await expect.poll(() => closedAsync(app)).toEqual(["Shop"]);
    await app.restartAsync();
    expect(await closedAsync(app), "The closed tab was kept through the restart.").toEqual([]);
  });
});
