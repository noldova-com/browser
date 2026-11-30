/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer } from "../fixtures/fixture-servers.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ToolReply } from "../fixtures/tool-reply.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const PRESS_LINE = /button "Press" \[(e\d+)\]/;

const PAGE = (title: string): string => `<!doctype html><title>${title}</title><body style="margin:0">`
  + "<button type=\"button\" style=\"position:fixed;left:0;top:0;width:300px;height:200px\">Press</button>"
  + "<form id=\"form\" method=\"post\" action=\"/posted\"></form>"
  + "<script>window.seen = []; for (const type of [\"mousedown\", \"mouseup\", \"click\"]) addEventListener(type, () => seen.push(type), true);</script>";

// A navigation the page starts while its tab is hidden: its method, the address and title it loads, and the script that starts it.
class Navigation {
  public readonly name: string;
  public readonly path: string;
  public readonly title: string;
  public readonly script: string;

  public constructor(name: string, path: string, title: string, script: string) {
    this.name = name;
    this.path = path;
    this.title = title;
    this.script = script;
  }
}

const NAVIGATIONS: readonly Navigation[] = [
  new Navigation("GET", "/next", "Next", "location.href = \"/next\"; true"),
  new Navigation("POST", "/posted", "Posted", "document.getElementById(\"form\").submit(); true")
];

async function hideAndNavigateAsync(app: TestApp, docs: FixtureServer, navigation: Navigation): Promise<string> {
  await app.allowLocalSitesAsync([docs.origin]);
  const instance = await app.openPageAsync(docs.url("/"));
  await expect.poll(() => app.viewPages.listAsync()).toEqual([new ViewPage(docs.url("/"), "One")]);
  await app.window.getByRole("button", { name: "New page", exact: true }).click();
  await expect.poll(async () => (await app.viewPages.listAsync()).length).toBe(2);
  await app.viewPages.runAtAsync(docs.url("/"), navigation.script);
  const target = docs.url(navigation.path);
  await expect.poll(async () => (await app.viewPages.listAsync()).some(t => t.url === target && t.title === navigation.title && !t.isLoading)).toBe(true);
  return instance;
}

async function callToolAsync(app: TestApp, bindings: JsonObject, name: string, input: JsonObject): Promise<JsonValue> {
  const result = await app.requestAsync("agent-double.callTool", { name, input, bindings });
  expect(result, `${name} failed.`).toEqual(expect.objectContaining({ isFailure: false }));
  return result;
}

test.describe("a press on a hidden page", () => {
  for (const navigation of NAVIGATIONS) {
    test(`an agent's click reaches the document a hidden tab's page loaded by a ${navigation.name} navigation`, async ({ app, servers }) => {
      const docs = await servers.startAsync("docs.localhost", { "/": PAGE("One"), [navigation.path]: PAGE(navigation.title) });
      const instance = await hideAndNavigateAsync(app, docs, navigation);
      const target = docs.url(navigation.path);

      const bindings = { page: instance, profileKey: TestApp.PROFILE_KEY };
      const snapshot = ToolReply.textOf(await callToolAsync(app, bindings, "browser_snapshot", {}));
      const reference = PRESS_LINE.exec(snapshot)?.[1];
      if (Object.isUndefined(reference))
        throw new Error(`The snapshot names no Press button: ${snapshot}`);
      await app.requestAsync("agent-double.planAnswer", { action: "browser.click", answer: "allowOnce" });
      await callToolAsync(app, bindings, "browser_click", { reference });

      await expect.poll(() => app.viewPages.runAtAsync(target, "seen.join()"), { message: "The click was reported as done, but its press never reached the hidden page's document." })
        .toBe("mousedown,mouseup,click");
    });

    test(`a person's press reaches the document a page loaded by a ${navigation.name} navigation while its tab was hidden, once the tab is shown after an agent's call`, async ({ app, servers }) => {
      const docs = await servers.startAsync("docs.localhost", { "/": PAGE("One"), [navigation.path]: PAGE(navigation.title) });
      const instance = await hideAndNavigateAsync(app, docs, navigation);
      const target = docs.url(navigation.path);
      await callToolAsync(app, { page: instance, profileKey: TestApp.PROFILE_KEY }, "browser_snapshot", {});

      await app.window.evaluate(() => {
        const host = window as unknown as { seenHost: string[] };
        host.seenHost = [];
        for (const type of ["pointerdown", "mousedown", "mouseup", "click"])
          addEventListener(type, event => {
            const target = event.target as Element | null;
            host.seenHost.push(`${type}@${Math.round(performance.now())} ${target?.tagName ?? "?"}.${target?.className ?? ""}`);
          }, true);
      });
      await app.window.getByRole("tab", { name: navigation.title, exact: true }).click();
      const view = app.window.locator(".nol-browser-page-view").filter({ visible: true });
      await expect(view).toHaveCount(1);
      await expect.poll(() => app.viewPages.runAtAsync(target, "performance.getEntriesByName(\"first-contentful-paint\").length > 0"),
        { message: "The page shown again never painted." }).toBe("true");
      const box = await view.boundingBox();
      if (Object.isNull(box))
        throw new Error("The shown page's view has no box.");
      const read = ({ x, y }: { x: number; y: number }): string => {
        const under = document.elementFromPoint(x, y);
        const frames = [...document.querySelectorAll<HTMLElement>(".nol-web-view")].map(t => {
          const guest = t.querySelector<HTMLElement>("webview");
          const rect = t.getBoundingClientRect();
          return `frame[${t.getAttribute("style") ?? ""}] vis=${getComputedStyle(t).visibility} z=${getComputedStyle(t).zIndex} rect=${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.width)}x${Math.round(rect.height)} guest[${guest?.getAttribute("style") ?? ""}] pe=${guest === null ? "?" : getComputedStyle(guest).pointerEvents} id=${guest === null ? "?" : String((guest as unknown as { getWebContentsId(): number }).getWebContentsId())}`;
        });
        return `t=${Math.round(performance.now())} under=${under?.tagName ?? "?"}.${under?.className ?? ""} ${frames.join(" | ")}`;
      };
      const point = { x: box.x + 50, y: box.y + 50 };
      const before = await app.window.evaluate(read, point).catch((error: unknown) => String(error));
      await app.window.mouse.click(box.x + 50, box.y + 50);
      const after = await app.window.evaluate(read, point).catch((error: unknown) => String(error));

      try {
        await expect.poll(() => app.viewPages.runAtAsync(target, "seen.join()"), { message: "The person's press never reached the page shown again.", timeout: 15_000 })
          .toBe("mousedown,mouseup,click");
      }
      catch (error) {
        const host = await app.window.evaluate(() => (window as unknown as { seenHost: string[] }).seenHost.join(" ; ")).catch((failure: unknown) => String(failure));
        const guest = await app.viewPages.runAtAsync(target, "JSON.stringify({ vis: document.visibilityState, focus: document.hasFocus(), fcp: performance.getEntriesByName(\"first-contentful-paint\").length, seen: seen.join() })").catch((failure: unknown) => String(failure));
        await app.window.mouse.click(box.x + 50, box.y + 50);
        const second = await expect.poll(() => app.viewPages.runAtAsync(target, "seen.join()"), { timeout: 5_000 }).toBe("mousedown,mouseup,click").then(() => "second press reached", () => "second press missed too");
        throw new Error(`SIGHTING79 before: ${before}
after: ${after}
host: ${host}
guest: ${guest}
${second}`, { cause: error });
      }
    });
  }
});
