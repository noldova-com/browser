/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { PngPicture } from "../fixtures/png-picture.ts";
import { PopUp, PopUps } from "../fixtures/pop-ups.ts";
import { StoredFilters } from "../fixtures/stored-filters.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const TITLE = "Shop";
const VIEW = ".nol-browser-page-view";
const TAB_GROUP = "nol-tab-group";
const NEW_PAGE = ".nol-tab-row-command[data-command=\"browser.newPage\"]";
const PAGE_STATE_HEADING = ".nol-browser-page-state-heading";
const POPUP_SIGN = "button.nol-browser-toolbar-popup";
const NOTICE = ".nol-browser-request-notice-message";
const ALLOW = "button.nol-browser-request-notice-action";
// A word that stands in the pop-up's address, title, text and console lines, and nowhere on the shop's page.
const MARK = "zebrafish";
const SIGN_IN = `/${MARK}-form?state=${MARK}`;
const RULES: readonly string[] = ["||ads.localhost^", "accounts.localhost##.sponsor"];
// The shop's background, #2050a0, and the pop-up's, #a02020, as a screenshot's pixels give them.
const BACKGROUND: readonly number[] = [0x20, 0x50, 0xa0];
const PAINTED = "performance.getEntriesByName(\"first-contentful-paint\").length > 0";

// A way the pop-up's page moves on to the company's sign-in on a site of its own: the script that starts it there.
class Leaving {
  public readonly name: string;
  private readonly script: (target: string, redirect: string) => string;

  public constructor(name: string, script: (target: string, redirect: string) => string) {
    this.name = name;
    this.script = script;
  }

  // Runs once the script answered, since the refusal closes the pop-up at once.
  public async startAsync(popUps: PopUps, target: string, redirect: string): Promise<void> {
    await popUps.runAsync(`setTimeout(() => { ${this.script(JSON.stringify(target), JSON.stringify(redirect))} }); ""`);
  }
}

const LEAVINGS: readonly Leaving[] = [
  new Leaving("a link", t => `const link = document.createElement("a"); link.href = ${t}; link.textContent = "Company"; document.body.append(link); link.click();`),
  new Leaving("a script", t => `location.href = ${t};`),
  new Leaving("a redirect", (_t, redirect) => `location.href = ${redirect};`)
];

// A shop whose button opens the sign-in page of another site in a pop-up, and shows the answer the pop-up sends.
class SignInSite {
  public readonly shop: FixtureServer;
  public readonly accounts: FixtureServer;
  public readonly ads: FixtureServer;

  private constructor(shop: FixtureServer, accounts: FixtureServer, ads: FixtureServer) {
    this.shop = shop;
    this.accounts = accounts;
    this.ads = ads;
  }

  public static async startAsync(servers: FixtureServers): Promise<SignInSite> {
    const ads = await servers.startAsync("ads.localhost", {});
    ads.serve("/ad.js", "window.ad = true;", { "content-type": "text/javascript" });
    const accounts = await servers.startAsync("accounts.localhost", {
      [SIGN_IN]: `<!doctype html><title>${MARK} title</title><body style="background:#a02020"><h1>${MARK} text</h1><p class="sponsor">Buy this</p>`
        + `<button type="button" id="finish">${MARK} button</button><script src="${ads.url("/ad.js")}"></script><script>console.info("${MARK} log");`
        + "setInterval(() => console.warn(\"" + MARK + " again\"), 50);"
        + "document.getElementById(\"finish\").addEventListener(\"click\", () => { opener.postMessage(\"signed in\", \"*\"); close(); });</script>"
    });
    const shop = await servers.startAsync("shop.localhost", {
      "/": `<!doctype html><title>${TITLE}</title><body style="margin:0;background:#2050a0"><button type="button" id="sign" style="position:absolute;left:0;top:0;width:100px;height:40px">Sign in</button>`
        + "<button type=\"button\" id=\"buy\" style=\"position:absolute;left:0;top:60px;width:100px;height:40px\">Buy</button>"
        + `<input id="name" aria-label="Name" style="position:absolute;left:0;top:120px;width:200px"><p id="answer" style="position:absolute;left:0;top:160px">Signed out</p><script src="${ads.url("/ad.js")}"></script><script>`
        + `document.getElementById("sign").addEventListener("click", () => { window.popUp = window.open(${JSON.stringify(accounts.url(SIGN_IN))}, "sign-in", "popup,width=480,height=560"); });`
        + "addEventListener(\"message\", t => { document.getElementById(\"answer\").textContent = t.data + \" from \" + new URL(t.origin).hostname; });"
        + "console.info(\"shop ready\");</script>",
      "/next": "<!doctype html><title>Next</title><p>Next page</p>"
    });
    return new SignInSite(shop, accounts, ads);
  }

  public get popUp(): PopUp {
    return new PopUp(this.accounts.origin, this.accounts.url(SIGN_IN));
  }

  public async openAsync(app: TestApp, sites: readonly FixtureServer[] = [this.shop, this.accounts, this.ads]): Promise<JsonObject> {
    await app.allowLocalSitesAsync(sites.map(t => t.origin));
    const bindings = { page: await app.openPageAsync(this.shop.url("/")), profileKey: TestApp.PROFILE_KEY };
    await expect.poll(() => app.viewPages.listAsync()).toEqual([new ViewPage(this.shop.url("/"), TITLE)]);
    await expect.poll(() => app.viewPages.runAtAsync(this.shop.url("/"), PAINTED), { message: "The shop never painted." }).toBe("true");
    return bindings;
  }

  // Opens the shop, and its sign-in as the person does, with the mouse.
  public async signInAsync(app: TestApp, popUps: PopUps): Promise<JsonObject> {
    const bindings = await this.openAsync(app);
    await this.pressAsync(app);
    await this.expectPopUpAsync(popUps);
    return bindings;
  }

  public async pressAsync(app: TestApp): Promise<void> {
    const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
    if (Object.isNull(box))
      throw new Error("The page's view has no box.");
    await app.window.mouse.click(box.x + 50, box.y + 20);
  }

  public async expectPopUpAsync(popUps: PopUps): Promise<void> {
    await expect.poll(() => popUps.listAsync(), { message: "The person's press didn't open the sign-in as a pop-up." }).toEqual([this.popUp]);
    await expect.poll(() => popUps.runAsync(PAINTED).catch(String), { message: "The pop-up's page never painted." }).toBe("true");
  }

  public answerAsync(app: TestApp): Promise<string> {
    return app.viewPages.runAtAsync(this.shop.url("/"), "document.getElementById('answer').textContent");
  }

  // The tool's answer, which holds nothing of the pop-up that is open the whole time.
  public async callAsync(app: TestApp, popUps: PopUps, bindings: JsonObject, name: string, input: JsonObject = {}): Promise<JsonValue> {
    expect(await popUps.listAsync(), `The pop-up wasn't open before ${name}.`).toEqual([this.popUp]);
    const result = await app.requestAsync("agent-double.callTool", { name, input, bindings });
    expect(await popUps.listAsync(), `The pop-up wasn't open after ${name}.`).toEqual([this.popUp]);
    const answer = JSON.stringify(result);
    expect(answer, `${name} told the agent about the pop-up.`).not.toContain(MARK);
    expect(answer, `${name} told the agent the pop-up's site.`).not.toContain(this.accounts.origin);
    return result;
  }

  // The references of the lines in one snapshot, since a later snapshot makes an earlier one's stale.
  public async referencesAsync(app: TestApp, popUps: PopUps, bindings: JsonObject, lines: readonly RegExp[]): Promise<string[]> {
    const snapshot = ToolReply.textsOf(await this.callAsync(app, popUps, bindings, "browser_snapshot")).join("\n");
    const references = lines.map(t => t.exec(snapshot)?.[1] ?? "");
    expect(references, `A line is missing: ${snapshot}`).not.toContain("");
    return references;
  }
}

test.describe("a page's sign-in pop-up", () => {
  for (const closed of ["window", "page"]) {
    test(`reads the live sign-in when another pop-up's ${closed} is destroyed after enumeration`, async ({ app, servers }) => {
      const site = await SignInSite.startAsync(servers);
      const popUps = new PopUps(app.application);
      await site.signInAsync(app, popUps);
      const restore = await app.application.evaluateHandle(async ({ BrowserWindow }, part: string) => {
        const enumerate = BrowserWindow.getAllWindows;
        const window = new BrowserWindow({ show: false });
        const page = window.webContents;
        const destroyed = Promise.withResolvers<void>();
        page.once("destroyed", () => destroyed.resolve());
        const snapshot = enumerate.call(BrowserWindow);
        window.destroy();
        await destroyed.promise;
        const stale = part === "window" ? window : {
          isDestroyed: () => false,
          getParentWindow: () => snapshot[0],
          getTitle: () => "Closing",
          webContents: page
        };
        BrowserWindow.getAllWindows = () => [stale, ...snapshot.filter((t: unknown) => t !== window)];
        return () => { BrowserWindow.getAllWindows = enumerate; };
      }, closed);
      try {
        await expect.soft(popUps.listAsync()).resolves.toEqual([site.popUp]);
        expect(await popUps.runAsync(PAINTED)).toBe("true");
        await popUps.closeAsync();
      }
      finally {
        await restore.evaluate(t => t());
        await restore.dispose();
      }
      await expect.poll(() => popUps.listAsync()).toEqual([]);
    });
  }

  test("opens on the person's press, titled with its site, answers the page that opened it and closes, with ad blocking on and the tab's count its own", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    await StoredFilters.writeAsync(app.dataDirectory, RULES);
    await app.setSettingAsync("browser.blockAds", true);
    await site.signInAsync(app, popUps);
    const shield = app.window.getByRole("button", { name: "1 request blocked on this page", exact: true });
    await expect(shield, "The shop's own ad wasn't counted.").toBeVisible();

    await expect.poll(() => popUps.runAsync("JSON.stringify([window.ad === true, document.querySelector('.sponsor').checkVisibility(), opener !== null])"),
      { message: "The pop-up's ad wasn't blocked, or it has no opener." }).toBe("[false,false,true]");
    expect(site.ads.requests, "An ad reached its server.").toEqual([]);
    await popUps.runAsync("setTimeout(() => document.getElementById('finish').click()); ''");

    await expect.poll(() => site.answerAsync(app), { message: "The pop-up's answer never reached the shop." }).toBe("signed in from accounts.localhost");
    await expect.poll(() => popUps.listAsync(), { message: "The pop-up didn't close itself." }).toEqual([]);
    await expect(shield, "The pop-up's blocked ad counted on the shop.").toBeVisible();
    await expect(app.window.locator(TAB_GROUP, { has: app.window.locator(NEW_PAGE) }).getByRole("tab"), "The sign-in opened a tab too.").toHaveCount(1);
    await expect(app.window.locator(POPUP_SIGN), "The toolbar says a pop-up was blocked.").toHaveCount(0);
  });

  test("blocks nothing while the person turned blocking off for the shop, closes when the person closes it, and opens again", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    await StoredFilters.writeAsync(app.dataDirectory, RULES);
    await app.setSettingAsync("browser.unblockedSites", "shop.localhost");
    await app.setSettingAsync("browser.blockAds", true);
    await site.signInAsync(app, popUps);
    await expect.poll(() => popUps.runAsync("JSON.stringify([window.ad === true, document.querySelector('.sponsor').checkVisibility()])"),
      { message: "The pop-up blocks though the shop's blocking is off." }).toBe("[true,true]");

    await popUps.closeAsync();
    await expect.poll(() => popUps.listAsync()).toEqual([]);
    expect(await site.answerAsync(app)).toBe("Signed out");
    await site.pressAsync(app);

    await site.expectPopUpAsync(popUps);
  });

  test("opens as a tab that refuses the sign-in's site when the workspace doesn't allow it", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    await site.openAsync(app, [site.shop, site.ads]);

    await site.pressAsync(app);

    await expect(app.window.locator(PAGE_STATE_HEADING).filter({ visible: true }), "The person never learned why no sign-in came.")
      .toHaveText(`Browser Test's browser doesn't open ${site.accounts.origin}`);
    expect(site.accounts.requests, "The sign-in's server received a request.").toEqual([]);
    expect(await popUps.listAsync(), "An empty pop-up opened.").toEqual([]);
  });

  test("never opens for an agent's click, which the address bar offers as a blocked pop-up", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    const bindings = await site.openAsync(app);
    const snapshot = ToolReply.textsOf(await app.requestAsync("agent-double.callTool", { name: "browser_snapshot", input: {}, bindings })).join("\n");
    const reference = /- button "Sign in" \[(e\d+)\]/u.exec(snapshot)?.[1] ?? "";
    await app.requestAsync("agent-double.planAnswer", { action: "browser.click", answer: "allowOnce" });

    const clicked = await app.requestAsync("agent-double.callTool", { name: "browser_click", input: { reference }, bindings });

    expect(clicked).toEqual(expect.objectContaining({ isFailure: false }));
    await expect(app.window.locator(POPUP_SIGN), "The agent's click didn't offer the pop-up in the address bar.").toHaveAccessibleName("Pop-up blocked");
    expect(await popUps.listAsync(), "The agent's click opened a pop-up.").toEqual([]);
  });
});

test.describe("a sign-in pop-up that moves on to a site the workspace doesn't allow", () => {
  for (const leaving of LEAVINGS)
    test(`by ${leaving.name}, is closed with a notice that names the site, which only the person can allow, and then opens there`, async ({ app, servers }) => {
      const site = await SignInSite.startAsync(servers);
      const company = await servers.startAsync("sso.company.test", { [SIGN_IN]: "<!doctype html><title>Company</title><p>Company sign-in</p>" });
      const target = company.url(SIGN_IN);
      site.accounts.redirect("/company", target);
      const popUps = new PopUps(app.application);
      const bindings = await site.signInAsync(app, popUps);

      await leaving.startAsync(popUps, target, site.accounts.url("/company"));

      const notice = app.window.locator(NOTICE);
      await expect(notice, "The person never learned why the pop-up closed.")
        .toHaveText(`A pop-up was closed because it went to ${company.origin}. This workspace doesn't allow that site yet. Allow it, then open the pop-up again.`);
      expect(await popUps.listAsync(), "The pop-up stayed open.").toEqual([]);
      expect(company.requests, "The refused site received a request.").toEqual([]);

      const allow = app.window.locator(ALLOW);
      await allow.focus();
      await app.requestAsync("agent-double.planAnswer", { action: "browser.pressKey", answer: "allowOnce" });
      const calls: readonly (readonly [string, JsonObject])[] = [["browser_press_key", { key: "Enter" }], ["browser_tabs", {}], ["browser_snapshot", {}], ["browser_console", {}]];
      for (const [name, input] of calls) {
        const answer = JSON.stringify(await app.requestAsync("agent-double.callTool", { name, input, bindings }));
        expect(answer, `${name} failed.`).toContain("\"isFailure\":false");
        expect(answer, `${name} told the agent the refused site.`).not.toContain("sso.company");
      }
      await expect(notice, "The agent's key pressed Allow.").toBeVisible();

      await allow.click();

      await expect(notice, "The notice stayed after Allow.").toHaveCount(0);
      expect((await app.viewPages.listAsync()).map(t => t.url), "Allow moved the tab.").toEqual([site.shop.url("/")]);
      await site.pressAsync(app);
      await site.expectPopUpAsync(popUps);
      await leaving.startAsync(popUps, target, site.accounts.url("/company"));
      await expect.poll(() => popUps.listAsync(), { message: "The pop-up didn't go to the allowed site." }).toEqual([new PopUp(company.origin, target)]);
    });

  for (const isMouse of [true, false])
    test(`isn't allowed by a press with the ${isMouse ? "mouse" : "keyboard"} that began on another notice's button, in the same place`, async ({ app, servers }) => {
      const site = await SignInSite.startAsync(servers);
      const company = await servers.startAsync("sso.company.test", { [SIGN_IN]: "<!doctype html><title>Company</title><p>Company sign-in</p>" });
      site.shop.serve("/notes", "Notes", { "content-type": "text/plain" });
      const popUps = new PopUps(app.application);
      await site.signInAsync(app, popUps);
      await app.viewPages.runAtAsync(site.shop.url("/"), "Object.assign(document.createElement('a'), { href: '/notes', download: 'notes.txt' }).click(); ''");
      const action = app.window.locator(ALLOW);
      await expect(action, "The shop's refused download gave no notice.").toHaveText("Open in external browser");

      if (isMouse) {
        await action.hover();
        await app.window.mouse.down();
      }
      else {
        await action.focus();
        await app.window.keyboard.down("Space");
      }
      await popUps.leaveForAsync(company.url(SIGN_IN));
      await expect(action, "The pop-up's notice never came.").toHaveText("Allow");
      if (isMouse) {
        await action.hover();
        await app.window.mouse.up();
      }
      else
        await app.window.keyboard.up("Space");

      await site.pressAsync(app);
      await site.expectPopUpAsync(popUps);
      await popUps.leaveForAsync(company.url(SIGN_IN));
      await expect.poll(() => popUps.listAsync(), { message: "The pop-up went to a site nobody allowed." }).toEqual([]);
      await expect(app.window.locator(NOTICE)).toContainText(company.origin);
      expect(company.requests, "The refused site received a request.").toEqual([]);
    });
});

test.describe("nothing of a page's open pop-up reaches an agent", () => {
  test("through browser_tabs", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    const bindings = await site.signInAsync(app, popUps);

    const texts = ToolReply.textsOf(await site.callAsync(app, popUps, bindings, "browser_tabs"));

    expect(texts.join("\n"), "The list doesn't hold the agent's own page.").toContain(site.shop.url("/"));
    expect(texts.join("\n").match(/^- /gmu), "The list doesn't hold one page.").toHaveLength(1);
  });

  test("through browser_snapshot", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    const bindings = await site.signInAsync(app, popUps);

    const texts = ToolReply.textsOf(await site.callAsync(app, popUps, bindings, "browser_snapshot"));

    expect(texts.join("\n")).toContain(`URL: ${site.shop.url("/")}\nTitle: ${TITLE}`);
  });

  test("through browser_screenshot", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    const bindings = await site.signInAsync(app, popUps);

    const result = await site.callAsync(app, popUps, bindings, "browser_screenshot");

    const [image] = ToolReply.partsOf(result).filter(t => t["mimeType"] === "image/png");
    const data = image?.["data"];
    const picture = new PngPicture(Buffer.from(Object.isString(data) ? data : "", "base64"));
    const places = [0.25, 0.5, 0.75].flatMap(x => [0.5, 0.75].map(y => picture.pixelAt(Math.floor(picture.width * x), Math.floor(picture.height * y))));
    expect(places.map(t => t.every((value, i) => Math.abs(value - (BACKGROUND[i] ?? 0)) <= 3)), `The picture shows more than the shop: ${JSON.stringify(places)}`)
      .toEqual(places.map(() => true));
  });

  test("through browser_console, nor when the shop's own script fails to reach the pop-up", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    const bindings = await site.signInAsync(app, popUps);
    await site.callAsync(app, popUps, bindings, "browser_console");
    await app.viewPages.runAtAsync(site.shop.url("/"), "popUp.postMessage('hello', location.origin); try { popUp.document; } catch (error) { console.error(String(error)); } console.info('shop asked'); ''");

    await expect.poll(async () => ToolReply.textsOf(await site.callAsync(app, popUps, bindings, "browser_console")).join("\n"),
      { message: "The console never gave the shop's own line." }).toContain("shop asked");
  });

  test("through browser_wait_for", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    const bindings = await site.signInAsync(app, popUps);

    const [own, other] = [await site.callAsync(app, popUps, bindings, "browser_wait_for", { text: "Signed out", timeoutMilliseconds: 10_000 }),
      await site.callAsync(app, popUps, bindings, "browser_wait_for", { text: "Buy this", timeoutMilliseconds: 1_000 })];

    expect(own, "The shop's own text wasn't found.").toEqual(expect.objectContaining({ isFailure: false }));
    expect(ToolReply.textsOf(own).join("\n"), "The wait for the shop's own text wasn't met.").not.toContain("wasn't met");
    expect(ToolReply.textsOf(other).join("\n"), "The wait found the pop-up's text.").toContain("The wait wasn't met in 1000 ms.");
  });

  test("through what browser_click, browser_type and browser_press_key answer", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    const bindings = await site.signInAsync(app, popUps);
    const [buy = "", name = ""] = await site.referencesAsync(app, popUps, bindings, [/- button "Buy" \[(e\d+)\]/u, /- textbox "Name" \[(e\d+)\]/u]);
    for (const action of ["browser.click", "browser.type", "browser.pressKey"])
      await app.requestAsync("agent-double.planAnswer", { action, answer: "allowOnce" });

    const results = [await site.callAsync(app, popUps, bindings, "browser_click", { reference: buy }), await site.callAsync(app, popUps, bindings, "browser_type", { reference: name, text: "Ada" }),
      await site.callAsync(app, popUps, bindings, "browser_press_key", { key: "x" })];

    expect(results).toEqual(results.map(() => expect.objectContaining({ isFailure: false })));
    expect(await app.viewPages.runAtAsync(site.shop.url("/"), "document.getElementById('name').value"), "The agent's key didn't reach the shop.").toBe("Adax");
  });

  test("through what browser_navigate answers", async ({ app, servers }) => {
    const site = await SignInSite.startAsync(servers);
    const popUps = new PopUps(app.application);
    const bindings = await site.signInAsync(app, popUps);
    await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });

    const result = await site.callAsync(app, popUps, bindings, "browser_navigate", { url: site.shop.url("/next") });

    expect(ToolReply.textsOf(result).join("\n")).toContain(`URL: ${site.shop.url("/next")}\nTitle: Next`);
  });
});
