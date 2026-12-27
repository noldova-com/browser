/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator } from "playwright/test";

import { expect } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer } from "../fixtures/fixture-servers.ts";
import { KeptTabFiles } from "../fixtures/kept-tab-files.ts";
import { SecretStorage } from "../fixtures/secret-storage.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";
import { ViewPlace } from "../fixtures/view-place.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const VIEW = ".nol-browser-page-view";
const STATE_HEADING = ".nol-browser-page-state-heading";
const NOTICE_CLOSE = ".nol-browser-request-notice-close";
const ROUTER = "Router";
const SHOP = "Shop";
const AGAIN = "Again";
const INTRANET = "http://intranet.private.test";

function pageOf(title: string, body: string = ""): string {
  return `<!doctype html><title>${title}</title><link rel="icon" href="data:,"><body style="margin:0">${body}`;
}

function tabOf(app: TestApp, title: string): Locator {
  return app.window.getByRole("tab", { name: title, exact: true });
}

async function typeAsync(app: TestApp, address: string): Promise<void> {
  const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
  await field.fill(address);
  await EntryKey.pressAsync(app.window);
}

async function pressLinkAsync(app: TestApp, url: string): Promise<void> {
  await expect.poll(() => app.viewPages.runAtAsync(url, "performance.getEntriesByName(\"first-contentful-paint\").length > 0"), { message: "The page never painted." }).toBe("true");
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  await app.window.mouse.click(box.x + 50, box.y + 20);
}

async function expectWaitingAsync(app: TestApp, router: FixtureServer): Promise<void> {
  await expect(app.window.locator(STATE_HEADING).filter({ visible: true }), "The tab that came back doesn't say where its address is.")
    .toHaveText(`${router.origin} is on this computer or its network`);
}

browserAppTest.describe("an address on this computer in an app that is a browser", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  browserAppTest.use({ secretStorage: SecretStorage.PRESENT });

  // One test, so only one part of a run builds the app.
  browserAppTest("opens when the person types it or reloads the tab that came back, and never from a page's link", async ({ app, servers }) => {
    const router = await servers.startAsync("127.0.0.1", { "/": pageOf(ROUTER, ROUTER) });
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf(SHOP, `<a href="${router.url("/")}" style="display:inline-block;width:100px;height:40px">Router</a>`), "/again": pageOf(AGAIN) });

    await browserAppTest.step("a page's link opens nothing", async () => {
      await typeAsync(app, shop.url("/"));
      await expect(tabOf(app, SHOP), "The site didn't open.").toHaveCount(1);
      await pressLinkAsync(app, shop.url("/"));
      const notice = app.window.locator("nol-browser-request-notice");
      await expect(notice.getByText(`${router.origin} is on this computer or its network, so a page can't open it. Type its address to open it.`), "The tab doesn't say why the link opened nothing.").toBeVisible();
      await expect(tabOf(app, SHOP), "The page didn't stay.").toHaveCount(1);
      await ViewPlace.settleAsync(app, shop.url("/"));
      await app.window.locator(NOTICE_CLOSE).filter({ visible: true }).click();
      await expect(notice.getByText(router.origin), "The line didn't close.").toHaveCount(0);
      expect(router.requests, "The link reached the address on this computer.").toEqual([]);
    });

    await browserAppTest.step("the typed address opens", async () => {
      await typeAsync(app, router.url("/"));
      await expect(tabOf(app, ROUTER), "The typed address didn't open.").toHaveCount(1);
      expect(router.pagePaths).toEqual(["/"]);
    });

    await browserAppTest.step("a tab whose address is refused is named by it, and by its page again once the person goes back", async () => {
      await typeAsync(app, `${INTRANET}/`);
      await expect(app.window.locator(STATE_HEADING).filter({ visible: true }), "The tab doesn't say which address it can't open.").toContainText(INTRANET);
      await expect(app.window.getByRole("tab").filter({ hasText: INTRANET }), "The tab kept the name of the page before.").toHaveCount(1);
      await app.window.locator("nol-browser-page-state").filter({ visible: true }).getByRole("button", { name: "Back", exact: true }).click();
      await expect(tabOf(app, SHOP), "The page that came back doesn't show its name.").toHaveCount(1);
      await typeAsync(app, router.url("/"));
      await expect(tabOf(app, ROUTER), "The typed address didn't open again.").toHaveCount(1);
      expect(router.pagePaths).toEqual(["/", "/"]);
    });

    await browserAppTest.step("the tab that comes back asks for nothing until Reload", async () => {
      await app.restartAsync();
      await expectWaitingAsync(app, router);
      await app.restartAsync();
      await expectWaitingAsync(app, router);
      expect(router.pagePaths, "The tab that came back asked for its address by itself.").toEqual(["/", "/"]);

      await app.window.locator("nol-browser-page-state").filter({ visible: true }).getByRole("button", { name: "Reload", exact: true }).click();
      await expect.poll(() => router.pagePaths, { message: "Reload didn't ask for the address." }).toEqual(["/", "/", "/"]);
      await expect(app.window.locator(STATE_HEADING).filter({ visible: true })).toHaveCount(0);
    });

    await browserAppTest.step("an address typed instead of Reload has the pages from before behind it, and the waiting one isn't asked for", async () => {
      const before = await app.viewPages.entriesAsync();
      expect(before.length, "The tab came back without its earlier pages.").toBeGreaterThan(1);
      await expect.poll(() => new KeptTabFiles(app).addressesAsync(), { message: "Not every page of the tab is kept." }).toEqual(before);
      await app.restartAsync();
      await expectWaitingAsync(app, router);
      await typeAsync(app, shop.url("/again"));

      await expect.poll(() => app.viewPages.entriesAsync(), { message: "The earlier pages aren't behind the typed one." }).toEqual([...before, shop.url("/again")]);
      await expect(tabOf(app, AGAIN), "The typed address didn't open.").toHaveCount(1);
      expect(router.pagePaths, "The waiting address was asked for.").toEqual(["/", "/", "/"]);
    });
  });
});
