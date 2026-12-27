/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { BookmarkListing, HistoryListing } from "@noldova/browser.protocol";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { LiveFolder } from "../fixtures/live-folder.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const ROW = "[data-setting=\"browser.siteData\"]";
const SIGNED_IN = "signed in";
const SIGNED_OUT = "signed out";
const GARDEN = "Garden";
const CHAT = "Chat";
const COOKIES_FILE = "Cookies";
const TAB_ICON = { x: 16, y: 16 };
const SIGN_IN = "document.cookie = 'session=1; Max-Age=3600; path=/'; localStorage.setItem('session', '1'); location.reload(); 'started'";

// The page's title says at its load whether the cookie and the stored value of a sign-in are both there, both gone, or only one of them.
function pageOf(name: string): string {
  return `<!doctype html><title>${name}</title><link rel="icon" href="data:,"><script>
    const kept = [document.cookie.includes("session=1"), localStorage.getItem("session") === "1"];
    document.title = ${JSON.stringify(name)} + ", " + (kept.every(t => t) ? ${JSON.stringify(SIGNED_IN)} : kept.some(t => t) ? "half signed in" : ${JSON.stringify(SIGNED_OUT)});
  </script><h1>${name}</h1>`;
}

function startAsync(servers: FixtureServers): Promise<FixtureServer> {
  return servers.startAsync("garden.open.test", { "/": pageOf(GARDEN) });
}

async function showsAsync(app: TestApp, site: FixtureServer, state: string, message: string, name: string = GARDEN): Promise<void> {
  const url = site.url("/");
  await expect.poll(async () => (await app.viewPages.listAsync()).filter(t => t.url === url), { message }).toEqual([new ViewPage(url, `${name}, ${state}`)]);
}

async function signInAsync(app: TestApp, site: FixtureServer, name: string = GARDEN): Promise<void> {
  await showsAsync(app, site, SIGNED_OUT, "The site didn't open signed out.", name);
  await app.viewPages.moveAtAsync(site.url("/"), SIGN_IN);
  await showsAsync(app, site, SIGNED_IN, "The site didn't keep the sign-in.", name);
}

async function openRowAsync(app: TestApp): Promise<Locator> {
  await app.window.getByRole("button", { name: "More", exact: true }).filter({ visible: true }).click();
  await app.window.getByRole("menuitem", { name: "Settings", exact: true }).click();
  return app.window.locator(ROW);
}

async function searchAsync(app: TestApp): Promise<void> {
  await app.window.keyboard.press("ControlOrMeta+Shift+KeyP");
  await expect(app.window.getByRole("combobox", { name: /^Search /u })).toBeFocused();
  await app.window.keyboard.press("End");
  await app.window.keyboard.type("Delete what sites saved");
  await expect(app.window.getByRole("option").first(), "The search doesn't offer the command first.").toHaveAttribute("data-item", "desktop.commands/browser.deleteSiteData");
  await app.window.keyboard.press("Enter");
}

async function answerAsync(app: TestApp, row: Locator, answer: string): Promise<void> {
  await row.getByRole("button", { name: "Delete what sites saved…", exact: true }).click();
  await confirmAsync(app, answer);
  await expect(app.window.getByRole("dialog", { name: "Clear browsing data", exact: true }), "The window stays.").toHaveCount(0);
}

async function confirmAsync(app: TestApp, answer: string): Promise<void> {
  const question = app.window.getByRole("dialog", { name: "Clear browsing data", exact: true });
  await expect(question.getByRole("button", { name: "Cancel", exact: true }), "The question's Cancel doesn't have the focus.").toBeFocused();
  await question.getByRole("button", { name: answer, exact: true }).click();
}

async function deleteAsync(app: TestApp): Promise<void> {
  const row = await openRowAsync(app);
  await answerAsync(app, row, "Clear");
  await expect(row, "The row never said that the data was deleted.").toContainText(/Deleted .+ An open page may look signed in until you reload it\./u);
}

// The tab is as wide as its title, which its page changes as it loads, so the button that closes it can come to lie in its middle. Its icon stays where it is.
async function backToTabAsync(app: TestApp): Promise<void> {
  await app.window.getByRole("tab").filter({ hasText: GARDEN }).click({ position: TAB_ICON });
}

// The site is open in a tab of the person's own.
async function expectDeletedAsync(app: TestApp, garden: FixtureServer): Promise<void> {
  await signInAsync(app, garden);
  await app.requestAsync("browser.addBookmark", { url: garden.url("/"), name: "Roses", image: null });

  const row = await openRowAsync(app);
  await answerAsync(app, row, "Cancel");
  expect(await app.viewPages.viewCookiesAsync(garden.url("/"), garden.origin), "Cancel deleted the site's cookie.").toEqual(["session"]);
  await expect(row, "The row says something was deleted after Cancel.").not.toContainText("Deleted ");
  await answerAsync(app, row, "Clear");
  await expect(row, "The row never said that the data was deleted.").toContainText(/Deleted .+ An open page may look signed in until you reload it\./u);

  expect(await app.viewPages.viewCookiesAsync(garden.url("/"), garden.origin), "The row said so before the cookie was gone.").toEqual([]);
  await showsAsync(app, garden, SIGNED_IN, "The open tab didn't stay as it was.");
  await backToTabAsync(app);
  await app.window.getByRole("button", { name: "Reload", exact: true }).filter({ visible: true }).click();
  await showsAsync(app, garden, SIGNED_OUT, "The open tab's next load didn't show the person signed out.");
  const { visits } = HistoryListing.fromJson(await app.requestAsync("browser.readHistory", { text: "", before: null }));
  const { bookmarks } = BookmarkListing.fromJson(await app.requestAsync("browser.readBookmarks", null));
  expect([visits.map(t => t.url), bookmarks.map(t => t.name)], "The history or the bookmark didn't stay.").toEqual([[garden.url("/")], ["Roses"]]);
}

// Leaves the saved cookies as another key's, which no start of this test can open.
async function lockCookiesAsync(partition: string): Promise<void> {
  const files = (await LiveFolder.entriesAsync(partition)).filter(t => t.isFile() && t.name === COOKIES_FILE);
  expect(files, "The person's own tabs have no file of cookies.").toHaveLength(1);
  for (const file of files) {
    const database = new DatabaseSync(path.join(file.parentPath, file.name));
    try {
      expect(database.prepare("UPDATE cookies SET value = '', encrypted_value = ?").run(Buffer.from("v99 no key of this test opens it")).changes, "The file holds no cookie.").toBe(1);
    }
    finally {
      database.close();
    }
  }
}

test.describe("Delete what sites saved…", () => {
  test("signs the person out of the sites in their own tabs, whose open tab, history and bookmark stay, and leaves a chat's page signed in", async ({ app, servers }) => {
    const garden = await startAsync(servers);
    const chat = await servers.startAsync("chat.localhost", { "/": pageOf(CHAT) });
    await app.allowLocalSitesAsync([chat.origin]);
    await app.openPageAsync(chat.url("/"));
    await signInAsync(app, chat, CHAT);
    await app.requestAsync("agent-double.shareTab", { url: garden.url("/"), agentName: "Scout" });

    await expectDeletedAsync(app, garden);

    expect(await app.viewPages.viewCookiesAsync(chat.url("/"), chat.origin), "The chat's page lost its sign-in.").toEqual(["session"]);
  });

  test("stays and says what wasn't cleared, also when it was started from the window's search with Settings closed, and clears it at the next try", async ({ app, servers }) => {
    const garden = await startAsync(servers);
    await app.requestAsync("agent-double.shareTab", { url: garden.url("/"), agentName: "Scout" });
    await signInAsync(app, garden);
    const dialog = app.window.getByRole("dialog", { name: "Clear browsing data", exact: true });
    await app.viewPages.refuseClearingAsync(true);
    await expect(app.window.locator(ROW), "Settings is open before the search, so the test proves nothing.").toHaveCount(0);

    await searchAsync(app);
    await confirmAsync(app, "Clear");

    await expect(dialog.getByRole("alert"), "Nothing says that the clearing failed.").toHaveText("Not cleared: Cookies and sign-ins. Try again. If that doesn't help, restart the app and try once more.");
    await expect(app.window.locator(ROW), "Settings is open, so the test proves nothing.").toHaveCount(0);
    await showsAsync(app, garden, SIGNED_IN, "The refused clearing signed the person out.");
    await app.viewPages.refuseClearingAsync(false);
    await dialog.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(dialog, "The window stays after the clearing worked.").toHaveCount(0);
    expect(await app.viewPages.viewCookiesAsync(garden.url("/"), garden.origin), "The second try didn't delete the cookie.").toEqual([]);
  });

  test("shows the times for the history in a list as wide as its field, which no time moves or widens", async ({ app }) => {
    await searchAsync(app);
    const dialog = app.window.getByRole("dialog", { name: "Clear browsing data", exact: true });
    const field = dialog.locator(".nol-select-button");
    const edgesOf = async (part: Locator): Promise<readonly number[]> => part.evaluate(t => [t.getBoundingClientRect().left, t.getBoundingClientRect().right]);
    // The list is a whole number of pixels wide and its field isn't, so their edges differ by half a pixel at most.
    const isOnLineAsync = async (part: Locator, line: readonly number[]): Promise<boolean> => (await edgesOf(part)).every((t, index) => Math.abs(t - (line[index] ?? Number.NaN)) <= 0.5);
    await field.waitFor();
    await dialog.evaluate(t => Promise.allSettled(t.getAnimations({ subtree: true }).map(u => u.finished)).then(() => undefined));
    const edges = await edgesOf(field);
    for (const time of ["Last hour", "Last day", "Last week", "All time"]) {
      await field.click();
      await expect.poll(() => isOnLineAsync(app.window.locator(".nol-select-list"), edges), { message: "The list of times doesn't line up with its field." }).toBe(true);
      await app.window.getByRole("option", { name: time, exact: true }).click();
      await expect(field).toHaveText(new RegExp(time));
      expect(await isOnLineAsync(field, edges), `The field moved with "${time}".`).toBe(true);
      expect(await field.locator(".nol-select-value").evaluate(t => t.scrollWidth <= t.clientWidth), `"${time}" is cut.`).toBe(true);
    }
  });

  test("works in a start that can't open the saved sign-ins, and the next start keeps sign-ins again", async ({ app, servers }) => {
    test.skip(process.platform === "win32", "On Windows the engine makes a new key where the old one is lost.");
    const garden = await startAsync(servers);
    await app.requestAsync("agent-double.shareTab", { url: garden.url("/"), agentName: "Scout" });
    await signInAsync(app, garden);
    const [session] = await app.viewPages.sessionsAsync();
    const partition = session?.storagePath ?? null;
    if (Object.isNull(partition))
      throw new Error("The person's own tab keeps nothing on the disk.");
    await app.restartAsync(() => lockCookiesAsync(partition));
    await showsAsync(app, garden, SIGNED_OUT, "The start opened sign-ins it has no key for.");

    await deleteAsync(app);
    await app.restartAsync();
    await backToTabAsync(app);
    await signInAsync(app, garden);
    await app.restartAsync();
    await backToTabAsync(app);

    await showsAsync(app, garden, SIGNED_IN, "The start after the deletion doesn't keep sign-ins.");
  });
});

browserAppTest("Delete what sites saved… in Noldova Browser signs the person out, and the open tab, the history and the bookmark stay", { tag: TestProjects.BROWSER_APP_TAG }, async ({ app, servers }) => {
  const garden = await startAsync(servers);
  const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
  await field.fill(garden.url("/"));
  await EntryKey.pressAsync(app.window);

  await expectDeletedAsync(app, garden);
});
