/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { Locator, Page } from "playwright/test";

import { expect } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import { ReopenKey } from "../fixtures/reopen-key.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const WINDOW_ADDRESS = "desktop-window:";
const NEW_WINDOW_KEY = "ControlOrMeta+Shift+KeyN";
const NEW_TAB_KEY = "ControlOrMeta+KeyT";
const NEW_TAB_LABEL = process.platform === "darwin" ? "⌘T" : "Ctrl+T";
const TITLE = "Docs";
const VIEW = ".nol-browser-page-view";
const FILES_PAGE = "<!doctype html><title>Files</title><link rel=\"icon\" href=\"data:,\"><a href=\"/file\" style=\"position:fixed;inset:0\">File</a>";
const FILE = "half a file ".repeat(50_000);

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

async function openListAsync(window: Page, name: string): Promise<void> {
  await window.getByRole("button", { name: "More", exact: true }).filter({ visible: true }).click();
  await window.getByRole("menuitem", { name }).click();
  await expect(window.getByRole("tab", { name, exact: true }), `${name} didn't open.`).toHaveCount(1);
}

async function closeTabAsync(window: Page): Promise<void> {
  await tabsOf(window).click({ button: "middle" });
  await expect(tabsOf(window), "The last tab didn't close, or another one opened.").toHaveCount(0);
}

function openFromDockAsync(app: TestApp): Promise<void> {
  return app.application.evaluate(({ app: electron }) => electron.dock?.getMenu()?.items.find((t: { readonly label: string }) => t.label === "New Window")?.click());
}

// The person's way to one more window with the system's own means: the Dock icon's menu on macOS, and another start elsewhere.
async function openFromLauncherAsync(app: TestApp, beside: string): Promise<Page> {
  const how = `${process.platform === "darwin" ? "from the Dock" : "by another start"} ${beside}`;
  const window = await openWindowAsync(app, how, () => process.platform === "darwin" ? openFromDockAsync(app) : app.launchAgainAsync());
  await expectNewTabAsync(window, how);
  return window;
}

browserAppTest.describe("the windows of an app that is a browser", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  browserAppTest("saved web files open once in front at startup and while running", async ({ app }) => {
    const first = path.join(app.dataDirectory, "First page.html");
    const second = path.join(app.dataDirectory, "Second page.htm");
    const missing = path.join(app.dataDirectory, "Last page.xhtml");
    await writeFile(first, "<!doctype html><title>First saved page</title>");
    await writeFile(second, "<!doctype html><title>Second saved page</title>");
    await app.restartAsync(undefined, first);
    await expect(app.window.getByRole("tab", { name: "First saved page", selected: true })).toHaveCount(1);
    await expect(tabsOf(app.window)).toHaveCount(1);
    await app.launchAgainAsync("--open-web-link", "--", pathToFileURL(second).href);
    await expect(app.window.getByRole("tab", { name: "Second saved page", selected: true })).toHaveCount(1);
    await expect(tabsOf(app.window)).toHaveCount(2);
    await app.launchAgainAsync("--open-web-link", "--", missing);
    const notice = app.window.locator("nol-browser-page-state").filter({ visible: true });
    await expect(notice.getByRole("heading", { name: "Can't open this file" })).toBeVisible();
    await expect(app.window.getByRole("tab", { name: /^Last page\.xhtml(?:,|$)/u, selected: true })).toHaveCount(1);
    await expect(notice).toContainText("Last page.xhtml");
    await expect(notice).not.toContainText(app.dataDirectory);
    await writeFile(missing, '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Last saved page</title></head><body/></html>');
    await notice.getByRole("button", { name: "Try again" }).click();
    await expect(app.window.getByRole("tab", { name: "Last saved page", selected: true })).toHaveCount(1);
    await expect(tabsOf(app.window)).toHaveCount(3);
    expect(windowsOf(app)).toHaveLength(1);
  });

  browserAppTest("a refused link from another program shows the address refusal in its own tab", async ({ app }) => {
    await expectNewTabAsync(app.window, "at startup");
    await app.launchAgainAsync("--open-web-link", "--", "http://*.open.test/");
    await expect(tabsOf(app.window)).toHaveCount(2);
    const notice = app.window.locator("nol-browser-request-notice");
    await expect(notice.getByText("Type a web address, such as example.com.")).toBeVisible();
  });

  browserAppTest("two launch links replace only the new tab and a later start restores both pages behind its link", async ({ app, servers }) => {
    const server = await servers.startAsync("docs.open.test", {
      "/first": "<!doctype html><title>First link</title>",
      "/second": "<!doctype html><title>Second link</title>",
      "/third": "<!doctype html><title>Third link</title>"
    });
    await app.setSettingAsync("browser.startTabs", "NewTab");
    await app.restartAsync(undefined, server.url("/first"), server.url("/second"));
    await expect(app.window.getByRole("tab", { name: "Second link", selected: true })).toHaveCount(1);
    await expect(tabsOf(app.window)).toHaveCount(2);
    await app.window.getByRole("tab", { selected: false }).click();
    await expect(app.window.getByRole("tab", { name: "First link", selected: true })).toHaveCount(1);
    await app.setSettingAsync("browser.startTabs", "LastTabs");
    await app.restartAsync(undefined, server.url("/third"));
    await expect(app.window.getByRole("tab", { name: "Third link", selected: true })).toHaveCount(1);
    await expect(tabsOf(app.window)).toHaveCount(3);
    for (const name of ["First link", "Second link"])
      await expect(app.window.getByRole("tab", { name, selected: false })).toHaveCount(1);
  });

  browserAppTest("a cold link opens once in front and later links open in the last used window", async ({ app, servers }) => {
    const server = await servers.startAsync("docs.open.test", {
      "/first": "<!doctype html><title>First link</title>",
      "/second": "<!doctype html><title>Second link</title>",
      "/third": "<!doctype html><title>Third link</title>"
    });
    await app.restartAsync(undefined, server.url("/first"));
    await expect(app.window.getByRole("tab", { name: "First link", selected: true })).toHaveCount(1);
    await expect(tabsOf(app.window)).toHaveCount(1);
    const field = app.window.locator(ADDRESS_FIELD);
    await field.click();
    await expect(field).toBeFocused();
    const other = await openWindowAsync(app, "with the key", () => app.window.keyboard.press(NEW_WINDOW_KEY));
    await expectNewTabAsync(other, "with the key");
    await other.bringToFront();
    await app.launchAgainAsync("--open-web-link", "--", server.url("/second"), server.url("/third"));
    await expect(tabsOf(other)).toHaveCount(3);
    const selected = other.getByRole("tab", { name: /Second link|Third link/u, selected: true });
    await expect(selected).toHaveCount(1);
    const remaining = (await selected.innerText()).includes("Second link") ? "Third link" : "Second link";
    await other.getByRole("tab", { selected: false }).filter({ hasNotText: "New tab" }).click();
    await expect(other.getByRole("tab", { name: remaining, selected: true })).toHaveCount(1);
    await expect(app.window.getByRole("tab", { name: "First link" })).toHaveCount(1);
    await expect(app.window.getByRole("tab", { name: /Second link|Third link/u })).toHaveCount(0);
    expect(windowsOf(app)).toHaveLength(2);
  });

  browserAppTest("each come back at the app's start with the chosen page alone, in place of its page and its history or bookmarks", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.open.test", { "/": `<!doctype html><title>${TITLE}</title><link rel="icon" href="data:,">` });
    const start = await servers.startAsync("start.open.test", { "/": "<!doctype html><title>Start</title><link rel=\"icon\" href=\"data:,\">" });
    await expectNewTabAsync(app.window, "at startup");
    const [lone, beside] = [await openWindowAsync(app, "for the history", () => app.window.keyboard.press(NEW_WINDOW_KEY)), app.window];
    await expectNewTabAsync(lone, "for the history");
    await openListAsync(lone, "History");
    await lone.getByRole("tab", { name: "New tab", exact: true }).click({ button: "middle" });
    await expect(tabsOf(lone)).toHaveCount(1);
    await beside.locator(ADDRESS_FIELD).fill(docs.url("/"));
    await EntryKey.pressAsync(beside);
    await expect(beside.getByRole("tab", { name: TITLE, exact: true }), "The page didn't open.").toHaveCount(1);
    await openListAsync(beside, "Bookmarks");
    await expect(tabsOf(beside)).toHaveCount(2);
    await app.setSettingAsync("browser.startTabs", "ChosenPage");
    await app.setSettingAsync("browser.startPage", start.url("/"));

    await app.restartAsync();

    await expect.poll(() => windowsOf(app).length, { message: "The two windows didn't come back." }).toBe(2);
    for (const window of windowsOf(app)) {
      await expect(window.getByRole("tab", { name: "Start", exact: true }), "A window started without the chosen page.").toHaveCount(1);
      await expect(tabsOf(window), "A window kept a tab from last time beside the chosen page.").toHaveCount(1);
    }
  });

  browserAppTest("each start with a new tab whose address field has the focus, though the person wants no tab after the last one closed", async ({ app, servers }) => {
    await app.setSettingAsync("browser.lastTab", "NoTab");

    await browserAppTest.step("a window from the key", async () => {
      const window = await openWindowAsync(app, "with the key", () => app.window.keyboard.press(NEW_WINDOW_KEY));
      await expectNewTabAsync(window, "with the key");
      await closeTabAsync(window);
      await window.keyboard.press(NEW_TAB_KEY);
      await expectNewTabAsync(window, "with the key, after the key for a new tab,");
      await closeTabAsync(window);
      await expect(window.getByRole("heading", { name: "No tab is open" })).toBeVisible();
      await expect(window.locator("nol-window-row").getByRole("button", { name: "New tab", exact: true })).toBeVisible();
      await expect(window.locator("nol-browser-no-tab").getByText(NEW_TAB_LABEL, { exact: true })).toBeVisible();
      await window.locator("nol-browser-no-tab").getByRole("button", { name: "New tab" }).click();
      await expectNewTabAsync(window, "with the key, after the button for a new tab,");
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
      await ReopenKey.pressAsync(window);

      await expect(window.getByRole("tab", { name: TITLE, exact: true }), "The closed page didn't come back with its key.").toHaveCount(1);
      await expect(tabsOf(window), "Another tab came back beside it.").toHaveCount(1);
      await expect(window.locator(ADDRESS_FIELD)).toHaveValue(docs.url("/"));
      await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The page didn't load again." }).toContain(TITLE);
    });

    await browserAppTest.step("a window from the system's launcher", () => openFromLauncherAsync(app, "beside others"));

    await browserAppTest.step("a window that closes with its last tab", async () => {
      await app.setSettingAsync("browser.lastTab", "CloseWindow");
      const before = windowsOf(app).length;
      const window = await openWindowAsync(app, "with the key", () => app.window.keyboard.press(NEW_WINDOW_KEY));
      await expectNewTabAsync(window, "with the key");
      await tabsOf(window).click({ button: "middle" });
      await expect.poll(() => windowsOf(app).length, { message: "The window didn't close with its last tab." }).toBe(before);
      await expect(tabsOf(app.window)).toHaveCount(1);
      await app.setSettingAsync("browser.lastTab", "NoTab");
    });

    await browserAppTest.step("the app's next start", async () => {
      await closeTabAsync(app.window);
      for (const window of windowsOf(app).filter(t => t !== app.window))
        await (await app.application.browserWindow(window)).evaluate(t => t.close());
      await expect.poll(() => windowsOf(app).length, { message: "The other windows didn't close." }).toBe(1);
      await app.restartAsync();
      await expectNewTabAsync(app.window, "by the app's next start");
    });

    // On macOS the app doesn't end with its last window, so nothing asks there.
    if (process.platform !== "darwin")
      await browserAppTest.step("the last tab's close while a file downloads, which asks before the app ends", async () => {
        const files = await servers.startAsync("files.open.test", { "/": FILES_PAGE });
        const half = files.serveHalf("/file", FILE, { "content-type": "text/plain", "content-disposition": "attachment; filename=\"file.txt\"" });
        await app.setSettingAsync("browser.lastTab", "CloseWindow");
        const field = app.window.locator(ADDRESS_FIELD);
        await field.fill(files.url("/"));
        await EntryKey.pressAsync(app.window);
        await expect(app.window.getByRole("tab", { name: "Files", exact: true }), "The page didn't open.").toHaveCount(1);
        await expect.poll(() => app.viewPages.runAsync("String(performance.getEntriesByName(\"first-contentful-paint\").length > 0)"), { message: "The page never painted." }).toBe("true");
        await app.window.locator(VIEW).filter({ visible: true }).click();
        await expect(app.window.getByRole("button", { name: /^Downloads/u }).filter({ visible: true }), "The file didn't start to download.").toBeVisible();

        await tabsOf(app.window).click({ button: "middle" });
        const question = app.window.getByRole("dialog", { name: "Work is still running" });
        await expect(question, "Nothing asked about the download.").toBeVisible();
        await question.getByRole("button", { name: "Cancel" }).click();

        await expect(app.window.getByText("No tab is open"), "The window that stayed open doesn't say that it has no tab.").toBeVisible();
        half.finish();
        await expect.poll(async () => existsSync(path.join(app.downloadsFolder, "file.txt")) ? await readFile(path.join(app.downloadsFolder, "file.txt"), "utf8") : null,
          { message: "The download didn't go on after Cancel." }).toBe(FILE);
        await app.window.keyboard.press(NEW_TAB_KEY);
        await expectNewTabAsync(app.window, "with the key after Cancel");

        await tabsOf(app.window).click({ button: "middle" });
        await expect.poll(() => windowsOf(app).length, { message: "The window didn't close with its new tab." }).toBe(0);
        await app.startAgainAsync();
        await expectNewTabAsync(app.window, "by the start after an unused new tab");
      });

    await browserAppTest.step("the tab the last window closed with, which comes back at the next start", async () => {
      const docs = await servers.startAsync("docs.open.test", { "/": `<!doctype html><title>${TITLE}</title><link rel="icon" href="data:,"><p>${TITLE}</p>` });
      await app.setSettingAsync("browser.lastTab", "CloseWindow");
      const field = app.window.locator(ADDRESS_FIELD);
      await field.fill(docs.url("/"));
      await EntryKey.pressAsync(app.window);
      await expect(app.window.getByRole("tab", { name: TITLE, exact: true }), "The page didn't open.").toHaveCount(1);
      await tabsOf(app.window).click({ button: "middle" });

      // On macOS the app runs on without a window. On Windows and Linux it ends with its last one.
      if (process.platform === "darwin") {
        await expect.poll(() => windowsOf(app).length, { message: "The last window didn't close with its last tab." }).toBe(0);
        const returned = await openWindowAsync(app, "with the Dock icon", () => app.application.evaluate(({ app: electron }) => electron.emit("activate")));
        await expect(returned.getByRole("tab", { name: TITLE, exact: true }), "The window opened with the Dock icon hasn't its last tab.").toHaveCount(1);
        await expect(tabsOf(returned)).toHaveCount(1);
        await tabsOf(returned).click({ button: "middle" });
        await expect.poll(() => windowsOf(app).length, { message: "The window opened with the Dock icon didn't close with its last tab." }).toBe(0);
        const window = await openFromLauncherAsync(app, "without another");
        await ReopenKey.pressAsync(window);
        await expect(window.getByRole("tab", { name: TITLE, exact: true }), "The closed tab didn't come back with its key.").toHaveCount(1);
        await window.getByRole("tab", { name: "New tab", exact: true }).click({ button: "middle" });
        await expect(tabsOf(window)).toHaveCount(1);
        await tabsOf(window).click({ button: "middle" });
        await expect.poll(() => windowsOf(app).length, { message: "The window from the Dock didn't close with its last tab." }).toBe(0);
        await app.endAsync();
      }
      await app.startAgainAsync();

      expect(windowsOf(app), "Another window opened beside it.").toHaveLength(1);
      await expect(app.window.getByRole("tab", { name: TITLE, exact: true }), "The last tab didn't come back.").toHaveCount(1);
      await expect(tabsOf(app.window), "Another tab opened beside it.").toHaveCount(1);
      await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The page didn't load again." }).toEqual([TITLE]);
    });
  });
});
