/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import type { TestApp } from "./test-app.ts";
import { ToolReply } from "./tool-reply.ts";

const TAB_LINE = /^- tab ([0-9a-f-]{36}): the person's tab, shared with this session/mu;

// The agent the person's tab is shared with. Its calls go without bindings, so they keep the double's one session, which the share is for.
export class SharedAgent {
  private readonly app: TestApp;
  private readonly tab: string;

  public static readonly NAME: string = "Scout";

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

  // Clicks the page's element the snapshot names so, such as `button "Press"`, after the person's yes, and gives what the agent is told, which is the refusal when it may not even read the page.
  public async clickAsync(element: string): Promise<string> {
    await this.app.requestAsync("agent-double.planAnswer", { action: "browser.useSignedInSite", answer: "allowOnce" });
    const reply = await this.app.requestAsync("agent-double.callTool", { name: "browser_snapshot", input: { tab: this.tab } });
    const refusal = ToolReply.refusalOf(reply);
    if (!Object.isNull(refusal))
      return refusal;
    const snapshot = ToolReply.textOf(reply);
    const reference = snapshot.split("\n").map(t => t.includes(`- ${element}`) ? /\[(e\d+)\]/u.exec(t)?.[1] : undefined).find(t => t !== undefined) ?? "";
    expect(reference, `The snapshot has no ${element}: ${snapshot}`).not.toBe("");
    await this.app.requestAsync("agent-double.planAnswer", { action: "browser.clickInSharedTab", answer: "allowOnce" });
    const clicked = await this.app.requestAsync("agent-double.callTool", { name: "browser_click", input: { tab: this.tab, reference } });
    return ToolReply.refusalOf(clicked) ?? ToolReply.textOf(clicked);
  }
}
