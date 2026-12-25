/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer } from "../fixtures/fixture-servers.ts";
import { TestAppLayout } from "../fixtures/test-app-layout.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const AGENT = "Scout";
// What Chrome says for each system, whatever the system's version or processor.
const SYSTEMS: ReadonlyMap<string, string> = new Map([["win32", "Windows NT 10.0; Win64; x64"], ["darwin", "Macintosh; Intel Mac OS X 10_15_7"], ["linux", "X11; Linux x86_64"]]);
const FRAME = "<!doctype html><title>Frame</title><p>Framed</p>";

function pageOf(title: string): string {
  return `<!doctype html><title>${title}</title><p>${title}</p><iframe src="/frame"></iframe>`;
}

// The module's version, not the app's, whose name and version are its own.
async function expectedAsync(app: TestApp): Promise<string> {
  const version = JsonReader.parse(readFileSync(path.join(TestAppLayout.REPOSITORY_ROOT, "src", "noldova.browser", "package.json"), "utf8")).readString("version");
  const chrome = await app.application.evaluate(() => process.versions["chrome"] ?? "");
  return `Mozilla/5.0 (${SYSTEMS.get(process.platform) ?? ""}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome.split(".")[0] ?? ""}.0.0.0 Safari/537.36 NoldovaBrowser/${version}`;
}

// The page and its frame are loaded, and every request the site got, with the one its script reads, names the same browser.
async function expectNamedAsync(app: TestApp, server: FixtureServer, address: string, title: string): Promise<void> {
  const expected = await expectedAsync(app);
  await expect.poll(() => app.viewPages.listAsync(), { message: `The view never showed ${title}.` }).toEqual([new ViewPage(server.url(address), title)]);
  expect(server.pagePaths).toEqual(expect.arrayContaining([address, "/frame"]));
  expect([...new Set(server.userAgents)], "A request named another browser.").toEqual([expected]);
  expect(await app.viewPages.runAsync("navigator.userAgent"), "The page's script read another browser.").toBe(expected);
}

test.describe("the browser that sites see", () => {
  test("is NoldovaBrowser at the module's version in a tab of the person's own", async ({ app, servers }) => {
    const garden = await servers.startAsync("garden.open.test", { "/": pageOf("Garden"), "/frame": FRAME });

    await app.requestAsync("agent-double.shareTab", { url: garden.url("/"), agentName: AGENT });

    await expectNamedAsync(app, garden, "/", "Garden");
  });

  test("is the same on a teammate's page, also where the teammate goes on to", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": pageOf("Docs"), "/next": pageOf("Next"), "/frame": FRAME });
    await app.allowLocalSitesAsync([docs.origin]);
    const page = await app.openPageAsync(docs.url("/"));
    await expectNamedAsync(app, docs, "/", "Docs");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });
    const input: JsonObject = { url: docs.url("/next") };

    const reply = await app.requestAsync("agent-double.callTool", { name: "browser_navigate", input, bindings: { page, profileKey: TestApp.PROFILE_KEY } });

    expect(ToolReply.textOf(reply)).toContain(docs.url("/next"));
    await expectNamedAsync(app, docs, "/next", "Next");
  });
});
