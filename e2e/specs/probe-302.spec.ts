/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, test } from "../fixtures/app-test.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const SECTIONS = 400;
const SECTION_NAME_LENGTH = 4_000;

// Each link's name is long, so the page's whole accessibility tree passes Noldova Desktop's 4 MiB reply limit with few nodes to lay out.
// A note field in a form above the list has the focus, and a status line after the list splits its text between two elements.
const PAGE = "<!doctype html><title>Long page</title><form action=\"/sent\"><input aria-label=\"Note\" autofocus></form><ul>"
  + `<script>document.write(Array.from({ length: ${SECTIONS} }, (_, i) => '<li><a href="#s' + i + '">Section ' + i + ' ' + 'word '.repeat(${SECTION_NAME_LENGTH / 5}) + '</a></li>').join(''))</script></ul>`
  + "<p>Order <b>placed</b></p>";

const VARIANTS: Record<string, string> = {
  none: "0",
  blurWindow: "BrowserWindow.getAllWindows().forEach(w => w.blur()); 1",
  focusHost: "webContents.getAllWebContents().filter(w => w.getURL().startsWith('desktop-window')).forEach(w => w.focus()); 2"
};

for (const [variant, code] of Object.entries(VARIANTS)) {
  test(`probe 302 ${variant}`, async ({ app, servers }) => {
    const docs = await servers.startAsync("docs.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([docs.origin]);
    const instance = await app.openPageAsync(docs.url("/"));
    await expect.poll(() => app.viewPages.listAsync()).toEqual([new ViewPage(docs.url("/"), "Long page")]);
    await expect.poll(() => app.viewPages.runAtAsync(docs.url("/"), "document.activeElement?.tagName ?? ''")).toBe("INPUT");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.pressKey", answer: "allowOnce" });
    const probeHost = async (): Promise<unknown> => app.application.evaluate(({ BrowserWindow, webContents }) => ({
      focusedWindow: BrowserWindow.getFocusedWindow()?.id ?? null,
      contents: webContents.getAllWebContents().map((w: { id: number; getURL: () => string; isFocused: () => boolean }) => [w.id, w.getURL().slice(0, 40), w.isFocused()])
    }));
    await app.viewPages.runAtAsync(docs.url("/"), "window.__log = []; for (const t of ['keydown','keypress','beforeinput','input','keyup','focus','blur']) "
      + "window.addEventListener(t, e => window.__log.push(t + ':' + (e.target?.tagName ?? 'win') + ':hf=' + document.hasFocus()), true); 'ok'");
    await app.application.evaluate(({ BrowserWindow, webContents }, text: string) => {
      new Function("BrowserWindow", "webContents", text)(BrowserWindow, webContents);
    }, code);
    await new Promise(resolve => setTimeout(resolve, 500));
    const before = { host: await probeHost(), page: await app.viewPages.runAtAsync(docs.url("/"), "'hf=' + document.hasFocus() + ' ae=' + document.activeElement?.tagName") };
    const result = await app.requestAsync("agent-double.callTool", { name: "browser_press_key", input: { key: "a" }, bindings: { page: instance, profileKey: TestApp.PROFILE_KEY } });
    const after = { host: await probeHost(), page: await app.viewPages.runAtAsync(docs.url("/"), "'hf=' + document.hasFocus() + ' ae=' + document.activeElement?.tagName"),
      value: await app.viewPages.runAtAsync(docs.url("/"), "document.querySelector('input').value"), log: await app.viewPages.runAtAsync(docs.url("/"), "window.__log.join(' | ')") };
    console.log(`PROBE302 ${variant} ${after.value === "a" ? "OK" : "EMPTY"} ${JSON.stringify({ before, after, reply: ToolReply.textsOf(result).join(" | ").slice(0, 200) })}`);
    expect(after.value).toBe("a");
  });
}
