/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";

import type { Locator, Page } from "playwright/test";

import { expect } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { TestApp } from "../fixtures/test-app.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const WINDOW_ADDRESS = "desktop-window:";
const NEW_WINDOW_KEY = "ControlOrMeta+Shift+KeyN";
const NEW_TAB_KEY = "ControlOrMeta+KeyT";
const REOPEN_KEY = "ControlOrMeta+Shift+KeyT";
const COMMANDS_KEY = "ControlOrMeta+Shift+KeyP";
const REOPEN_TITLE = "Reopen closed tab";
const TITLE = "Docs";
// Playwright's own switches, which belong to the app it started.
const DEBUGGING_SWITCHES: readonly string[] = ["--inspect", "--remote-debugging"];

function windowsOf(app: TestApp): readonly Page[] {
  return app.application.windows().filter(t => t.url().startsWith(WINDOW_ADDRESS));
}

function tabsOf(window: Page): Locator {
  return window.getByRole("tab");
}

async function openWindowAsync(app: TestApp, how: string, open: () => Promise<unknown>): Promise<Page> {
  const before = windowsOf(app);
  await open();
  await expect.poll(() => windowsOf(app).length, { message: `No window opened ${how}.` }).toBe(before.length + 1);
  const opened = windowsOf(app).find(t => !before.includes(t));
  if (Object.isUndefined(opened))
    throw new Error(`The window opened ${how} is gone.`);
  return opened;
}

async function expectNewTabAsync(window: Page, how: string): Promise<void> {
  await expect(window.getByRole("tab", { name: "New tab", exact: true }), `The window opened ${how} has no new tab.`).toHaveCount(1);
  await expect(tabsOf(window), `The window opened ${how} has more than its new tab.`).toHaveCount(1);
  await expect(window.locator(ADDRESS_FIELD), `The window opened ${how} hasn't the focus in its address field.`).toBeFocused();
}

async function closeTabAsync(window: Page): Promise<void> {
  await tabsOf(window).click({ button: "middle" });
  await expect(tabsOf(window), "The last tab didn't close, or another one opened.").toHaveCount(0);
}

// The runtime part tells each window of a closed tab after the tab is gone. Until then the key does nothing, and the commands a window lists are
// those that can run in it.
async function expectReopenAsync(window: Page): Promise<void> {
  const commands = window.locator(".nol-search-pane");
  await window.keyboard.press(COMMANDS_KEY);
  // The commands show a moment before their field takes the focus, and until then a key goes to whatever had it.
  await expect(commands.getByRole("combobox"), "The window's commands didn't open.").toBeFocused();
  await window.keyboard.type(REOPEN_TITLE);
  await expect(commands.locator("[role=option][data-item='desktop.commands/browser.reopenClosedTab']"), "The window doesn't know of the closed tab.").toHaveCount(1);
  await window.keyboard.press("Escape");
  await expect(commands, "The window's commands didn't close.").toHaveCount(0);
}

async function startAgainAsync(app: TestApp, ...more: readonly string[]): Promise<void> {
  const [program = "", ...parameters] = await app.application.evaluate(() => [process.execPath, ...process.argv.slice(1)]);
  const start = spawn(program, [...parameters.filter(t => !DEBUGGING_SWITCHES.some(u => t.startsWith(u))), ...more], { stdio: "ignore" });
  await once(start, "exit");
}

browserAppTest.describe("the windows of an app that is a browser", () => {
  // One test, so only one part of a run builds the app.
  browserAppTest("each start with a new tab whose address field has the focus, though the person wants no tab after the last one closed", async ({ app, servers }) => {
    await app.setSettingAsync("browser.lastTab", "NoTab");

    await browserAppTest.step("a window from the key", async () => {
      const window = await openWindowAsync(app, "with the key", () => app.window.keyboard.press(NEW_WINDOW_KEY));
      await expectNewTabAsync(window, "with the key");
      await closeTabAsync(window);
      await window.keyboard.press(NEW_TAB_KEY);
      await expectNewTabAsync(window, "with the key, after the key for a new tab,");
    });

    await browserAppTest.step("a closed page, back with its key in a window without a tab", async () => {
      const docs = await servers.startAsync("docs.open.test", { "/": `<!doctype html><title>${TITLE}</title><link rel="icon" href="data:,"><p>${TITLE}</p>` });
      const window = await openWindowAsync(app, "for a page", () => app.window.keyboard.press(NEW_WINDOW_KEY));
      await expectNewTabAsync(window, "for a page");
      const field = window.locator(ADDRESS_FIELD);
      await field.fill(docs.url("/"));
      await EntryKey.pressAsync(window);
      await expect(window.getByRole("tab", { name: TITLE, exact: true }), "The page didn't open.").toHaveCount(1);
      await closeTabAsync(window);
      await expectReopenAsync(window);

      await window.keyboard.press(REOPEN_KEY);

      await expect(window.getByRole("tab", { name: TITLE, exact: true }), "The closed page didn't come back with its key.").toHaveCount(1);
      await expect(tabsOf(window), "Another tab came back beside it.").toHaveCount(1);
      await expect(window.locator(ADDRESS_FIELD)).toHaveValue(docs.url("/"));
      await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The page didn't load again." }).toContain(TITLE);
    });

    await browserAppTest.step("a window from the system's launcher", async () => {
      const how = process.platform === "darwin" ? "from the Dock" : "by another start";
      const window = await openWindowAsync(app, how, () => process.platform === "darwin"
        ? app.application.evaluate(({ app: electron }) => electron.dock?.getMenu()?.items.find((t: { readonly label: string }) => t.label === "New Window")?.click())
        : startAgainAsync(app));
      await expectNewTabAsync(window, how);
    });

    await browserAppTest.step("the app's next start", async () => {
      await closeTabAsync(app.window);
      for (const window of windowsOf(app).filter(t => t !== app.window))
        await (await app.application.browserWindow(window)).evaluate(t => t.close());
      await expect.poll(() => windowsOf(app).length, { message: "The other windows didn't close." }).toBe(1);
      await app.restartAsync();
      await expectNewTabAsync(app.window, "by the app's next start");
    });
  });
});
