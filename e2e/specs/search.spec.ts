/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import { OutsideSites } from "../fixtures/outside-sites.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const ROW = ".nol-browser-toolbar-suggestions [role=option]";
const NEW_PAGE = ".nol-tab-row-command[data-command=\"browser.newPage\"]";
const FIRST_RESULTS = "https://duckduckgo.com/?q=rust%20book";
const NEXT_RESULTS = "https://duckduckgo.com/?q=nova";
const RESULTS_TITLE = "duckduckgo.com";

test.describe("a search from the address field", () => {
  test.use({ expectedViolations: [`A view's request to ${FIRST_RESULTS} completed.`, `A view's request to ${NEXT_RESULTS} completed.`] });

  test("opens in a new tab of the person's own beside a chat's page, with the focus on its page, and the next search there stays in that tab", async ({ app, servers }) => {
    await OutsideSites.serveAsync(app);
    const docs = await servers.startAsync("docs.localhost", { "/": "<!doctype html><title>Docs</title><p>Docs fixture page</p>" });
    await app.allowLocalSitesAsync([docs.origin]);
    await app.openPageAsync(docs.url("/"));
    const tabs = app.window.locator("nol-tab-group", { has: app.window.locator(NEW_PAGE) }).getByRole("tab");
    const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    // The field shows the address before the page is there.
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The chat's page never loaded." }).toEqual(["Docs"]);
    await expect(field).toHaveValue(docs.url("/"));

    await field.click();
    await app.window.keyboard.type("rust book");
    await expect(app.window.locator(ROW).first()).toContainText("Search for “rust book” in a new tab");
    await EntryKey.pressAsync(app.window);

    await expect(tabs).toHaveCount(2);
    await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
    await expect(field).toHaveValue(FIRST_RESULTS);
    await expect.poll(() => app.window.evaluate(() => document.activeElement?.matches("webview") ?? false),
      { message: "The results' page didn't take the focus." }).toBe(true);
    // The view takes the focus before its page is there, and a search that cuts the page off ends its requests.
    await expect.poll(() => app.viewPages.listAsync(), { message: "The first results never loaded." }).toContainEqual(new ViewPage(FIRST_RESULTS, RESULTS_TITLE));

    await field.click();
    await app.window.keyboard.type("nova");
    await expect(app.window.locator(ROW).first()).toContainText("Search for “nova”");
    await expect(app.window.locator(ROW).first()).not.toContainText("in a new tab");
    await EntryKey.pressAsync(app.window);

    await expect(field).toHaveValue(NEXT_RESULTS);
    await expect.poll(() => app.viewPages.listAsync(), { message: "The next results never loaded." }).toContainEqual(new ViewPage(NEXT_RESULTS, RESULTS_TITLE));
    await expect(tabs).toHaveCount(2);
    await tabs.first().click();
    await expect(field).toHaveValue(docs.url("/"));
  });
});
