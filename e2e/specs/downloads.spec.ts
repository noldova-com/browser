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

const VIEW = ".nol-browser-page-view";
const NEW_PAGE = ".nol-tab-row-command[data-command=\"browser.newPage\"]";
const DOWNLOADS = "nol-browser-downloads";
const ROW = `${DOWNLOADS} .row`;
// The browser writes under a name of its own for a moment before the download has its folder.
const ENGINE_FILE = /^[0-9a-f-]{36}\.tmp$/u;
const LINK_BOX = "display:inline-block;width:100px;height:40px";
const PAGE = `<!doctype html><title>Files</title><body style="margin:0"><a href="/attachment" style="${LINK_BOX}">Attachment</a>`
  + `<a href="/linked" download="linked.txt" style="${LINK_BOX}">Linked</a>`
  + `<a href="/broken" style="${LINK_BOX}">Broken</a>`;
const BROKEN = "broken file ".repeat(50_000);
const BROKEN_HEADERS = { "content-type": "text/plain", "content-disposition": "attachment; filename=\"broken.txt\"", "accept-ranges": "bytes", etag: "\"broken-1\"" };

class FilesSite {
  public readonly server: FixtureServer;
  public readonly folder: string;

  private constructor(server: FixtureServer, folder: string) {
    this.server = server;
    this.folder = folder;
  }

  // Opens the site in a tab of the person's own browsing.
  public static async openAsync(app: TestApp, servers: FixtureServers): Promise<FilesSite> {
    const server = await servers.startAsync("files.open.test", { "/": PAGE });
    server.serve("/attachment", "Attachment", { "content-type": "text/plain", "content-disposition": "attachment; filename=\"attachment.txt\"" });
    server.serve("/linked", "Linked", { "content-type": "text/plain" });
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

async function pressAsync(app: TestApp, left: number, button: "left" | "middle" = "left"): Promise<void> {
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  await app.window.mouse.click(box.x + left, box.y + 20, { button });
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

    expect(early.filter(t => t !== "waiting" && !ENGINE_FILE.test(t)), "A file had a name before the person's choice.").toEqual([]);
    expect(await site.readAsync("attachment.txt")).toBe("Attachment");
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
    await app.viewPages.pressAtAsync(site.server.url("/"), "Escape", []);
    await expect(list, "Escape in the page left the list open.").toHaveCount(0);

    expect(await app.viewPages.runAsync("document.title"), "The page got the Escape.").toBe("pressed");
  });

  test("a download whose connection breaks says it was interrupted, also when Resume breaks again, and Resume saves the whole file once the site answers", async ({ app, servers }) => {
    const site = await FilesSite.openAsync(app, servers);
    const breakOff = site.server.serveHalf("/broken", BROKEN, BROKEN_HEADERS);
    const detail = app.window.locator(`${ROW} .detail`);
    const resume = app.window.getByRole("button", { name: "Resume: broken.txt" });
    const asked = (): number => site.server.pagePaths.filter(t => t === "/broken").length;

    await pressAsync(app, 250);
    await app.window.getByRole("button", { name: /^Downloads/u }).click();
    await expect(detail).toHaveText("300 of 600 KB");
    breakOff();
    await expect(detail).toHaveText("The download was interrupted. 300 of 600 KB");
    await resume.click();
    await expect.poll(asked, { message: "Resume didn't ask the site again." }).toBeGreaterThan(1);
    await expect(detail).toHaveText(/^The download was interrupted\. /u);
    site.server.serve("/broken", BROKEN, BROKEN_HEADERS);
    await resume.click();

    await expect.poll(() => site.readAsync("broken.txt"), { message: "The file wasn't saved whole." }).toBe(BROKEN);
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
