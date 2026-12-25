/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const NEW_TAB = "New tab";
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
    await app.setSettingAsync("browser.startTabs", "NewTab");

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
