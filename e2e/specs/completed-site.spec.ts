/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HistoryListing } from "@noldova/browser.protocol";
import { expect } from "../fixtures/app-test.ts";
import { browserAppTest as test } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import { OutsideSites } from "../fixtures/outside-sites.ts";
import { TestProjects } from "../fixtures/test-projects.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const ROW = ".nol-browser-toolbar-suggestions [role=option]";
const HOST = "www.garden.open.test";
const FRONT_PAGE = `https://${HOST}/`;
const SITES = "browser.readTypedSites";
// Another site than the page's, so the engine runs it in a process of its own.
const FRAME = "https://duckduckgo.com/play";
const LOOK_ALIKE = "https://www.gardens.open.test/";

test.describe("the address field of a browser", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  test.use({ expectedViolations: ["beds", "seeds", ""].map(t => `A view's request to ${FRONT_PAGE}${t} completed.`) });

  test("completes the first letters of a site the person went to, which Enter opens and Backspace leaves for a search, also right after a start", async ({ app }) => {
    await OutsideSites.serveAsync(app);
    let field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    let rows = app.window.locator(ROW);
    await field.click();
    await app.window.keyboard.type(`${HOST}/beds`);
    await EntryKey.pressAsync(app.window);
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The site's page never loaded." }).toEqual([HOST]);
    await expect.poll(() => app.requestAsync(SITES, null), { message: "The history never held the site." }).toEqual({ hosts: [HOST] });
    // Another page of the site with the same title: the list shows the two as one, the latest.
    await field.click();
    await app.window.keyboard.type(`${HOST}/seeds`);
    await EntryKey.pressAsync(app.window);
    await expect.poll(async () => HistoryListing.fromJson(await app.requestAsync("browser.readHistory", { text: "", before: null })).visits.map(t => [t.url, t.title]),
      { message: "The history never held the second page." }).toEqual([[`${FRONT_PAGE}seeds`, HOST], [`${FRONT_PAGE}beds`, HOST]]);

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

test.describe("the address field of a browser that completes a site known with www", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  test.use({ expectedViolations: ["beds", ""].map(t => `A view's request to ${FRONT_PAGE}${t} completed.`) });

  test("opens the address the person knows, also once they take the completion with the right arrow", async ({ app }) => {
    await OutsideSites.serveAsync(app);
    const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    await field.click();
    await app.window.keyboard.type(`${HOST}/beds`);
    await EntryKey.pressAsync(app.window);
    await expect.poll(() => app.requestAsync(SITES, null), { message: "The history never held the site." }).toEqual({ hosts: [HOST] });

    await field.press("ControlOrMeta+KeyT");
    await expect(field, "The new tab doesn't show.").toHaveValue("");
    await app.window.keyboard.type("gar");
    await expect(field).toHaveValue("garden.open.test");
    await app.window.keyboard.press("ArrowRight");
    await EntryKey.pressAsync(app.window);

    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.url), { message: "The site's front page never opened at its known address." }).toContain(FRONT_PAGE);
  });
});

test.describe("the address field of a browser after a page sent the tab on", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  test.use({ expectedViolations: [FRONT_PAGE, FRAME, LOOK_ALIKE].map(t => `A view's request to ${t} completed.`) });

  test("doesn't complete the site that a frame of another site went to when the person pressed something in it", async ({ app }) => {
    await OutsideSites.serveAsync(app, {
      [FRONT_PAGE]: `<style>body{margin:0}iframe{border:0;width:300px;height:200px}</style><iframe src="${FRAME}"></iframe>`,
      [FRAME]: `<style>body{margin:0}button{width:300px;height:200px}</style><button onclick="top.location.href='${LOOK_ALIKE}'">Play</button>`
    });
    const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    await field.click();
    await app.window.keyboard.type(HOST);
    await EntryKey.pressAsync(app.window);
    await expect.poll(() => app.viewPages.frameTextsAsync(FRONT_PAGE), { message: "The frame never showed." }).toEqual(["Play"]);
    await expect.poll(async () => {
      const box = await app.window.locator("webview").filter({ visible: true }).boundingBox();
      if (!Object.isNull(box))
        await app.window.mouse.click(box.x + 100, box.y + 100);
      return (await app.viewPages.listAsync()).map(t => t.url);
    }, { message: "The press in the frame never sent the tab on." }).toEqual([LOOK_ALIKE]);

    await expect.poll(async () => JSON.stringify(await app.requestAsync("browser.readHistory", { text: "", before: null })), { message: "The history never held the page." })
      .toContain(LOOK_ALIKE);
    expect(await app.requestAsync(SITES, null)).toEqual({ hosts: [HOST] });
  });
});
