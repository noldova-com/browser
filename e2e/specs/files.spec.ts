/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "../fixtures/app-test.ts";
import { FileChoices } from "../fixtures/file-choices.ts";
import type { FixtureServers } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const VIEW = ".nol-browser-page-view";
const NOTICE_MESSAGE = ".nol-browser-request-notice-message";
const NOTICE_CLOSE = ".nol-browser-request-notice-close";
const AGENT = "Scout";
const AGENT_BAR = "nol-browser-agent-bar";
const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session/mu;
const PRESS_LINE = /button "Press"[^[]*\[(e\d+)\]/u;
const REFUSED_FILE = "This page didn't get the file. Only you can add files, and not while an agent uses this tab.";
const DROPPED_FOLDER = "You can't drop a folder on a page yet. Use the page's own button to choose it.";
const FOLDER_WITHOUT_SITE = "This page didn't get the folder. The part that asked for it doesn't say which website it belongs to.";
const DROP_LEFT = 50;
const DROP_TOP = 150;
const BOX = "position:absolute;top:0;height:40px;border:0;width:";
const FOLDER_FIELD = "<input type=file webkitdirectory style=position:absolute;left:0;top:0;width:95px;height:30px>";
const PAGE = `<!doctype html><title>Files</title><body style="margin:0;height:300px"><input type="file" style="${BOX}95px;left:0">`
  + `<iframe sandbox="allow-scripts" srcdoc="${FOLDER_FIELD}" style="${BOX}145px;left:100px"></iframe>`
  + `<button type="button" style="${BOX}95px;left:250px" onclick="got.push('pressed')">Press</button>`
  + "<script>window.got = [];"
  + "addEventListener('change', async t => { for (const file of t.target.files) got.push('chosen ' + file.name + '=' + await file.text()); });"
  + "addEventListener('dragover', t => t.preventDefault());"
  + "addEventListener('mousemove', t => { window.pointer = t.clientX + ',' + t.clientY; });"
  + "addEventListener('drop', async t => { t.preventDefault(); for (const file of [...t.dataTransfer.files]) got.push('dropped ' + file.name + '=' + await file.text()); });"
  + "</script>";

// A page that takes files, in a tab of the person's own, and the person's files outside it.
class FilesPage {
  private readonly app: TestApp;
  private readonly choices: FileChoices;

  public readonly file: string;
  public readonly folder: string;

  private constructor(app: TestApp, root: string) {
    this.app = app;
    this.choices = new FileChoices(app.application);
    this.file = path.join(root, "one.txt");
    this.folder = path.join(root, "Trip");
  }

  public static async openAsync(app: TestApp, servers: FixtureServers, root: string): Promise<FilesPage> {
    const server = await servers.startAsync("files.localhost", { "/": PAGE });
    const page = new FilesPage(app, root);
    await mkdir(page.folder, { recursive: true });
    await writeFile(page.file, "one");
    await writeFile(path.join(page.folder, "plan.txt"), "plan");
    await page.choices.answerAsync(page.file);
    await app.allowLocalSitesAsync([server.origin]);
    await app.requestAsync("agent-double.shareTab", { url: server.url("/"), agentName: AGENT });
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The person's tab didn't open the site." }).toEqual(["Files"]);
    await expect.poll(() => app.viewPages.runAsync("String(performance.getEntriesByName(\"first-contentful-paint\").length > 0)"), { message: "The page never painted." }).toBe("true");
    return page;
  }

  public async readAsync(): Promise<string> {
    return this.app.viewPages.runAsync("window.got.join(\", \")");
  }

  public async pressAsync(left: number): Promise<void> {
    const [x, y] = await this.placeAsync(left, 15);
    await this.app.window.mouse.click(x, y);
  }

  public async dropAsync(file: string): Promise<void> {
    const [x, y] = await this.placeAsync(DROP_LEFT, DROP_TOP);
    await this.choices.dropAsync(file, x, y);
  }

  public async expectNoNoticeAsync(): Promise<void> {
    await expect(this.app.window.locator(NOTICE_MESSAGE).filter({ visible: true }), "The pane still says the page got nothing.").toHaveCount(0);
  }

  public async expectNoticeAsync(text: string): Promise<void> {
    await expect(this.app.window.locator(NOTICE_MESSAGE).filter({ visible: true }), "The pane didn't say why the page got nothing.").toHaveText(text);
  }

  // The agent the tab is shared with presses the page's button, so it uses the tab from then on.
  public async clickAsAgentAsync(): Promise<void> {
    let tab = "";
    await expect.poll(async () => {
      tab = TAB_LINE.exec(ToolReply.textOf(await this.app.requestAsync("agent-double.callTool", { name: "browser_tabs", input: {} })))?.[1] ?? "";
      return tab;
    }, { message: "browser_tabs never listed the shared tab." }).not.toBe("");
    await this.app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
    const snapshot = ToolReply.textOf(await this.app.requestAsync("agent-double.callTool", { name: "browser_snapshot", input: { tab } }));
    const reference = PRESS_LINE.exec(snapshot)?.[1] ?? "";
    expect(reference, `The snapshot has no button Press: ${snapshot}`).not.toBe("");
    await this.app.requestAsync("agent-double.planAnswer", { action: "browser.clickInSharedTab", answer: "allowOnce" });
    await this.app.requestAsync("agent-double.callTool", { name: "browser_click", input: { tab, reference } });
    await expect.poll(() => this.readAsync(), { message: "The agent's click never reached the page." }).toBe("pressed");
    // The bar changes its text and its buttons after the agent's call, which can move the page below it.
    await expect(this.app.window.locator(AGENT_BAR).filter({ visible: true }), "The bar still shows the agent's call.").toContainText(`Shared with ${AGENT}`);
  }

  // The page moves and grows as the notice above it goes, and the engine gives it no drag for some milliseconds after that, so the pointer
  // reaches it at its new place first, as a person's does.
  private async placeAsync(left: number, top: number): Promise<readonly [number, number]> {
    await this.app.viewPages.runAsync("window.pointer = \"\"");
    let step = 0;
    await expect.poll(async () => {
      const [x, y] = await this.pointAsync(DROP_LEFT + step, DROP_TOP);
      step = 1 - step;
      await this.app.window.mouse.move(x, y);
      return [0, 1].map(t => `${String(DROP_LEFT + t)},${String(DROP_TOP)}`).includes(await this.app.viewPages.runAsync("window.pointer"));
    }, { message: "The pointer never reached the page at its place." }).toBe(true);
    return this.pointAsync(left, top);
  }

  private async pointAsync(left: number, top: number): Promise<readonly [number, number]> {
    const box = await this.app.window.locator(VIEW).filter({ visible: true }).boundingBox();
    if (Object.isNull(box))
      throw new Error("The page's view has no box.");
    return [Math.round(box.x + left), Math.round(box.y + top)];
  }
}

test.describe("files a person gives a page", () => {
  test("the page gets the file the person chooses with its button, and the one they drop on it", async ({ app, servers }, testInfo) => {
    const page = await FilesPage.openAsync(app, servers, testInfo.outputPath("files"));

    await page.pressAsync(50);
    await expect.poll(() => page.readAsync(), { message: "The page didn't get the chosen file." }).toBe("chosen one.txt=one");
    await page.dropAsync(page.file);

    await expect.poll(() => page.readAsync(), { message: "The page didn't get the dropped file." }).toBe("chosen one.txt=one, dropped one.txt=one");
    await expect(app.window.locator(NOTICE_MESSAGE), "A file the page got showed a notice.").toHaveCount(0);
  });

  test("a dropped folder gives the page nothing, nor does one chosen in a part of the page without a site, and the notice says why", async ({ app, servers }, testInfo) => {
    const page = await FilesPage.openAsync(app, servers, testInfo.outputPath("files"));

    await page.dropAsync(page.folder);
    await page.expectNoticeAsync(DROPPED_FOLDER);
    await page.pressAsync(150);

    await page.expectNoticeAsync(FOLDER_WITHOUT_SITE);
    expect(await page.readAsync(), "The page got something.").toBe("");
  });

  test("the person closes the notice of a dropped folder", async ({ app, servers }, testInfo) => {
    const page = await FilesPage.openAsync(app, servers, testInfo.outputPath("files"));

    await page.dropAsync(page.folder);
    await page.expectNoticeAsync(DROPPED_FOLDER);
    await app.window.getByRole("button", { name: "Close", exact: true }).and(app.window.locator(NOTICE_CLOSE)).click();

    await page.expectNoNoticeAsync();
  });

  test("the notice of a dropped folder goes once the page got a file, dropped or chosen", async ({ app, servers }, testInfo) => {
    const page = await FilesPage.openAsync(app, servers, testInfo.outputPath("files"));

    await page.dropAsync(page.folder);
    await page.expectNoticeAsync(DROPPED_FOLDER);
    await page.dropAsync(page.file);
    await expect.poll(() => page.readAsync(), { message: "The page didn't get the dropped file." }).toBe("dropped one.txt=one");
    await page.expectNoNoticeAsync();
    await page.dropAsync(page.folder);
    await page.expectNoticeAsync(DROPPED_FOLDER);
    await page.pressAsync(50);

    await expect.poll(() => page.readAsync(), { message: "The page didn't get the chosen file." }).toBe("dropped one.txt=one, chosen one.txt=one");
    await page.expectNoNoticeAsync();
  });

  test("while an agent uses the tab, neither the page's button nor a drop gives the page a file, and after Take over a drop does", async ({ app, servers }, testInfo) => {
    const page = await FilesPage.openAsync(app, servers, testInfo.outputPath("files"));
    const takeOver = app.window.locator(AGENT_BAR).filter({ visible: true }).getByRole("button", { name: "Take over" });
    await page.clickAsAgentAsync();

    await page.dropAsync(page.file);
    await page.expectNoticeAsync(REFUSED_FILE);
    await page.pressAsync(50);
    await takeOver.click();
    await expect(takeOver).toHaveCount(0);
    await page.expectNoNoticeAsync();
    await page.dropAsync(page.file);

    await expect.poll(() => page.readAsync(), { message: "The page got a file while the agent used the tab, or none after." }).toBe("pressed, dropped one.txt=one");
    await page.expectNoNoticeAsync();
  });
});
