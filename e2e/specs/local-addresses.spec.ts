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

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const VIEW = ".nol-browser-page-view";
const STATE_HEADING = ".nol-browser-page-state-heading";
const ROUTER = "Router";
const SHOP = "Shop";
const SIGNED_IN = "Signed in";
const NEW_TAB_KEY = "ControlOrMeta+KeyT";
const REOPEN_KEY = "ControlOrMeta+Shift+KeyT";
const INTRANET = "Intranet";
const ABSENT = "absent.invalid";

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

async function pressLinkAsync(app: TestApp, url: string, row: number): Promise<void> {
  await expect.poll(() => app.viewPages.runAtAsync(url, "performance.getEntriesByName(\"first-contentful-paint\").length > 0"), { message: "The page never painted." }).toBe("true");
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  await app.window.mouse.click(box.x + 50, box.y + 20 + row * 40);
}

// The page of a tab that was opened again takes the keys as it starts to load, and text typed at a machine's speed in that
// moment goes to it. The app's process gives a focus the engine moved once more its place back within one round trip.
async function expectPageFocusedAsync(app: TestApp): Promise<void> {
  await expect.poll(() => app.window.evaluate(() => document.activeElement?.tagName), { message: "The page didn't take the keys as it loaded." }).toBe("WEBVIEW");
  await app.application.evaluate(() => 0);
}

browserAppTest.describe("an address on this computer in an app that is a browser", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  browserAppTest.use({
    secretStorage: SecretStorage.PRESENT,
    expectedViolations: [`The recording proxy received GET http://${ABSENT}/.`, `A view's request to http://${ABSENT}/ ended with net::ERR_EMPTY_RESPONSE.`]
  });

  // One test, so only one part of a run builds the app.
  browserAppTest("opens when the person types it, when its tab comes back, and when a page leads there, also under a name of its own", async ({ app, servers }) => {
    const router = await servers.startAsync("127.0.0.1", { "/": pageOf(ROUTER, ROUTER) });
    const tool = await servers.startAsync("localhost", { "/signed-in?code=1": pageOf(SIGNED_IN, SIGNED_IN) });
    const back = tool.url("/signed-in?code=1");
    const row = "style=\"display:block;width:100px;height:40px\"";
    const shop = await servers.startAsync("shop.open.test", {
      "/": pageOf(SHOP, `<a href="${back}" ${row}>Here</a><a href="${back}" target="_blank" ${row}>New tab</a>
        <form method="post" target="_blank" action="${back}" style="margin:0"><button ${row}>Send</button></form>`)
    });

    await browserAppTest.step("a page's link leads its own tab there", async () => {
      await typeAsync(app, shop.url("/"));
      await expect(tabOf(app, SHOP), "The site didn't open.").toHaveCount(1);
      await pressLinkAsync(app, shop.url("/"), 0);
      await expect(tabOf(app, SIGNED_IN), "The link didn't open the address on this computer.").toHaveCount(1);
      await typeAsync(app, shop.url("/"));
      await expect(tabOf(app, SHOP), "The site didn't open again.").toHaveCount(1);
    });

    await browserAppTest.step("a page's link and its form open a new tab there", async () => {
      const opened = tabOf(app, `${SIGNED_IN}, Opened from ${SHOP}`);
      for (const place of [1, 2]) {
        await pressLinkAsync(app, shop.url("/"), place);
        await expect(opened, "No new tab opened the address on this computer.").toHaveCount(1);
        await opened.click({ button: "middle" });
        await expect(opened, "The new tab didn't close.").toHaveCount(0);
        await expect(app.window.locator(VIEW).filter({ visible: true }), "The site's tab doesn't show again.").toHaveCount(1);
      }
      expect(tool.methodLog.filter(t => t.endsWith("/signed-in?code=1"))).toEqual(["GET /signed-in?code=1", "GET /signed-in?code=1", "POST /signed-in?code=1"]);
    });

    await browserAppTest.step("the typed address opens", async () => {
      await typeAsync(app, router.url("/"));
      await expect(tabOf(app, ROUTER), "The typed address didn't open.").toHaveCount(1);
      expect(router.pagePaths).toEqual(["/"]);
    });

    await browserAppTest.step("a site's name that leads to the person's network opens, and a page's own request reaches it", async () => {
      const intranet = await servers.startAsync("intranet.private.test", { "/": pageOf(INTRANET, INTRANET), "/picture": pageOf("") });
      await typeAsync(app, intranet.url("/"));
      await expect(tabOf(app, INTRANET), "The site inside the network didn't open.").toHaveCount(1);
      await typeAsync(app, shop.url("/"));
      await expect(tabOf(app, SHOP), "The site didn't open again.").toHaveCount(1);
      await app.viewPages.runAtAsync(shop.url("/"), `void fetch(${JSON.stringify(intranet.url("/picture"))}, { mode: "no-cors" })`);
      await expect.poll(() => intranet.pagePaths, { message: "The page's own request didn't reach the network." }).toEqual(["/", "/picture"]);
    });

    await browserAppTest.step("a tab whose address didn't load is named by it, and by its page again once the person goes back", async () => {
      await typeAsync(app, `http://${ABSENT}/`);
      await expect(app.window.locator(STATE_HEADING).filter({ visible: true }), "The tab doesn't say which address it can't open.").toHaveText(`Can't reach ${ABSENT}`);
      await expect(app.window.getByRole("tab").filter({ hasText: ABSENT }), "The tab kept the name of the page before.").toHaveCount(1);
      await app.window.getByRole("toolbar", { name: "Page", exact: true }).getByRole("button", { name: "Back", exact: true }).filter({ visible: true }).click();
      await expect(tabOf(app, SHOP), "The page that came back doesn't show its name.").toHaveCount(1);
      await typeAsync(app, router.url("/"));
      await expect(tabOf(app, ROUTER), "The typed address didn't open again.").toHaveCount(1);
      expect(router.pagePaths).toEqual(["/", "/"]);
    });

    await browserAppTest.step("the tab that comes back opens its address again at once, with its earlier pages", async () => {
      const before = await app.viewPages.entriesAsync();
      expect(before.length, "The tab has no earlier pages.").toBeGreaterThan(1);
      await expect.poll(() => new KeptTabFiles(app).addressesAsync(), { message: "Not every page of the tab is kept." }).toEqual(before);
      await app.restartAsync();
      await expect.poll(() => router.pagePaths, { message: "The tab that came back didn't ask for its address." }).toEqual(["/", "/", "/"]);
      await expect(tabOf(app, ROUTER), "The page didn't come back.").toHaveCount(1);
      await expect.poll(() => app.viewPages.entriesAsync(), { message: "The earlier pages didn't come back." }).toEqual(before);
    });

    await browserAppTest.step("a tab that a page led there comes back as that page's choice, after a restart and from the closed tabs, and a typed one as the person's", async () => {
      const cameFrom = (server: FixtureServer): string | undefined => server.log.at(-1)?.text.match(/sec-fetch-site=(\S+)/u)?.[1];
      await typeAsync(app, shop.url("/"));
      await expect(tabOf(app, SHOP), "The site didn't open.").toHaveCount(1);
      await pressLinkAsync(app, shop.url("/"), 0);
      await expect(tabOf(app, SIGNED_IN), "The link didn't open the address on this computer.").toHaveCount(1);
      const asked = tool.pagePaths.length;

      await app.restartAsync();
      await expect.poll(() => tool.pagePaths.length, { message: "The tab didn't ask for the address after the restart." }).toBe(asked + 1);
      expect(cameFrom(tool), "The tab came back after the restart as the person's own.").toBe("cross-site");

      // Each comes back twice, since a tab that came back is itself kept again.
      const comings = [[SIGNED_IN, tool, "cross-site", false], [SIGNED_IN, tool, "cross-site", false], [ROUTER, router, "none", true], [ROUTER, router, "none", false]] as const;
      for (const [title, server, site, isTyped] of comings) {
        if (isTyped)
          await typeAsync(app, router.url("/"));
        await expect(tabOf(app, title), "The page didn't open.").toHaveCount(1);
        const before = server.pagePaths.length;
        const tabs = await app.window.getByRole("tab").count();
        await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).press(NEW_TAB_KEY);
        await expect(app.window.getByRole("tab"), "No new tab opened.").toHaveCount(tabs + 1);
        await tabOf(app, title).click({ button: "middle" });
        await expect(tabOf(app, title), "The tab didn't close.").toHaveCount(0);
        await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).press(REOPEN_KEY);
        await expect.poll(() => server.pagePaths.length, { message: "The closed tab didn't ask for its address again." }).toBe(before + 1);
        expect(cameFrom(server), "The closed tab came back as another's choice.").toBe(site);
        await expectPageFocusedAsync(app);
      }
    });
  });
});
