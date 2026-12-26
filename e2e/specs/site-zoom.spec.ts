/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const NEW_PAGE = ".nol-tab-row-command[data-command=\"browser.newPage\"]";
const PRESS_LINE = /button "Press" \[(e\d+)\]/u;
const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session/mu;

// A page that keeps the size of a pixel in its first frame.
function pageOf(title: string): string {
  return `<!doctype html><button type="button">Press</button><script>requestAnimationFrame(() => { window.first = devicePixelRatio; });</script><title>${title}</title><h1>${title}</h1>`;
}

// Two public sites, a garden with three pages and a shop.
class ZoomedSites {
  public readonly garden: FixtureServer;
  public readonly shop: FixtureServer;

  private constructor(garden: FixtureServer, shop: FixtureServer) {
    this.garden = garden;
    this.shop = shop;
  }

  public static async startAsync(servers: FixtureServers): Promise<ZoomedSites> {
    const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Garden"), "/roses": pageOf("Roses"), "/trees": pageOf("Trees") });
    return new ZoomedSites(garden, await servers.startAsync("shop.open.test", { "/": pageOf("Shop"), "/last": pageOf("Last") }));
  }
}

// The zooms of the open pages in percent, against the size of a pixel in a page nobody zoomed.
class PageZooms {
  private readonly app: TestApp;
  private readonly unzoomed: number;

  private constructor(app: TestApp, unzoomed: number) {
    this.app = app;
    this.unzoomed = unzoomed;
  }

  public static async startAsync(app: TestApp, url: string): Promise<PageZooms> {
    return new PageZooms(app, Number(await app.viewPages.runAtAsync(url, "devicePixelRatio")));
  }

  // The zoom of the page in its first frame, once it drew that, and the one it has now. The page must be on show, since a hidden one draws none.
  public async readAsync(url: string): Promise<readonly number[]> {
    let first = "";
    await expect.poll(async () => {
      first = await this.app.viewPages.runAtAsync(url, "window.first ?? \"\"");
      return first;
    }, { message: `The page at ${url} never drew a frame.` }).not.toBe("");
    return [this.percentOf(first), await this.readNowAsync(url)];
  }

  public async showsAsync(url: string, percent: number, message: string): Promise<void> {
    await expect.poll(() => this.readNowAsync(url), { message }).toBe(percent);
  }

  private async readNowAsync(url: string): Promise<number> {
    return this.percentOf(await this.app.viewPages.runAtAsync(url, "devicePixelRatio"));
  }

  private percentOf(ratio: string): number {
    return Math.round(Number(ratio) / this.unzoomed * 100);
  }
}

async function loadedAsync(app: TestApp, title: string): Promise<void> {
  await expect.poll(async () => (await app.viewPages.listAsync()).filter(t => !t.isLoading).map(t => t.title), { message: `No tab showed ${title}.` }).toContain(title);
}

// Opens the address in the person's own browsing. The tab is shared, which changes nothing until the agent acts.
async function openAsync(app: TestApp, url: string, title: string): Promise<void> {
  await app.requestAsync("agent-double.shareTab", { url, agentName: "Scout" });
  await loadedAsync(app, title);
}

async function openInNewTabAsync(app: TestApp, url: string, title: string): Promise<void> {
  await app.window.locator(NEW_PAGE).click();
  const field = app.window.locator(`${ADDRESS_FIELD}:focus`);
  await expect(field, "The new tab's address field never took the focus.").toHaveValue("");
  await field.fill(url);
  await EntryKey.pressAsync(app.window);
  await loadedAsync(app, title);
}

// Presses an item of the More menu's Zoom in the tab that shows.
async function pressZoomAsync(app: TestApp, item: string | RegExp): Promise<void> {
  await app.window.getByRole("button", { name: "More", exact: true }).filter({ visible: true }).click();
  await app.window.getByRole("menuitem", { name: "Zoom" }).click();
  await app.window.getByRole("menuitem", { name: item }).click();
  await expect(app.window.getByRole("menu")).toHaveCount(0);
}

test.describe("the zoom the person gives a site", () => {
  test("holds in its other open tab at once, and in a new tab and after a restart from the page's first frame, and for no other site", async ({ app, servers }) => {
    const { garden, shop } = await ZoomedSites.startAsync(servers);
    await openAsync(app, garden.url("/"), "Garden");
    const zooms = await PageZooms.startAsync(app, garden.url("/"));
    await openInNewTabAsync(app, garden.url("/roses"), "Roses");

    await pressZoomAsync(app, "Zoom in");
    await zooms.showsAsync(garden.url("/roses"), 110, "The page never took the zoom.");
    await zooms.showsAsync(garden.url("/"), 110, "The site's other tab didn't follow.");
    await openInNewTabAsync(app, shop.url("/"), "Shop");
    expect(await zooms.readAsync(shop.url("/")), "Another site took the zoom.").toEqual([100, 100]);
    await openInNewTabAsync(app, garden.url("/trees"), "Trees");
    expect(await zooms.readAsync(garden.url("/trees")), "The site's new tab didn't open at its zoom.").toEqual([110, 110]);
    await app.restartAsync();
    await loadedAsync(app, "Trees");
    expect(await zooms.readAsync(garden.url("/trees")), "The site's zoom didn't come back after a restart.").toEqual([110, 110]);
    await openInNewTabAsync(app, garden.url("/roses"), "Roses");
    expect(await zooms.readAsync(garden.url("/roses")), "The site's new tab didn't open at its zoom after a restart.").toEqual([110, 110]);
    await openInNewTabAsync(app, shop.url("/last"), "Last");
    expect(await zooms.readAsync(shop.url("/last")), "Another site took the zoom after a restart.").toEqual([100, 100]);
  });

  test("goes with Reset, which brings the zoom of Settings back in each tab of the site, and with the site's history", async ({ app, servers }) => {
    const { garden, shop } = await ZoomedSites.startAsync(servers);
    await openAsync(app, garden.url("/"), "Garden");
    const zooms = await PageZooms.startAsync(app, garden.url("/"));
    await openInNewTabAsync(app, garden.url("/roses"), "Roses");
    await pressZoomAsync(app, "Zoom in");
    await zooms.showsAsync(garden.url("/"), 110, "The site's other tab didn't follow.");

    await app.setSettingAsync("browser.pageZoom", "150");
    await openInNewTabAsync(app, shop.url("/"), "Shop");
    await zooms.showsAsync(shop.url("/"), 150, "Another site didn't take the zoom of Settings.");
    await openInNewTabAsync(app, garden.url("/trees"), "Trees");
    expect(await zooms.readAsync(garden.url("/trees")), "The zoom of Settings took the place of the site's.").toEqual([110, 110]);
    await pressZoomAsync(app, /^Reset to 150%/u);
    for (const path of ["/", "/roses", "/trees"])
      await zooms.showsAsync(garden.url(path), 150, `Reset didn't reach ${path}.`);

    await pressZoomAsync(app, "Zoom in");
    await zooms.showsAsync(garden.url("/"), 175, "The site's other tab didn't follow after Reset.");
    await app.requestAsync("browser.removeSiteVisits", { host: new URL(garden.url("/")).host });
    await zooms.showsAsync(garden.url("/"), 150, "The removed site's zoom stayed.");
    await openInNewTabAsync(app, shop.url("/last"), "Last");
    await pressZoomAsync(app, "Zoom in");
    await zooms.showsAsync(shop.url("/"), 175, "The other site's tab didn't follow.");
    await app.requestAsync("browser.clearHistory", null);
    await zooms.showsAsync(shop.url("/"), 150, "The cleared history's zoom stayed.");
  });

  test("changes nothing for the person's other tabs when they zoom a tab an agent uses", async ({ app, servers }) => {
    const { garden } = await ZoomedSites.startAsync(servers);
    await openAsync(app, garden.url("/"), "Garden");
    const zooms = await PageZooms.startAsync(app, garden.url("/"));
    let tab = "";
    await expect.poll(async () => {
      tab = TAB_LINE.exec(ToolReply.textOf(await app.requestAsync("agent-double.callTool", { name: "browser_tabs", input: {} })))?.[1] ?? "";
      return tab;
    }, { message: "browser_tabs never listed the shared tab." }).not.toBe("");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
    const callAsync = async (name: string, input: JsonObject): Promise<string> => ToolReply.textOf(await app.requestAsync("agent-double.callTool", { name, input }));
    const reference = PRESS_LINE.exec(await callAsync("browser_snapshot", { tab }))?.[1] ?? "";
    expect(reference, "The snapshot names no button.").not.toBe("");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.clickInSharedTab", answer: "allowOnce" });
    await callAsync("browser_click", { tab, reference });
    await expect(app.window.locator("nol-browser-agent-bar").filter({ visible: true }).getByRole("button", { name: "Take over" })).toBeVisible();

    await pressZoomAsync(app, "Zoom in");
    await zooms.showsAsync(garden.url("/"), 110, "The page never took the zoom.");
    await openInNewTabAsync(app, garden.url("/roses"), "Roses");

    expect(await zooms.readAsync(garden.url("/roses"))).toEqual([100, 100]);
  });
});
