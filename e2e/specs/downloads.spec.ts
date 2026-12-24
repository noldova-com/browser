/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const VIEW = ".nol-browser-page-view";
const NEW_PAGE = ".nol-tab-row-command[data-command=\"browser.newPage\"]";
const DOWNLOADS = "nol-browser-downloads";
const ROW = `${DOWNLOADS} .row`;
const AGENT_BAR = "nol-browser-agent-bar";
const NOTICE = "nol-browser-request-notice";
const SPOKEN = ".cdk-live-announcer-element";
const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session/mu;
const ATTACHMENT_LINE = /- link "Attachment"[^[]*\[(e\d+)\]/u;
// The engine writes under a name of its own for a moment before the download has its folder, and deletes that file with a refused download. Chromium's
// base/files/file_util_win.cc and file_util_posix.cc make the name, the latter of the app's bundle on macOS.
const ENGINE_FILES: Partial<Record<NodeJS.Platform, RegExp>> = {
  win32: /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.tmp$/u, darwin: /^\.com\.noldova\.browsertest\.development\.[0-9a-f]{8}\.[A-Za-z0-9]{6}$/u, linux: /^\.org\.chromium\.Chromium\.[A-Za-z0-9]{6}$/u
};
const LINK_BOX = "display:inline-block;width:100px;height:40px";
const PAGE = `<!doctype html><title>Files</title><body style="margin:0"><a href="/attachment" style="${LINK_BOX}">Attachment</a>`
  + `<a href="/linked" download="linked.txt" style="${LINK_BOX}">Linked</a>`
  + `<a href="/broken" style="${LINK_BOX}">Broken</a>`
  + `<br><button style="${LINK_BOX}" onclick="for (const link of document.querySelectorAll('.part')) link.click()">Four</button>`
  + [1, 2, 3, 4].map(t => `<a class="part" href="/part-${t}" download="part-${t}.txt" hidden></a>`).join("");
const BROKEN = "broken file ".repeat(50_000);
const BROKEN_HEADERS = { "content-type": "text/plain", "content-disposition": "attachment; filename=\"broken.txt\"", "accept-ranges": "bytes", etag: "\"broken-1\"" };

class FilesSite {
  public readonly server: FixtureServer;
  public readonly folder: string;

  private constructor(server: FixtureServer, folder: string) {
    this.server = server;
    this.folder = folder;
  }

  public static async openAsync(app: TestApp, servers: FixtureServers): Promise<FilesSite> {
    return FilesSite.openServerAsync(app, await servers.startAsync("files.open.test", { "/": PAGE }));
  }

  // On a site that agents may open too, so an agent's press there reaches the file instead of being refused for its address.
  public static async openAllowedAsync(app: TestApp, servers: FixtureServers): Promise<FilesSite> {
    const server = await servers.startAsync("files.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([server.origin]);
    return FilesSite.openServerAsync(app, server);
  }

  // Opens the site in a tab of the person's own browsing.
  private static async openServerAsync(app: TestApp, server: FixtureServer): Promise<FilesSite> {
    server.serve("/attachment", "Attachment", { "content-type": "text/plain", "content-disposition": "attachment; filename=\"attachment.txt\"" });
    server.serve("/linked", "Linked", { "content-type": "text/plain" });
    for (const part of [1, 2, 3, 4])
      server.serve(`/part-${part}`, `Part ${part}`, { "content-type": "text/plain" });
    await app.requestAsync("agent-double.shareTab", { url: server.url("/"), agentName: "Scout" });
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The person's tab didn't open the site." }).toEqual(["Files"]);
    await expect.poll(() => app.viewPages.runAsync("String(performance.getEntriesByName(\"first-contentful-paint\").length > 0)"), { message: "The page never painted." }).toBe("true");
    return new FilesSite(server, await app.viewPages.downloadsFolderAsync());
  }

  public async readAsync(name: string): Promise<string | null> {
    const file = path.join(this.folder, name);
    return existsSync(file) ? await readFile(file, "utf8") : null;
  }

  // Every file under the downloads folder, in the folders of downloads that wait too.
  public async namesAsync(): Promise<readonly string[]> {
    return existsSync(this.folder) ? (await readdir(this.folder, { recursive: true, withFileTypes: true })).filter(t => t.isFile()).map(t => t.name).sort() : [];
  }
}

// The agent the person's tab is shared with. Its calls go without bindings, so they keep the double's one session, which the share is for.
class SharedAgent {
  private readonly app: TestApp;
  private readonly tab: string;

  private constructor(app: TestApp, tab: string) {
    this.app = app;
    this.tab = tab;
  }

  public static async meetAsync(app: TestApp): Promise<SharedAgent> {
    let tab = "";
    await expect.poll(async () => {
      tab = TAB_LINE.exec(ToolReply.textOf(await app.requestAsync("agent-double.callTool", { name: "browser_tabs", input: {} })))?.[1] ?? "";
      return tab;
    }, { message: "browser_tabs never listed the shared tab." }).not.toBe("");
    return new SharedAgent(app, tab);
  }

  public async clickAttachmentAsync(): Promise<void> {
    await this.app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
    const snapshot = ToolReply.textOf(await this.app.requestAsync("agent-double.callTool", { name: "browser_snapshot", input: { tab: this.tab } }));
    const reference = ATTACHMENT_LINE.exec(snapshot)?.[1] ?? "";
    expect(reference, `The snapshot has no link Attachment: ${snapshot}`).not.toBe("");
    await this.app.requestAsync("agent-double.planAnswer", { action: "browser.clickInSharedTab", answer: "allowOnce" });
    await this.app.requestAsync("agent-double.callTool", { name: "browser_click", input: { tab: this.tab, reference } });
  }
}

function withoutEngineFiles(names: readonly string[]): readonly string[] {
  return names.filter(t => ENGINE_FILES[process.platform]?.test(t) !== true);
}

async function pressAsync(app: TestApp, left: number, button: "left" | "middle" = "left", top: number = 20): Promise<void> {
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  await app.window.mouse.click(box.x + left, box.y + top, { button });
}

test.describe("downloads in the person's own tab", () => {
  test("a link to an attachment and one with a download attribute save their files, and the list shows both", async ({ app, servers }) => {
    const site = await FilesSite.openAsync(app, servers);

    await pressAsync(app, 50);
    await expect.poll(() => site.readAsync("attachment.txt"), { message: "The attachment wasn't saved." }).toBe("Attachment");
    await pressAsync(app, 150);
    await expect.poll(() => site.readAsync("linked.txt"), { message: "The linked file wasn't saved." }).toBe("Linked");
    await app.window.getByRole("button", { name: "Downloads", exact: true }).click();

    await expect(app.window.locator(`${ROW} .name`)).toHaveText(["linked.txt", "attachment.txt"]);
    await expect(app.window.locator(`${ROW} .detail`)).toHaveText([`6 bytes, files.open.test:${site.server.port}`, `10 bytes, files.open.test:${site.server.port}`]);
    expect(await site.namesAsync(), "Something else stayed in the downloads folder.").toEqual(["attachment.txt", "linked.txt"]);
  });

  test("a file the page starts by itself opens the list, and writes nothing under its name until the person chooses Download", async ({ app, servers }) => {
    const site = await FilesSite.openAsync(app, servers);

    await app.viewPages.runAsync("location.href = \"/attachment\"; \"started\"");
    await expect(app.window.locator(`${ROW} .detail`)).toHaveText(`files.open.test:${site.server.port} wants to download this`);
    const early = await site.namesAsync();
    await expect(async () => {
      await app.window.getByRole("button", { name: "Download: attachment.txt" }).click({ timeout: 1000 });
      await expect(app.window.getByRole("button", { name: "Open: attachment.txt" })).toBeVisible({ timeout: 1000 });
    }, "The download never started.").toPass();

    expect(withoutEngineFiles(early).filter(t => t !== "waiting"), "A file had a name before the person's choice.").toEqual([]);
    expect(await site.readAsync("attachment.txt")).toBe("Attachment");
    await expect.poll(() => site.namesAsync(), { message: "Something else stayed in the downloads folder." }).toEqual(["attachment.txt"]);
  });

  test("the list opens for each file the page starts, also right after the person cancelled one and closed the list", async ({ app, servers }) => {
    await FilesSite.openAsync(app, servers);
    const question = app.window.getByRole("button", { name: "Cancel: attachment.txt" });

    for (const time of ["first", "second"]) {
      await app.viewPages.runAsync("location.href = \"/attachment\"; \"started\"");
      await expect(question, `The list didn't open for the ${time} file.`).toBeVisible();
      await question.click();
      await expect(question).toHaveCount(0);
      await app.window.keyboard.press("Escape");
    }

    await expect(app.window.locator(DOWNLOADS)).toHaveCount(0);
  });

  test("the person's click in the page closes the list, and so does Escape there, which the page doesn't get", async ({ app, servers }) => {
    const site = await FilesSite.openAsync(app, servers);
    const list = app.window.locator(DOWNLOADS);
    await pressAsync(app, 50);
    await expect.poll(() => site.readAsync("attachment.txt"), { message: "The attachment wasn't saved." }).toBe("Attachment");
    await app.viewPages.runAsync("addEventListener(\"keydown\", t => document.title = t.key); addEventListener(\"mousedown\", () => document.title = \"pressed\"); \"listening\"");
    const button = app.window.getByRole("button", { name: "Downloads", exact: true });

    await button.click();
    await expect(list).toBeVisible();
    await pressAsync(app, 320);
    await expect(list, "A click in the page left the list open.").toHaveCount(0);
    await expect.poll(() => app.viewPages.runAsync("document.title"), { message: "The page didn't get the click." }).toBe("pressed");
    await button.click();
    await expect(list).toBeVisible();
    // The list asks for the page's Escape in the frame it shows in, which this press could otherwise come before.
    await app.window.evaluate(() => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve))));
    await app.viewPages.pressAtAsync(site.server.url("/"), "Escape", []);
    await expect(list, "Escape in the page left the list open.").toHaveCount(0);

    expect(await app.viewPages.runAsync("document.title"), "The page got the Escape.").toBe("pressed");
  });

  test("a download whose connection breaks says it was interrupted, also when Resume breaks again, and Resume saves the whole file once the site answers", async ({ app, servers }) => {
    const site = await FilesSite.openAsync(app, servers);
    const half = site.server.serveHalf("/broken", BROKEN, BROKEN_HEADERS);
    const detail = app.window.locator(`${ROW} .detail`);
    const resume = app.window.getByRole("button", { name: "Resume: broken.txt" });
    const asked = (): number => site.server.pagePaths.filter(t => t === "/broken").length;

    await pressAsync(app, 250);
    await app.window.getByRole("button", { name: /^Downloads/u }).click();
    await expect(detail).toHaveText("300 of 600 KB");
    await expect(app.window.locator(SPOKEN), "A screen reader didn't hear the start.").toContainText("Downloading broken.txt.");
    half.breakOff();
    await expect(detail).toHaveText("The download was interrupted. 300 of 600 KB");
    await expect(app.window.locator(SPOKEN), "A screen reader didn't hear the break.").toContainText("broken.txt: The download was interrupted. Open Downloads to resume it.");
    await resume.click();
    await expect.poll(asked, { message: "Resume didn't ask the site again." }).toBeGreaterThan(1);
    await expect(detail).toHaveText(/^The download was interrupted\. /u);
    site.server.serve("/broken", BROKEN, BROKEN_HEADERS);
    await resume.click();

    await expect.poll(() => site.readAsync("broken.txt"), { message: "The file wasn't saved whole." }).toBe(BROKEN);
  });

  test("an agent's click in a shared tab downloads nothing, nor does the person's own until they take the tab over, and then a file waits for them until the next page", async ({ app, servers }) => {
    const site = await FilesSite.openAllowedAsync(app, servers);
    const agent = await SharedAgent.meetAsync(app);
    const notice = app.window.locator(NOTICE).filter({ visible: true });
    const takeOver = app.window.locator(AGENT_BAR).filter({ visible: true }).getByRole("button", { name: "Take over" });
    const detail = app.window.locator(`${ROW} .detail`);

    await agent.clickAttachmentAsync();
    await expect(notice, "The agent's click showed no refusal.").toContainText("Take over the tab to download here.");
    await pressAsync(app, 150);
    await expect.poll(() => site.server.pagePaths, { message: "The person's press never asked the site for the file." }).toContain("/linked");
    const refused = await site.namesAsync();
    await takeOver.click();
    await expect(takeOver).toHaveCount(0);
    await pressAsync(app, 50);
    await expect(detail, "The file didn't wait in the page the agent left.").toHaveText(`files.localhost:${site.server.port} wants to download this`);
    await app.window.getByRole("button", { name: "Cancel: attachment.txt" }).click();
    await app.viewPages.runAsync("window.old = true; location.reload(); \"reloading\"");
    await expect.poll(() => app.viewPages.runAsync("String(window.old !== true && performance.getEntriesByName(\"first-contentful-paint\").length > 0)"), { message: "The page didn't load again." }).toBe("true");
    await pressAsync(app, 50);

    await expect.poll(() => site.readAsync("attachment.txt"), { message: "The person's press downloads nothing after the next page." }).toBe("Attachment");
    expect(withoutEngineFiles(refused), "A file was saved while the agent acted there.").toEqual([]);
    await expect.poll(() => site.namesAsync(), { message: "Something of a refused or cancelled file stayed in the downloads folder." }).toEqual(["attachment.txt"]);
    expect(await site.readAsync("linked.txt"), "The person's press in the agent's tab saved its file later.").toBeNull();
  });

  test("one press that starts four files saves three, and the fourth waits for the person", async ({ app, servers }) => {
    const site = await FilesSite.openAsync(app, servers);

    await pressAsync(app, 50, "left", 60);
    await expect(app.window.locator(`${ROW}.waiting`), "No file waited.").toHaveCount(1);
    await expect.poll(async () => (await site.namesAsync()).filter(t => t.startsWith("part-")), { message: "The press didn't save three files." }).toHaveLength(3);

    await expect(app.window.locator(ROW)).toHaveCount(4);
    await expect(app.window.locator(`${ROW}.waiting .detail`)).toHaveText(`files.open.test:${site.server.port} wants to download this`);
  });

  test("an open tab saves its next file without asking where, once Ask where to save each file is off", async ({ app, servers }) => {
    await app.setSettingAsync("browser.askWhereToSave", true);
    const site = await FilesSite.openAsync(app, servers);
    await app.setSettingAsync("browser.askWhereToSave", false);

    await pressAsync(app, 50);

    await expect.poll(() => site.readAsync("attachment.txt"), { message: "The open tab still asked where to save the file." }).toBe("Attachment");
  });

  test("a download goes on after its tab closes, and the list of another tab shows it", async ({ app, servers }) => {
    const site = await FilesSite.openAsync(app, servers);
    const half = site.server.serveHalf("/broken", BROKEN, BROKEN_HEADERS);
    const tabs = app.window.locator("nol-tab-group", { has: app.window.locator(NEW_PAGE) }).getByRole("tab");
    const button = app.window.getByRole("button", { name: /^Downloads/u }).filter({ visible: true });

    await pressAsync(app, 250);
    await expect(button).toBeVisible();
    await app.window.locator(NEW_PAGE).click();
    await expect(tabs).toHaveCount(2);
    await tabs.first().click({ button: "middle" });
    await expect(tabs, "The file's tab didn't close.").toHaveCount(1);
    await button.click();
    await expect(app.window.locator(`${ROW} .detail`)).toHaveText("300 of 600 KB");
    half.finish();

    await expect.poll(() => site.readAsync("broken.txt"), { message: "The file wasn't saved after its tab closed." }).toBe(BROKEN);
    await expect(app.window.getByRole("button", { name: "Open: broken.txt" })).toBeVisible();
  });

  test("a middle click on a link to a file saves it, and leaves no empty tab", async ({ app, servers }) => {
    const site = await FilesSite.openAsync(app, servers);
    const tabs = app.window.locator("nol-tab-group", { has: app.window.locator(NEW_PAGE) }).getByRole("tab");
    await expect(tabs).toHaveCount(1);

    await pressAsync(app, 50, "middle");
    await expect(tabs, "The link opened no tab.").toHaveCount(2);
    await tabs.last().click();

    await expect.poll(() => site.readAsync("attachment.txt"), { message: "The file wasn't saved." }).toBe("Attachment");
    await expect(tabs, "The file's tab stayed.").toHaveCount(1);
    await expect(app.window.getByRole("button", { name: "Downloads", exact: true })).toBeVisible();
  });
});
