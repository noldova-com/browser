/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Page } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { StoredFilters } from "../fixtures/stored-filters.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const TITLE = "News";
const RULES: readonly string[] = ["||ads.localhost^", "news.localhost##.sponsor", "news.localhost##+js(mark, marked)"];
const SITE_SWITCH = ".nol-browser-site-details nol-switch input";

// What the page itself sees: whether each script ran, its own text and its ad's box show, and the scriptlet ran before the page's first script.
const STATE = "JSON.stringify([window.own === true, window.ad === true, document.querySelector('.story').checkVisibility(), "
  + "document.querySelector('.sponsor').checkVisibility(), window.markedFirst])";
const INTACT = "[true,true,true,true,false]";
const BLOCKED = "[true,false,true,false,true]";

// A news page with a script of its own and an ad: another host's script and an element the rules hide.
class NewsSite {
  public readonly news: FixtureServer;
  public readonly ads: FixtureServer;

  private constructor(news: FixtureServer, ads: FixtureServer) {
    this.news = news;
    this.ads = ads;
  }

  public static async startAsync(servers: FixtureServers): Promise<NewsSite> {
    const ads = await servers.startAsync("ads.localhost", {});
    ads.serve("/ad.js", "window.ad = true;", { "content-type": "text/javascript" });
    const news = await servers.startAsync("news.localhost", {
      "/": `<!doctype html><title>${TITLE}</title><script>window.markedFirst = window.marked === true;</script><p class="story">The story</p>`
        + `<p class="sponsor">Buy this</p><script src="/own.js"></script><script src="${ads.url("/ad.js")}"></script>`
    });
    news.serve("/own.js", "window.own = true;", { "content-type": "text/javascript" });
    return new NewsSite(news, ads);
  }

  public get adRequests(): number {
    return this.ads.pagePaths.length;
  }
}

async function expectStateAsync(app: TestApp, site: NewsSite, state: string, message: string): Promise<void> {
  await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the news page." }).toEqual([new ViewPage(site.news.url("/"), TITLE)]);
  await expect.poll(() => app.viewPages.runAtAsync(site.news.url("/"), STATE).catch(String), { message }).toBe(state);
}

async function turnAsync(window: Page, shield: string): Promise<void> {
  await window.getByRole("button", { name: shield, exact: true }).click();
  await window.locator(SITE_SWITCH).click();
  await window.getByRole("button", { name: "Close site details", exact: true }).click();
}

test("blocks a page's ads and leaves the rest of it, and the shield turns blocking off and on for the site, which a restart keeps", async ({ app, servers }) => {
  const site = await NewsSite.startAsync(servers);
  await app.allowLocalSitesAsync([site.news.origin, site.ads.origin]);
  await app.openPageAsync(site.news.url("/"));
  await expectStateAsync(app, site, INTACT, "The page didn't show whole while blocking is off.");
  expect(site.adRequests).toBe(1);
  await expect(app.window.locator(".nol-browser-toolbar-blocking")).toHaveCount(0);

  await StoredFilters.writeAsync(app.dataDirectory, RULES);
  await app.setSettingAsync("browser.blockAds", true);
  await expect(app.window.getByRole("button", { name: "No requests blocked on this page", exact: true })).toBeVisible();
  await app.window.getByRole("button", { name: "Reload", exact: true }).click();
  await expectStateAsync(app, site, BLOCKED, "The page's ad wasn't blocked, or the rest of it isn't whole.");
  expect(site.adRequests, "The blocked script reached its server.").toBe(1);

  await turnAsync(app.window, "1 request blocked on this page");
  await expectStateAsync(app, site, INTACT, "The page didn't load again whole after its site was turned off.");
  expect(site.adRequests).toBe(2);
  const off = app.window.getByRole("button", { name: "Ads and trackers aren't blocked on this site", exact: true });
  await expect(off).toBeVisible();

  await app.restartAsync();
  await expectStateAsync(app, site, INTACT, "The restart forgot that the site was turned off.");
  expect(site.adRequests).toBe(3);

  await turnAsync(app.window, "Ads and trackers aren't blocked on this site");
  await expectStateAsync(app, site, BLOCKED, "The site turned on again still showed its ad.");
  expect(site.adRequests).toBe(3);
});

test("a link that downloads a file from another site leaves the page its count, its shield and its blocking, though that site is turned off", async ({ app, servers }) => {
  const site = await NewsSite.startAsync(servers);
  site.ads.serve("/late.js", "window.late = true;", { "content-type": "text/javascript" });
  const files = await servers.startAsync("files.localhost", {});
  files.serve("/report.bin", "report", { "content-type": "application/octet-stream", "content-disposition": "attachment; filename=report.bin" });
  await app.allowLocalSitesAsync([site.news.origin, site.ads.origin, files.origin]);
  await StoredFilters.writeAsync(app.dataDirectory, RULES);
  await app.setSettingAsync("browser.unblockedSites", "files.localhost");
  await app.setSettingAsync("browser.blockAds", true);
  await app.openPageAsync(site.news.url("/"));
  await expectStateAsync(app, site, BLOCKED, "The page's ad wasn't blocked before the download.");
  await expect(app.window.getByRole("button", { name: "1 request blocked on this page", exact: true })).toBeVisible();

  await app.viewPages.runAtAsync(site.news.url("/"), `location.href = ${JSON.stringify(files.url("/report.bin"))}; null`);
  await expect.poll(() => files.pagePaths).toEqual(["/report.bin"]);
  const late = "new Promise(resolve => { const ad = document.createElement('script'); ad.onload = () => resolve('loaded'); ad.onerror = () => resolve('blocked'); "
    + `ad.src = ${JSON.stringify(site.ads.url("/late.js"))}; document.head.append(ad); })`;

  expect(await app.viewPages.runAtAsync(site.news.url("/"), late)).toBe("blocked");
  await expect(app.window.getByRole("button", { name: "2 requests blocked on this page", exact: true })).toBeVisible();
  expect(site.adRequests).toBe(0);
});
