/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { HistoryListing } from "@noldova/browser.protocol";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { KeptTabFiles } from "../fixtures/kept-tab-files.ts";
import { LiveFolder } from "../fixtures/live-folder.ts";
import { SecretStorage } from "../fixtures/secret-storage.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const STATE_HEADING = ".nol-browser-page-state-heading";
const VIEW = ".nol-browser-page-view";
const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session/mu;
const LINK_BOX = "display:inline-block;width:100px;height:40px";
const WORDS = "roses by the wall";
const SECRET = "moss-under-stone";
const CARD = "4111 1111 1111 1111";
const SCROLL = 900;

function pageOf(title: string, body: string = ""): string {
  return `<!doctype html><title>${title}</title><link rel="icon" href="data:,"><body style="margin:0">${body}`;
}

// Two public sites, each with a page to type in.
class NotedSites {
  public readonly garden: FixtureServer;
  public readonly shop: FixtureServer;

  private constructor(garden: FixtureServer, shop: FixtureServer) {
    this.garden = garden;
    this.shop = shop;
  }

  public static async startAsync(servers: FixtureServers): Promise<NotedSites> {
    const notes = "<textarea id=\"note\" name=\"note\"></textarea><div style=\"height:4000px\"></div>";
    const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Garden"), "/notes": pageOf("Notes", notes), "/last": pageOf("Last") });
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf("Shop", notes) });
    garden.serve("/pay", pageOf("Pay", "<form><input id=\"password\" name=\"p\" type=\"password\"><input id=\"card\" name=\"c\" autocomplete=\"cc-number\"></form>"));
    return new NotedSites(garden, shop);
  }
}

async function showsAsync(app: TestApp, url: string, message: string = `The tab never showed ${url}.`): Promise<void> {
  await expect.poll(async () => (await app.viewPages.listAsync()).filter(t => !t.isLoading).map(t => t.url), { message }).toContain(url);
}

// Goes to each address in turn, from the address field of the tab on show.
async function typeAsync(app: TestApp, ...urls: readonly string[]): Promise<void> {
  for (const url of urls) {
    await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).fill(url);
    await EntryKey.pressAsync(app.window);
    await showsAsync(app, url);
  }
}

// Opens the first address in a tab of the person's own and goes to the others in it. The tab is shared, which changes nothing until the agent acts.
async function openAsync(app: TestApp, url: string, ...urls: readonly string[]): Promise<void> {
  await app.requestAsync("agent-double.shareTab", { url, agentName: "Scout" });
  await showsAsync(app, url);
  await typeAsync(app, ...urls);
}

// Types the text at once and ends with a key, since the base keeps a page after a person's input, and a script's text is none.
async function writeAsync(app: TestApp, url: string, field: string, text: string): Promise<void> {
  await app.viewPages.runAtAsync(url, `document.getElementById(${JSON.stringify(field)}).focus(); document.execCommand("insertText", false, ${JSON.stringify(text)})`);
  await app.viewPages.pressAtAsync(url, "End", []);
}

async function expectKeptAsync(kept: KeptTabFiles, text: string): Promise<void> {
  await expect.poll(async () => (await kept.textsAsync()).join("\n"), { message: `Nothing kept of the tab holds "${text}", so this test shows less than it says.` }).toContain(text);
}

async function goAsync(app: TestApp, button: "Back" | "Forward", url: string): Promise<void> {
  await app.window.getByRole("toolbar", { name: "Page", exact: true }).getByRole("button", { name: button, exact: true }).filter({ visible: true }).click();
  await showsAsync(app, url, `${button} didn't bring ${url} back.`);
}

function callAsync(app: TestApp, name: string, input: JsonObject): Promise<JsonValue> {
  return app.requestAsync("agent-double.callTool", { name, input });
}

test.describe("what is kept of the person's own tabs for the next start", () => {
  test.use({ secretStorage: SecretStorage.PRESENT });

  test("a tab comes back with Back and Forward, its scroll and the typed text, also with Save history off, and a chat's page and a closed tab leave nothing", async ({ app, servers }) => {
    const { garden } = await NotedSites.startAsync(servers);
    const docs = await servers.startAsync("docs.localhost", { "/": pageOf("Docs") });
    const kept = new KeptTabFiles(app);
    await app.setSettingAsync("browser.saveHistory", false);
    await openAsync(app, garden.url("/"), garden.url("/notes"), garden.url("/last"));
    await goAsync(app, "Back", garden.url("/notes"));
    await app.viewPages.runAtAsync(garden.url("/notes"), `scrollTo(0, ${SCROLL})`);
    await writeAsync(app, garden.url("/notes"), "note", WORDS);
    await app.viewPages.runAtAsync(garden.url("/notes"), `scrollTo(0, ${SCROLL})`);
    await expectKeptAsync(kept, WORDS);
    expect([await kept.liesOpenAsync(WORDS), await kept.liesOpenAsync(garden.hosts[0] ?? "")], "What is kept lies open on the disk.").toEqual([false, false]);
    const before = garden.pagePaths.length;

    await app.restartAsync();

    await showsAsync(app, garden.url("/notes"));
    const read = (): Promise<string> => app.viewPages.runAtAsync(garden.url("/notes"), "[document.getElementById('note').value, Math.round(scrollY)].join(' at ')");
    await expect.poll(read, { message: "The page came back without its text or its scroll." }).toBe(`${WORDS} at ${SCROLL}`);
    expect(garden.pagePaths.slice(before), "The tab came back with more loads than its page's.").toEqual(["/notes"]);
    await goAsync(app, "Forward", garden.url("/last"));
    await goAsync(app, "Back", garden.url("/notes"));
    await goAsync(app, "Back", garden.url("/"));

    await app.allowLocalSitesAsync([docs.origin]);
    await app.openPageAsync(docs.url("/"));
    await showsAsync(app, docs.url("/"));
    expect(await kept.addressesAsync(), "Something else than the person's tab is kept.").toEqual([garden.url("/"), garden.url("/notes"), garden.url("/last")]);
    await app.window.getByRole("tab", { name: "Garden", exact: true }).click({ button: "middle" });
    await expect.poll(() => kept.countAsync(), { message: "The closed tab's pages are still kept." }).toBe(0);
  });

  test("a tab keeps its Back when the person chooses another tab as the app starts", async ({ app, servers }) => {
    const { garden, shop } = await NotedSites.startAsync(servers);
    const kept = new KeptTabFiles(app);
    const tabOf = (title: string): Locator => app.window.getByRole("tab", { name: new RegExp(`^${title}(?:,|$)`, "u") });
    await openAsync(app, shop.url("/"));
    await openAsync(app, garden.url("/"), garden.url("/notes"));
    await expect(tabOf("Notes")).toHaveAttribute("aria-selected", "true");
    await expect.poll(async () => (await kept.addressesAsync()).toSorted()).toEqual([garden.url("/"), garden.url("/notes"), shop.url("/")].toSorted());

    await app.restartAsync();
    await tabOf("Shop").click();
    await showsAsync(app, shop.url("/"));
    await tabOf("Shop").click({ button: "middle" });
    await expect(tabOf("Notes")).toHaveAttribute("aria-selected", "true");
    await showsAsync(app, garden.url("/notes"));
    await goAsync(app, "Back", garden.url("/"));
  });

  test("a duplicated tab comes back with its own Back, and closing it leaves the first tab's", async ({ app, servers }) => {
    const { garden } = await NotedSites.startAsync(servers);
    const kept = new KeptTabFiles(app);
    // The app has another window after the restart.
    const notes = (): Locator => app.window.getByRole("tab", { name: "Notes" });
    await openAsync(app, garden.url("/"), garden.url("/notes"));
    await notes().click({ button: "right" });
    await app.window.getByRole("menuitem", { name: "Duplicate tab", exact: true }).click();
    await expect(notes(), "No copy opened.").toHaveCount(2);
    await expect.poll(async () => (await kept.addressesAsync()).toSorted(), { message: "The copy's pages aren't kept beside the first tab's." })
      .toEqual([garden.url("/"), garden.url("/"), garden.url("/notes"), garden.url("/notes")]);

    await app.restartAsync();
    await expect(notes(), "The two tabs didn't come back.").toHaveCount(2);
    await expect(notes().nth(1), "The copy didn't come back as the chosen tab.").toHaveAttribute("aria-selected", "true");
    await showsAsync(app, garden.url("/notes"));
    await goAsync(app, "Back", garden.url("/"));
    await app.window.getByRole("tab", { name: "Garden" }).click({ button: "middle" });

    await expect(app.window.getByRole("tab")).toHaveCount(1);
    await showsAsync(app, garden.url("/notes"));
    await expect.poll(() => kept.addressesAsync(), { message: "Closing the copy took the first tab's pages, or left its own." }).toEqual([garden.url("/"), garden.url("/notes")]);
    await goAsync(app, "Back", garden.url("/"));
  });

  test("a removed site and a removed page go from Back too with what was typed there, and neither the open tab nor a restart brings them back", async ({ app, servers }) => {
    const { garden, shop } = await NotedSites.startAsync(servers);
    const kept = new KeptTabFiles(app);
    await openAsync(app, garden.url("/"), garden.url("/notes"), shop.url("/"));
    await writeAsync(app, shop.url("/"), "note", WORDS);
    await expectKeptAsync(kept, WORDS);
    await typeAsync(app, garden.url("/last"));
    await expect.poll(() => kept.addressesAsync()).toEqual([garden.url("/"), garden.url("/notes"), shop.url("/"), garden.url("/last")]);
    const { visits } = HistoryListing.fromJson(await app.requestAsync("browser.readHistory", { text: "", before: null }));
    const expectGoneAsync = async (addresses: readonly string[]): Promise<void> => {
      expect(await kept.addressesAsync()).toEqual(addresses);
      const text = (await kept.textsAsync()).join("\n");
      expect([text.includes("shop.open.test"), text.includes(WORDS), text.includes("/notes")], "Something of the site, its text or the page is still kept.").toEqual([false, false, false]);
    };

    await app.requestAsync("browser.removeSiteVisits", { host: new URL(shop.origin).host });
    await app.requestAsync("browser.removeVisit", { id: visits.find(t => t.url === garden.url("/notes"))?.id ?? 0 });
    await expectGoneAsync([garden.url("/"), garden.url("/last")]);
    await typeAsync(app, garden.url("/?next"));
    await expect.poll(() => kept.addressesAsync(), { message: "The tab's next page isn't kept." }).toContain(garden.url("/?next"));
    await expectGoneAsync([garden.url("/"), garden.url("/last"), garden.url("/?next")]);
    await app.restartAsync();

    await showsAsync(app, garden.url("/?next"));
    await expectGoneAsync([garden.url("/"), garden.url("/last"), garden.url("/?next")]);
    await goAsync(app, "Back", garden.url("/last"));
  });

  for (const [name, method, payload] of [["Clear history", "browser.clearHistory", null], ["Clear browsing data", "browser.clearBrowsingData", { profileKey: "links", part: "History", since: 1 }]] as const)
    test(`${name} takes all that is kept, and the open tab writes only its later pages`, async ({ app, servers }) => {
      const { garden, shop } = await NotedSites.startAsync(servers);
      const kept = new KeptTabFiles(app);
      await openAsync(app, garden.url("/"), garden.url("/notes"));
      await writeAsync(app, garden.url("/notes"), "note", WORDS);
      await expectKeptAsync(kept, WORDS);

      await app.requestAsync(method, payload);
      expect(await kept.countAsync(), "Something is still kept.").toBe(0);
      await app.restartAsync();
      await showsAsync(app, garden.url("/notes"));
      expect((await kept.textsAsync()).join("\n")).not.toContain(WORDS);
      await typeAsync(app, shop.url("/"));
      await expect.poll(() => kept.addressesAsync()).toContain(shop.url("/"));
      expect(await kept.addressesAsync(), "The cleared first page is kept again.").not.toContain(garden.url("/"));
      expect((await kept.textsAsync()).join("\n")).not.toContain(WORDS);
    });

  test("a removal that the app's end cut off is done at the next start before the tab comes back", async ({ app, servers }) => {
    const { garden, shop } = await NotedSites.startAsync(servers);
    const kept = new KeptTabFiles(app);
    await openAsync(app, shop.url("/"), garden.url("/last"));
    await expect.poll(() => kept.addressesAsync()).toEqual([shop.url("/"), garden.url("/last")]);

    await app.restartAsync(async () => {
      const [file] = (await LiveFolder.entriesAsync(app.dataDirectory)).filter(t => t.isFile() && t.name === "history.sqlite");
      if (Object.isUndefined(file))
        throw new Error("The history has no file.");
      const database = new DatabaseSync(path.join(file.parentPath, file.name));
      try {
        database.prepare("INSERT INTO kept_removals (host) VALUES (?)").run(new URL(shop.origin).host);
      }
      finally {
        database.close();
      }
    });

    await showsAsync(app, garden.url("/last"));
    expect(await kept.addressesAsync()).toEqual([garden.url("/last")]);
    expect(await app.viewPages.entriesAsync(), "The tab came back with the removed site behind it.").toEqual([garden.url("/last")]);
  });

  test("a password and a card's number are never kept", async ({ app, servers }) => {
    const { garden } = await NotedSites.startAsync(servers);
    const kept = new KeptTabFiles(app);
    await openAsync(app, garden.url("/pay"));
    await writeAsync(app, garden.url("/pay"), "password", SECRET);
    await writeAsync(app, garden.url("/pay"), "card", CARD);
    await expect.poll(() => app.viewPages.holdsPageStateAsync(garden.url("/pay"), CARD), { message: "The page never committed what was typed, so this test shows nothing." }).toBe(true);
    await typeAsync(app, garden.url("/last"));
    await expect.poll(() => kept.addressesAsync()).toEqual([garden.url("/pay"), garden.url("/last")]);
    await app.restartAsync();
    await showsAsync(app, garden.url("/last"));

    const text = (await kept.textsAsync()).join("\n");
    expect([text.includes(SECRET), text.includes(CARD)]).toEqual([false, false]);
  });

  test("a tab an agent acted in comes back held to the listed sites, for Back too", async ({ app, servers }) => {
    const pay = await servers.startAsync("pay.open.test", { "/": pageOf("Pay") });
    const shop = await servers.startAsync("shop.open.test", { "/": pageOf("Shop", `<a href="${pay.url("/")}" style="${LINK_BOX}">Pay</a>`) });
    const bank = await servers.startAsync("bank.open.test", { "/": pageOf("Bank", `<a href="${shop.url("/")}" style="${LINK_BOX}">Shop</a>`) });
    for (const site of [shop, pay])
      await app.requestAsync("browser.allowTypedAddress", { profileKey: "links", url: site.url("/") });
    await app.requestAsync("agent-double.shareTab", { url: bank.url("/"), agentName: "Scout" });
    await showsAsync(app, bank.url("/"));
    await expect.poll(() => app.viewPages.runAtAsync(bank.url("/"), "performance.getEntriesByName(\"first-contentful-paint\").length > 0"), { message: "The page never painted." }).toBe("true");
    const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
    if (Object.isNull(box))
      throw new Error("The page's view has no box.");
    await app.window.mouse.click(box.x + 50, box.y + 20);
    await showsAsync(app, shop.url("/"));
    let tab = "";
    await expect.poll(async () => {
      tab = TAB_LINE.exec(ToolReply.textOf(await callAsync(app, "browser_tabs", {})))?.[1] ?? "";
      return tab;
    }, { message: "browser_tabs never listed the shared tab." }).not.toBe("");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
    const reference = /- link "Pay"[^[]*\[(e\d+)\]/u.exec(ToolReply.textOf(await callAsync(app, "browser_snapshot", { tab })))?.[1] ?? "";
    expect(reference, "The snapshot has no link Pay.").not.toBe("");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.clickInSharedTab", answer: "allowOnce" });
    await callAsync(app, "browser_click", { tab, reference });
    await showsAsync(app, pay.url("/"));
    await expect.poll(() => new KeptTabFiles(app).addressesAsync()).toEqual([bank.url("/"), shop.url("/"), pay.url("/")]);

    await app.restartAsync();

    await showsAsync(app, pay.url("/"));
    await goAsync(app, "Back", shop.url("/"));
    const requests = bank.pagePaths.length;
    await app.window.getByRole("toolbar", { name: "Page", exact: true }).getByRole("button", { name: "Back", exact: true }).filter({ visible: true }).click();
    await expect(app.window.locator(STATE_HEADING).filter({ visible: true }), "Back opened a site outside the list.").toHaveText(`This workspace doesn't allow ${bank.origin}`);
    expect(bank.pagePaths.length, "The site outside the list heard of it.").toBe(requests);
  });
});

test.describe("the person's own tabs without the system's secret storage", () => {
  test.use({ secretStorage: SecretStorage.ABSENT });

  test("nothing is kept, and a tab comes back at its address alone", async ({ app, servers }) => {
    const { garden } = await NotedSites.startAsync(servers);
    const kept = new KeptTabFiles(app);
    await openAsync(app, garden.url("/"), garden.url("/notes"));
    await writeAsync(app, garden.url("/notes"), "note", WORDS);
    await expect.poll(() => app.viewPages.holdsPageStateAsync(garden.url("/notes"), WORDS), { message: "The page never committed what was typed, so this test shows nothing." }).toBe(true);

    await app.restartAsync();

    await showsAsync(app, garden.url("/notes"));
    expect([await kept.countAsync(), await app.viewPages.entriesAsync(), await app.viewPages.runAtAsync(garden.url("/notes"), "document.getElementById('note').value")]).toEqual([0, [garden.url("/notes")], ""]);
  });
});
