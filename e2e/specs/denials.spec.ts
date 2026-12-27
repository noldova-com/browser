/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delayAsync } from "node:timers/promises";

import "@noldova/context.core";
import { test as textTest } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { FolderChanges } from "../fixtures/folder-changes.ts";
import { LiveFolder } from "../fixtures/live-folder.ts";
import { PersonAnswer } from "../fixtures/person-answer.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestCertificate } from "../fixtures/test-certificate.ts";
import { TestProjects } from "../fixtures/test-projects.ts";
import { type AppSurfaces, BluetoothChoice, ViewPage } from "../fixtures/view-pages.ts";

interface IRefusedAsk {
  readonly title: string;
  readonly attempt: string;
  readonly outcome: string;
  readonly query: string | null;
  readonly isNoticed: boolean;
}

class Before {
  public readonly surfaces: AppSurfaces;
  public readonly downloads: readonly string[];

  public constructor(surfaces: AppSurfaces, downloads: readonly string[]) {
    this.surfaces = surfaces;
    this.downloads = downloads;
  }
}

// Noldova Desktop reports one refused request a second per view for each request and origin, and refuses the rest without the event.
const REFUSAL_WINDOW_MILLISECONDS = 1_000;
const PAGE_TITLE = "Denials";
const AGAIN_TITLE = "Denials again";
const PRIVATE_TITLE = "Private";
const DENIED = "denied";
const NOT_ALLOWED = "rejected NotAllowedError";
const NOT_FOUND = "rejected NotFoundError";
const NOTICE_MESSAGE =".nol-browser-request-notice-message";
const PAGE_STATE_HEADING = ".nol-browser-page-state-heading";
const SECURITY_MODEL = new URL("../../documents/SECURITY-MODEL.md", import.meta.url);

const PERMISSION_NOTICE = "This page asked for something it can't use here.";
const DOWNLOAD_NOTICE = "This page can't download files here.";
const FILE_CHOOSER_NOTICE = "This page didn't get the file. Only you can add files, and not while an agent uses this tab.";
const AUTHENTICATION_NOTICE = /^Sign-in dialogs aren't available in .+ yet\.$/;
const CERTIFICATE_NOTICE = /^This page's certificate wasn't accepted, so .+ didn't open it\.$/;
const VIEW = ".nol-browser-page-view";
const POPUP_SIGN = "button.nol-browser-toolbar-popup";

const PAGE_SCRIPT = `
  window.outcomeAsync = async (attempt) => {
    try {
      return "resolved " + String(await attempt());
    }
    catch (error) {
      return "rejected " + String(error?.name);
    }
  };
  window.permissionAsync = async (descriptor) => (await navigator.permissions.query(descriptor)).state;
  window.clickAsync = (attributes) => {
    const link = Object.assign(document.createElement("a"), attributes);
    document.body.append(link);
    link.click();
    return "clicked";
  };`;

const POSITION = `new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, error => reject({ name: "PositionError " + error.code })))`;

const BLUETOOTH = `"bluetooth" in navigator ? navigator.bluetooth.requestDevice({ acceptAllDevices: true }) : Promise.reject({ name: "Absent" })`;

// A page that asks to read the clipboard from the person's press gets a question instead, so it asks without one here.
const REFUSED_ASKS: readonly IRefusedAsk[] = [
  { title: "location", attempt: POSITION, outcome: "rejected PositionError 1", query: `{ name: "geolocation" }`, isNoticed: true },
  { title: "notifications", attempt: "Notification.requestPermission()", outcome: `resolved ${DENIED}`, query: `{ name: "notifications" }`, isNoticed: true },
  { title: "clipboard reading", attempt: "navigator.clipboard.readText()", outcome: NOT_ALLOWED, query: `{ name: "clipboard-read" }`, isNoticed: false },
  { title: "USB devices", attempt: "navigator.usb.requestDevice({ filters: [] })", outcome: NOT_FOUND, query: null, isNoticed: false },
  { title: "serial ports", attempt: "navigator.serial.requestPort()", outcome: NOT_FOUND, query: null, isNoticed: false },
  { title: "HID devices", attempt: "navigator.hid.requestDevice({ filters: [] }).then(t => t.length)", outcome: "resolved 0", query: null, isNoticed: false },
  { title: "every other permission the engine can ask for", attempt: "navigator.requestMIDIAccess({ sysex: true })", outcome: NOT_ALLOWED, query: `{ name: "midi", sysex: true }`,
    isNoticed: true },
  { title: "screen capture", attempt: "navigator.mediaDevices.getDisplayMedia({ video: true })", outcome: NOT_ALLOWED, query: null, isNoticed: true }
];

// What a page asks the person for, by the constraint it asks with, and the words of the question.
const PERSON_ASKS: readonly (readonly [string, string])[] = [["camera", "video"], ["microphone", "audio"]];

const OWN_TESTS: readonly string[] = ["the camera", "the microphone", "Bluetooth devices", "downloads", "new windows", "file choosers", "authentication prompts", "certificate errors", "embedded <webview> elements"];

function documentedItems(): readonly string[] {
  const text = readFileSync(SECURITY_MODEL, "utf8");
  const start = text.indexOf("## Denied by default");
  const section = text.slice(start, text.indexOf("\n## ", start + 1));
  return section.split("\n").filter(t => t.startsWith("- ")).map(t => t.slice(2).replace(/[;.]$/, "").split(", which")[0]?.replaceAll("`", "") ?? "").sort();
}

function page(body: string = "", title: string = PAGE_TITLE): string {
  return `<!doctype html><title>${title}</title><script>${PAGE_SCRIPT}</script>${body}`;
}

async function openAsync(app: TestApp, servers: FixtureServers, body: string = ""): Promise<FixtureServer> {
  const allowed = await servers.startAsync("allowed.localhost", { "/": page(body), "/again": page(body, AGAIN_TITLE) });
  await app.allowLocalSitesAsync([allowed.origin]);
  await app.openPageAsync(allowed.url("/"));
  await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the allowed page." }).toEqual([new ViewPage(allowed.url("/"), PAGE_TITLE)]);
  return allowed;
}

// Asks from the person's own press in the page: only such a refusal gets the pane's notice.
async function askByPressAsync(app: TestApp, attempt: string): Promise<string> {
  await app.viewPages.runAsync(`document.addEventListener("click", () => { window.asked = window.outcomeAsync(() => ${attempt}); }, { once: true });
    new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve("drawn"))))`);
  const box = await app.window.locator(VIEW).filter({ visible: true }).boundingBox();
  if (Object.isNull(box))
    throw new Error("The page's view has no box.");
  await app.window.mouse.click(box.x + 50, box.y + 50);
  await expect.poll(() => app.viewPages.runAsync("String(window.asked !== undefined)"), { message: "The person's press never reached the page." }).toBe("true");
  return app.viewPages.runAsync("window.asked");
}

async function openAgainAsync(app: TestApp, allowed: FixtureServer): Promise<void> {
  await app.viewPages.moveAsync(`location.href = "/again"; "started"`);
  await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the allowed page again." }).toEqual([new ViewPage(allowed.url("/again"), AGAIN_TITLE)]);
  await expect(app.window.locator(NOTICE_MESSAGE), "The pane kept its notice after the page loaded again.").toHaveCount(0);
}

async function filesAsync(folder: string): Promise<readonly string[]> {
  return existsSync(folder) ? (await readdir(folder, { withFileTypes: true })).filter(t => t.isFile()).map(t => t.name).sort() : [];
}

async function treeAsync(folder: string): Promise<readonly string[]> {
  return (await LiveFolder.entriesAsync(folder)).map(t => path.relative(folder, path.join(t.parentPath, t.name))).sort();
}

async function beforeAsync(app: TestApp): Promise<Before> {
  return new Before(await app.viewPages.surfacesAsync(), await filesAsync(app.downloadsFolder));
}

async function expectNothingOpenedAsync(app: TestApp, before: Before, title: string): Promise<void> {
  expect(await app.viewPages.takeChoosersAsync(), `The view's session offered a device chooser for ${title}.`).toEqual([]);
  expect(await app.viewPages.surfacesAsync(), `The app's windows or contents changed after ${title}, so something may have prompted.`).toEqual(before.surfaces);
  expect(FolderChanges.between(before.downloads, await filesAsync(app.downloadsFolder)), `The downloads folder differs after ${title}.`).toEqual([]);
}

test.describe("denied by default", () => {
  textTest("has one test for each item of the security model's list", () => {
    expect([...REFUSED_ASKS.map(t => t.title), ...OWN_TESTS].sort()).toEqual(documentedItems());
  });

  for (const ask of REFUSED_ASKS)
    test(ask.title, async ({ app, servers }) => {
      await openAsync(app, servers);
      const before = await beforeAsync(app);

      const outcome = ask.isNoticed ? await askByPressAsync(app, ask.attempt) : await app.viewPages.runAsync(`window.outcomeAsync(() => ${ask.attempt})`);
      expect(outcome, `The page wasn't refused ${ask.title}.`).toBe(ask.outcome);

      if (ask.query !== null)
        expect(await app.viewPages.runAsync(`window.permissionAsync(${ask.query})`), `The engine doesn't report ${ask.title} as denied.`).toBe(DENIED);
      if (ask.isNoticed)
        await expect(app.window.locator(NOTICE_MESSAGE), `The pane never said it refused ${ask.title}.`).toHaveText(PERMISSION_NOTICE);
      else
        await expect(app.window.locator(NOTICE_MESSAGE), `The pane showed a notice for ${ask.title}.`).toHaveCount(0);
      await expectNothingOpenedAsync(app, before, ask.title);
    });

  for (const [device, constraint] of PERSON_ASKS)
    test(`the ${device}`, { tag: TestProjects.FOREGROUND_FOCUS_TAG }, async ({ app, servers }) => {
      await openAsync(app, servers);
      const before = await beforeAsync(app);
      const question = app.window.getByRole("group", { name: `wants to use your ${device}.` });

      await app.viewPages.runAsync(`window.asked = window.outcomeAsync(() => navigator.mediaDevices.getUserMedia({ ${constraint}: true })); "asked"`);
      await expect(question, `The pane never asked the person for the ${device}.`).toBeVisible();
      expect(await app.viewPages.runAsync(`window.permissionAsync({ name: "${device}" })`), `The page reads a yes for the ${device} before the person's.`).toBe(DENIED);
      await PersonAnswer.pressAsync(app, question, "Block");

      expect(await app.viewPages.runAsync("window.asked"), `The page got the ${device} after the person's no.`).toBe(NOT_ALLOWED);
      await expect(app.window.locator(NOTICE_MESSAGE), "The person's own no showed a notice.").toHaveCount(0);
      await expectNothingOpenedAsync(app, before, `the ${device}`);
    });

  test("Bluetooth devices", async ({ app, servers }) => {
    const allowed = await openAsync(app, servers);
    const before = await beforeAsync(app);

    expect(await app.viewPages.runAsync(`window.outcomeAsync(() => ${BLUETOOTH})`), "The page has Web Bluetooth.").toBe("rejected Absent");
    expect(await app.viewPages.bluetoothChoicesAsync(), "The view didn't cancel a Bluetooth device choice.").toEqual([new BluetoothChoice(allowed.url("/"), true, [""])]);
    await expectNothingOpenedAsync(app, before, "Bluetooth devices");
  });

  test("downloads", async ({ app, servers }) => {
    const allowed = await openAsync(app, servers);
    const name = `denied-${randomUUID()}.txt`;
    allowed.serve("/attachment", "Attachment", { "content-type": "text/plain", "content-disposition": `attachment; filename="${name}"` });
    allowed.serve("/linked", "Linked", { "content-type": "text/plain" });
    const before = await beforeAsync(app);

    await app.viewPages.moveAsync(`location.href = "/attachment"; "started"`);
    await expect.poll(() => allowed.pagePaths, { message: "The view never asked for the attachment." }).toContain("/attachment");
    await expect(app.window.locator(NOTICE_MESSAGE), "The pane never said it refused the attachment.").toHaveText(DOWNLOAD_NOTICE);
    const refused = Date.now();
    await openAgainAsync(app, allowed);
    await delayAsync(Math.max(0, refused + REFUSAL_WINDOW_MILLISECONDS - Date.now()));

    expect(await app.viewPages.runAsync(`window.clickAsync({ href: "/linked", download: ${JSON.stringify(name)} })`)).toBe("clicked");
    await expect.poll(() => allowed.pagePaths, { message: "The view never asked for the linked download." }).toContain("/linked");
    await expect(app.window.locator(NOTICE_MESSAGE), "The pane never said it refused the linked download.").toHaveText(DOWNLOAD_NOTICE);

    await expectNothingOpenedAsync(app, before, "the downloads");
    expect((await filesAsync(app.downloadsFolder)).filter(t => t.includes(name)), `A refused download wrote ${name} to the downloads folder.`).toEqual([]);
    for (const folder of [app.dataDirectory, app.deviceDirectory])
      expect((await treeAsync(folder)).filter(t => t.includes(name)), `A refused download wrote ${name} under ${folder}.`).toEqual([]);
  });

  test("new windows", async ({ app, servers }) => {
    const allowed = await openAsync(app, servers);
    const before = await beforeAsync(app);

    expect(await app.viewPages.runAsync(`String(window.open("/opened"))`), "window.open gave the page a window.").toBe("null");
    await expect(app.window.locator(POPUP_SIGN), "The address bar never offered the window.open address.").toHaveAccessibleName("Pop-up blocked");
    await expect(app.window.locator(NOTICE_MESSAGE), "A blocked pop-up showed a notice.").toHaveCount(0);
    expect(await app.viewPages.listAsync(), "window.open opened a page.").toEqual([new ViewPage(allowed.url("/"), PAGE_TITLE)]);
    await openAgainAsync(app, allowed);

    expect(await app.viewPages.runAsync(`window.clickAsync({ href: "/targeted", target: "_blank" })`)).toBe("clicked");
    await expect(app.window.locator(POPUP_SIGN), "The address bar never offered the targeted link's address.").toHaveAccessibleName("Pop-up blocked");
    expect(await app.viewPages.listAsync(), "The targeted link opened a page.").toEqual([new ViewPage(allowed.url("/again"), AGAIN_TITLE)]);

    expect(allowed.pagePaths, "A refused window asked for its address.").toEqual(["/", "/again"]);
    await expectNothingOpenedAsync(app, before, "the new windows");
  });

  test("file choosers", async ({ app, servers }) => {
    await openAsync(app, servers, `<input id="file" type="file">`);
    const before = await beforeAsync(app);

    expect(await app.viewPages.runAsync(`document.getElementById("file").click(); "clicked"`)).toBe("clicked");

    await expect(app.window.locator(NOTICE_MESSAGE), "The pane never said it refused the file chooser.").toHaveText(FILE_CHOOSER_NOTICE);
    expect(await app.viewPages.runAsync(`String(document.getElementById("file").files.length)`), "The file chooser gave the page a file.").toBe("0");
    await expectNothingOpenedAsync(app, before, "the file chooser");
  });

  test("authentication prompts", async ({ app, servers }) => {
    const allowed = await openAsync(app, servers);
    allowed.serve("/private", `<!doctype html><title>${PRIVATE_TITLE}</title>`, { "www-authenticate": `Basic realm="Denials"` }, 401);
    const before = await beforeAsync(app);

    await app.viewPages.moveAsync(`location.href = "/private"; "started"`);

    await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the refused sign-in's page." }).toEqual([new ViewPage(allowed.url("/private"), PRIVATE_TITLE)]);
    await expect(app.window.locator(NOTICE_MESSAGE), "The pane never said it refused the sign-in.").toHaveText(AUTHENTICATION_NOTICE);
    expect(allowed.pagePaths.filter(t => t === "/private"), "The view asked for the private page again, as if it had credentials.").toEqual(["/private"]);
    await expectNothingOpenedAsync(app, before, "the sign-in");
  });

  test("certificate errors", async ({ app, servers }) => {
    const allowed = await openAsync(app, servers);
    const secure = await servers.startAsync("secure.localhost", { "/": page() }, undefined, await TestCertificate.createAsync("secure.localhost"));
    await app.allowLocalSitesAsync([allowed.origin, secure.origin]);
    const before = await beforeAsync(app);

    await app.viewPages.moveAsync(`location.href = ${JSON.stringify(secure.url("/"))}; "started"`);

    await expect(app.window.locator(PAGE_STATE_HEADING), "The pane never showed the untrusted certificate's load as failed.").toHaveText(`Can't reach secure.localhost:${secure.port}`);
    await expect(app.window.locator(NOTICE_MESSAGE), "The pane never said it refused the certificate.").toHaveText(CERTIFICATE_NOTICE);
    expect((await app.viewPages.takeCommitsAsync()).filter(t => t.startsWith(secure.origin)), "The view committed the page with the untrusted certificate.").toEqual([]);
    expect(secure.pagePaths, "The page with the untrusted certificate was asked for.").toEqual([]);
    await expectNothingOpenedAsync(app, before, "the certificate error");
  });

  test("embedded <webview> elements", async ({ app, servers }) => {
    const allowed = await openAsync(app, servers);
    allowed.serve("/nested", page("", "Nested"));
    const before = await beforeAsync(app);

    const element = await app.viewPages.runAsync(`(() => {
      const nested = document.createElement("webview");
      nested.setAttribute("src", "/nested");
      document.body.append(nested);
      return [typeof nested.loadURL, typeof nested.getWebContentsId, String(customElements.get("webview"))].join(" ");
    })()`);

    expect(element, "The page's <webview> element is a working view.").toBe("undefined undefined undefined");
    expect(allowed.pagePaths, "The page's <webview> element asked for its page.").toEqual(["/"]);
    await expectNothingOpenedAsync(app, before, "the <webview> element");
  });
});
