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
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { type IPoint, ScreenPlace } from "../fixtures/screen-place.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";
import { WindowFront } from "../fixtures/window-front.ts";
import { SystemInput } from "../packaged/system-input.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const VIEW = ".nol-browser-page-view";
const POPUP_SIGN = "button.nol-browser-toolbar-popup";
const HOST = "garden.open.test";
const LINK_HEIGHT = 40;
const PAINTED = "performance.getEntriesByName(\"first-contentful-paint\").length > 0";
const TYPED = "document.getElementById(\"field\").value";
const GRABBING = "<!doctype html><title>Grabbing</title><input id=\"field\" autofocus><script>globalThis.grabs = 0;"
  + "const grab = () => { focus(); document.getElementById(\"field\").focus(); grabs++; }; grab(); setInterval(grab, 20);</script>";
const POPPING = "<!doctype html><title>Popping</title><script>window.open(\"/ad\");</script>";

// A page with a link in each row, from the top, and a field below them.
function gardenOf(paths: readonly string[]): string {
  return `<!doctype html><title>Garden</title><body style="margin:0">${paths.map(t => `<a href="${t}" style="display:block;width:200px;height:${LINK_HEIGHT}px">${t}</a>`).join("")}`
    + "<input id=\"field\" style=\"display:block;box-sizing:border-box;width:200px;height:40px\">";
}

function tabOf(app: TestApp, title: string): Locator {
  return app.window.getByRole("tab", { name: new RegExp(`^${title}(?:,|$)`, "u") });
}

function fieldOf(app: TestApp): Locator {
  return app.window.locator(ADDRESS_FIELD).filter({ visible: true });
}

async function openGardenAsync(app: TestApp, servers: FixtureServers, pages: Readonly<Record<string, string>>): Promise<FixtureServer> {
  const server = await servers.startAsync(HOST, { "/": gardenOf(Object.keys(pages)), ...pages });
  await expect(fieldOf(app)).toBeFocused();
  await app.window.keyboard.type(server.url("/"));
  await EntryKey.pressAsync(app.window);
  await expect(tabOf(app, "Garden")).toHaveAttribute("aria-selected", "true");
  // The engine keeps keys and clicks from a page until its first contentful paint.
  await expect.poll(() => app.viewPages.runAtAsync(server.url("/"), PAINTED), { message: "The page never painted." }).toBe("true");
  return server;
}

// Presses the link in the row, counted from the top, with the middle button.
async function pressLinkAsync(app: TestApp, row: number): Promise<void> {
  await app.window.locator(VIEW).filter({ visible: true }).click({ button: "middle", position: { x: 50, y: row * LINK_HEIGHT + 20 } });
}

browserAppTest.describe("a page in a tab opened behind another", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  browserAppTest.beforeAll(() => new SystemInput().prepareAsync());

  browserAppTest("loads there, and takes no key the system's keyboard types in the page in front or in the address field, though it asks for the focus all the time", { tag: TestProjects.FOREGROUND_FOCUS_TAG }, async ({ app, servers }) => {
    const server = await openGardenAsync(app, servers, { "/grabbing": GRABBING });
    const input = new SystemInput();
    const front = new WindowFront(app.application, app.window);
    const id = await app.application.evaluate(() => process.pid);
    const clearFieldAsync = async (): Promise<IPoint> => {
      const point = await ScreenPlace.inAsync(app, app.window.locator(VIEW).filter({ visible: true }), { x: 50, y: LINK_HEIGHT + 20 });
      await input.clearWayAsync(point, id);
      return point;
    };
    const pressFieldAsync = async (): Promise<void> => input.pressAsync(await clearFieldAsync());
    await front.askAsync();
    // Before the wait for the front, which a window that stays over the app can keep from it.
    await clearFieldAsync();
    await front.bringAsync();
    await pressFieldAsync();
    await input.typeAsync("before");
    await expect.poll(() => app.viewPages.runAtAsync(server.url("/"), TYPED), { message: "The page in front got no key of the system's keyboard." }).toBe("before");

    await pressLinkAsync(app, 0);
    await expect(tabOf(app, "Grabbing"), "The page didn't load behind.").toHaveAttribute("aria-selected", "false");
    await expect.poll(async () => Number(await app.viewPages.runAtAsync(server.url("/grabbing"), "String(globalThis.grabs)")), { message: "The page behind never asked for the focus." }).toBeGreaterThan(5);
    await pressFieldAsync();
    await app.window.keyboard.press("End");
    await input.typeAsync("page");
    await expect.poll(() => app.viewPages.runAtAsync(server.url("/"), TYPED), { message: "The page in front lost keys." }).toBe("beforepage");
    await fieldOf(app).click();
    await app.window.keyboard.press("ControlOrMeta+KeyA");
    await input.typeAsync("field");

    await expect(fieldOf(app), "The address field lost keys.").toHaveValue("field");
    await expect(fieldOf(app), "The address field lost the keyboard.").toBeFocused();
    expect(await app.viewPages.runAtAsync(server.url("/grabbing"), TYPED), "The page behind got keys.").toBe("");
    await tabOf(app, "Grabbing").click();
    await expect(tabOf(app, "Grabbing")).toHaveAttribute("aria-selected", "true");
    expect(server.pagePaths, "The page loaded again as its tab was shown.").toEqual(["/", "/grabbing"]);
  });

  browserAppTest("holds up no other for long when its load never ends, and one that waits loads at once as the person goes to it", async ({ app, servers }) => {
    const titleOf = (title: string): string => `<!doctype html><title>${title}</title>`;
    const held = ["/held-one", "/held-two", "/held-three"];
    const server = await openGardenAsync(app, servers, { ...Object.fromEntries(held.map(t => [t, titleOf("Held")])), "/roses": titleOf("Roses"), "/tulips": titleOf("Tulips") });
    const releases = held.map(t => server.hold(t));

    for (const row of [0, 1, 2, 3, 4])
      await pressLinkAsync(app, row);
    await expect(app.window.getByRole("tab")).toHaveCount(6);
    await app.window.getByRole("tab").last().click();
    await expect(tabOf(app, "Tulips"), "The waiting tab the person went to didn't load.").toHaveAttribute("aria-selected", "true");
    await expect(tabOf(app, "Roses"), "The pages that never end kept the last one from loading.").toHaveAttribute("aria-selected", "false", { timeout: 20_000 });

    for (const release of releases)
      release();
    await expect(tabOf(app, "Held"), "The pages that gave up their places stopped loading.").toHaveCount(3);
  });

  browserAppTest("opens no window until the person has looked at it, also on a site allowed pop-ups", async ({ app, servers }) => {
    await app.setSettingAsync("browser.popupSites", HOST);
    const server = await openGardenAsync(app, servers, { "/popping": POPPING, "/ad": "<!doctype html><title>Ad</title>" });

    await pressLinkAsync(app, 0);
    await tabOf(app, "Popping").click();

    await expect(app.window.locator(POPUP_SIGN).filter({ visible: true }), "The page's window wasn't blocked.").toHaveAccessibleName("Pop-up blocked");
    await expect(app.window.getByRole("tab"), "The page nobody had looked at opened a window.").toHaveCount(2);
    await app.viewPages.runAtAsync(server.url("/popping"), "window.open(\"/ad\"); \"\"");
    await expect(tabOf(app, "Ad"), "The site allowed pop-ups can't open one once its page was in view.").toHaveCount(1);
  });
});
