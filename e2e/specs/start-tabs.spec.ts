/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClosedPageListing, HistoryListing } from "@noldova/browser.protocol";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServers } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const NEW_TAB = "New tab";
const OWN = ["Garden", "Shop"];
const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const NEW_TAB_KEY = "ControlOrMeta+KeyT";
const REOPEN_KEY = "ControlOrMeta+Shift+KeyT";
const TITLE = "Docs";
const PAGE = `<!doctype html><title>${TITLE}</title><p>${TITLE}</p>`;
const MODIFIER = process.platform === "darwin" ? "meta" : "control";
const PIXELS = "String(devicePixelRatio)";

function newTabs(app: TestApp): Locator {
  return app.window.getByRole("tab", { name: NEW_TAB, exact: true });
}

async function openDocsAsync(app: TestApp, url: string): Promise<void> {
  await app.openPageAsync(url);
  await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the docs page." }).toContainEqual(new ViewPage(url, TITLE));
}

async function waitForDocsAsync(app: TestApp, url: string): Promise<void> {
  await expect(app.window.getByRole("tab", { name: TITLE, exact: true }), "The tab didn't come back after the restart.").toHaveCount(1);
  await expect.poll(() => app.viewPages.listAsync(), { message: "The tab's page didn't load after the restart." }).toEqual([new ViewPage(url, TITLE)]);
}

// A shared tab's name goes on with who it is shared with.
function tabOf(app: TestApp, title: string): Locator {
  return app.window.getByRole("tab", { name: new RegExp(`^${title}(?:,|$)`, "u") });
}

// Opens two tabs of the person's own, which are shared, as nothing else opens one here, and a chat's.
async function openLastTabsAsync(app: TestApp, servers: FixtureServers): Promise<void> {
  for (const title of OWN) {
    const server = await servers.startAsync(`${title.toLowerCase()}.open.test`, { "/": `<!doctype html><title>${title}</title>` });
    await app.requestAsync("agent-double.shareTab", { url: server.url("/"), agentName: "Scout" });
    await expect(tabOf(app, title), `The tab never showed ${title}.`).toHaveCount(1);
  }
  const docs = await servers.startAsync("docs.localhost", { "/": PAGE });
  await app.allowLocalSitesAsync([docs.origin]);
  await openDocsAsync(app, docs.url("/"));
}

async function closedAsync(app: TestApp): Promise<readonly string[]> {
  return ClosedPageListing.fromJson(await app.requestAsync("browser.readClosedPages", null)).pages.map(t => t.title);
}

test.describe("the tabs at the start and the pages' zoom", () => {
  test("opens a new tab at the start without one and after the last one closes, and adds none beside a page that comes back", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([docs.origin]);
    await openDocsAsync(app, docs.url("/"));
    await expect(newTabs(app), "A new tab opened at the start though no setting asks for one.").toHaveCount(0);
    await app.window.getByRole("tab", { name: TITLE, exact: true }).click({ button: "middle" });
    await expect(app.window.getByRole("tab", { name: TITLE, exact: true }), "The only tab didn't close.").toHaveCount(0);
    await app.setSettingAsync("browser.lastTab", "NewTab");

    await app.restartAsync();
    await expect(newTabs(app), "No new tab opened at the start.").toHaveCount(1);
    const first = await newTabs(app).elementHandle();
    await newTabs(app).click({ button: "middle" });
    await expect.poll(async () => await first?.evaluate(t => t.isConnected), { message: "The last tab didn't close." }).toBe(false);
    await expect(newTabs(app), "No new tab opened after the last one closed.").toHaveCount(1);

    await openDocsAsync(app, docs.url("/"));
    await newTabs(app).click({ button: "middle" });
    await expect(newTabs(app)).toHaveCount(0);
    await app.restartAsync();
    await waitForDocsAsync(app, docs.url("/"));
    await expect(newTabs(app), "A new tab opened beside the page that came back.").toHaveCount(0);
  });

  test("opens a new tab in front of the ones from last time when the start asks for one", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([docs.origin]);
    await openDocsAsync(app, docs.url("/"));
    await app.setSettingAsync("browser.startTabs", "LastTabsAndNewTab");

    await app.restartAsync();

    await expect(newTabs(app), "No new tab opened at the start.").toHaveCount(1);
    await expect(newTabs(app), "The new tab isn't in front.").toHaveAttribute("aria-selected", "true");
    await expect(app.window.getByRole("tab", { name: TITLE, exact: true }), "The tab from last time didn't come back.").toHaveCount(1);

    await app.window.getByRole("tab", { name: TITLE, exact: true }).click();
    await expect(newTabs(app)).toHaveAttribute("aria-selected", "false");
    await app.restartAsync();

    await expect(newTabs(app), "The unused new tab isn't in front after the second restart.").toHaveAttribute("aria-selected", "true");
    await expect(newTabs(app), "Another new tab opened beside the unused one.").toHaveCount(1);
  });

  test("opens a new tab in place of the person's own from last time, which come back with the key, first to last, and leaves a chat's", async ({ app, servers }) => {
    await openLastTabsAsync(app, servers);
    await app.setSettingAsync("browser.startTabs", "NewTab");

    await app.restartAsync();

    await expect(newTabs(app), "No new tab opened at the start.").toHaveAttribute("aria-selected", "true");
    for (const title of OWN)
      await expect(tabOf(app, title), `${title} from last time is still open.`).toHaveCount(0);
    await expect(tabOf(app, TITLE), "The chat's tab didn't come back.").toHaveCount(1);
    expect(await closedAsync(app)).toEqual(OWN);
    await expect(app.window.locator("nol-browser-new-page").getByText("Shop", { exact: true }), "The new tab doesn't list the tabs from last time.").toBeVisible();
    const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    await expect(field).toBeFocused();
    await app.window.keyboard.press(REOPEN_KEY);
    await expect(tabOf(app, "Garden"), "The key didn't bring the first tab back.").toHaveAttribute("aria-selected", "true");
    await expect.poll(() => closedAsync(app)).toEqual(["Shop"]);

    await app.window.reload();
    await app.waitForStartAsync();
    await expect(tabOf(app, "Garden"), "The window that loaded again lost its tab.").toHaveCount(1);
    await expect(newTabs(app), "The window that loaded again opened one more tab.").toHaveCount(1);
  });

  test("finds a tab from last time nobody looked at in the address field's list, and brings it forward in its place", async ({ app, servers }) => {
    for (const title of OWN) {
      const server = await servers.startAsync(`${title.toLowerCase()}.open.test`, { "/": `<!doctype html><title>${title}</title>` });
      await app.requestAsync("agent-double.shareTab", { url: server.url("/"), agentName: "Scout" });
      await expect(tabOf(app, title), `The tab never showed ${title}.`).toHaveCount(1);
    }
    await tabOf(app, "Shop").click();
    await app.restartAsync();
    await expect(tabOf(app, "Shop"), "The tab didn't come back after the restart.").toHaveAttribute("aria-selected", "true");
    await expect(tabOf(app, "Garden"), "The other tab didn't come back after the restart.").toHaveAttribute("aria-selected", "false");

    await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).fill("garden");
    const row: Locator = app.window.locator(".nol-browser-toolbar-suggestions [role=option]").filter({ hasText: "Open tab" });
    await expect(row, "The address field doesn't offer the open tab.").toContainText("garden.open.test");
    await row.click();

    await expect(tabOf(app, "Garden"), "The tab didn't come forward.").toHaveAttribute("aria-selected", "true");
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The tab didn't load its page." }).toContain("Garden");
    await expect(app.window.getByRole("tab"), "The page opened a second time.").toHaveCount(OWN.length);
  });

  test("brings a tab opened behind back at its address, though nobody looked at it, after a restart, at a start with one new tab and once it closed", async ({ app, servers }) => {
    const server = await servers.startAsync("garden.open.test", {
      "/": "<!doctype html><title>Garden</title><body style=\"margin:0\"><a href=\"/roses\" style=\"display:inline-block;width:100px;height:40px\">Roses</a>"
        + "<a href=\"/tulips\" style=\"display:inline-block;width:100px;height:40px\">Tulips</a>",
      "/roses": "<!doctype html><title>Roses</title>",
      "/tulips": "<!doctype html><title>Tulips</title>"
    });
    const roses = server.url("/roses");
    const visitsAsync = async (path: string): Promise<number> =>
      HistoryListing.fromJson(await app.requestAsync("browser.readHistory", { text: "", before: null })).visits.filter(t => t.url.endsWith(path)).length;
    await app.requestAsync("agent-double.shareTab", { url: server.url("/"), agentName: "Scout" });
    await expect(tabOf(app, "Garden"), "The tab never showed Garden.").toHaveCount(1);
    const openBehindAsync = async (title: string, left: number): Promise<void> => {
      await expect.poll(() => app.viewPages.listAsync(), { message: "The tab's page didn't load." }).toContainEqual(new ViewPage(server.url("/"), "Garden"));
      await expect.poll(() => app.viewPages.runAtAsync(server.url("/"), "performance.getEntriesByName(\"first-contentful-paint\").length > 0"), { message: "The page never painted." }).toBe("true");
      await app.window.locator(".nol-browser-page-view").filter({ visible: true }).click({ button: "middle", position: { x: left, y: 20 } });
      await expect(tabOf(app, title), "The link opened no tab behind.").toHaveAttribute("aria-selected", "false");
    };

    await openBehindAsync("Roses", 50);
    await expect.poll(() => visitsAsync("/roses"), { message: "The page that loaded behind isn't in the history." }).toBe(1);
    await tabOf(app, "Roses").click({ button: "middle" });
    await expect(tabOf(app, "Roses"), "The tab opened behind didn't close.").toHaveCount(0);
    await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).focus();
    await app.window.keyboard.press(NEW_TAB_KEY);
    await app.window.locator("nol-browser-new-page").getByRole("region", { name: "Recently closed" }).getByRole("button").click();
    await expect(tabOf(app, "Roses"), "The unseen tab didn't come back from the new tab's list.").toHaveAttribute("aria-selected", "true");
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The reopened tab didn't load its page." }).toContain("Roses");
    expect(await visitsAsync("/roses"), "The page that came back is in the history a second time.").toBe(1);
    await tabOf(app, "Roses").click({ button: "middle" });
    await expect(tabOf(app, "Garden")).toHaveAttribute("aria-selected", "true");

    await openBehindAsync("Tulips", 150);
    await expect.poll(() => visitsAsync("/tulips"), { message: "The page that loaded behind isn't in the history." }).toBe(1);
    const before = server.pagePaths.length;
    await app.restartAsync();
    await expect(tabOf(app, "Tulips"), "The unseen tab didn't come back after the restart.").toHaveAttribute("aria-selected", "false");
    expect(server.pagePaths.slice(before), "A tab from last time loaded its page before anybody looked at it.").not.toContain("/tulips");
    await tabOf(app, "Tulips").click();
    await expect(tabOf(app, "Tulips"), "The unseen tab didn't open its page.").toHaveAttribute("aria-selected", "true");
    await expect.poll(() => server.pagePaths.slice(before), { message: "The tab didn't load its page once shown." }).toContain("/tulips");
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title)).toContain("Tulips");
    expect(await visitsAsync("/tulips"), "The page that came back is in the history a second time.").toBe(1);
    await tabOf(app, "Tulips").click({ button: "middle" });
    await expect(tabOf(app, "Garden")).toHaveAttribute("aria-selected", "true");

    await openBehindAsync("Roses", 50);
    await app.setSettingAsync("browser.startTabs", "NewTab");
    await app.restartAsync();
    await expect(newTabs(app), "No new tab opened at the start.").toHaveAttribute("aria-selected", "true");
    await expect(app.window.getByRole("tab"), "A tab from last time is still open.").toHaveCount(1);
    expect(ClosedPageListing.fromJson(await app.requestAsync("browser.readClosedPages", null)).pages.map(t => t.url)).toContain(roses);
  });

  test("opens an empty tab that shows no closed tabs, with the focus in its address field", async ({ app, servers }) => {
    await openLastTabsAsync(app, servers);
    await app.setSettingAsync("browser.startTabs", "EmptyTab");

    await app.restartAsync();

    await expect(newTabs(app), "No empty tab opened at the start.").toHaveAttribute("aria-selected", "true");
    await expect(app.window.locator(ADDRESS_FIELD).filter({ visible: true })).toBeFocused();
    await expect(app.window.getByRole("heading", { name: "Search or type an address", exact: true })).toBeVisible();
    await expect(app.window.locator("nol-browser-new-page")).toHaveCount(0);
    expect(await closedAsync(app)).toEqual(OWN);
  });

  test("opens the chosen page, and the ordinary error page while its site doesn't answer", async ({ app, servers }) => {
    const start = await servers.startAsync("start.localhost", { "/": "<!doctype html><title>Start</title>" });
    await app.allowLocalSitesAsync([start.origin]);
    await app.setSettingAsync("browser.startTabs", "ChosenPage");
    await app.setSettingAsync("browser.startPage", start.url("/"));

    await app.restartAsync();
    await expect(tabOf(app, "Start"), "The chosen page didn't open at the start.").toHaveAttribute("aria-selected", "true");
    await expect(newTabs(app)).toHaveCount(0);

    await start.closeAsync();
    await app.restartAsync();
    await expect(app.window.getByRole("heading", { name: /^Can't reach start\.localhost/u }), "The error page doesn't show.").toBeVisible();
    await expect(app.window.getByRole("tab")).toHaveCount(1);
  });

  test("opens a page at the zoom from Settings, and Ctrl+0, or Cmd+0 on macOS, in the page goes back to it", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([docs.origin]);
    const plain = Number(await app.window.evaluate(() => devicePixelRatio));
    await app.setSettingAsync("browser.pageZoom", "150");
    await openDocsAsync(app, docs.url("/"));
    const zoomAsync = async (): Promise<number> => Math.round(100 * Number(await app.viewPages.runAtAsync(docs.url("/"), PIXELS)) / plain);
    await expect.poll(zoomAsync, { message: "The page didn't open at the zoom from Settings." }).toBe(150);
    await app.window.locator(".nol-browser-page-view").filter({ visible: true }).click();
    await expect.poll(() => app.window.evaluate(() => document.activeElement?.tagName.toLowerCase() ?? ""), { message: "A click in the page didn't focus its view." }).toBe("webview");
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "String(performance.getEntriesByName(\"first-contentful-paint\").length)"),
      { message: "The page never painted its content." }).toBe("1");

    await app.viewPages.pressAtAsync(docs.url("/"), "=", [MODIFIER]);
    await expect.poll(zoomAsync, { message: "The key didn't zoom the page." }).toBe(175);
    await app.viewPages.pressAtAsync(docs.url("/"), "0", [MODIFIER]);

    await expect.poll(zoomAsync, { message: "The key didn't go back to the zoom from Settings." }).toBe(150);
  });
});
