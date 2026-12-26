/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HistoryListing } from "@noldova/browser.protocol";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { KeptTabFiles } from "../fixtures/kept-tab-files.ts";
import { SecretStorage } from "../fixtures/secret-storage.ts";
import type { TestApp } from "../fixtures/test-app.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const NEW_TAB_KEY = "ControlOrMeta+KeyT";
const SCROLL = 900;

function pageOf(title: string, body: string = ""): string {
  return `<!doctype html><title>${title}</title><link rel="icon" href="data:,"><body style="margin:0">${body}<div style="height:4000px"></div>`;
}

function tabOf(app: TestApp, name: string | RegExp): Locator {
  return app.window.getByRole("tab", { name, exact: true });
}

function backOf(app: TestApp): Locator {
  return app.window.getByRole("toolbar", { name: "Page", exact: true }).getByRole("button", { name: "Back", exact: true }).filter({ visible: true });
}

async function urlsAsync(app: TestApp): Promise<readonly string[]> {
  return (await app.viewPages.listAsync()).filter(t => !t.isLoading).map(t => t.url);
}

async function visitsAsync(app: TestApp, url: string): Promise<number> {
  return HistoryListing.fromJson(await app.requestAsync("browser.readHistory", { text: "", before: null })).visits.filter(t => t.url === url).length;
}

async function showsAsync(app: TestApp, url: string): Promise<void> {
  await expect.poll(() => urlsAsync(app), { message: `No tab showed ${url}.` }).toContain(url);
}

// A chat's page, and beside it a tab of the person's own at the addresses, one after the other. The tab opens from one an agent double shared,
// since a new tab beside a chat's page belongs to that chat, and the shared one closes again.
async function openOwnAsync(app: TestApp, servers: FixtureServers): Promise<FixtureServer> {
  const docs = await servers.startAsync("docs.localhost", { "/": pageOf("Docs") });
  const hall = await servers.startAsync("hall.open.test", { "/": pageOf("Hall") });
  const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Garden"), "/roses": pageOf("Roses", "<input id=\"note\">") });
  await app.allowLocalSitesAsync([docs.origin]);
  await app.openPageAsync(docs.url("/"));
  await showsAsync(app, docs.url("/"));
  await app.requestAsync("agent-double.shareTab", { url: hall.url("/"), agentName: "Scout" });
  await showsAsync(app, hall.url("/"));
  const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
  await expect(field).toHaveAttribute("aria-label", hall.url("/"));
  await field.focus();
  await app.window.keyboard.press(NEW_TAB_KEY);
  await expect(tabOf(app, "New tab"), "The new tab isn't in front yet.").toHaveAttribute("aria-selected", "true");
  await expect(field, "The address field is still the shared tab's.").not.toHaveAttribute("aria-label", hall.url("/"));
  for (const url of [garden.url("/"), garden.url("/roses")]) {
    await field.fill(url);
    await EntryKey.pressAsync(app.window);
    await showsAsync(app, url);
  }
  await expect(tabOf(app, "Roses")).toHaveCount(1);
  await tabOf(app, /^Hall/u).click({ button: "middle" });
  await expect(tabOf(app, /^Hall/u)).toHaveCount(0);
  return garden;
}

// The row of the tab's menu, which stays open.
async function rowAsync(app: TestApp, name: string): Promise<Locator> {
  await tabOf(app, name).click({ button: "right" });
  const row = app.window.getByRole("menuitem", { name: "Put to sleep" });
  await expect(row).toBeVisible();
  return row;
}

async function closeMenuAsync(app: TestApp): Promise<void> {
  await app.window.keyboard.press("Escape");
  await expect(app.window.getByRole("menu")).toHaveCount(0);
}

async function putToSleepAsync(app: TestApp, url: string): Promise<void> {
  await tabOf(app, "Docs").click();
  const row = await rowAsync(app, "Roses");
  await expect(row, "The row stayed unavailable for a tab nothing keeps awake.").toBeEnabled();
  await row.click();
  await expect(tabOf(app, "Roses, asleep"), "The tab doesn't say that it sleeps.").toHaveCount(1);
  await expect.poll(() => urlsAsync(app), { message: "The sleeping tab's page is still there." }).not.toContain(url);
}

for (const [name, storage] of [["with", SecretStorage.PRESENT], ["without", SecretStorage.ABSENT]] as const)
  test.describe(`a tab the person puts to sleep, ${name} the system's secret storage`, () => {
    test.use({ secretStorage: storage });

    test("gives its page back, and shows it again at the same place with Back as the person selects it", async ({ app, servers }) => {
      const garden = await openOwnAsync(app, servers);
      const roses = garden.url("/roses");
      await app.viewPages.runAtAsync(roses, `scrollTo(0, ${SCROLL})`);
      await expect.poll(() => app.viewPages.runAtAsync(roses, "Math.round(scrollY)")).toBe(String(SCROLL));
      const contents = (await app.viewPages.surfacesAsync()).contents.length;
      await expect.poll(() => visitsAsync(app, roses), { message: "The page isn't in the history." }).toBe(1);
      await putToSleepAsync(app, roses);
      expect((await app.viewPages.surfacesAsync()).contents.length, "The page's contents didn't end.").toBe(contents - 1);
      if (storage === SecretStorage.ABSENT)
        expect(await new KeptTabFiles(app).countAsync(), "Something of the tab is on the disk.").toBe(0);

      await tabOf(app, "Roses, asleep").click();
      await showsAsync(app, roses);
      await expect(tabOf(app, "Roses")).toHaveCount(1);
      await expect.poll(() => app.viewPages.runAtAsync(roses, "Math.round(scrollY)"), { message: "The page came back without its scroll." }).toBe(String(SCROLL));
      expect(await visitsAsync(app, roses), "The page that came back is in the history as a new visit.").toBe(1);
      await backOf(app).click();
      await showsAsync(app, garden.url("/"));
    });
  });

test.describe("a tab that sleeps or may not sleep", () => {
  test.use({ secretStorage: SecretStorage.PRESENT });

  test("comes back at its address with Back after a restart, and closes while it sleeps with nothing left of it", async ({ app, servers }) => {
    const garden = await openOwnAsync(app, servers);
    const roses = garden.url("/roses");
    const kept = new KeptTabFiles(app);
    await putToSleepAsync(app, roses);
    await expect.poll(() => kept.addressesAsync()).toEqual([garden.url("/"), roses]);

    await app.restartAsync();
    await tabOf(app, "Roses").click();
    await showsAsync(app, roses);
    await expect(backOf(app), "The tab came back without the page before.").toBeEnabled();
    await putToSleepAsync(app, roses);
    await tabOf(app, "Roses, asleep").click({ button: "middle" });

    await expect(tabOf(app, /^Roses/u)).toHaveCount(0);
    await expect.poll(() => kept.countAsync(), { message: "The closed tab's pages are still kept." }).toBe(0);
  });

  test("stays awake in view, with typed text in the page or the address field and in a chat, and the menu's row is unavailable", async ({ app, servers }) => {
    const garden = await openOwnAsync(app, servers);
    const roses = garden.url("/roses");
    await expect(await rowAsync(app, "Roses"), "A tab in view may sleep.").toBeDisabled();
    await closeMenuAsync(app);
    await expect(await rowAsync(app, "Docs"), "A chat's page may sleep.").toBeDisabled();
    await closeMenuAsync(app);

    await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).fill("tulips");
    await tabOf(app, "Docs").click();
    await expect(await rowAsync(app, "Roses"), "A tab with text in its address field may sleep.").toBeDisabled();
    await closeMenuAsync(app);
    await tabOf(app, "Roses").click();
    await expect(app.window.locator(ADDRESS_FIELD).filter({ visible: true }), "The tab came back without the typed text.").toHaveValue("tulips");
    // The first closes the list of suggestions, and the second puts the page's address back.
    await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).press("Escape");
    await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).press("Escape");
    await expect(app.window.locator(ADDRESS_FIELD).filter({ visible: true }), "The typed text stayed in the address field.").not.toHaveValue("tulips");
    await app.viewPages.runAtAsync(roses, "document.getElementById('note').focus(); document.execCommand('insertText', false, 'by the wall')");
    await tabOf(app, "Docs").click();
    await expect(await rowAsync(app, "Roses"), "A tab with typed text may sleep.").toBeDisabled();
    await closeMenuAsync(app);

    await app.viewPages.runAtAsync(roses, "document.getElementById('note').value = ''");
    await putToSleepAsync(app, roses);
  });
});
