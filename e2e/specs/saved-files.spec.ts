/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { InternetSite } from "../fixtures/internet-site.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const ADDRESS_FIELD = "input.nol-browser-toolbar-field";
const TITLE = "Garden";
const START_TITLE = "Start";
const PICTURE = "/rose.svg";
const FIRST_WORKSPACE = "first-workspace";
const OTHER_WORKSPACE = "other-workspace";
const ROWS = [/^Cookies and sign-ins/u, /^Saved pictures and files/u, /^Your answers to sites/u];

class Sites {
  public readonly start: FixtureServer;
  public readonly garden: FixtureServer;

  private constructor(start: FixtureServer, garden: FixtureServer) {
    this.start = start;
    this.garden = garden;
  }

  // How often the garden was asked for its picture.
  public get downloads(): number {
    return this.garden.requests.filter(t => t.path === PICTURE).length;
  }

  public static async openAsync(app: TestApp, servers: FixtureServers): Promise<Sites> {
    await InternetSite.countAsPublicAsync(app);
    const start = await servers.startAsync("start.localhost", { "/": Sites.pageOf(START_TITLE) });
    await app.allowLocalSitesAsync([start.origin]);
    const garden = await InternetSite.startAsync(servers, { "/": Sites.pageOf(TITLE) });
    garden.serve(PICTURE, "rose", { "cache-control": "max-age=3600" });
    return new Sites(start, garden);
  }

  private static pageOf(title: string): string {
    return `<!doctype html><title>${title}</title><link rel="icon" href="data:,"><h1>${title}</h1>`;
  }
}

// Enters the site's address in a tab of the workspace, loads its picture there and closes the tab again, so a later start restores no page.
async function visitAsync(app: TestApp, { start, garden }: Sites, workspace: string, workAsync: () => Promise<void> = () => Promise.resolve()): Promise<void> {
  const url = garden.url("/");
  await app.openPageAsync(start.url("/"), workspace);
  await expect.poll(() => app.viewPages.listAsync(), { message: "The workspace's tab didn't open." }).toEqual([new ViewPage(start.url("/"), START_TITLE)]);
  await app.window.locator(ADDRESS_FIELD).filter({ visible: true }).fill(url);
  await EntryKey.pressAsync(app.window);
  await expect.poll(() => app.viewPages.listAsync(), { message: "The site didn't open." }).toEqual([new ViewPage(url, TITLE)]);
  expect(await app.viewPages.runAsync(`fetch(${JSON.stringify(PICTURE)}).then(t => t.text())`), "The page didn't get its picture.").toBe("rose");
  await workAsync();
  await app.window.getByRole("tab").filter({ hasText: TITLE }).click({ button: "middle" });
  await expect.poll(() => app.viewPages.listAsync(), { message: "The tab didn't close." }).toEqual([]);
}

async function clearAsync(app: TestApp, row: RegExp): Promise<void> {
  const dialog = app.window.getByRole("dialog", { name: "Clear browsing data", exact: true });
  await app.window.getByRole("button", { name: "More", exact: true }).filter({ visible: true }).click();
  await app.window.getByRole("menuitem", { name: "Clear browsing data…", exact: true }).click();
  for (const name of ROWS)
    await dialog.getByRole("checkbox", { name }).setChecked(name.source === row.source);
  await dialog.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(dialog, "The window stays after the clearing.").toHaveCount(0);
}

test.describe("Saved pictures and files", () => {
  test("a site's files are used again after a restart, and each workspace has its own", async ({ app, servers }) => {
    const sites = await Sites.openAsync(app, servers);
    await visitAsync(app, sites, FIRST_WORKSPACE);

    await app.restartAsync();
    await InternetSite.countAsPublicAsync(app);
    await visitAsync(app, sites, FIRST_WORKSPACE);
    expect(sites.downloads, "The picture was downloaded again after the restart.").toBe(1);

    await visitAsync(app, sites, OTHER_WORKSPACE);
    expect(sites.downloads, "The other workspace got the first one's picture.").toBe(2);
  });

  test("the row deletes the files of the chosen workspace alone, and its sites stay signed in", async ({ app, servers }) => {
    const sites = await Sites.openAsync(app, servers);
    await visitAsync(app, sites, OTHER_WORKSPACE);
    await visitAsync(app, sites, FIRST_WORKSPACE, async () => {
      await app.viewPages.runAsync("document.cookie = 'session=1; Max-Age=3600; path=/'");
      await clearAsync(app, /^Saved pictures and files/u);
      expect(await app.viewPages.viewCookiesAsync(sites.garden.url("/"), sites.garden.origin), "The row deleted a sign-in.").toEqual(["session"]);
    });
    expect(sites.downloads, "The two workspaces didn't download the picture once each.").toBe(2);

    await visitAsync(app, sites, FIRST_WORKSPACE);
    expect(sites.downloads, "The picture stayed after the row deleted it.").toBe(3);
    await visitAsync(app, sites, OTHER_WORKSPACE);
    expect(sites.downloads, "The row deleted another workspace's picture.").toBe(3);
  });

  test("deleting what the sites saved deletes their files too", async ({ app, servers }) => {
    const sites = await Sites.openAsync(app, servers);
    await visitAsync(app, sites, FIRST_WORKSPACE, () => clearAsync(app, /^Cookies and sign-ins/u));

    await visitAsync(app, sites, FIRST_WORKSPACE);

    expect(sites.downloads, "The picture stayed after the site's data was deleted.").toBe(2);
  });
});
