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
import { NotificationState } from "@noldova/desktop.protocol";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { LiveFolder } from "../fixtures/live-folder.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const ROW = "[data-setting=\"browser.siteData\"]";
const SIGNED_IN = "signed in";
const SIGNED_OUT = "signed out";
const GARDEN = "Garden";
const CHAT = "Chat";
const COOKIES_FILE = "Cookies";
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
  await app.viewPages.runAtAsync(site.url("/"), SIGN_IN);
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
  await confirmAsync(app, "Delete");
}

async function failuresAsync(app: TestApp): Promise<number> {
  const { notifications } = NotificationState.fromJson(await app.requestAsync("desktop.notifications", null));
  return notifications.filter(t => t.post.kind.text === "browser.siteDataNotDeleted").length;
}

async function answerAsync(app: TestApp, row: Locator, answer: string): Promise<void> {
  await row.getByRole("button", { name: "Delete what sites saved…", exact: true }).click();
  await confirmAsync(app, answer);
}

async function confirmAsync(app: TestApp, answer: string): Promise<void> {
  const question = app.window.getByRole("dialog", { name: "Delete what sites saved?", exact: true });
  await expect(question.getByRole("button", { name: "Cancel", exact: true }), "The question's Cancel doesn't have the focus.").toBeFocused();
  await question.getByRole("button", { name: answer, exact: true }).click();
  await expect(question).toHaveCount(0);
}

async function deleteAsync(app: TestApp): Promise<void> {
  const row = await openRowAsync(app);
  await answerAsync(app, row, "Delete");
  await expect(row, "The row never said that the data was deleted.").toContainText(/Deleted .+ An open page may look signed in until you reload it\./u);
}

async function backToTabAsync(app: TestApp): Promise<void> {
  await app.window.getByRole("tab").filter({ hasText: GARDEN }).click();
}

// The site is open in a tab of the person's own.
async function expectDeletedAsync(app: TestApp, garden: FixtureServer): Promise<void> {
  await signInAsync(app, garden);
  await app.requestAsync("browser.addBookmark", { url: garden.url("/"), name: "Roses", image: null });

  const row = await openRowAsync(app);
  await answerAsync(app, row, "Cancel");
  expect(await app.viewPages.viewCookiesAsync(garden.url("/"), garden.origin), "Cancel deleted the site's cookie.").toEqual(["session"]);
  await expect(row, "The row says something was deleted after Cancel.").not.toContainText("Deleted ");
  await answerAsync(app, row, "Delete");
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

  test("says in a notification that stays that not everything was deleted, and opens Settings at the row, when it was started from the window's search, and a deletion that works after a reload takes it back", async ({ app, servers }) => {
    const garden = await startAsync(servers);
    await app.requestAsync("agent-double.shareTab", { url: garden.url("/"), agentName: "Scout" });
    await signInAsync(app, garden);
    const failure = app.window.locator("[data-notification]").filter({ hasText: "Not everything was deleted, so you may still be signed in to some sites." });
    await app.viewPages.refuseClearingAsync(true);
    await expect(app.window.locator(ROW), "Settings is open before the search, so the test proves nothing.").toHaveCount(0);

    await searchAsync(app);

    await expect(failure, "Nothing says that the deletion failed.").toContainText("Try again. If that doesn't help, restart the app and try once more.");
    await expect(app.window.locator(ROW), "The row isn't in view.").toBeInViewport();
    await expect(app.window.locator(ROW), "The row doesn't say that the deletion failed.").toContainText("Not everything was deleted");
    await showsAsync(app, garden, SIGNED_IN, "The refused deletion signed the person out.");
    await app.viewPages.refuseClearingAsync(false);
    expect(await failuresAsync(app), "The app doesn't keep the notification.").toBe(1);
    await app.window.reload();
    await app.waitForStartAsync();
    expect(await failuresAsync(app), "The reload alone took the notification away.").toBe(1);
    await searchAsync(app);
    await expect.poll(() => failuresAsync(app), { message: "The failure stays after the deletion worked." }).toBe(0);
    await backToTabAsync(app);
    await showsAsync(app, garden, SIGNED_OUT, "The second try didn't sign the person out.");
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

browserAppTest("Delete what sites saved… in Noldova Browser signs the person out, and the open tab, the history and the bookmark stay", async ({ app, servers }) => {
  const garden = await startAsync(servers);
  const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
  await field.fill(garden.url("/"));
  await EntryKey.pressAsync(app.window);

  await expectDeletedAsync(app, garden);
});
