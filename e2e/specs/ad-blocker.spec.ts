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
const SITE_SWITCH = ".nol-browser-site-details nol-switch input[aria-label='Block ads and trackers']";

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
  await expect(app.window.getByRole("button", { name: "Cross-site tracking is stopped on this site", exact: true })).toBeVisible();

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

  await app.viewPages.moveAtAsync(site.news.url("/"), `location.href = ${JSON.stringify(files.url("/report.bin"))}; null`);
  await expect.poll(() => files.pagePaths).toEqual(["/report.bin"]);
  const late = "new Promise(resolve => { const ad = document.createElement('script'); ad.onload = () => resolve('loaded'); ad.onerror = () => resolve('blocked'); "
    + `ad.src = ${JSON.stringify(site.ads.url("/late.js"))}; document.head.append(ad); })`;

  expect(await app.viewPages.runAtAsync(site.news.url("/"), late)).toBe("blocked");
  await expect(app.window.getByRole("button", { name: "2 requests blocked on this page", exact: true })).toBeVisible();
  expect(site.adRequests).toBe(0);
});

test("a hostile list runs no code of its own, names no scriptlet that needs trust, loads nothing, and no older version's list comes back", async ({ app, servers }) => {
  const spy = await servers.startAsync("spy.localhost", {});
  const news = await servers.startAsync("news.localhost", {
    "/": `<!doctype html><title>${TITLE}</title><p class="story">The story</p><p class="sponsor">Buy this</p><p class="promo">Buy that</p><p class="stale">More</p>`
  });
  const load = (name: string): string => `background: url(${spy.url(`/${name}`)}) !important`;
  const values: readonly string[] = [
    "${window.ran = true}", "a`+(window.ran = true)+`", "a`); window.ran = true; (`", "a'); window.ran = true; ('", "\\`+(window.ran = true)+\\`",
    "%24%7Bwindow.ran = true%7D", "%60%2B(window.ran = true)%2B%60", "\\x24{window.ran = true}", "{{1}}$&", "%"
  ];
  const hostile: readonly string[] = [
    ...values.map(t => `news.localhost##+js(keep, ${t}, last)`),
    "news.localhost##+js(${window.ran = true}, a)",
    "news.localhost##+js(write, a)", "news.localhost##+js(w, b)", "news.localhost##+js( \\", "    write, c)", "news.localhost##+js(wri \\", "    te, d)",
    `news.localhost##body:style(${load("style")})`, `##body:style(${load("everywhere")})`, "news.localhost##.b:style(\\", "news.localhost##body:style( \\", `    ${load("escaped")})`,
    "news.localhost##body:sty \\", `    le(${load("continued")})`, `news.localhost##.story:style(display: block; ${load("second")})`,
    `news.localhost##.a{} body{${load("selector")}} .b`, `##.a{} body{${load("selector-everywhere")}} .b`, `news.localhost##@import url(${spy.url("/import")}); .b`,
    `news.localhost##.b url(a"){}body{${load("address")}}c{")`, `##.b \\75rl(a'){}body{${load("address-everywhere")}}c{')`, "news.localhost##[a=url(=\"){}c{\")]",
    ...["[a=\"b]", "[a='b]", ".b\\", ".b/* c", ".b:not(.c", ".b[c", ".b}", ".b{", ".b:unknown", ".b::unknown", "<!-- .b", ".b:has(.c:has(.d))"].flatMap(t => [`news.localhost##${t}`, `##${t}`]),
    "news.localhost##.sponsor", "news.localhost##+js(write, \\"
  ];
  await app.allowLocalSitesAsync([news.origin, spy.origin]);
  await StoredFilters.writeAsync(app.dataDirectory, ["    e)", "news.localhost##.promo:style(display: none !important)", "news.localhost##+js(w, own)"], hostile);
  await StoredFilters.writeStaleAsync(app.dataDirectory, ["news.localhost##.stale", "news.localhost##+js(keep, stale)"]);
  await app.setSettingAsync("browser.blockAds", true);
  await app.openPageAsync(news.url("/"));
  await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the news page." }).toEqual([new ViewPage(news.url("/"), TITLE)]);
  await expect(app.window.getByRole("button", { name: "No requests blocked on this page", exact: true })).toBeVisible();
  await app.window.getByRole("button", { name: "Reload", exact: true }).click();
  const shown = "JSON.stringify(['story', 'sponsor', 'promo', 'stale'].map(t => document.querySelector(`.${t}`).checkVisibility()))";
  const kept = "JSON.stringify([window.kept.filter(t => t[0] !== 'trusted').map(t => t[0]).sort(), window.kept.filter(t => t[0] === 'trusted'), typeof window.ran])";

  await expect.poll(() => app.viewPages.runAtAsync(news.url("/"), shown).catch(String), { message: "The lists' own hiding didn't reach the page, or another did." })
    .toBe("[true,false,false,true]");
  expect(JSON.parse(String(await app.viewPages.runAtAsync(news.url("/"), kept)))).toEqual([values.toSorted(), [["trusted", "own"]], "undefined"]);
  expect(await app.viewPages.runAtAsync(news.url("/"), "document.fonts.ready.then(() => getComputedStyle(document.body).backgroundImage)")).toBe("none");
  expect(spy.pagePaths, "A list's rule loaded an address.").toEqual([]);
});
