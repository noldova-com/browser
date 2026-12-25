/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import type { Locator } from "playwright/test";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServers } from "../fixtures/fixture-servers.ts";
import { PdfText } from "../fixtures/pdf-text.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";

const AGENT_BAR = "nol-browser-agent-bar";
const NOTICE = ".nol-browser-request-notice-bar";
const WAITING = "This page is a PDF. You can see it once the agent stops using this tab.";
const READY = "This page is a PDF.";
const UNREADABLE = "This page is a PDF, and you can't read it here or download it from this tab. Ask the person for what you need from it.";

class PdfPage {
  private readonly app: TestApp;
  private readonly instance: string;

  private constructor(app: TestApp, instance: string) {
    this.app = app;
    this.instance = instance;
  }

  public get notice(): Locator {
    return this.app.window.locator(NOTICE).filter({ visible: true });
  }

  public static async openAsync(app: TestApp, servers: FixtureServers): Promise<PdfPage> {
    const docs = await servers.startAsync("docs.localhost", { "/": "<!doctype html><title>Docs</title><p>Plans and pricing</p>" });
    docs.serve("/plan.pdf", PdfText.create("Harbour one"), { "content-type": "application/pdf" });
    await app.allowLocalSitesAsync([docs.origin]);
    const page = new PdfPage(app, await app.openPageAsync(docs.url("/")));
    await expect.poll(async () => (await app.viewPages.listAsync()).map(t => t.title)).toEqual(["Docs"]);
    await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });
    const result = await page.callAsync("browser_navigate", { url: docs.url("/plan.pdf") });
    expect(result, `The navigate failed: ${JSON.stringify(result)}`).toEqual(expect.objectContaining({ isFailure: false }));
    expect(ToolReply.textOf(result), "The agent isn't told that the page is a PDF.").toContain(UNREADABLE);
    return page;
  }

  public callAsync(name: string, input: JsonValue): Promise<JsonValue> {
    return this.app.requestAsync("agent-double.callTool", { name, input, bindings: { page: this.instance, profileKey: TestApp.PROFILE_KEY } });
  }

  public async expectViewersAsync(count: number): Promise<void> {
    await expect.poll(() => this.app.viewPages.pdfViewerCountAsync(), { message: `The app doesn't show ${count} PDF viewers.` }).toBe(count);
  }
}

test.describe("PDF files", () => {
  test("a PDF an agent opens waits with a line above it, tells the agent it can't read it, and shows after Take over", async ({ app, servers }) => {
    const page = await PdfPage.openAsync(app, servers);

    await expect(page.notice).toContainText(WAITING);
    expect(await page.callAsync("browser_snapshot", {}))
      .toEqual(expect.objectContaining({ isFailure: true, code: "Refused", moduleCode: "browser.pagePdf", message: UNREADABLE }));
    await page.expectViewersAsync(0);
    const takeOver = app.window.locator(AGENT_BAR).filter({ visible: true }).getByRole("button", { name: "Take over" });
    await takeOver.click();

    await page.expectViewersAsync(1);
    await expect(page.notice).toHaveCount(0);
  });

  test("a PDF whose agent ends by itself stays empty until the person presses Show it", async ({ app, servers }) => {
    const page = await PdfPage.openAsync(app, servers);
    await expect(page.notice).toContainText(WAITING);

    await app.requestAsync("agent-double.endSession", null);
    await expect(page.notice.getByRole("paragraph")).toHaveText(READY);
    await page.expectViewersAsync(0);
    await page.notice.getByRole("button", { name: "Show it" }).click();

    await page.expectViewersAsync(1);
    await expect(page.notice).toHaveCount(0);
  });
});
