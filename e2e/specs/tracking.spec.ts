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
import type { TestApp } from "../fixtures/test-app.ts";

const STOPPED = "Cross-site tracking is stopped on this site";
const NOT_STOPPED = "Cross-site tracking isn't stopped on this site";
const NEEDS_RELOAD = "Reload the page to apply your choice about cross-site tracking";
const KEPT = "SameSite=None; Secure; Path=/";
const SHOWN = "String(window.shown)";

// A shop whose page holds a frame and a script of a sign-in site, which the person can also open itself.
class ShopSite {
  public readonly shop: FixtureServer;
  public readonly id: FixtureServer;

  private constructor(shop: FixtureServer, id: FixtureServer) {
    this.shop = shop;
    this.id = id;
  }

  public static async startAsync(servers: FixtureServers): Promise<ShopSite> {
    const read = "const read = () => { try { return localStorage.getItem('id') ?? 'none'; } catch (error) { return error.name; } };";
    const id = await servers.startAsync("id.localhost", {
      "/frame": `<!doctype html><script>${read} const before = document.cookie; document.cookie = "framed=1; ${KEPT}";`
        + "parent.postMessage([before || 'no cookie', document.cookie || 'no cookie', read(), String(navigator.globalPrivacyControl)].join(' | '), '*');</script>"
    });
    id.serve("/", "<!doctype html><title>Sign-in</title><script>localStorage.setItem('id', 'kept');</script>", { "set-cookie": `session=1; ${KEPT}`, "content-type": "text/html" });
    id.serve("/widget.js", "window.widget = true;", { "content-type": "text/javascript" });
    const framing = (title: string): string => `<!doctype html><title>${title}</title><meta name="referrer" content="unsafe-url">`
      + `<script>addEventListener('message', t => { window.shown = t.data; });</script><script src="${id.url("/widget.js")}"></script><iframe src="${id.url("/frame")}"></iframe>`;
    const shop = await servers.startAsync("shop.localhost", {
      "/page": framing("Shop"),
      "/cart": framing("Cart"),
      "/signed-in": "<!doctype html><title>Signed in</title>"
    });
    return new ShopSite(shop, id);
  }

  public sent(from: number): readonly string[] {
    return this.id.trackingLog.slice(from).toSorted();
  }
}

async function turnAsync(window: Page, shield: string): Promise<void> {
  await window.getByRole("button", { name: shield, exact: true }).click();
  await window.locator(".nol-browser-site-details .tracking nol-switch input").click();
  await window.getByRole("button", { name: "Close site details", exact: true }).click();
}

async function signInAsync(app: TestApp, site: ShopSite): Promise<void> {
  await app.allowLocalSitesAsync([site.shop.origin, site.id.origin]);
  await app.openPageAsync(site.id.url("/"));
  await expect.poll(() => app.viewPages.listAsync().then(t => t.map(u => u.url)), { message: "The sign-in site never showed." }).toContain(site.id.url("/"));
}

test("keeps another site's cookies, storage and the page's address out of a page, and the shield turns it off and on for the site, which a restart keeps", async ({ app, servers }) => {
  const site = await ShopSite.startAsync(servers);
  await signInAsync(app, site);
  const page = site.shop.url("/page");
  let from = site.id.trackingLog.length;
  await app.openPageAsync(page);
  await expect.poll(() => app.viewPages.runAtAsync(page, SHOWN).catch(String), { message: "The frame had the sign-in site's cookie or storage." }).toBe("no cookie | no cookie | none | true");
  expect(site.sent(from)).toEqual([`/frame - ${site.shop.origin}/ 1`, `/widget.js - ${site.shop.origin}/ 1`]);

  from = site.id.trackingLog.length;
  await turnAsync(app.window, STOPPED);
  await expect.poll(() => app.viewPages.runAtAsync(page, SHOWN).catch(String), { message: "The frame didn't get its cookie on the site left out." })
    .toBe("session=1 | session=1; framed=1 | none | undefined");
  expect(site.sent(from)).toEqual([`/frame session=1 ${page} -`, `/widget.js session=1 ${page} -`]);

  await app.restartAsync();
  await expect(app.window.getByRole("button", { name: NOT_STOPPED, exact: true })).toBeVisible();
  from = site.id.trackingLog.length;
  await turnAsync(app.window, NOT_STOPPED);
  await expect.poll(() => app.viewPages.runAtAsync(page, SHOWN).catch(String), { message: "The frame had the cookie again after the switch was turned on." })
    .toBe("no cookie | no cookie | none | true");
});

test("a page in another tab says it needs a reload when the choice for its site or in Settings changes, and has it once it loads again", async ({ app, servers }) => {
  const site = await ShopSite.startAsync(servers);
  await signInAsync(app, site);
  await app.setSettingAsync("browser.trackingSites", "shop.localhost");
  const [page, cart] = [site.shop.url("/page"), site.shop.url("/cart")];
  const shown = (url: string): Promise<string> => app.viewPages.runAtAsync(url, SHOWN).catch(String);
  for (const url of [page, cart]) {
    await app.openPageAsync(url);
    await expect.poll(() => shown(url), { message: "The frame didn't get its cookie on the site left out." }).toContain("session=1");
  }

  await turnAsync(app.window, NOT_STOPPED);
  await expect.poll(() => shown(cart), { message: "The frame had its cookie after the switch was turned on." }).toContain("no cookie | no cookie");
  await expect(app.window.getByRole("button", { name: STOPPED, exact: true })).toBeVisible();

  await app.window.getByRole("tab", { name: "Shop", exact: true }).click();
  const needsReload = app.window.getByRole("button", { name: NEEDS_RELOAD, exact: true });
  await expect(needsReload).toBeVisible();
  expect(await shown(page)).toContain("session=1");
  await app.window.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(app.window.getByRole("button", { name: STOPPED, exact: true })).toBeVisible();
  await expect.poll(() => shown(page), { message: "The other tab's frame had its cookie after its reload." }).toContain("no cookie | no cookie");

  await app.setSettingAsync("browser.stopTracking", false);
  await expect(needsReload).toBeVisible();
  await app.window.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(needsReload).toBeHidden();
  await expect.poll(() => shown(page), { message: "The frame didn't get its cookie after Settings turned the protection off." }).toContain("session=1");
});

test("a page whose server held the answer while its site's choice changed asks for a reload, and has the choice once it loads again", async ({ app, servers }) => {
  const site = await ShopSite.startAsync(servers);
  await signInAsync(app, site);
  await app.setSettingAsync("browser.trackingSites", "shop.localhost");
  const page = site.shop.url("/page");
  const release = site.shop.hold("/page");
  try {
    await app.openPageAsync(page);
    await expect.poll(() => site.shop.requests.some(t => t.path === "/page"), { message: "The view never asked for the held page." }).toBe(true);
    await app.setSettingAsync("browser.trackingSites", "");
    const cart = site.shop.url("/cart");
    await app.openPageAsync(cart);
    await expect.poll(() => app.viewPages.runAtAsync(cart, SHOWN).catch(String), { message: "Another tab's frame had its cookie after the change." }).toContain("no cookie | no cookie");
  }
  finally {
    release();
  }

  const shown = (): Promise<string> => app.viewPages.runAtAsync(page, SHOWN).catch(String);
  await app.window.getByRole("tab", { name: "Shop", exact: true }).click();
  await expect.poll(shown, { message: "The held page's frame didn't keep the cookie it had as the load started." }).toContain("session=1");
  await expect(app.window.getByRole("button", { name: NEEDS_RELOAD, exact: true })).toBeVisible();
  await app.window.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(app.window.getByRole("button", { name: STOPPED, exact: true })).toBeVisible();
  await expect.poll(shown, { message: "The frame had its cookie after the reload." }).toContain("no cookie | no cookie");
});

test("a sign-in that leads the page to the other site and back works, and so does one in a new tab for that site itself", async ({ app, servers }) => {
  const site = await ShopSite.startAsync(servers);
  site.id.serve("/login", "", { "set-cookie": `session=1; ${KEPT}`, "location": site.shop.url("/signed-in") }, 302);
  site.id.serve("/account", "<!doctype html><title>Account</title>");
  await app.allowLocalSitesAsync([site.shop.origin, site.id.origin]);
  await app.setSettingAsync("browser.popupSites", "shop.localhost");
  await app.openPageAsync(site.shop.url("/page"));
  await expect.poll(() => app.viewPages.runAtAsync(site.shop.url("/page"), SHOWN).catch(String)).toBe("no cookie | no cookie | none | true");

  expect(await app.viewPages.runAtAsync(site.shop.url("/page"), `String(window.open(${JSON.stringify(site.id.url("/login"))}))`)).toBe("null");
  await expect.poll(() => app.viewPages.listAsync().then(t => t.map(u => u.title)), { message: "The sign-in didn't come back to the shop." }).toContain("Signed in");
  const from = site.id.trackingLog.length;
  await app.openPageAsync(site.id.url("/account"));

  await expect.poll(() => site.sent(from)).toEqual(["/account session=1 - 1"]);
});
