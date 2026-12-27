/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";

import { expect, test } from "../fixtures/app-test.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";

const START_TITLE = "Start";
const PUBLIC_TITLE = "Public";
const REFUSED = "net::ERR_BLOCKED_BY_CLIENT";
const PAGE_STATE_HEADING = ".nol-browser-page-state-heading";
const PAGE_STATE_DETAIL = ".nol-browser-page-state-detail";
const LEAVE_OPTIONS: readonly string[] = ["AllowAlways", "Deny", "DenyAlways"];
// A page that opens a WebSocket to an address and waits for it to close; the fixture servers end each socket at its upgrade, so none stays
// open, and the server's record of the upgrade shows whether the socket reached it.
const START = `<!doctype html><title>${START_TITLE}</title><script>
window.socketAsync = url => new Promise(resolve => {
  const socket = new WebSocket(url);
  socket.onclose = () => resolve("closed");
});</script>`;
const PUBLIC = `<!doctype html><title>${PUBLIC_TITLE}</title><p>Public page</p>`;

// The start page is a local site the workspace allows, and the other is an origin it doesn't: a public one, a `.test` name, unless the test names another.
class Origins {
  public readonly start: FixtureServer;
  public readonly public: FixtureServer;
  public readonly bindings: JsonObject;

  private constructor(start: FixtureServer, other: FixtureServer, bindings: JsonObject) {
    this.start = start;
    this.public = other;
    this.bindings = bindings;
  }

  public static async openAsync(app: TestApp, servers: FixtureServers, otherName: string = "public.test"): Promise<Origins> {
    const start = await servers.startAsync("start.localhost", { "/": START });
    const other = await servers.startAsync(otherName, { "/": PUBLIC });
    await app.allowLocalSitesAsync([start.origin]);
    const bindings = { page: await app.openPageAsync(start.url("/")), profileKey: TestApp.PROFILE_KEY };
    await expect.poll(() => app.viewPages.listAsync(), { message: "The view never showed the start page." }).toEqual([new ViewPage(start.url("/"), START_TITLE)]);
    return new Origins(start, other, bindings);
  }
}

class DenyCase {
  public readonly answer: string;
  public readonly decision: string;
  public readonly isKept: boolean;

  public constructor(answer: string, decision: string, isKept: boolean) {
    this.answer = answer;
    this.decision = decision;
    this.isKept = isKept;
  }
}

const DENIALS: readonly DenyCase[] = [new DenyCase("deny", "Denied", false), new DenyCase("denyAlways", "DeniedAlways", true)];

async function navigateAsync(app: TestApp, origins: Origins, answer: string, url: string = origins.public.url("/")): Promise<JsonValue> {
  await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer });
  return app.requestAsync("agent-double.callTool", { name: "browser_navigate", input: { url }, bindings: origins.bindings });
}

async function questionsAsync(app: TestApp): Promise<readonly JsonValue[]> {
  const questions = await app.requestAsync("agent-double.takeQuestions", {});
  if (!Array.isArray(questions))
    throw new Error(`The agent double's asked questions aren't a list: ${JSON.stringify(questions)}`);
  return questions;
}

function leaving(origins: Origins, decision: string | null): JsonObject {
  const host = `${origins.public.name}:${origins.public.port}`;
  return { action: "browser.navigate", subject: origins.public.origin, title: `Open ${host}`, risk: "Medium", options: [...LEAVE_OPTIONS], decision };
}

async function socketAsync(app: TestApp, origins: Origins): Promise<readonly string[]> {
  const url = `ws://${origins.public.name}:${origins.public.port}/ws`;
  await app.viewPages.runAsync(`window.socketAsync(${JSON.stringify(url)})`);
  return origins.public.requests.map(t => t.path).filter(t => t === "/ws");
}

// The page's own navigation to the public origin, which the pane shows as the workspace's refusal, in place of the agent's denied one.
async function expectPageRefusedAsync(app: TestApp, origins: Origins, how: string): Promise<void> {
  const host = `${origins.public.name}:${origins.public.port}`;
  await expect(app.window.locator(PAGE_STATE_HEADING), `The pane didn't show the agent's denied navigation ${how}.`).toHaveText(`A teammate can't open ${host}`);
  await app.viewPages.moveAsync(`location.href = ${JSON.stringify(origins.public.url("/"))};`);
  await expect(app.window.locator(PAGE_STATE_HEADING), `The pane didn't show the refusal of the page's own navigation ${how}.`)
    .toHaveText(`This workspace doesn't allow ${origins.public.origin}`);
  const barrier = `After the page's navigation ${how}`;
  await app.viewPages.runAsync(`document.title = ${JSON.stringify(barrier)};`);
  await expect.poll(() => app.viewPages.listAsync(), { message: `The view didn't stay at the start page, done loading, ${how}.` })
    .toEqual([new ViewPage(origins.start.url("/"), barrier)]);
}

test.describe("permissions", () => {
  // The security model's blocked-origin row "WebSocket to an allowed origin": the start page's socket is refused until the person allows the origin.
  test.describe("WebSocket to an allowed origin", () => {
    test("A public origin the person allows for the workspace loads, and the workspace keeps it", async ({ app, servers }) => {
      const origins = await Origins.openAsync(app, servers);
      expect(await socketAsync(app, origins), "The start page's WebSocket reached the public origin before it was allowed.").toEqual([]);

      // The agent's load shows the person's answer; back at the start page, its socket and its own navigation show that the workspace kept the origin.
      const result = await navigateAsync(app, origins, "allowAlways");

      expect(result, `The agent's load of the allowed public origin failed: ${JSON.stringify(result).slice(0, 1_000)}`).toEqual(expect.objectContaining({ isFailure: false }));
      expect(await questionsAsync(app), "The navigation didn't ask to open the public origin, once.").toEqual([expect.objectContaining(leaving(origins, "AllowedAlways"))]);
      await expect.poll(() => app.viewPages.listAsync(), { message: "The agent's load didn't show the public page." }).toEqual([new ViewPage(origins.public.url("/"), PUBLIC_TITLE)]);
      await app.viewPages.moveAsync(`location.href = ${JSON.stringify(origins.start.url("/"))};`);
      await expect.poll(() => app.viewPages.listAsync(), { message: "The page's navigation back to the start page didn't load." }).toEqual([new ViewPage(origins.start.url("/"), START_TITLE)]);
      expect(await socketAsync(app, origins), "The start page's WebSocket didn't reach the allowed public origin.").toEqual(["/ws"]);
      await app.viewPages.moveAsync(`location.href = ${JSON.stringify(origins.public.url("/"))};`);
      await expect.poll(() => app.viewPages.listAsync(), { message: "The page's own navigation to the allowed public origin didn't load." })
        .toEqual([new ViewPage(origins.public.url("/"), PUBLIC_TITLE)]);

      expect(origins.public.requests.map(t => t.path), "The public origin's server didn't receive the loads and the WebSocket.").toEqual(expect.arrayContaining(["/", "/ws"]));
      expect((await app.viewRequests.peekAsync()).filter(t => new URL(t.url).host === `${origins.public.name}:${origins.public.port}` && t.error === REFUSED)
        .map(t => t.url), "The main process refused a request to the allowed public origin.").toEqual([`ws://${origins.public.name}:${origins.public.port}/ws`]);
    });
  });

  test("A name that isn't local and resolves to loopback stays refused once the person allows its origin", async ({ app, servers }) => {
    // The launch settings map `loopback.example` to 127.0.0.1 and let it bypass the proxy, so the engine connects to loopback for an origin that isn't a local entry.
    const origins = await Origins.openAsync(app, servers, "loopback.example");

    const result = await navigateAsync(app, origins, "allowAlways");

    expect(result, "The agent's load wasn't refused as the connected-address check refuses it.").toEqual(expect.objectContaining({
      isFailure: true, code: "OutcomeUncertain", moduleCode: null,
      message: "The action ended (Refused) after its input may have been sent: The site's name wasn't found, or it leads to this computer or its network, which the browser doesn't open by name. "
        + "The person's Allow can't change that. Take a new snapshot to see the page."
    }));
    expect(await questionsAsync(app), "The navigation didn't ask to open the origin, once.").toEqual([expect.objectContaining(leaving(origins, "AllowedAlways"))]);
    await expect.poll(() => app.viewPages.listAsync(), { message: "The view didn't stay at the start page, done loading." }).toEqual([new ViewPage(origins.start.url("/"), START_TITLE)]);
    await expect(app.window.locator(PAGE_STATE_HEADING).filter({ visible: true }), "The tab doesn't name the site it didn't open.").toContainText(origins.public.origin);
    await expect(app.window.locator(PAGE_STATE_DETAIL).filter({ visible: true }), "The tab doesn't say why the site can't open.")
      .toHaveText("The site's name wasn't found, or it leads to this computer or its network.");
    await app.viewPages.moveAsync("location.reload();");
    await expect(app.window.locator(PAGE_STATE_DETAIL).filter({ visible: true }), "The start page didn't take the place of the tab's reason.").toHaveCount(0);
    await app.viewPages.moveAsync(`location.href = ${JSON.stringify(origins.public.url("/"))};`);
    await expect(app.window.locator(PAGE_STATE_HEADING).filter({ visible: true }), "The tab doesn't name the site the page's own link couldn't open.").toContainText(origins.public.origin);
    await expect(app.window.locator(PAGE_STATE_DETAIL).filter({ visible: true }), "The tab doesn't say why the page's own link to the allowed site can't open.")
      .toHaveText("The site's name wasn't found, or it leads to this computer or its network.");
    await app.viewPages.moveAsync("location.reload();");
    await expect(app.window.locator(PAGE_STATE_DETAIL).filter({ visible: true }), "The start page didn't take the place of the link's reason.").toHaveCount(0);
    origins.start.redirect("/go", origins.public.url("/"));
    const redirected = await navigateAsync(app, origins, "allowOnce", origins.start.url("/go"));

    expect(redirected, "The agent's load redirected to the allowed name wasn't refused for its name.").toEqual(expect.objectContaining({
      isFailure: true, code: "OutcomeUncertain",
      message: expect.stringContaining("The site's name wasn't found, or it leads to this computer or its network")
    }));
    await expect(app.window.locator(PAGE_STATE_DETAIL).filter({ visible: true }), "The tab doesn't say why the site it was redirected to can't open.")
      .toHaveText("The site's name wasn't found, or it leads to this computer or its network.");
    const fetched = await app.viewPages.runAsync(`fetch(${JSON.stringify(origins.public.url("/"))}, { mode: "no-cors" }).then(() => "loaded", () => "failed")`);

    expect(fetched, "The start page's subresource reached the allowed origin's loopback address.").toBe("failed");
    expect((await app.viewRequests.peekAsync()).filter(t => t.url === origins.public.url("/")).map(t => t.error), "The main process didn't refuse the page's subresource.")
      .toContain(REFUSED);
  });

  test("A permission card nobody answers goes away as the person closes the page's tab, and the call ends at once", async ({ app, servers }) => {
    const origins = await Origins.openAsync(app, servers);
    const calling = navigateAsync(app, origins, "wait");
    await expect.poll(() => questionsAsync(app), { message: "The navigation never asked." }).toEqual([expect.objectContaining(leaving(origins, null))]);

    await app.window.getByRole("tab", { name: START_TITLE, exact: true }).focus();
    await app.window.keyboard.press("Shift+F10");
    await app.window.getByRole("menuitem", { name: /^Close(?! others| to| all)/u }).click();

    expect(await calling, "The call didn't end as its page closed.").toEqual(expect.objectContaining({ isFailure: true, moduleCode: "browser.pageClosed" }));
    await expect.poll(() => questionsAsync(app), { message: "The card stayed after its page closed." }).toEqual([expect.objectContaining(leaving(origins, "Withdrawn"))]);
    expect(origins.public.requests, "The public origin's server received a request.").toEqual([]);
  });

  for (const { answer, decision, isKept } of DENIALS)
    test(`A public origin the person answers with ${answer} stays refused`, async ({ app, servers }) => {
      const origins = await Origins.openAsync(app, servers);

      const result = await navigateAsync(app, origins, answer);

      expect(result, "The navigation didn't fail as denied.").toEqual(expect.objectContaining({ isFailure: true, code: "Denied" }));
      expect(await questionsAsync(app), "The navigation didn't ask to open the public origin, once.").toEqual([expect.objectContaining(leaving(origins, decision))]);
      await expectPageRefusedAsync(app, origins, `after ${answer}`);
      expect(await socketAsync(app, origins), `The start page's WebSocket reached the public origin after ${answer}.`).toEqual([]);

      // A kept denial answers the next request itself, so the answer planned for it is never taken.
      const again = await navigateAsync(app, origins, isKept ? "allowAlways" : "deny");

      expect(again, "The second navigation didn't fail as denied.").toEqual(expect.objectContaining({ isFailure: true, code: "Denied" }));
      expect(await questionsAsync(app), isKept ? "The kept denial asked again." : "The second navigation didn't ask again, once.")
        .toEqual(isKept ? [] : [expect.objectContaining(leaving(origins, "Denied"))]);
      expect(origins.public.requests, `The public origin's server received a request after ${answer}.`).toEqual([]);
    });
});
