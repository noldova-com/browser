/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { HistoryListing, type HistoryVisit } from "@noldova/browser.protocol";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { LiveFolder } from "../fixtures/live-folder.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const AGENT = "Scout";
const AGENT_BAR = "nol-browser-agent-bar";
const VIEW = ".nol-browser-page-view";
const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const SUGGESTION = ".nol-browser-toolbar-suggestions [role=option]";
const HISTORY = "nol-browser-history";
const NEW_PAGE = ".nol-tab-row-command[data-command=\"browser.newPage\"]";
const HISTORY_FILE = "history.sqlite";
const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session/mu;
const ICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\"><rect width=\"16\" height=\"16\" fill=\"green\"/></svg>";
const LINK_BOX = "display:inline-block;width:100px;height:40px";

function pageOf(title: string, body: string = ""): string {
  return `<!doctype html><title>${title}</title><body style="margin:0">${body}`;
}

// Two public sites: a garden with a link, a redirect and a forward by script, and the shop they lead to.
class VisitedSites {
  public readonly garden: FixtureServer;
  public readonly shop: FixtureServer;

  private constructor(garden: FixtureServer, shop: FixtureServer) {
    this.garden = garden;
    this.shop = shop;
  }

  public static async startAsync(servers: FixtureServers): Promise<VisitedSites> {
    const garden = await servers.startAsync("garden.open.test", {});
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf("Shop"), "/last": pageOf("Last") });
    garden.serve("/", pageOf("Garden", `<a href="${shop.url("/")}" style="${LINK_BOX}">Shop</a>`));
    garden.serve("/forward", pageOf("Forward", `<script>location.href = ${JSON.stringify(shop.url("/last"))};</script>`));
    garden.redirect("/redirect", shop.url("/last"));
    return new VisitedSites(garden, shop);
  }
}

// The history as the app's window reads it.
class SavedHistory {
  private readonly app: TestApp;

  public constructor(app: TestApp) {
    this.app = app;
  }

  public async readAsync(): Promise<readonly HistoryVisit[]> {
    return HistoryListing.fromJson(await this.app.requestAsync("browser.readHistory", { text: "", before: null })).visits;
  }

  public async titlesAsync(): Promise<readonly string[]> {
    return (await this.readAsync()).map(t => t.title);
  }

  // Whether the history's file or its log holds the text. The module writes the file anew after a removal, so one of its files can go away between the reads.
  public async holdsAsync(text: string): Promise<boolean> {
    const files = (await LiveFolder.entriesAsync(this.app.dataDirectory)).filter(t => t.isFile() && t.name.startsWith(HISTORY_FILE));
    expect(files, "The history has no file.").not.toEqual([]);
    return (await Promise.all(files.map(t => LiveFolder.readAsync(path.join(t.parentPath, t.name))))).some(t => t?.includes(text) === true);
  }
}

function callAsync(app: TestApp, name: string, input: JsonObject): Promise<JsonValue> {
  return app.requestAsync("agent-double.callTool", { name, input });
}

// Opens the address in the person's own browsing. The tab is shared, which changes nothing until the agent acts.
async function openAsync(app: TestApp, url: string, title: string): Promise<void> {
  await app.requestAsync("agent-double.shareTab", { url, agentName: AGENT });
  await showsAsync(app, title);
}

async function showsAsync(app: TestApp, title: string): Promise<void> {
  await expect.poll(async () => (await app.viewPages.listAsync()).filter(t => !t.isLoading).map(t => t.title), { message: `The tab never showed ${title}.` }).toEqual([title]);
}

async function typeAsync(app: TestApp, url: string): Promise<void> {
  const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
  await field.fill(url);
  await EntryKey.pressAsync(app.window);
}

async function openHistoryAsync(app: TestApp): Promise<void> {
  await app.window.getByRole("button", { name: "More", exact: true }).filter({ visible: true }).click();
  await app.window.getByRole("menuitem", { name: "History" }).click();
}

async function pressLinkAsync(app: TestApp, url: string): Promise<void> {
  await expect.poll(() => app.viewPages.runAtAsync(url, "performance.getEntriesByName(\"first-contentful-paint\").length > 0"), { message: "The page never painted." }).toBe("true");
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  await app.window.mouse.click(box.x + 50, box.y + 20);
}

async function agentClicksShopAsync(app: TestApp): Promise<void> {
  let tab = "";
  await expect.poll(async () => {
    tab = TAB_LINE.exec(ToolReply.textOf(await callAsync(app, "browser_tabs", {})))?.[1] ?? "";
    return tab;
  }, { message: "browser_tabs never listed the shared tab." }).not.toBe("");
  await app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
  const reference = /- link "Shop"[^[]*\[(e\d+)\]/u.exec(ToolReply.textOf(await callAsync(app, "browser_snapshot", { tab })))?.[1] ?? "";
  expect(reference, "The snapshot has no link Shop.").not.toBe("");
  await app.requestAsync("agent-double.planAnswer", { action: "browser.clickInSharedTab", answer: "allowOnce" });
  await callAsync(app, "browser_click", { tab, reference });
}

test.describe("the history of the person's own tabs", () => {
  test("holds each page once: a link's, a redirect's last, a forward's both and a move within the page, and not a reload, Back or a part of the page", async ({ app, servers }) => {
    const { garden, shop } = await VisitedSites.startAsync(servers);
    const history = new SavedHistory(app);
    await openAsync(app, garden.url("/"), "Garden");
    await expect.poll(() => history.titlesAsync(), { message: "The first page isn't in the history." }).toEqual(["Garden"]);

    await pressLinkAsync(app, garden.url("/"));
    await showsAsync(app, "Shop");
    await expect.poll(() => history.titlesAsync()).toEqual(["Shop", "Garden"]);
    const before = await history.readAsync();
    await app.window.getByRole("toolbar", { name: "Page", exact: true }).getByRole("button", { name: "Reload", exact: true }).filter({ visible: true }).click();
    await expect.poll(() => shop.pagePaths.filter(t => t === "/").length, { message: "The page didn't load again." }).toBe(2);
    await showsAsync(app, "Shop");
    await app.window.getByRole("toolbar", { name: "Page", exact: true }).getByRole("button", { name: "Back", exact: true }).filter({ visible: true }).click();
    await showsAsync(app, "Garden");
    await app.viewPages.runAtAsync(garden.url("/"), "location.hash = 'roses'");
    await app.viewPages.runAsync("history.pushState(null, '', '/step'); document.title = 'Step'");
    await expect.poll(() => history.titlesAsync(), { message: "The move within the page isn't in the history." }).toEqual(["Step", "Shop", "Garden"]);
    expect((await history.readAsync()).slice(1).map(t => t.toJson()), "A reload or Back changed an entry.").toEqual(before.map(t => t.toJson()));

    await typeAsync(app, garden.url("/redirect"));
    await showsAsync(app, "Last");
    await expect.poll(() => history.titlesAsync()).toEqual(["Last", "Step", "Shop", "Garden"]);
    await typeAsync(app, garden.url("/forward"));
    await expect.poll(async () => (await history.readAsync()).map(t => t.url), { message: "The forward isn't in the history." })
      .toEqual([shop.url("/last"), garden.url("/forward"), garden.url("/step"), shop.url("/"), garden.url("/")]);
  });

  test("holds the address typed in a new tab whose page came before the view told of its loads, once, and the next page", async ({ app, servers }) => {
    const { garden, shop } = await VisitedSites.startAsync(servers);
    const history = new SavedHistory(app);
    await openAsync(app, garden.url("/"), "Garden");
    await expect.poll(() => history.titlesAsync()).toEqual(["Garden"]);

    await app.viewPages.holdPageEventsAsync(shop.url("/"));
    await app.window.locator(NEW_PAGE).click();
    // An address asked for before the view is attached waits for its events, so only one typed after that can come before them.
    await expect.poll(() => app.viewPages.heldCountAsync(), { message: "The new tab's view was never attached." }).toBe(1);
    await expect(app.window.locator(ADDRESS_FIELD).filter({ visible: true })).toHaveValue("");
    await typeAsync(app, shop.url("/"));
    await expect.poll(() => history.titlesAsync(), { message: "The page typed in the new tab isn't in the history." }).toEqual(["Shop", "Garden"]);
    await typeAsync(app, shop.url("/last"));
    await expect.poll(() => history.titlesAsync()).toEqual(["Last", "Shop", "Garden"]);
  });

  test("holds nothing an agent opened in a shared tab, nor anything while saving is off, and goes on with the person's next page after Take over", async ({ app, servers }) => {
    const { garden, shop } = await VisitedSites.startAsync(servers);
    const history = new SavedHistory(app);
    await app.requestAsync("browser.allowTypedAddress", { profileKey: "links", url: shop.url("/") });
    await openAsync(app, garden.url("/"), "Garden");
    await expect.poll(() => history.titlesAsync()).toEqual(["Garden"]);

    await agentClicksShopAsync(app);
    await showsAsync(app, "Shop");
    const takeOver = app.window.locator(AGENT_BAR).filter({ visible: true }).getByRole("button", { name: "Take over" });
    await takeOver.click();
    await expect(takeOver).toHaveCount(0);
    await typeAsync(app, shop.url("/last"));
    await showsAsync(app, "Last");
    await expect.poll(() => history.titlesAsync(), { message: "The agent's page is in the history, or the person's isn't." }).toEqual(["Last", "Garden"]);

    await app.setSettingAsync("browser.saveHistory", false);
    await typeAsync(app, garden.url("/"));
    await showsAsync(app, "Garden");
    await app.setSettingAsync("browser.saveHistory", true);
    await typeAsync(app, shop.url("/last"));
    await showsAsync(app, "Last");
    const last = async (): Promise<number> => (await history.readAsync()).find(t => t.title === "Garden")?.visitedAt ?? 0;
    const garden1 = await last();
    await typeAsync(app, garden.url("/"));
    await showsAsync(app, "Garden");

    await expect.poll(async () => await last() > garden1, { message: "The page after saving went on isn't in the history." }).toBe(true);
    expect(await history.titlesAsync()).toEqual(["Garden", "Last"]);
  });

  test("shows on its page, where a press opens an entry, and leaves nothing in its file of what the person removed", { tag: TestProjects.FOREGROUND_FOCUS_TAG }, async ({ app, servers }) => {
    const { garden, shop } = await VisitedSites.startAsync(servers);
    const saved = new SavedHistory(app);
    await openAsync(app, garden.url("/"), "Garden");
    await typeAsync(app, shop.url("/"));
    await showsAsync(app, "Shop");
    await typeAsync(app, shop.url("/last"));
    await showsAsync(app, "Last");
    await expect.poll(() => saved.titlesAsync()).toEqual(["Last", "Shop", "Garden"]);

    await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).fill("garden");
    await expect(app.window.locator(SUGGESTION).filter({ hasText: "History" }), "The address field doesn't offer the visited page.").toContainText(garden.hosts[0] ?? "");
    await app.window.keyboard.press("Escape");
    await openHistoryAsync(app);
    const page = app.window.locator(HISTORY);
    const titles = page.locator(".title");
    await expect(titles).toHaveText(["Last", "Shop", "Garden"]);
    await expect(page.getByRole("heading")).toHaveText(["Today"]);

    await titles.first().hover();
    await page.getByRole("button", { name: "Remove Last from history" }).click();
    await expect(titles).toHaveText(["Shop", "Garden"]);
    await expect.poll(() => saved.holdsAsync("/last"), { message: "The removed page's address is still in the file." }).toBe(false);
    expect(await saved.holdsAsync(shop.url("/")), "The other page's address isn't in the file.").toBe(true);
    await titles.first().click({ button: "right" });
    await app.window.getByRole("menuitem", { name: "Remove everything from shop.open.test" }).click();
    await expect(titles).toHaveText(["Garden"]);
    await expect.poll(() => saved.holdsAsync(shop.url("/")), { message: "The removed site's address is still in the file." }).toBe(false);
    await page.getByRole("searchbox").or(page.getByRole("textbox")).fill("nothing");
    await expect(page.getByRole("status")).toHaveText("No page in the history holds “nothing”.");
    await page.getByRole("textbox").fill("");
    await titles.first().click();
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title).sort(), { message: "The entry didn't open in a tab of its own." }).toEqual(["Garden", "Last"]);

    await app.requestAsync("browser.clearHistory", null);
    expect(await saved.titlesAsync()).toEqual([]);
    await expect.poll(() => saved.holdsAsync(garden.url("/")), { message: "The cleared history's address is still in the file." }).toBe(false);
    await app.restartAsync();
    expect(await saved.titlesAsync()).toEqual([]);
  });

  test("keeps the page a tab just went to within itself when the person removes another entry", { tag: TestProjects.FOREGROUND_FOCUS_TAG }, async ({ app, servers }) => {
    const { garden, shop } = await VisitedSites.startAsync(servers);
    const saved = new SavedHistory(app);
    await openAsync(app, garden.url("/"), "Garden");
    await typeAsync(app, shop.url("/"));
    await showsAsync(app, "Shop");
    await expect.poll(() => saved.titlesAsync()).toEqual(["Shop", "Garden"]);
    await openHistoryAsync(app);
    const titles = app.window.locator(HISTORY).locator(".title");
    await expect(titles).toHaveText(["Shop", "Garden"]);
    await titles.last().hover();

    await app.viewPages.runAtAsync(shop.url("/"), "history.pushState(null, '', '/step'); document.title = 'Step'");
    await app.window.locator(HISTORY).getByRole("button", { name: "Remove Garden from history" }).click();

    await expect(titles, "The page the tab went to isn't in the history.").toHaveText(["Step", "Shop"]);
  });

  test("Clear history takes the tab's icon and the ended download with it, and keeps the file", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.localhost", { "/": `<!doctype html><title>Garden</title><link rel="icon" href="/icon.svg"><body style="margin:0"><a href="/seeds" download="seeds.txt" style="${LINK_BOX}">Seeds</a>` });
    garden.serve("/icon.svg", ICON, { "content-type": "image/svg+xml" });
    garden.serve("/seeds", "Seeds", { "content-type": "text/plain" });
    await app.allowLocalSitesAsync([garden.origin]);
    await openAsync(app, garden.url("/"), "Garden");
    const tab = app.window.getByRole("tab", { name: "Garden" });
    await expect(tab.locator("img"), "The tab never showed the site's icon.").toHaveCount(1);
    await pressLinkAsync(app, garden.url("/"));
    const file = path.join(app.downloadsFolder, "seeds.txt");
    await expect.poll(() => existsSync(file), { message: "The file wasn't saved." }).toBe(true);
    const downloads = app.window.getByRole("button", { name: "Downloads", exact: true });
    // The file can be there before the window knows that the download ended, and a running one stays on the list. Only an ended one can be opened.
    await downloads.click();
    await expect(app.window.getByRole("button", { name: "Open: seeds.txt" }), "The ended download isn't on the list.").toBeVisible();
    await expect(app.window.locator(".cdk-overlay-container nol-tooltip"), "A tooltip would take Escape before Downloads.").toHaveCount(0);
    await app.window.keyboard.press("Escape");
    await expect(app.window.locator("nol-browser-downloads"), "Escape left the list open.").toHaveCount(0);

    await openHistoryAsync(app);
    await app.window.locator(HISTORY).getByRole("button", { name: "Clear history…", exact: true }).click();
    await app.window.getByRole("dialog", { name: "Clear history?" }).getByRole("button", { name: "Clear", exact: true }).click();
    await expect(app.window.locator(HISTORY).locator(".title"), "The history still has a page.").toHaveCount(0);

    await expect(tab.locator("img"), "The tab still shows the site's icon.").toHaveCount(0);
    await tab.click();
    await expect(app.window.locator(ADDRESS_FIELD).filter({ visible: true })).toHaveValue(garden.url("/"));
    await expect(downloads, "The ended download is still on the list.").toHaveCount(0);
    expect(await readFile(file, "utf8"), "The person's file is gone.").toBe("Seeds");
  });

  test("shows a site's icon", async ({ app, servers }) => {
    // The app looks up a site's address itself before it reads the icon, which only a name on this computer has here.
    const garden = await servers.startAsync("garden.localhost", { "/": `<!doctype html><title>Garden</title><link rel="icon" href="/icon.svg"><h1>Garden</h1>` });
    garden.serve("/icon.svg", ICON, { "content-type": "image/svg+xml" });
    await app.allowLocalSitesAsync([garden.origin]);
    await openAsync(app, garden.url("/"), "Garden");
    await expect.poll(async () => HistoryListing.fromJson(await app.requestAsync("browser.readHistory", { text: "", before: null })).icons.length, { message: "The site's icon isn't in the history." }).toBe(1);
    await openHistoryAsync(app);

    const icon = app.window.locator(HISTORY).locator("img");
    await expect.poll(() => icon.evaluateAll(all => all.map(t => t instanceof HTMLImageElement && t.naturalWidth > 0)), { message: "The site's icon doesn't show." }).toEqual([true]);
  });
});
