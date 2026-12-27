/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import { DeveloperTools } from "../fixtures/developer-tools.ts";
import type { FixtureServer } from "../fixtures/fixture-servers.ts";
import { SharedAgent } from "../fixtures/shared-agent.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const VIEW = ".nol-browser-page-view";
const IS_MAC = process.platform === "darwin";
const KEY = IS_MAC ? "I" : "F12";
const MODIFIERS: readonly string[] = IS_MAC ? ["meta", "alt"] : [];
const PAGE = "<!doctype html><title>Garden</title><body style=\"margin:0;height:400px\"><p id=\"fern\" style=\"margin:0;width:200px;height:100px\">Fern</p>"
  + "<button onclick=\"document.title = 'Watered'\">Water</button>";

function visibleView(app: TestApp): Locator {
  return app.window.locator(VIEW).filter({ visible: true });
}

// The engine keeps presses and keys from a page until it painted its first content (Noldova Desktop's documents/WEB-VIEWS.md, "Keys from a view").
async function expectPaintedAsync(app: TestApp, docs: FixtureServer): Promise<void> {
  await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "String(performance.getEntriesByName(\"first-contentful-paint\").length)"),
    { message: "The page never painted its content." }).toBe("1");
}

async function pressKeyAsync(app: TestApp, docs: FixtureServer): Promise<void> {
  await app.viewPages.pressAtAsync(docs.url("/"), KEY, MODIFIERS);
}

test.describe("a page's developer tools", () => {
  test("Inspect selects the element under the menu, the key closes and opens the tools, which stay over a reload and close with their tab", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE });
    const tools = new DeveloperTools(app.application);
    await app.allowLocalSitesAsync([docs.origin]);
    await app.openPageAsync(docs.url("/"));
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title)).toEqual(["Garden"]);
    await expectPaintedAsync(app, docs);

    await visibleView(app).click({ button: "right", position: { x: 100, y: 50 } });
    await app.window.getByRole("menuitem", { name: "Inspect", exact: true }).click();
    await tools.expectCountAsync(1, "Inspect opened no developer tools.");
    await expect.poll(() => tools.selectedAsync(), { message: "Inspect didn't select the element under the menu.", timeout: 60_000 }).toContain("id=\"fern\"");

    await tools.pressAsync("F12");
    await tools.expectCountAsync(0, "F12 in the tools didn't close them.");
    await pressKeyAsync(app, docs);
    await tools.expectCountAsync(1, "The key in the page didn't open the tools.");
    await app.viewPages.runAtAsync(docs.url("/"), "globalThis.isOld = true");
    await app.window.getByRole("button", { name: "Reload", exact: true }).click();
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "globalThis.isOld === undefined && document.readyState === \"complete\"")).toBe("true");
    await expectPaintedAsync(app, docs);
    expect(await tools.countAsync(), "The tools closed as the page reloaded.").toBe(1);
    await pressKeyAsync(app, docs);
    await tools.expectCountAsync(0, "The key in the page didn't close the tools.");

    await app.window.getByRole("button", { name: "More", exact: true }).click();
    await app.window.getByRole("menuitem", { name: "Developer tools" }).click();
    await tools.expectCountAsync(1, "Developer tools under More opened none.");
    await app.window.getByRole("tab", { name: "Garden" }).click({ button: "middle" });
    await tools.expectCountAsync(0, "The tools stayed after their tab closed.");
  });

  test("an agent's press of the key opens no tools", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE });
    const tools = new DeveloperTools(app.application);
    await app.allowLocalSitesAsync([docs.origin]);
    const bindings: JsonObject = { page: await app.openPageAsync(docs.url("/")), profileKey: TestApp.PROFILE_KEY };
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title)).toEqual(["Garden"]);
    await expectPaintedAsync(app, docs);
    await app.viewPages.runAtAsync(docs.url("/"), "globalThis.keys = []; addEventListener(\"keydown\", t => keys.push(t.code), true); true");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.pressKey", answer: "allowOnce" });

    const input: JsonObject = IS_MAC ? { key: "i", modifiers: ["Meta", "Alt"] } : { key: "F12" };
    const result = await app.requestAsync("agent-double.callTool", { name: "browser_press_key", input, bindings });

    expect(ToolReply.refusalOf(result), "The agent's key was refused, so this proves nothing.").toBeNull();
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "keys.includes(\"KeyI\") || keys.includes(\"F12\")"), { message: "The agent's key never reached the page." }).toBe("true");
    expect(await tools.countAsync(), "The agent's key opened the developer tools.").toBe(0);
    await pressKeyAsync(app, docs);
    await tools.expectCountAsync(1, "The person's own key opened no tools after the agent's.");
  });

  test("an agent on a shared tab reads and clicks while the tools are open", async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE });
    const tools = new DeveloperTools(app.application);
    await app.allowLocalSitesAsync([docs.origin]);
    await app.requestAsync("agent-double.shareTab", { url: docs.url("/"), agentName: SharedAgent.NAME });
    const agent = await SharedAgent.meetAsync(app);
    await expectPaintedAsync(app, docs);
    await pressKeyAsync(app, docs);
    await tools.expectCountAsync(1, "The key in the page didn't open the tools.");

    await agent.clickAsync("button \"Water\"");

    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title), { message: "The agent's click never reached the page." }).toEqual(["Watered"]);
    expect(await tools.countAsync(), "The tools closed as the agent clicked.").toBe(1);
  });
});
