/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator, Page } from "playwright/test";

import { expect } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServers } from "../fixtures/fixture-servers.ts";
import { MouseEvidence } from "../fixtures/mouse-evidence.ts";
import { MouseStop } from "../fixtures/mouse-stop.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";
import { WindowFront } from "../fixtures/window-front.ts";
import { SystemInput } from "../packaged/system-input.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const WINDOW_ADDRESS = "desktop-window:";
// Wide enough that the row of tabs never scrolls, also beside the title bar's "Administrator" on Windows (desktop#1938).
const PLACE = { x: 20, y: 60, width: 900, height: 500 };
const BELOW = { ...PLACE, y: 580, height: 400 };
const GROUP = "Beds";
const PANEL_TITLE = "Tabs";
const PANEL = "nol-tab-group[data-side=Left]";
const PANEL_STRIP_VIEW = "nol-dock[data-side=Left] .nol-dock-strip-view";
const TITLES = ["Garden", "Roses", "Tulips"];
// Opened once the group is made, so that a tab stays in the window the group leaves.
const LATER = "Lilies";
const PICTURE_LIMIT = 10_000;
const FRONT_LIMIT = 30_000;
const OFFERED = ".nol-browser-toolbar-suggestions [role=option]";

interface IPoint {
  readonly x: number;
  readonly y: number;
}

interface IOpenWindow {
  readonly id: number;
}

function windowsOf(app: TestApp): readonly Page[] {
  return app.application.windows().filter(t => t.url().startsWith(WINDOW_ADDRESS));
}

function tabOf(window: Page, title: string): Locator {
  return window.locator("nol-tab").filter({ hasText: title, visible: true });
}

function groupOf(window: Page): Locator {
  return window.locator("nol-tab-set-head").filter({ hasText: GROUP, visible: true });
}

// The titles of a window's page tabs, without their icon's and close button's text and without the side panel's own tab.
async function titlesAsync(window: Page): Promise<readonly string[]> {
  const shown = await window.locator("nol-tab").filter({ visible: true }).allInnerTexts();
  return shown.map(t => t.split("\n")[1]?.trim() ?? t).filter(t => t !== PANEL_TITLE);
}

async function openWindowAsync(app: TestApp, how: string, openAsync: () => Promise<unknown>): Promise<Page> {
  const before = windowsOf(app);
  await openAsync();
  await expect.poll(() => windowsOf(app).length, { message: `No window opened ${how}.` }).toBe(before.length + 1);
  const opened = windowsOf(app).find(t => !before.includes(t));
  if (Object.isUndefined(opened))
    throw new Error(`The window opened ${how} is gone.`);
  return opened;
}

async function openPageAsync(app: TestApp, address: string, title: string): Promise<void> {
  const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
  await expect(field).toHaveValue("");
  await field.fill(`${address}${title.toLowerCase()}`);
  await EntryKey.pressAsync(app.window);
  await expect(tabOf(app.window, title), `The tab never showed ${title}.`).toHaveCount(1);
}

async function pressNewTabAsync(app: TestApp): Promise<void> {
  await app.window.getByRole("button", { name: "New tab", exact: true }).filter({ visible: true }).first().click();
}

// Opens the pages, each in a tab of its own, the last one in front, and gives their address.
async function openPagesAsync(app: TestApp, servers: FixtureServers): Promise<string> {
  const server = await servers.startAsync("garden.open.test", Object.fromEntries([...TITLES, LATER].map(t => [`/${t.toLowerCase()}`, `<!doctype html><title>${t}</title><p>${t}</p>`])));
  for (const [n, title] of TITLES.entries()) {
    if (n > 0)
      await pressNewTabAsync(app);
    await openPageAsync(app, server.url("/"), title);
  }
  return server.url("/");
}

// Puts Roses and Tulips into a group, and opens a tab beside it.
async function groupAsync(app: TestApp, address: string): Promise<void> {
  for (const [title, choice] of [["Roses", "New group"], ["Tulips", GROUP]] as const) {
    await tabOf(app.window, title).click({ button: "right" });
    await app.window.getByRole("menuitem", { name: "Add to group" }).click();
    await app.window.getByRole("menuitem", { name: choice, exact: true }).click();
    if (choice === GROUP)
      continue;
    const name = app.window.locator(".nol-tab-set-field");
    await name.fill(GROUP);
    await name.press("Enter");
    await expect(groupOf(app.window), "The group didn't get its name.").toHaveCount(1);
  }
  await pressNewTabAsync(app);
  await openPageAsync(app, address, LATER);
  await expect.poll(() => titlesAsync(app.window), { message: "The tabs aren't in their order beside the group." }).toEqual(["Roses", "Tulips", LATER]);
}

// Drags Garden out into a window of its own below the first one, so that neither covers the other's tabs, and gives the point where a drop lands before it.
async function openSecondAsync(app: TestApp, address: string): Promise<readonly [Page, IPoint]> {
  const second = await openWindowAsync(app, "for the dragged tab", () => dragOutAsync(app, tabOf(app.window, "Garden")));
  await expectPageAsync(second, `${address}garden`, "Garden", "in the new window");
  await app.application.evaluate(({ BrowserWindow }, place) => BrowserWindow.getAllWindows().sort((a: IOpenWindow, b: IOpenWindow) => a.id - b.id)[1]?.setBounds(place), BELOW);
  const width = await app.application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().sort((a: IOpenWindow, b: IOpenWindow) => a.id - b.id)[1]?.getContentBounds().width);
  await expect.poll(() => second.evaluate(() => innerWidth), { message: "The new window didn't take its size." }).toBe(width);
  const box = await tabOf(second, "Garden").boundingBox();
  if (Object.isNull(box))
    throw new Error("The new window's tab isn't in view.");
  return [second, await onScreenAsync(app, { x: box.x + box.width * 0.15, y: box.y + box.height * 0.15 }, 1)];
}

async function placeWindowAsync(app: TestApp): Promise<void> {
  await app.application.evaluate(({ BrowserWindow }, place) => BrowserWindow.getAllWindows()[0]?.setBounds(place), PLACE);
  const width = await app.application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getContentBounds().width);
  await expect.poll(() => app.window.evaluate(() => innerWidth), { message: "The window didn't take its size." }).toBe(width);
}

// Where a point of a window's page is on the screen, as the system's mouse counts; the windows count from the first one opened.
function onScreenAsync(app: TestApp, point: IPoint, index: number = 0): Promise<IPoint> {
  return app.application.evaluate(({ BrowserWindow, screen }, { x, y, place: nth }) => {
    const area = BrowserWindow.getAllWindows().sort((a: IOpenWindow, b: IOpenWindow) => a.id - b.id)[nth]?.getContentBounds() ?? { x: 0, y: 0 };
    const place = { x: area.x + x, y: area.y + y };
    const pixel = process.platform === "darwin" ? place : screen.dipToScreenPoint(place);
    return { x: Math.round(pixel.x), y: Math.round(pixel.y) };
  }, { ...point, place: index });
}

// Drags what the locator finds in the first window to a point of the screen with the system's own mouse.
async function dragAsync(app: TestApp, dragged: Locator, to: IPoint): Promise<void> {
  const front = new WindowFront(app.application, app.window);
  await front.askAsync();
  // A row with too little room scrolls, such as beside the title bar's "Administrator" on Windows, and then the tab lies under the menu bar.
  await dragged.scrollIntoViewIfNeeded();
  const grabAsync = (): Promise<IPoint | null> => dragged.evaluate(t => {
    const box = t.getBoundingClientRect();
    const point = { x: box.x + Math.min(30, box.width / 2), y: box.y + box.height / 2 };
    return t.contains(document.elementFromPoint(point.x, point.y)) ? point : null;
  });
  await expect.poll(grabAsync, { message: "What the mouse should drag isn't in view." }).not.toBeNull();
  const from = await grabAsync();
  if (Object.isNull(from))
    throw new Error("What the mouse should drag left the view.");
  const input = new SystemInput();
  const point = await onScreenAsync(app, from);
  const id = await app.application.evaluate(() => process.pid);
  await mouseStop().watchAsync(async () => {
    // Before the wait for the front, which a window that stays over the app can keep from it.
    await input.clearWayAsync(point, id);
    try {
      await front.bringAsync(FRONT_LIMIT);
    }
    catch (error: unknown) {
      await input.expectFocusAsync(id);
      throw error;
    }
    await input.dragAsync(point, to, id);
  });
}

function mouseStop(): MouseStop {
  return new MouseStop(browserAppTest.info().project.outputDir);
}

async function dragOutAsync(app: TestApp, dragged: Locator): Promise<void> {
  await dragAsync(app, dragged, await onScreenAsync(app, { x: PLACE.width + 80, y: 220 }));
}

async function expectPageAsync(window: Page, url: string, title: string, how: string): Promise<void> {
  await tabOf(window, title).click();
  await expect(window.locator(ADDRESS_FIELD).filter({ visible: true }), `${title} hasn't its address ${how}.`).toHaveValue(new RegExp(`${title.toLowerCase()}$`, "u"));
  await expect.poll(() => window.evaluate(async ([address]) => {
    const views = [...document.querySelectorAll("webview")].filter(t => t.checkVisibility({ visibilityProperty: true })) as (Element & { getURL(): string })[];
    return views.length === 1 && views[0]?.getURL() === address;
  }, [url] as const), { message: `${title} doesn't show its page ${how}.` }).toBe(true);
}

browserAppTest.describe("a page's tab that moves to another window", { tag: [TestProjects.BROWSER_APP_TAG, TestProjects.FOREGROUND_FOCUS_TAG] }, () => {
  browserAppTest.beforeAll(async () => {
    const stop = mouseStop();
    const reason = await stop.readAsync();
    browserAppTest.skip(reason !== null, `An earlier drag of this run already failed for this: ${reason ?? ""}.`);
    await stop.watchAsync(() => new SystemInput().prepareAsync());
  });

  browserAppTest.afterEach(async ({ app }) => {
    const info = browserAppTest.info();
    if (info.status !== info.expectedStatus)
      await MouseEvidence.attachAsync(info, new SystemInput(), t => app.window.screenshot({ path: t, timeout: PICTURE_LIMIT }));
  });

  for (const side of ["Top", "Panel"])
    browserAppTest(`opens a window of its own where the system's mouse drops it outside the app, alone and with its group, from the tabs at ${side}`, async ({ app, servers }) => {
      await app.setSettingAsync("desktop.tabsSide", side);
      // The setting that opens a new tab at a start, which a window opened for a moved tab must not follow.
      await app.setSettingAsync("browser.startTabs", "LastTabsAndNewTab");
      await placeWindowAsync(app);
      const address = await openPagesAsync(app, servers);

      const second = await openWindowAsync(app, "for the dragged tab", () => dragOutAsync(app, tabOf(app.window, "Garden")));

      await expect(tabOf(app.window, "Garden"), "The tab is still in the window it left.").toHaveCount(0);
      await expect.poll(() => titlesAsync(second), { message: "The new window has other tabs than the moved one." }).toEqual(["Garden"]);
      await expectPageAsync(second, `${address}garden`, "Garden", "in the new window");

      // The new window is where the next drop goes, and a drop on it would move the group into it.
      await app.application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().sort((a: IOpenWindow, b: IOpenWindow) => a.id - b.id)[1]?.hide());
      await groupAsync(app, address);

      const third = await openWindowAsync(app, "for the dragged group", () => dragOutAsync(app, groupOf(app.window)));

      await expect(groupOf(third), "The group's name didn't come along.").toHaveCount(1);
      await expect.poll(() => titlesAsync(third), { message: "The new window has other tabs than the group's." }).toEqual(["Roses", "Tulips"]);
      await expect.poll(() => titlesAsync(app.window), { message: "The first window lost another tab, or kept the group's." }).toEqual([LATER]);
      for (const title of ["Roses", "Tulips"])
        await expectPageAsync(third, `${address}${title.toLowerCase()}`, title, "in the group's window");
    });

  browserAppTest("opens a window of its own where the system's mouse drops it outside the app, from a panel that hides by itself", async ({ app, servers }) => {
    await app.setSettingAsync("desktop.tabsSide", "Panel");
    await placeWindowAsync(app);
    const address = await openPagesAsync(app, servers);
    const panel = app.window.locator(PANEL);
    await panel.getByRole("tab", { name: PANEL_TITLE, exact: true }).click({ button: "right" });
    await app.window.getByRole("menuitemcheckbox", { name: "Auto-hide" }).click();
    await expect(panel, "The panel didn't hide.").toHaveCount(0);
    await app.window.locator(PANEL_STRIP_VIEW).first().click();
    await expect(panel, "The panel didn't open over the page.").toHaveAttribute("data-over");

    const second = await openWindowAsync(app, "for the dragged tab", () => dragOutAsync(app, tabOf(app.window, "Garden")));

    await expectPageAsync(second, `${address}garden`, "Garden", "in the new window");
    await expect.poll(() => titlesAsync(second), { message: "The new window has other tabs than the moved one." }).toEqual(["Garden"]);
    await app.window.bringToFront();
    if (await panel.count() === 0)
      await app.window.locator(PANEL_STRIP_VIEW).first().click();
    await expect.poll(() => titlesAsync(app.window), { message: "The first window lost another tab, or kept the moved one." }).toEqual(["Roses", "Tulips"]);
  });

  for (const side of ["Top", "Panel"])
    browserAppTest(`lands where the line shows when the system's mouse drops it on another window's tabs at ${side}`, async ({ app, servers }) => {
      await app.setSettingAsync("desktop.tabsSide", side);
      await placeWindowAsync(app);
      const address = await openPagesAsync(app, servers);
      const [second, before] = await openSecondAsync(app, address);

      await dragAsync(app, tabOf(app.window, "Roses"), before);

      await expect.poll(() => titlesAsync(second), { message: "The tab didn't land before the one under the mouse." }).toEqual(["Roses", "Garden"]);
      await expect.poll(() => titlesAsync(app.window), { message: "The first window lost another tab, or kept the moved one." }).toEqual(["Tulips"]);
      await expectPageAsync(second, `${address}roses`, "Roses", "in the other window");
    });

  for (const side of ["Top", "Panel"])
    browserAppTest(`lands with its whole group when the system's mouse drops that on another window's tabs at ${side}, and that window offers each of its pages at once`, async ({ app, servers }) => {
      await app.setSettingAsync("desktop.tabsSide", side);
      await placeWindowAsync(app);
      const address = await openPagesAsync(app, servers);
      const [second, before] = await openSecondAsync(app, address);
      await groupAsync(app, address);

      await dragAsync(app, groupOf(app.window), before);

      await expect(groupOf(second), "The group's name didn't come along.").toHaveCount(1);
      await expect.poll(() => titlesAsync(second), { message: "The group didn't land before the tab under the mouse, in its order." }).toEqual(["Roses", "Tulips", "Garden"]);
      await expect.poll(() => titlesAsync(app.window), { message: "The first window lost another tab, or kept the group's." }).toEqual([LATER]);
      const field = second.locator(ADDRESS_FIELD).filter({ visible: true });
      await expect(field, "None of the group's tabs came to the front.").toHaveValue(/(?:roses|tulips)$/u);
      const unseen = (await field.inputValue()).endsWith("roses") ? "Tulips" : "Roses";
      await field.fill(unseen.toLowerCase());
      await expect(second.locator(OFFERED).filter({ hasText: "Open tab" }), "The address field doesn't offer the group's tab that nobody looked at yet.").toContainText(unseen);
      // The first closes the list, and the second puts the page's address back.
      await field.press("Escape");
      await field.press("Escape");
      for (const title of ["Roses", "Tulips"])
        await expectPageAsync(second, `${address}${title.toLowerCase()}`, title, "in the other window");
    });
});

// Apart from the drags, so that nothing that stops the system's mouse keeps it from running.
browserAppTest.describe("a page's tab that moves to another window by its menu", { tag: [TestProjects.BROWSER_APP_TAG, TestProjects.FOREGROUND_FOCUS_TAG] }, () => {
  browserAppTest("moves to a new window and back by its menu, with its address, and closes the window it leaves empty", async ({ app, servers }) => {
    const address = await openPagesAsync(app, servers);
    const chooseAsync = async (window: Page, title: string): Promise<Locator> => {
      await tabOf(window, title).click({ button: "right" });
      await window.getByRole("menuitem", { name: "Move to window" }).click();
      return window.locator("nol-menu").last().getByRole("menuitem");
    };

    const second = await openWindowAsync(app, "by the tab's menu", async () => await (await chooseAsync(app.window, "Roses")).last().click());
    await expect(tabOf(app.window, "Roses"), "The tab is still in the window it left.").toHaveCount(0);
    await expectPageAsync(second, `${address}roses`, "Roses", "in the new window");
    await (await chooseAsync(second, "Roses")).last().click();

    await expect(tabOf(app.window, "Roses"), "The tab didn't come back.").toHaveCount(1);
    await expectPageAsync(app.window, `${address}roses`, "Roses", "back in its first window");
    await expect.poll(() => windowsOf(app).length, { message: "The window that lost its only tab is still open." }).toBe(1);
  });
});
