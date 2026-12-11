/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";

import { expect, test } from "../fixtures/app-test.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const AGENT_BAR = "nol-browser-agent-bar";
const AGENT = "Scout";
const PAGE = "<!doctype html><title>Inbox</title><h1>Inbox</h1><p>3 new messages</p><input aria-label=\"Search mail\"><button>Archive</button>";
const NOT_SHARED = { isFailure: true, code: "Unavailable", moduleCode: "browser.notShared" };
const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session, on (\S+); this site asks the person first/mu;

function isObject(value: JsonValue): value is JsonObject {
  return Object.isObject(value) && !Array.isArray(value);
}

// The session's calls go without bindings, so they keep the double's one session, which the share is for.
function callAsync(app: TestApp, name: string, input: JsonObject): Promise<JsonValue> {
  return app.requestAsync("agent-double.callTool", { name, input });
}

// Shares a tab of the person's own workspace with the double's session, and answers its id, which browser_tabs gives, once the tab is on
// the address's site, which it names by its host alone until the person allows it: before it, the tab shows an empty page, which holds
// no sign-ins and asks nothing, so a read then would ask for no site.
async function shareAsync(app: TestApp, url: string): Promise<string> {
  await app.requestAsync("agent-double.shareTab", { url, agentName: AGENT });
  let tab = "";
  await expect.poll(async () => {
    const line = TAB_LINE.exec(ToolReply.textOf(await callAsync(app, "browser_tabs", {})));
    tab = line?.[1] ?? "";
    return line?.[2] ?? "";
  }, { message: "browser_tabs never listed the shared tab on its address's site." }).toBe(new URL(url).host);
  return tab;
}

async function takeQuestionsAsync(app: TestApp): Promise<JsonObject[]> {
  const asked = await app.requestAsync("agent-double.takeQuestions", {});
  return (Array.isArray(asked) ? asked : []).filter(isObject);
}

test.describe("shared tabs", () => {
  test("a shared tab shows its row, asks for its site once, and is read through its id until the person stops sharing it", async ({ app, servers }) => {
    const mail = await servers.startAsync("mail.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([mail.origin]);
    const host = new URL(mail.origin).host;
    const tab = await shareAsync(app, mail.url("/"));
    const bar = app.window.locator(AGENT_BAR).filter({ visible: true });
    await expect(bar, "The shared tab shows no row.").toContainText(`Shared with ${AGENT}`);
    await expect(bar).not.toContainText(host);
    await app.window.screenshot({ path: test.info().outputPath("shared-row.png") });

    await app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
    const read = await callAsync(app, "browser_snapshot", { tab });
    expect(read, `The read failed: ${ToolReply.textOf(read)}`).toEqual(expect.objectContaining({ isFailure: false }));
    expect(ToolReply.textOf(read)).toContain("3 new messages");
    const asked = await takeQuestionsAsync(app);
    expect(asked.map(t => [t["action"], t["subject"], t["title"], t["risk"], t["options"]])).toEqual([[
      "browser.useSignedInSite", mail.origin, `Let ${AGENT} use ${host} with your sign-ins?`, "Medium", ["AllowOnce", "AllowAlways", "Deny", "DenyAlways"]
    ]]);
    await app.requestAsync("agent-double.showCard", { ...asked[0], agentName: AGENT });
    await expect(app.window.locator("nol-permission-card").filter({ visible: true })).toContainText(`Let ${AGENT} use ${host} with your sign-ins?`);
    await expect(app.window.locator("nol-permission-card").filter({ visible: true })).toContainText("Always allow this site in this chat");
    await app.window.screenshot({ path: test.info().outputPath("site-card.png") });
    await app.window.getByRole("tab", { name: "Inbox" }).click();

    // The share's grant covers the next read, which asks nothing.
    const again = await callAsync(app, "browser_snapshot", { tab });
    expect(again).toEqual(expect.objectContaining({ isFailure: false }));
    expect(await takeQuestionsAsync(app)).toEqual([]);
    expect(ToolReply.textOf(await callAsync(app, "browser_tabs", {}))).toContain("the person allowed this site");

    // Between calls the row names the site the person allowed.
    await expect(bar).toContainText(`Shared with ${AGENT} · ${host}`);
    await app.window.screenshot({ path: test.info().outputPath("shared-site-row.png") });
    await bar.getByRole("button", { name: "Stop sharing" }).click();
    await expect(app.window.locator(AGENT_BAR).filter({ hasText: "Stop sharing" })).toHaveCount(0);
    await expect.poll(async () => callAsync(app, "browser_snapshot", { tab }), { message: "The tab stayed shared after Stop sharing." })
      .toEqual(expect.objectContaining(NOT_SHARED));
  });

  test("a site the person denies refuses the read, and the row names no site", async ({ app, servers }) => {
    const mail = await servers.startAsync("mail.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([mail.origin]);
    const tab = await shareAsync(app, mail.url("/"));
    await app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "deny" });

    const read = await callAsync(app, "browser_snapshot", { tab });

    expect(read).toEqual(expect.objectContaining({ isFailure: true, code: "Denied" }));
    expect(ToolReply.textOf(read)).not.toContain("3 new messages");
    await expect(app.window.locator(AGENT_BAR).filter({ visible: true })).not.toContainText(new URL(mail.origin).host);
  });

  test("Stop sharing cuts a call running in the tab, and an unshared tab of the person's workspace stays out of reach", async ({ app, servers }) => {
    const mail = await servers.startAsync("mail.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([mail.origin]);
    const tab = await shareAsync(app, mail.url("/"));
    await app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
    const waiting = callAsync(app, "browser_wait_for", { tab, text: "never shown", timeoutMilliseconds: 20_000 });
    const bar = app.window.locator(AGENT_BAR).filter({ visible: true });
    await expect(bar).toContainText(`${AGENT} is using this page`);

    await bar.getByRole("button", { name: "Stop sharing" }).click();

    expect(await waiting).toEqual(expect.objectContaining({ isFailure: true, code: "Stopped" }));
    expect(await callAsync(app, "browser_snapshot", { tab })).toEqual(expect.objectContaining(NOT_SHARED));
  });
});
