/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "../fixtures/app-test.ts";
import { browserAppTest as test } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import { OutsideSites } from "../fixtures/outside-sites.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const ROW = ".nol-browser-toolbar-suggestions [role=option]";
const HOST = "www.garden.open.test";
const FRONT_PAGE = `https://${HOST}/`;
const SITES = "browser.readTypedSites";

test.describe("the address field of a browser", () => {
  test.use({ expectedViolations: [`A view's request to ${FRONT_PAGE}beds completed.`, `A view's request to ${FRONT_PAGE} completed.`] });

  test("completes the first letters of a site the person went to, which Enter opens and Backspace leaves for a search, also right after a start", async ({ app }) => {
    await OutsideSites.serveAsync(app);
    let field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    let rows = app.window.locator(ROW);
    await field.click();
    await app.window.keyboard.type(`${HOST}/beds`);
    await EntryKey.pressAsync(app.window);
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The site's page never loaded." }).toEqual([HOST]);
    await expect.poll(() => app.requestAsync(SITES, null), { message: "The history never held the site." }).toEqual({ hosts: [HOST] });

    await field.press("ControlOrMeta+KeyT");
    await expect(field, "The new tab doesn't show.").toHaveValue("");
    await app.window.keyboard.type("gar");
    await expect(field).toHaveValue("garden.open.test");
    await expect(rows).toHaveText([/garden\.open\.test/u, /Search for “gar”/u, /garden\.open\.test/u]);
    await EntryKey.pressAsync(app.window);
    await expect(field).toHaveValue(FRONT_PAGE);
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The completed site's page never loaded." }).toEqual([HOST, HOST]);

    await app.setSettingAsync("browser.startTabs", "NewTab");
    await app.restartAsync();
    field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    rows = app.window.locator(ROW);
    await expect(field, "No new tab opened at the start.").toHaveValue("");
    await expect.poll(() => app.requestAsync(SITES, null), { message: "The site is gone after the restart." }).toEqual({ hosts: [HOST] });
    await field.click();
    await app.window.keyboard.type("gar");
    await expect(field).toHaveValue("garden.open.test");
    await app.window.keyboard.press("Backspace");
    await expect(field).toHaveValue("gar");
    await expect(rows.first()).toContainText("Search for “gar”");
  });
});
