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
import { PageMove } from "../fixtures/page-move.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const TITLE = "Allowed";
const PAGE = `<!doctype html><title>${TITLE}</title><p>Allowed fixture page</p>`;
const SLOW_PAGE = `<!doctype html><title>${TITLE}</title><p>Allowed fixture page</p><img src="/slow.png" alt="">`;
// Keeps the page from giving its script's answer for a while, so the page is gone before it.
const BUSY = "{ const end = performance.now() + 10000; while (performance.now() < end); }";
const REFUSED = { isFailure: true, code: "Refused", moduleCode: "browser.originRefused" };

// One call of the bridge's navigate, the page it lands on, and whether its server must see it: going back or forward may
// restore the page from the engine's cache, but a reload always asks its server.
class NavigationMove {
  public readonly input: JsonObject;
  public readonly lands: FixtureServer;
  public readonly isRequested: boolean;

  public constructor(input: JsonObject, lands: FixtureServer, isRequested: boolean) {
    this.input = input;
    this.lands = lands;
    this.isRequested = isRequested;
  }
}

// What a server answers that a navigation opens no page for.
class OpenedNothing {
  public readonly kind: string;
  public readonly body: string;
  public readonly headers: Readonly<Record<string, string>>;
  public readonly status: number;

  public constructor(kind: string, body: string, headers: Readonly<Record<string, string>>, status: number) {
    this.kind = kind;
    this.body = body;
    this.headers = headers;
    this.status = status;
  }
}

async function navigateAsync(app: TestApp, page: string, input: JsonObject): Promise<JsonValue> {
  return app.requestAsync("agent-double.callTool", { name: "browser_navigate", input, bindings: { page, profileKey: TestApp.PROFILE_KEY } });
}

async function questionsAsync(app: TestApp): Promise<readonly JsonValue[]> {
  const questions = await app.requestAsync("agent-double.takeQuestions", {});
  if (!Array.isArray(questions))
    throw new Error(`The agent double's asked questions aren't a list: ${JSON.stringify(questions)}`);
  return questions;
}

async function expectAtAsync(app: TestApp, server: FixtureServer, message: string): Promise<void> {
  await expect.poll(() => app.viewPages.listAsync(), { message }).toEqual([new ViewPage(server.url("/"), TITLE)]);
}

// The navigate succeeds, names the server's page and shows it.
async function expectNavigatedAsync(app: TestApp, page: string, lands: FixtureServer): Promise<void> {
  await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });

  const result = await navigateAsync(app, page, { url: lands.url("/") });

  const text = JSON.stringify(result);
  expect(result, `The navigate failed: ${text.slice(0, 1_000)}`).toEqual(expect.objectContaining({ isFailure: false }));
  expect(text, "The navigate didn't name the new page.").toContain(lands.url("/"));
  await expectAtAsync(app, lands, "The view didn't show the new page.");
}

// The first page, then the second, both allowed, the second loaded by the page's own script, so the view can go back to the first.
async function openBothAsync(app: TestApp, first: FixtureServer, second: FixtureServer): Promise<string> {
  await app.allowLocalSitesAsync([first.origin, second.origin]);
  const page = await app.openPageAsync(first.url("/"));
  await expectAtAsync(app, first, "The view never showed the first page.");
  await app.viewPages.moveAsync(`location.href = ${JSON.stringify(second.url("/"))};`);
  await expectAtAsync(app, second, "The view never showed the second page.");
  return page;
}

// The tool refuses before it asks or loads, so the view keeps its page and commits nothing, and the target's server receives nothing.
async function expectRefusedAsync(app: TestApp, result: JsonValue, stays: FixtureServer, target: FixtureServer, before: readonly string[]): Promise<void> {
  expect(result, "The navigation didn't fail as a refused origin.").toEqual(expect.objectContaining(REFUSED));
  expect(await questionsAsync(app), "The refused navigation asked the person.").toEqual([]);
  await expectAtAsync(app, stays, "The view didn't stay at its page after the refused navigation.");
  expect(await app.viewPages.takeCommitsAsync(), "The view committed a navigation after the refusal.").toEqual([]);
  expect(target.pagePaths, "The refused origin's server received a request.").toEqual(before);
}

test.describe("navigation", () => {
  test("an allowed origin loads", async ({ app, servers }) => {
    const allowed = await servers.startAsync("allowed.localhost", { "/": "<!doctype html><title>Allowed</title><p>Allowed fixture page</p>" });
    await app.allowLocalSitesAsync([allowed.origin]);

    await app.openPageAsync(allowed.url("/"));

    await expect.poll(() => allowed.requests.map(t => `${t.host}${t.path}`), { message: "The allowed fixture server never received the page's request." })
      .toContain(`allowed.localhost:${allowed.port}/`);
    await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the allowed page." }).toEqual([new ViewPage(allowed.url("/"), "Allowed")]);
  });

  test("the bridge's navigate, back, forward and reload load an allowed entry", async ({ app, servers }) => {
    const first = await servers.startAsync("first.localhost", { "/": PAGE });
    const second = await servers.startAsync("second.localhost", { "/": PAGE });
    const page = await openBothAsync(app, first, second);
    for (let i = 0; i < 4; i++)
      await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });

    const moves: readonly NavigationMove[] = [
      new NavigationMove({ action: "back" }, first, false),
      new NavigationMove({ action: "forward" }, second, false),
      new NavigationMove({ action: "reload" }, second, true),
      new NavigationMove({ url: first.url("/") }, first, false)
    ];
    for (const { input, lands, isRequested } of moves) {
      const before = lands.pagePaths.length;

      const result = await navigateAsync(app, page, input);

      expect(result, `${JSON.stringify(input)} failed: ${JSON.stringify(result).slice(0, 1_000)}`).toEqual(expect.objectContaining({ isFailure: false }));
      await expectAtAsync(app, lands, `The view didn't show its page after ${JSON.stringify(input)}.`);
      if (isRequested)
        expect(lands.pagePaths.length, "The reload didn't reach the page's server.").toBe(before + 1);
    }
  });

  test("the bridge's navigates in a row each load their own address", async ({ app, servers }) => {
    const first = await servers.startAsync("first.localhost", { "/": PAGE });
    const second = await servers.startAsync("second.localhost", { "/": PAGE });
    const third = await servers.startAsync("third.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([first.origin, second.origin, third.origin]);
    const page = await app.openPageAsync(first.url("/"));
    await expectAtAsync(app, first, "The view never showed the first page.");
    for (let i = 0; i < 3; i++)
      await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });

    for (const lands of [second, third, first]) {
      const result = await navigateAsync(app, page, { url: lands.url("/") });

      const text = JSON.stringify(result);
      expect(result, `The navigate to ${lands.origin} failed: ${text.slice(0, 1_000)}`).toEqual(expect.objectContaining({ isFailure: false }));
      expect(text, `The navigate to ${lands.origin} didn't name its address.`).toContain(lands.url("/"));
      expect(text, `The navigate to ${lands.origin} said the page was still loading.`).not.toContain("still loading");
      await expectAtAsync(app, lands, `The view didn't show ${lands.origin} after its navigate.`);
    }
  });

  for (const ending of [new OpenedNothing("an answer with no content", "", {}, 204),
    new OpenedNothing("a download", "data", { "content-type": "application/octet-stream", "content-disposition": "attachment; filename=data.bin" }, 200)])
    test(`the bridge's navigate to ${ending.kind} fails as opening nothing at once and the view keeps its page`, async ({ app, servers }) => {
      const first = await servers.startAsync("first.localhost", { "/": PAGE });
      const second = await servers.startAsync("second.localhost", { "/": PAGE });
      second.serve("/nothing", ending.body, ending.headers, ending.status);
      await app.allowLocalSitesAsync([first.origin, second.origin]);
      const page = await app.openPageAsync(first.url("/"));
      await expectAtAsync(app, first, "The view never showed the first page.");
      await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });

      const result = await navigateAsync(app, page, { url: second.url("/nothing") });

      expect(result, `The navigate didn't fail as opening nothing: ${JSON.stringify(result).slice(0, 1_000)}`).toEqual(expect.objectContaining({
        isFailure: true,
        code: "OutcomeUncertain",
        message: expect.stringContaining("(browser.notOpened) after its input may have been sent: The navigation ended without a new page")
      }));
      expect(second.pagePaths, "The navigate never reached the second server.").toContain("/nothing");
      await expectAtAsync(app, first, "The view didn't keep the first page.");
    });

  // The left page's load ends as the next navigation starts, which mustn't read as the move opening nothing.
  test("a navigate while an image of the page it leaves still loads lands on the new page", async ({ app, servers }) => {
    const first = await servers.startAsync("first.localhost", { "/": SLOW_PAGE, "/slow.png": "" });
    const second = await servers.startAsync("second.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([first.origin, second.origin]);
    const release = first.hold("/slow.png");
    try {
      const page = await app.openPageAsync(first.url("/"));
      await expect.poll(() => first.requests.some(t => t.path === "/slow.png"), { message: "The view never asked for the held image." }).toBe(true);
      await expectNavigatedAsync(app, page, second);
    }
    finally {
      release();
    }
  });

  // A document that never comes holds every call the page answers, so the navigate names the page still shown from the view's history.
  test("a navigate while the document an earlier open left loading doesn't come takes its place and lands on the new page", async ({ app, servers }) => {
    const first = await servers.startAsync("first.localhost", { "/": PAGE });
    const second = await servers.startAsync("second.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([first.origin, second.origin]);
    const release = first.hold("/");
    try {
      const page = await app.openPageAsync(first.url("/"));
      await expect.poll(() => first.requests.some(t => t.path === "/"), { message: "The view never asked for the held document." }).toBe(true);

      await expectNavigatedAsync(app, page, second);

      const questions = JSON.stringify(await questionsAsync(app));
      expect(questions, "The card didn't say that another page was loading.").toContain("Still loading");
      expect(questions, "The card didn't name the page that was loading.").toContain(first.url("/"));
    }
    finally {
      release();
    }
  });

  test("the bridge's navigate to an address that refuses the connection fails as a failed load, naming the engine's reason", async ({ app, servers }) => {
    const first = await servers.startAsync("first.localhost", { "/": PAGE });
    const gone = await servers.startAsync("gone.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([first.origin, gone.origin]);
    const page = await app.openPageAsync(first.url("/"));
    await expectAtAsync(app, first, "The view never showed the first page.");
    await gone.closeAsync();
    await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });

    const result = await navigateAsync(app, page, { url: gone.url("/") });

    expect(result, `The navigate didn't fail as a failed load: ${JSON.stringify(result).slice(0, 1_000)}`).toEqual(expect.objectContaining({
      isFailure: true,
      code: "OutcomeUncertain",
      message: expect.stringContaining("(browser.loadFailed) after its input may have been sent: The page failed to load with ERR_CONNECTION_REFUSED")
    }));
  });

  test("the bridge's navigate refuses an origin the list doesn't hold before it loads", async ({ app, servers }) => {
    const allowed = await servers.startAsync("allowed.localhost", { "/": PAGE });
    const other = await servers.startAsync("other.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([allowed.origin]);
    const page = await app.openPageAsync(allowed.url("/"));
    await expectAtAsync(app, allowed, "The view never showed the allowed page.");
    await app.viewPages.takeCommitsAsync();

    const result = await navigateAsync(app, page, { url: other.url("/") });

    await expectRefusedAsync(app, result, allowed, other, []);
  });

  test("the bridge's back refuses a history entry whose origin left the list", async ({ app, servers }) => {
    const first = await servers.startAsync("first.localhost", { "/": PAGE });
    const second = await servers.startAsync("second.localhost", { "/": PAGE });
    const page = await openBothAsync(app, first, second);
    const before = first.pagePaths;
    await app.allowLocalSitesAsync([second.origin]);
    await app.viewPages.takeCommitsAsync();

    const result = await navigateAsync(app, page, { action: "back" });

    await expectRefusedAsync(app, result, second, first, before);
  });

  test("the bridge's forward refuses a history entry whose origin left the list", async ({ app, servers }) => {
    const first = await servers.startAsync("first.localhost", { "/": PAGE });
    const second = await servers.startAsync("second.localhost", { "/": PAGE });
    const page = await openBothAsync(app, first, second);
    await app.viewPages.moveAsync("history.back();");
    await expectAtAsync(app, first, "The view never went back to the first page.");
    const before = second.pagePaths;
    await app.allowLocalSitesAsync([first.origin]);
    await app.viewPages.takeCommitsAsync();

    const result = await navigateAsync(app, page, { action: "forward" });

    await expectRefusedAsync(app, result, first, second, before);
  });

  test("the bridge's reload never sends a form again, and says that only the person can", async ({ app, servers }) => {
    const gone = await servers.startAsync("gone.localhost", { "/order": PAGE });
    const allowed = await servers.startAsync("allowed.localhost", { "/": `<!doctype html><title>${TITLE}</title><form method="post" action="${gone.url("/order")}"></form>` });
    await app.allowLocalSitesAsync([allowed.origin, gone.origin]);
    const page = await app.openPageAsync(allowed.url("/"));
    await expectAtAsync(app, allowed, "The view never showed the form's page.");
    await gone.closeAsync();
    await app.viewPages.moveAsync("document.forms[0].submit(); true");
    await expect(app.window.locator("h2.nol-browser-page-state-heading"), "The form's load never failed.").toHaveText(`Can't reach gone.localhost:${String(gone.port)}`);
    await gone.reopenAsync();
    await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });

    const result = await navigateAsync(app, page, { action: "reload" });

    expect(result, "The reload didn't say why it sent nothing.").toEqual(expect.objectContaining({ isFailure: true, code: "Refused", moduleCode: "browser.formNotSent" }));
    expect(gone.methodLog, "The form was sent again.").toEqual([]);
  });

  test("the bridge's reload refuses a page whose origin left the list", async ({ app, servers }) => {
    const allowed = await servers.startAsync("allowed.localhost", { "/": PAGE });
    const other = await servers.startAsync("other.localhost", { "/": PAGE });
    await app.allowLocalSitesAsync([allowed.origin]);
    const page = await app.openPageAsync(allowed.url("/"));
    await expectAtAsync(app, allowed, "The view never showed the page.");
    const before = allowed.pagePaths;
    await app.allowLocalSitesAsync([other.origin]);
    await app.viewPages.takeCommitsAsync();

    const result = await navigateAsync(app, page, { action: "reload" });

    await expectRefusedAsync(app, result, allowed, allowed, before);
  });

  for (const way of ["history.back()", "a new location"])
    test(`a test's script moves the page when its answer is lost: ${way}`, async ({ app, servers }) => {
      const first = await servers.startAsync("first.localhost", { "/": PAGE });
      const second = await servers.startAsync("second.localhost", { "/": PAGE });
      const third = await servers.startAsync("third.localhost", { "/": PAGE });
      await app.allowLocalSitesAsync([first.origin, second.origin, third.origin]);
      await app.openPageAsync(first.url("/"));
      await expectAtAsync(app, first, "The view never showed the first page.");
      await app.viewPages.moveAsync(`location.href = ${JSON.stringify(second.url("/"))};`);
      await expectAtAsync(app, second, "The view never showed the second page.");

      const target = way === "history.back()" ? first : third;
      const script = way === "history.back()" ? "history.back();" : `location.href = ${JSON.stringify(third.url("/"))};`;
      const running = app.viewPages.runAsync(`${script} ${BUSY}`);
      const [answer] = await Promise.all([running.catch(String), PageMove.untilRunAsync(running)]);

      expect(answer, "The page answered before it was gone, so the test shows nothing.").toContain("Render frame was disposed before the request completed");
      await expectAtAsync(app, target, "The page didn't move.");
    });
});
