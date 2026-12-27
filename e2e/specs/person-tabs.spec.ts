/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";

import { expect, test } from "../fixtures/app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { PopUp, PopUps } from "../fixtures/pop-ups.ts";
import { TestCertificate } from "../fixtures/test-certificate.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";
import { ViewPlace } from "../fixtures/view-place.ts";

const AGENT = "Scout";
const AGENT_BAR = "nol-browser-agent-bar";
const VIEW = ".nol-browser-page-view";
const ADDRESS_FIELD = ".nol-browser-toolbar-field";
const STATE_HEADING = ".nol-browser-page-state-heading";
const STATE_DETAIL = ".nol-browser-page-state-detail";
const NOTICE_MESSAGE = ".nol-browser-request-notice-message";
const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session/mu;
const LINK_BOX = "display:inline-block;width:100px;height:40px";
// Where a page is whose navigation was cancelled.
const ERROR_PAGE = "chrome-error://chromewebdata/";

function pageOf(title: string, body: string = ""): string {
  return `<!doctype html><title>${title}</title><body style="margin:0">${body}`;
}

// Public sites, whose names resolve to a public address, and one whose name resolves to a private address. The workspace allows none.
class PublicSites {
  public readonly shop: FixtureServer;
  public readonly pay: FixtureServer;
  public readonly bank: FixtureServer;
  public readonly intranet: FixtureServer;

  private constructor(shop: FixtureServer, pay: FixtureServer, bank: FixtureServer, intranet: FixtureServer) {
    this.shop = shop;
    this.pay = pay;
    this.bank = bank;
    this.intranet = intranet;
  }

  public static async startAsync(servers: FixtureServers): Promise<PublicSites> {
    const shop = await servers.startAsync("shop.open.test", {});
    const pay = await servers.startAsync("pay.open.test", {});
    const bank = await servers.startAsync("bank.open.test", { "/": pageOf("Bank") });
    const intranet = await servers.startAsync("intranet.private.test", { "/": pageOf("Intranet") });
    shop.serve("/", pageOf("Shop", `<a href="${pay.url("/")}" style="${LINK_BOX}">Pay</a>`));
    shop.serve("/sign-in", pageOf("Shop", `<button style="${LINK_BOX}" onclick="window.open('${pay.url("/moves-on")}')">Sign in</button>`));
    shop.serve("/refresh", `<meta http-equiv="refresh" content="0;url=${pay.url("/")}">${pageOf("Refresh")}`);
    shop.redirect("/redirect", pay.url("/"));
    shop.redirect("/redirect-inside", intranet.url("/"));
    pay.serve("/", pageOf("Pay"));
    pay.serve("/moves-on", pageOf("Moves on", `<script>location.href = ${JSON.stringify(bank.url("/"))};</script>`));
    pay.serve("/moves-inside", pageOf("Moves inside", `<script>location.href = ${JSON.stringify(intranet.url("/"))};</script>`));
    return new PublicSites(shop, pay, bank, intranet);
  }
}

// The session's calls go without bindings, so they keep the double's one session, which the share is for.
function callAsync(app: TestApp, name: string, input: JsonObject): Promise<JsonValue> {
  return app.requestAsync("agent-double.callTool", { name, input });
}

async function titlesAsync(app: TestApp): Promise<readonly string[]> {
  return (await app.viewPages.listAsync()).map(t => t.title).sort();
}

// Opens the address in the person's own browsing and shares the tab, which changes nothing in what it opens until the agent acts.
async function openAsync(app: TestApp, url: string, title: string): Promise<void> {
  await app.requestAsync("agent-double.shareTab", { url, agentName: AGENT });
  await expect.poll(() => titlesAsync(app), { message: "The person's tab didn't open the site." }).toEqual([title]);
  await expect(app.window.locator(AGENT_BAR).filter({ visible: true })).toContainText(`Shared with ${AGENT}`);
}

// The window in both modes, for the person who reviews its words.
async function pictureAsync(app: TestApp, name: string): Promise<void> {
  for (const mode of ["Light", "Dark"]) {
    await app.setSettingAsync("desktop.mode", mode);
    await expect.poll(() => app.window.evaluate(() => Number(getComputedStyle(document.body).color.match(/\d+/u)?.[0]) > 127 ? "Dark" : "Light")).toBe(mode);
    await app.window.screenshot({ path: test.info().outputPath(`${name}-${mode}.png`) });
  }
}

async function pressAsync(app: TestApp, url: string): Promise<void> {
  await expect.poll(() => app.viewPages.runAtAsync(url, "performance.getEntriesByName(\"first-contentful-paint\").length > 0"), { message: "The page never painted." }).toBe("true");
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  await app.window.mouse.click(box.x + 50, box.y + 20);
}

// A shop whose first control is the link Pay, which goes nowhere, and whose second opens the address in a sign-in pop-up.
function serveSignIn(shop: FixtureServer, url: string): void {
  shop.serve("/", pageOf("Shop", `<a href="#here" style="${LINK_BOX}">Pay</a><button style="${LINK_BOX}" onclick="window.open('${url}', 'sign-in', 'popup,width=480,height=560')">Sign in</button>`));
}

async function pressSignInAsync(app: TestApp): Promise<void> {
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  await app.window.mouse.click(box.x + 150, box.y + 20);
}

// Adds a frame and opens a socket in the page, and waits until the frame loaded something, a refusal too, and the socket closed.
function embedAsync(app: TestApp, frame: string, socket: string): Promise<string> {
  return app.viewPages.runAsync(`Promise.all([
    new Promise(resolve => { const frame = document.createElement("iframe"); frame.addEventListener("load", () => resolve("frame"), { once: true }); frame.src = ${JSON.stringify(frame)}; document.body.append(frame); }),
    new Promise(resolve => new WebSocket(${JSON.stringify(socket)}).addEventListener("close", () => resolve("socket")))
  ]).then(t => t.join(" "))`);
}

async function sharedTabAsync(app: TestApp): Promise<string> {
  let tab = "";
  await expect.poll(async () => {
    tab = TAB_LINE.exec(ToolReply.textOf(await callAsync(app, "browser_tabs", {})))?.[1] ?? "";
    return tab;
  }, { message: "browser_tabs never listed the shared tab." }).not.toBe("");
  return tab;
}

async function agentClicksPayAsync(app: TestApp, tab: string): Promise<void> {
  await app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
  const snapshot = ToolReply.textOf(await callAsync(app, "browser_snapshot", { tab }));
  const reference = /- link "Pay"[^[]*\[(e\d+)\]/u.exec(snapshot)?.[1] ?? "";
  expect(reference, `The snapshot has no link Pay: ${snapshot}`).not.toBe("");
  await app.requestAsync("agent-double.planAnswer", { action: "browser.clickInSharedTab", answer: "allowOnce" });
  await callAsync(app, "browser_click", { tab, reference });
  // The bar changes its text and its buttons during the call and after it, which can move the page below it, so a press by place waits for the bar's last form.
  const bar = app.window.locator(AGENT_BAR).filter({ visible: true });
  await expect(bar, "The bar still shows the agent's call.").toContainText(`Shared with ${AGENT}`);
  await expect(bar.getByRole("button", { name: "Take over" }), "The bar offers no Take over after the agent's click.").toBeVisible();
}

test.describe("the person's own tabs", () => {
  test("a tab goes on to sites the workspace doesn't list, from the person's click, a script, a refresh and a redirect", async ({ app, servers }) => {
    const { shop, pay } = await PublicSites.startAsync(servers);
    await openAsync(app, shop.url("/"), "Shop");

    await pressAsync(app, shop.url("/"));
    await expect.poll(() => titlesAsync(app), { message: "The person's click didn't open the site." }).toEqual(["Pay"]);
    for (const path of ["/refresh", "/redirect"]) {
      const before = pay.pagePaths.length;
      await app.viewPages.moveAsync(`location.href = ${JSON.stringify(shop.url(path))}`);
      await expect.poll(() => pay.pagePaths.length, { message: `${path} didn't go on to the other site.` }).toBe(before + 1);
      await expect.poll(() => titlesAsync(app)).toEqual(["Pay"]);
    }

    await expect(app.window.locator(STATE_HEADING), "The tab showed a refusal.").toHaveCount(0);
  });

  test("a tab opens no address on the person's network, from a script, a redirect or a new window, and none of their servers hears of it", async ({ app, servers }) => {
    const { shop, pay, intranet } = await PublicSites.startAsync(servers);
    await openAsync(app, shop.url("/"), "Shop");
    const heading = app.window.locator(STATE_HEADING).filter({ visible: true });
    const leadsInside = "The site's name wasn't found, or it leads to this computer or its network.";
    for (const [url, origin, detail] of [[intranet.url("/"), intranet.origin, leadsInside], ["http://10.0.0.1/", "http://10.0.0.1", "Its address isn't one"],
      [shop.url("/redirect-inside"), intranet.origin, leadsInside]] as const) {
      await app.viewPages.runAsync(`location.href = ${JSON.stringify(url)}`);
      await expect(heading, `${url} wasn't refused.`).toContainText(origin);
      await expect(app.window.locator(STATE_DETAIL).filter({ visible: true })).toContainText(detail);
      if (url === intranet.url("/"))
        await pictureAsync(app, "refused-in-open-tab");
      await app.viewPages.moveAsync(`location.href = ${JSON.stringify(pay.url("/"))}`);
      await expect(heading, "The tab opened no site after the refusal.").toHaveCount(0);
    }
    shop.serve("/inside", pageOf("Shop", `<button style="${LINK_BOX}" onclick="window.open('${pay.url("/moves-inside")}')">Sign in</button>`));
    await app.viewPages.moveAsync(`location.href = ${JSON.stringify(shop.url("/inside"))}`);
    await expect.poll(() => titlesAsync(app)).toEqual(["Shop"]);

    await pressAsync(app, shop.url("/inside"));

    await expect(heading, "The new window's page opened an address on the person's network.").toContainText(intranet.origin);
    expect(intranet.requests, "The server on the person's network received a request.").toEqual([]);
  });

  test("a sign-in window the page opens on the person's press goes on from its site to another", async ({ app, servers }) => {
    const { shop } = await PublicSites.startAsync(servers);
    await openAsync(app, shop.url("/sign-in"), "Shop");

    await pressAsync(app, shop.url("/sign-in"));

    await expect.poll(() => titlesAsync(app), { message: "The sign-in window didn't reach the second site." }).toEqual(["Bank", "Shop"]);
    await expect(app.window.locator(STATE_HEADING).filter({ visible: true })).toHaveCount(0);
  });

  test("another public site's frame and secure socket work in a tab until an agent acts there, and a plain socket never does", async ({ app, servers }) => {
    const { shop, pay, bank } = await PublicSites.startAsync(servers);
    const live = await servers.startAsync("live.open.test", {}, undefined, await TestCertificate.createAsync("live.open.test"));
    const plain = await servers.startAsync("plain.open.test", {});
    const [secureSocket, plainSocket] = [live.url("/ws").replace("https:", "wss:"), plain.url("/ws").replace("http:", "ws:")];
    serveSignIn(shop, pay.url("/"));
    await openAsync(app, shop.url("/"), "Shop");

    expect(await embedAsync(app, pay.url("/"), secureSocket)).toBe("frame socket");
    expect(await embedAsync(app, pay.url("/"), plainSocket)).toBe("frame socket");

    expect(pay.pagePaths, "The other site's frames didn't load.").toEqual(["/", "/"]);
    expect(live.connections, "The secure socket never reached its server.").toBeGreaterThan(0);
    expect(live.requests, "A server with a certificate nobody trusts got the socket's handshake.").toEqual([]);
    expect(plain.connections, "A plain socket reached a site the workspace doesn't list.").toBe(0);

    await agentClicksPayAsync(app, await sharedTabAsync(app));
    const reached = live.connections;
    expect(await embedAsync(app, bank.url("/"), secureSocket)).toBe("frame socket");

    expect(bank.requests, "A frame loaded a site the workspace doesn't list, though an agent acts in the tab.").toEqual([]);
    expect(live.connections, "A socket reached a site the workspace doesn't list, though an agent acts in the tab.").toBe(reached);
  });

  test("a sign-in pop-up goes on from its site to another, and to no address on the person's network", async ({ app, servers }) => {
    const { shop, pay, bank, intranet } = await PublicSites.startAsync(servers);
    const popUps = new PopUps(app.application);
    serveSignIn(shop, pay.url("/moves-on"));
    await openAsync(app, shop.url("/"), "Shop");
    await expect.poll(() => app.viewPages.runAsync("performance.getEntriesByName(\"first-contentful-paint\").length > 0")).toBe("true");

    await pressSignInAsync(app);

    await expect.poll(() => popUps.listAsync(), { message: "The pop-up didn't reach the second site." }).toEqual([new PopUp(bank.origin, bank.url("/"))]);
    expect(await titlesAsync(app), "The sign-in opened a tab too.").toEqual(["Shop"]);
    await popUps.leaveForAsync(intranet.url("/"));
    await expect.poll(() => popUps.runAsync("location.href").catch(String), { message: "The pop-up doesn't show the engine's error page." }).toBe(ERROR_PAGE);
    expect(await popUps.listAsync(), "The pop-up closed.").toHaveLength(1);
    expect(intranet.requests, "The server on the person's network received a request.").toEqual([]);
  });

  test("a pop-up open as an agent acts in its tab goes back to the listed sites with it, and a new one for another site is a tab that refuses it", async ({ app, servers }) => {
    const { shop, pay, bank } = await PublicSites.startAsync(servers);
    const popUps = new PopUps(app.application);
    serveSignIn(shop, pay.url("/"));
    await openAsync(app, shop.url("/"), "Shop");
    const tab = await sharedTabAsync(app);
    await expect.poll(() => app.viewPages.runAsync("performance.getEntriesByName(\"first-contentful-paint\").length > 0")).toBe("true");
    await pressSignInAsync(app);
    await expect.poll(() => popUps.listAsync()).toEqual([new PopUp(pay.origin, pay.url("/"))]);

    await agentClicksPayAsync(app, tab);
    await popUps.leaveForAsync(bank.url("/"));

    await expect.poll(() => popUps.listAsync(), { message: "The pop-up that went to the refused site is still open." }).toEqual([]);
    expect(bank.requests, "The refused site's server received a request.").toEqual([]);
    // The line that says why the pop-up closed stands over the page and moves it down, so the press by place waits for it.
    await expect(app.window.locator(NOTICE_MESSAGE).filter({ visible: true })).toContainText(`A pop-up was closed because it went to ${bank.origin}.`);
    await ViewPlace.settleAsync(app, shop.url("/#here"));

    await pressSignInAsync(app);

    await expect(app.window.locator(STATE_HEADING).filter({ visible: true })).toHaveText(`This workspace doesn't allow ${pay.origin}`);
    expect(await popUps.listAsync(), "A pop-up opened for a site the workspace doesn't list.").toEqual([]);
  });

  test("once the agent clicks in a shared tab it opens only the listed sites, says so with Take over, and opens any site again after it", async ({ app, servers }) => {
    const { shop, pay } = await PublicSites.startAsync(servers);
    await openAsync(app, pay.url("/"), "Pay");
    await app.viewPages.moveAtAsync(pay.url("/"), `location.href = ${JSON.stringify(shop.url("/"))}`);
    await expect.poll(() => titlesAsync(app)).toEqual(["Shop"]);
    const visited = pay.pagePaths.length;
    const tab = await sharedTabAsync(app);
    const heading = app.window.locator(STATE_HEADING).filter({ visible: true });

    await agentClicksPayAsync(app, tab);

    await expect(heading, "The agent's click opened a site the tab only visited.").toHaveText(`This workspace doesn't allow ${pay.origin}`);
    await expect(app.window.locator(STATE_DETAIL).filter({ visible: true }))
      .toHaveText(`This tab is shared with ${AGENT}, so it opens only the sites this workspace allows. Take over to open any site.`);
    expect(pay.pagePaths.length, "The refused site's server received a request.").toBe(visited);
    const takeOver = app.window.locator(AGENT_BAR).filter({ visible: true }).getByRole("button", { name: "Take over" });
    await expect(takeOver, "The bar offers no Take over between the agent's calls.").toBeVisible();
    await pictureAsync(app, "refused-in-shared-tab");

    await takeOver.click();
    await expect(takeOver).toHaveCount(0);
    await app.viewPages.moveAsync(`location.href = ${JSON.stringify(pay.url("/"))}`);

    await expect.poll(() => titlesAsync(app), { message: "The tab opened no other site after Take over." }).toEqual(["Pay"]);
  });

  test("a tab the agent acted in still opens only the listed sites after a restart of the app, until the person types an address there", async ({ app, servers }) => {
    const { shop, pay } = await PublicSites.startAsync(servers);
    await openAsync(app, shop.url("/"), "Shop");
    await agentClicksPayAsync(app, await sharedTabAsync(app));
    const heading = app.window.locator(STATE_HEADING).filter({ visible: true });
    await expect(heading).toHaveText(`This workspace doesn't allow ${pay.origin}`);

    await app.restartAsync();

    const restored = app.window.locator(STATE_HEADING).filter({ visible: true });
    await expect(restored, "The restored tab opened a site outside the list.").toHaveText(`This workspace doesn't allow ${shop.origin}`);
    await expect(app.window.locator(STATE_DETAIL).filter({ visible: true })).toContainText("Type it in the address field to open it.");
    const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    await field.fill(shop.url("/"));
    await EntryKey.pressAsync(app.window);
    await expect.poll(() => titlesAsync(app), { message: "The address the person typed didn't open." }).toEqual(["Shop"]);
    await app.viewPages.moveAsync(`location.href = ${JSON.stringify(pay.url("/"))}`);

    await expect.poll(() => titlesAsync(app), { message: "The tab opened no other site after the person's own step." }).toEqual(["Pay"]);
  });

  test("a tab the agent acted in still opens only the listed sites after the person closes it and opens it again", async ({ app, servers }) => {
    const { shop, pay } = await PublicSites.startAsync(servers);
    await openAsync(app, pay.url("/"), "Pay");
    await app.requestAsync("agent-double.shareTab", { url: shop.url("/"), agentName: AGENT });
    await expect.poll(() => titlesAsync(app)).toEqual(["Pay", "Shop"]);
    // The tab shows its page before the double's share of it is in.
    let tab = "";
    await expect.poll(async () => {
      const lines = ToolReply.textOf(await callAsync(app, "browser_tabs", {})).split("\n");
      tab = lines.filter(t => t.includes(new URL(shop.origin).hostname)).map(t => TAB_LINE.exec(t)?.[1]).find(Object.isString) ?? "";
      return tab;
    }, { message: "browser_tabs never listed the shop." }).not.toBe("");
    await agentClicksPayAsync(app, tab);
    const heading = app.window.locator(STATE_HEADING).filter({ visible: true });
    await expect(heading).toHaveText(`This workspace doesn't allow ${pay.origin}`);
    const visited = shop.pagePaths.length;

    await app.window.getByRole("tab", { selected: true }).click({ button: "middle" });
    await expect(app.window.getByRole("tab")).toHaveCount(1);
    const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    await field.focus();
    await app.window.keyboard.press("ControlOrMeta+Shift+KeyT");

    await expect(heading, "The tab that came back opened a site outside the list.").toHaveText(`This workspace doesn't allow ${shop.origin}`);
    expect(shop.pagePaths.length, "The refused site's server received a request.").toBe(visited);
  });

  test("a link the person presses to a listed site in a tab the agent acted in is their own next step there", async ({ app, servers }) => {
    const { shop, pay } = await PublicSites.startAsync(servers);
    shop.serve("/", pageOf("Shop", `<a href="/more" style="${LINK_BOX}">Pay</a>`));
    shop.serve("/more", pageOf("More", `<a href="/last" style="${LINK_BOX}">Last</a>`));
    shop.serve("/last", pageOf("Last"));
    await openAsync(app, shop.url("/"), "Shop");
    const field = app.window.locator(ADDRESS_FIELD).filter({ visible: true });
    await field.fill(shop.url("/"));
    await EntryKey.pressAsync(app.window);
    await expect.poll(() => shop.pagePaths, { message: "The address the person typed didn't load." }).toEqual(["/", "/"]);
    await agentClicksPayAsync(app, await sharedTabAsync(app));
    await expect.poll(() => titlesAsync(app), { message: "The agent's click didn't open the listed site." }).toEqual(["More"]);
    await app.restartAsync();
    await expect.poll(() => titlesAsync(app), { message: "The restored tab didn't open the listed site." }).toEqual(["More"]);

    await pressAsync(app, shop.url("/more"));
    await expect.poll(() => titlesAsync(app), { message: "The person's press opened nothing." }).toEqual(["Last"]);

    // The press loads its page without waiting for the runtime part, so a try before that took the step is refused; one whose tab has moved on by then finds no page to run in.
    await expect.poll(async () => {
      const titles = await titlesAsync(app);
      if (titles.includes("Last"))
        await app.viewPages.runAtAsync(shop.url("/last"), `location.href = ${JSON.stringify(pay.url("/"))}; ""`).catch(() => "");
      return titles;
    }, { message: "The tab opened no other site after the person's press." }).toEqual(["Pay"]);
  });

  test("a new window from a tab the agent acts in keeps to the listed sites until the person takes that tab over", async ({ app, servers }) => {
    const { shop, bank } = await PublicSites.startAsync(servers);
    shop.serve("/", pageOf("Shop", `<a href="#here" style="${LINK_BOX}">Pay</a><button style="${LINK_BOX}" onclick="window.open('${bank.url("/")}')">Sign in</button>`));
    await openAsync(app, shop.url("/"), "Shop");
    const tab = await sharedTabAsync(app);
    await agentClicksPayAsync(app, tab);
    const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();

    await app.window.mouse.click((box?.x ?? 0) + 150, (box?.y ?? 0) + 20);

    await expect(app.window.locator(STATE_HEADING).filter({ visible: true })).toHaveText(`This workspace doesn't allow ${bank.origin}`);
    await expect(app.window.locator(STATE_DETAIL).filter({ visible: true })).toContainText("Type it in the address field to open it.");
    expect(bank.requests, "The refused site's server received a request.").toEqual([]);
  });
});
