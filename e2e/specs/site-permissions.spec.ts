/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import { EntryKey } from "../fixtures/entry-key.ts";
import type { FixtureHalf, FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { PersonAnswer } from "../fixtures/person-answer.ts";
import { SharedAgent } from "../fixtures/shared-agent.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";
import { WindowFront } from "../fixtures/window-front.ts";

const PAGE_STATE_HEADING = ".nol-browser-page-state-heading";
const VIEW = ".nol-browser-page-view";
const AGENT_BAR = "nol-browser-agent-bar";
const ADDRESS = "input.nol-browser-toolbar-field";
const COPIED = "made-up text";
const BOX = "position:absolute;top:0;width:95px;height:40px;left:";
const PAGE = `<!doctype html><title>Photos</title><body style="margin:0"><button style="${BOX}0" onclick="use()">Camera</button>`
  + `<button style="${BOX}100px" onclick="read()">Paste</button><button style="${BOX}200px" onclick="got.push('pressed')">Press</button>`
  + "<script>window.got = [];"
  + "const use = async () => got.push(await navigator.mediaDevices.getUserMedia({ video: true }).then(t => { t.getTracks().forEach(u => u.stop()); return 'camera'; }, t => t.name));"
  + "const read = async () => got.push(await navigator.clipboard.readText().then(t => 'read ' + t, t => t.name));"
  + "</script>";

// A site that asks for the camera, in a tab of the person's own that an agent may use too.
class PhotosSite {
  private readonly app: TestApp;
  private readonly server: FixtureServer;
  private isLoading: boolean = false;

  public readonly question: Locator;

  private constructor(app: TestApp, server: FixtureServer) {
    this.app = app;
    this.server = server;
    this.question = app.window.getByRole("group", { name: "photos.localhost" });
  }

  public static async openAsync(app: TestApp, servers: FixtureServers, isBrowser: boolean = false): Promise<PhotosSite> {
    const server = await servers.startAsync("photos.localhost", { "/": PAGE, "/outside": PAGE });
    // The system's own question, which no test may bring up, answered yes as macOS keeps it.
    await app.application.evaluate(({ systemPreferences }): void => {
      systemPreferences.askForMediaAccess = () => Promise.resolve(true);
      systemPreferences.getMediaAccessStatus = () => "granted";
    });
    if (isBrowser) {
      await app.window.locator(ADDRESS).filter({ visible: true }).fill(server.url("/"));
      await EntryKey.pressAsync(app.window);
    }
    else {
      await app.allowLocalSitesAsync([server.origin]);
      await app.requestAsync("agent-double.shareTab", { url: server.url("/"), agentName: SharedAgent.NAME });
    }
    const site = new PhotosSite(app, server);
    await site.waitForPageAsync();
    return site;
  }

  public get url(): string {
    return this.server.url("/");
  }

  public async openFromOutsideAsync(): Promise<void> {
    const outside = this.server.url("/outside");
    await this.app.launchAgainAsync("--open-web-link", "--", outside);
    await expect(this.app.window.getByRole("tab", { name: /Photos/u })).toHaveCount(2);
    await this.waitForPageAsync(outside);
  }

  public async waitForPageAsync(url?: string): Promise<void> {
    const painted = "String(window.old !== true && performance.getEntriesByName(\"first-contentful-paint\").length > 0)";
    await expect.poll(() => (Object.isUndefined(url) ? this.runAsync(painted) : this.app.viewPages.runAtAsync(url, painted)).catch(() => "none"),
      { message: "The page never painted." }).toBe("true");
  }

  // Marks the page, so that the next wait is for the one that comes after it.
  public async leaveAsync(): Promise<void> {
    await this.app.viewPages.runAsync("window.old = true; \"left\"");
  }

  public async enterAsync(): Promise<void> {
    await this.leaveAsync();
    const address = this.app.window.locator(ADDRESS).filter({ visible: true });
    await address.fill(this.server.url("/"));
    await EntryKey.pressAsync(this.app.window);
    await this.waitForPageAsync();
  }

  // Loads the page again, of which only the first half comes.
  public async enterHalfAsync(): Promise<FixtureHalf> {
    const half = this.server.serveHalf("/", PAGE.padEnd(2 * PAGE.length), { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    this.isLoading = true;
    await this.enterAsync();
    return half;
  }

  public serveWhole(): void {
    this.server.serve("/", PAGE);
    this.isLoading = false;
  }

  // Goes to a part of the page and back, which loads nothing.
  public async visitPartAsync(): Promise<void> {
    const address = this.app.window.locator(ADDRESS).filter({ visible: true });
    await address.fill(this.server.url("/#part"));
    await EntryKey.pressAsync(this.app.window);
    await expect.poll(() => this.app.viewPages.runAsync("location.hash"), { message: "The page didn't go to its part." }).toBe("#part");
    await this.app.window.locator("nol-browser-toolbar").filter({ visible: true }).getByRole("button", { name: "Back", exact: true }).click();
    await expect.poll(() => this.app.viewPages.runAsync("location.hash"), { message: "The page didn't go back." }).toBe("");
  }

  // Makes the page ask before it is left, or stops it, and notes each time it asked.
  public async holdAsync(isHeld: boolean): Promise<void> {
    await this.runAsync(isHeld ? "window.onbeforeunload = t => { got.push('stayed'); t.preventDefault(); }; \"held\"" : "window.onbeforeunload = null; \"free\"");
  }

  public async pressAsync(left: number): Promise<void> {
    const box = await this.app.window.locator(VIEW).filter({ visible: true }).boundingBox();
    if (Object.isNull(box))
      throw new Error("The page's view has no box.");
    await this.app.window.mouse.click(box.x + left, box.y + 20);
  }

  private runAsync(script: string): Promise<string> {
    return this.isLoading ? this.app.viewPages.runLoadingAsync(this.server.url("/"), script) : this.app.viewPages.runAsync(script);
  }

  public async expectGotAsync(got: string): Promise<void> {
    await expect.poll(() => this.runAsync("window.got.join(\", \")"), { message: "The page got something else." }).toBe(got);
  }
}

browserAppTest("a link from another program opens once and asks again despite a saved camera Allow", { tag: [TestProjects.BROWSER_APP_TAG, TestProjects.FOREGROUND_FOCUS_TAG] }, async ({ app, servers }) => {
  const site = await PhotosSite.openAsync(app, servers, true);
  await site.pressAsync(50);
  await PersonAnswer.pressAsync(app, site.question, "Allow");
  await site.expectGotAsync("camera");
  await site.enterAsync();
  await site.pressAsync(50);
  await site.expectGotAsync("camera");

  await site.openFromOutsideAsync();
  await site.pressAsync(50);

  await expect(site.question).toBeVisible();
  await expect(site.question.getByRole("button", { name: "Allow", exact: true })).toHaveCount(0);
  await PersonAnswer.pressAsync(app, site.question, "Cancel");
});

test.describe("what a page may use", { tag: TestProjects.FOREGROUND_FOCUS_TAG }, () => {
  test("a site gets the camera after the person's yes, also when its page loads again, until the person blocks it in Site details", async ({ app, servers }) => {
    const site = await PhotosSite.openAsync(app, servers);
    const details = app.window.locator("nol-browser-site-details");
    const mark = app.window.getByRole("tab", { name: /This site may use your camera/u });

    await site.pressAsync(50);
    await expect(site.question).toHaveAccessibleName(/^photos\.localhost(:\d+)? wants to use your camera\.$/u);
    await PersonAnswer.pressAsync(app, site.question, "Allow");
    await site.expectGotAsync("camera");
    await expect(mark, "The tab has no camera mark.").toHaveCount(1);
    await site.visitPartAsync();
    await expect(mark, "The mark went while the page stayed.").toHaveCount(1);
    await site.enterAsync();
    await expect(mark, "The mark went while the site may still use the camera.").toHaveCount(1);
    await site.pressAsync(50);
    await site.expectGotAsync("camera");
    await expect(site.question, "The site asked again.").toHaveCount(0);
    await app.window.locator(".nol-browser-toolbar-blocking").filter({ visible: true }).click();
    await site.leaveAsync();
    await details.getByRole("button", { name: /^Camera/u }).click();
    await app.window.getByRole("option", { name: "Block" }).click();
    await site.waitForPageAsync();
    await expect(mark, "The mark stayed after the person's Block.").toHaveCount(0);
    await site.pressAsync(50);

    await site.expectGotAsync("NotAllowedError");
    await expect(site.question, "A blocked site asked.").toHaveCount(0);
  });

  test("the tab keeps the camera's mark after the person's Block while the page stays, until a new one has loaded", async ({ app, servers }) => {
    const site = await PhotosSite.openAsync(app, servers);
    const mark = app.window.getByRole("tab", { name: /This site may use your camera/u });
    await site.pressAsync(50);
    await PersonAnswer.pressAsync(app, site.question, "Allow");
    await site.expectGotAsync("camera");
    await site.holdAsync(true);

    await app.window.locator(".nol-browser-toolbar-blocking").filter({ visible: true }).click();
    await app.window.locator("nol-browser-site-details").getByRole("button", { name: /^Camera/u }).click();
    await app.window.getByRole("option", { name: "Block" }).click();
    await site.expectGotAsync("camera, stayed");
    await site.pressAsync(250);
    await site.expectGotAsync("camera, stayed, pressed");
    await expect(mark, "The mark went while the page may still use the camera.").toHaveCount(1);
    await site.holdAsync(false);
    await site.enterAsync();

    await expect(mark, "The mark stayed in the new page.").toHaveCount(0);
  });

  test("the tab keeps the camera's mark after the person's Block through a load that fails, until a new one has loaded", async ({ app, servers }) => {
    const site = await PhotosSite.openAsync(app, servers);
    const mark = app.window.getByRole("tab", { name: /This site may use your camera/u });
    const half = await site.enterHalfAsync();
    await site.pressAsync(50);
    await PersonAnswer.pressAsync(app, site.question, "Allow");
    await site.expectGotAsync("camera");
    await site.holdAsync(true);

    await app.window.locator(".nol-browser-toolbar-blocking").filter({ visible: true }).click();
    await app.window.locator("nol-browser-site-details").getByRole("button", { name: /^Camera/u }).click();
    await app.window.getByRole("option", { name: "Block" }).click();
    await site.expectGotAsync("camera, stayed");
    half.breakOff();
    await expect(app.window.locator(PAGE_STATE_HEADING), "The pane didn't tell of the load that failed.").toContainText("Can't reach");
    site.serveWhole();
    await site.expectGotAsync("camera, stayed");
    await expect(mark, "The mark went while the page may still use the camera.").toHaveCount(1);
    await site.holdAsync(false);
    await site.enterAsync();

    await expect(mark, "The mark stayed in the new page.").toHaveCount(0);
  });

  test("no agent acts in a page that used the camera until it loads again, and after an agent used the tab the person is asked again until they type an address", async ({ app, servers }) => {
    const site = await PhotosSite.openAsync(app, servers);
    const agent = await SharedAgent.meetAsync(app);
    const takeOver = app.window.locator(AGENT_BAR).filter({ visible: true }).getByRole("button", { name: "Take over" });
    await site.pressAsync(50);
    await PersonAnswer.pressAsync(app, site.question, "Allow");
    await site.expectGotAsync("camera");

    expect(await agent.clickAsync("button \"Press\"")).toContain("This page was allowed to use the camera or microphone. The person has to load it again first.");
    await site.expectGotAsync("camera");
    await site.enterAsync();
    await agent.clickAsync("button \"Press\"");
    await site.expectGotAsync("pressed");
    await expect(app.window.getByRole("tab", { name: /This site may use your camera/u }), "The mark stayed after an agent acted.").toHaveCount(0);
    await takeOver.click();
    await expect(takeOver).toHaveCount(0);
    await site.pressAsync(50);
    await expect(site.question, "The earlier yes counted after the agent.").toBeVisible();
    await expect(site.question.getByRole("button", { name: "Allow", exact: true }), "The question offers an answer that doesn't stay.").toHaveCount(0);
    await PersonAnswer.pressAsync(app, site.question, "Cancel");
    await site.expectGotAsync("pressed, NotAllowedError");
    await site.enterAsync();
    await site.pressAsync(50);

    await site.expectGotAsync("camera");
    await expect(site.question).toHaveCount(0);
  });

  for (const place of ["tab", "window"] as const)
    test(`a question that comes back into view with its ${place} takes the person's answer after a moment`, async ({ app, servers }) => {
      const site = await PhotosSite.openAsync(app, servers);
      const photos = app.window.getByRole("tab", { name: /^Photos/u });
      const allow = site.question.getByRole("button", { name: "Allow", exact: true });
      await site.pressAsync(50);
      await expect(site.question).toBeVisible();
      const front = new WindowFront(app.application, app.window);
      await front.bringAsync();
      // The window's clock, which the test moves on and holds. The question has been told that it is in view once an observer that came later has been.
      await app.window.evaluate(async () => {
        const row = document.querySelector("nol-browser-permission-question [role=group]");
        await new Promise<void>(t => { new IntersectionObserver((_entries, observer) => { observer.disconnect(); t(); }).observe(row ?? document.body); });
        const later = performance.now() + 1_000;
        Object.defineProperty(performance, "now", { configurable: true, value: () => later });
      });
      if (place === "tab") {
        await app.window.getByRole("button", { name: "New tab", exact: true }).first().click();
        await expect(allow).toHaveCount(0);
        await photos.click();
      }
      else
        await front.whileBehindAsync(() => allow.click());
      await allow.click();
      await app.window.evaluate(() => Reflect.deleteProperty(performance, "now"));
      // An early yes that counted would have given the page the camera.
      await PersonAnswer.pressAsync(app, site.question, "Block");

      await expect.poll(() => app.viewPages.runAtAsync(site.url, "window.got.join(\", \")"), { message: "The page got something else." }).toBe("NotAllowedError");
    });

  test("a site reads what the person copied only after their press and their yes", async ({ app, servers }) => {
    const site = await PhotosSite.openAsync(app, servers);
    await app.application.evaluate(({ clipboard }, text: string): void => clipboard.writeText(text), COPIED);

    await site.pressAsync(150);
    await expect(site.question).toHaveAccessibleName(/wants to read what you copied\.$/u);
    await site.expectGotAsync("");
    await PersonAnswer.pressAsync(app, site.question, "Allow once");

    await site.expectGotAsync(`read ${COPIED}`);
  });

  test("a site that was allowed the camera once asks again after the person cleared their answers to sites", async ({ app, servers }) => {
    const site = await PhotosSite.openAsync(app, servers);
    const dialog = app.window.getByRole("dialog", { name: "Clear browsing data", exact: true });
    await site.pressAsync(50);
    await PersonAnswer.pressAsync(app, site.question, "Allow once");
    await site.expectGotAsync("camera");
    await site.pressAsync(50);
    await site.expectGotAsync("camera, camera");

    await app.window.getByRole("button", { name: "More", exact: true }).filter({ visible: true }).click();
    await app.window.getByRole("menuitem", { name: "Clear browsing data…", exact: true }).click();
    for (const [name, isChosen] of [[/^History/u, false], [/^Cookies and sign-ins/u, false], [/^Your answers to sites/u, true]] as const)
      await dialog.getByRole("checkbox", { name }).setChecked(isChosen);
    await dialog.getByRole("button", { name: "Clear", exact: true }).click();
    await expect(dialog, "The window stays after the clearing.").toHaveCount(0);
    await site.pressAsync(50);

    await expect(site.question, "The answer for once still counts.").toBeVisible();
    await site.expectGotAsync("camera, camera");
  });
});
