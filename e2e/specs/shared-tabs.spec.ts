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
const PAGE = "<!doctype html><title>Inbox</title><style>html { color-scheme: light dark; background: Canvas; color: CanvasText; }</style>"
  + "<h1>Inbox</h1><p>3 new messages</p><input aria-label=\"Search mail\"><button>Archive</button>";
const NOT_SHARED = { isFailure: true, code: "Unavailable", moduleCode: "browser.notShared" };
const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session, on (\S+); this site asks the person first/mu;

function isObject(value: JsonValue): value is JsonObject {
  return Object.isObject(value) && !Array.isArray(value);
}

// The session's calls go without bindings, so they keep the double's one session, which the share is for.
function callAsync(app: TestApp, name: string, input: JsonObject): Promise<JsonValue> {
  return app.requestAsync("agent-double.callTool", { name, input });
}

async function shareAsync(app: TestApp, url: string): Promise<string> {
  await app.requestAsync("agent-double.shareTab", { url, agentName: AGENT });
  return listedTabAsync(app, url);
}

async function listedTabAsync(app: TestApp, url: string): Promise<string> {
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

async function showModeAsync(app: TestApp, mode: string): Promise<void> {
  await app.setSettingAsync("desktop.mode", mode);
  await expect.poll(() => app.window.evaluate(() => {
    const color = getComputedStyle(document.body).color;
    return Number(color.match(/\d+/u)?.[0]) > 127 ? "Dark" : "Light";
  })).toBe(mode);
}

test.describe("shared tabs", () => {
  test("a target shared before a session starts survives session changes until Stop", async ({ app, servers }) => {
    const mail = await servers.startAsync("mail.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([mail.origin]);
    await app.requestAsync("agent-double.shareTab", { url: mail.url("/"), targetLabel: "Research" });
    const bar = app.window.locator(AGENT_BAR).filter({ visible: true });
    await expect(bar).toContainText("Shared with Research");
    await expect(app.window.getByRole("tab", { name: "Inbox" })).toBeVisible();
    for (const mode of ["Light", "Dark"]) {
      await showModeAsync(app, mode);
      const gaps = await bar.evaluate(element => {
        const box = (selector: string): DOMRect => {
          const child = element.querySelector(selector);
          if (!child)
            throw new Error(`Missing shared tab element ${selector}`);
          return child.getBoundingClientRect();
        };
        const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        const row = box(".nol-browser-agent-bar-row");
        const glyph = box(".nol-browser-agent-bar-glyph");
        const message = box(".nol-browser-agent-bar-message");
        const stop = box(".nol-browser-agent-bar-stop-sharing");
        return [glyph.left - row.left, message.left - glyph.right, stop.left - message.right, row.right - stop.right,
          stop.height, row.bottom - stop.bottom].map(value => value / rem);
      });
      expect(gaps).toEqual([0.75, 0.5, 0.5, 0.5, 1.5, 0.25]);
      await app.window.screenshot({ path: test.info().outputPath(`target-row-${mode}.png`) });
    }
    expect(ToolReply.textOf(await callAsync(app, "browser_tabs", {}))).not.toMatch(TAB_LINE);
    await app.requestAsync("agent-double.joinTarget", {});
    const tab = await listedTabAsync(app, mail.url("/"));
    await app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
    expect(ToolReply.textOf(await callAsync(app, "browser_snapshot", { tab }))).toContain("3 new messages");
    const questions = await takeQuestionsAsync(app);
    expect(questions).toMatchObject([{
      action: "browser.useSignedInSite", labels: { allowOnce: "Allow for this share" },
      details: expect.arrayContaining([expect.objectContaining({ value: "All current and future members can use this site." })])
    }]);
    await app.requestAsync("agent-double.showCard", { ...questions[0], agentName: AGENT });
    const card = app.window.locator("nol-permission-card").filter({ visible: true });
    await expect(card).toContainText("All current and future members can use this site.");
    await expect(card).toContainText("Allow for this share");
    for (const mode of ["Dark", "Light"]) {
      await showModeAsync(app, mode);
      await app.window.screenshot({ path: test.info().outputPath(`target-card-${mode}.png`) });
    }
    await app.window.getByRole("tab", { name: "Inbox" }).click();
    await app.requestAsync("agent-double.endSession", {});
    expect(await callAsync(app, "browser_snapshot", { tab })).toMatchObject(NOT_SHARED);
    await app.requestAsync("agent-double.joinTarget", {});
    expect(ToolReply.textOf(await callAsync(app, "browser_snapshot", { tab }))).toContain("3 new messages");
    expect(await takeQuestionsAsync(app)).toEqual([]);
    await bar.getByRole("button", { name: "Stop sharing" }).click();
    await expect.poll(() => callAsync(app, "browser_snapshot", { tab })).toMatchObject(NOT_SHARED);
  });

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
      "browser.useSignedInSite", mail.origin, `Let ${AGENT} use ${host} with your sign-ins?`, "Medium", ["AllowOnce", "Deny"]
    ]]);
    await app.requestAsync("agent-double.showCard", { ...asked[0], agentName: AGENT });
    await expect(app.window.locator("nol-permission-card").filter({ visible: true })).toContainText(`Let ${AGENT} use ${host} with your sign-ins?`);
    await expect(app.window.locator("nol-permission-card").filter({ visible: true })).toContainText("Allow for this share");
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

  test("the site's card goes away as the person stops sharing while nobody answered it, and the call ends at once", async ({ app, servers }) => {
    const mail = await servers.startAsync("mail.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([mail.origin]);
    const tab = await shareAsync(app, mail.url("/"));
    const card = { action: "browser.useSignedInSite", subject: mail.origin };
    await app.requestAsync("agent-double.planAnswer", { action: card.action, answer: "wait" });
    const reading = callAsync(app, "browser_snapshot", { tab });
    await expect.poll(() => takeQuestionsAsync(app), { message: "The read never asked for the site." }).toEqual([expect.objectContaining({ ...card, decision: null })]);

    await app.window.locator(AGENT_BAR).filter({ visible: true }).getByRole("button", { name: "Stop sharing" }).click();

    expect(await reading, "The read didn't end as the person stopped sharing.").toEqual(expect.objectContaining({ isFailure: true, code: "Stopped" }));
    await expect.poll(() => takeQuestionsAsync(app), { message: "The card stayed after Stop sharing." }).toEqual([expect.objectContaining({ ...card, decision: "Withdrawn" })]);
    expect(await callAsync(app, "browser_snapshot", { tab }), "The next call waited behind the card.").toEqual(expect.objectContaining(NOT_SHARED));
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
