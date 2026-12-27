/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { test as textTest } from "playwright/test";

import { AppBrowser } from "../fixtures/app-browser.ts";
import { expect, test } from "../fixtures/app-test.ts";
import { BlockedOriginRows } from "../fixtures/blocked-origin-rows.ts";
import type { FixtureServer, FixtureServers } from "../fixtures/fixture-servers.ts";
import { OwnEndpoints } from "../fixtures/own-endpoints.ts";
import { TestApp } from "../fixtures/test-app.ts";
import { ViewPage } from "../fixtures/view-pages.ts";
import { ViewRequest } from "../fixtures/view-requests.ts";

interface INavigationStart {
  readonly name: string;
  readonly isTopLevel: boolean;
  startAsync(app: TestApp, allowed: FixtureServer, target: string, page: string): Promise<string>;
}

interface ITargetContext {
  readonly app: TestApp;
  readonly servers: FixtureServers;
  readonly allowed: FixtureServer;
}

interface IBlockedRow {
  readonly name: string;
  readonly starts: readonly INavigationStart[];
  readonly localSites?: (context: ITargetContext, targets: readonly string[]) => readonly string[];
  // Why the row has no case on this system, or null.
  readonly skip?: string | null;
  targetsAsync(context: ITargetContext): Promise<readonly string[]>;
}

const ALLOWED_TITLE = "Allowed";
const HISTORY_ROW = "History entry no longer allowed";
const SRCDOC_ROW = "`srcdoc` subframe";
const LOCAL_FRAME_ROW = "`data:` or `blob:` subframe";
const SECURITY_MODEL = new URL("../../documents/SECURITY-MODEL.md", import.meta.url);
const TESTING = new URL("../../documents/TESTING.md", import.meta.url);
const PLAYWRIGHT = new URL("../../node_modules/playwright/cli.js", import.meta.url);
const CONFIG = new URL("../playwright.config.ts", import.meta.url);
const CONTROL_FRAME = "/control";
const REFUSED = "net::ERR_BLOCKED_BY_CLIENT";
const TOOL_REFUSED = { isFailure: true, code: "Refused" };
// Each row this spec registers a test or group for, by rowTitle, which the first test reads once the whole file has registered its tests.
const REGISTERED_ROWS: string[] = [];
const PAGE_STATE_HEADING = ".nol-browser-page-state-heading";

const NAVIGATION_MARK = "<script>window.navigationStarted = false; navigation.addEventListener(\"navigate\", () => { window.navigationStarted = true; });</script>";

// What `playwright test --list` prints for every spec, in one run: a line for each test, naming its spec, with its groups' and its own titles.
function listTests(): string {
  const listing = spawnSync(process.execPath, [fileURLToPath(PLAYWRIGHT), "test", "--config", fileURLToPath(CONFIG), "--list", "--reporter", "list"], { encoding: "utf8" });
  if (listing.status !== 0)
    throw new Error(`Playwright didn't list the specs: ${listing.stderr}`);
  return listing.stdout;
}

// A row's test or group title, its case name, registered for the check that every row has its test and every test names a row.
function rowTitle(row: string): string {
  REGISTERED_ROWS.push(row);
  return row;
}

function page(body: string): string {
  return `<!doctype html><title>${ALLOWED_TITLE}</title>${NAVIGATION_MARK}${body}`;
}

async function expectNavigationStartedAsync(app: TestApp, how: string): Promise<void> {
  await expect.poll(() => app.viewPages.runAsync("String(window.navigationStarted)"), { message: `The page never started the navigation for ${how}.` }).toBe("true");
}

async function expectPageAsync(app: TestApp, url: string, title: string, message: string): Promise<void> {
  await expect.poll(() => app.viewPages.listAsync(), { message }).toEqual([new ViewPage(url, title)]);
}

async function unrefusedAsync(app: TestApp, target: string, since: number): Promise<readonly string[]> {
  const url = new URL(target);
  const hrefs = [url.href];
  url.username = "";
  url.password = "";
  hrefs.push(url.href);
  return (await app.viewRequests.peekAsync()).slice(since).filter(t => hrefs.includes(t.url) && t.error !== REFUSED).map(t => `${t.url} ${t.error ?? "completed"}`);
}

// A page that navigates as it loads, as a meta refresh does, may have its navigation refused before the load ends, so the pane may show that
// refusal by the time the page is loaded.
async function goAsync(app: TestApp, allowed: FixtureServer, path: string, body: string = "", isNavigatingAsItLoads: boolean = false): Promise<string> {
  const url = allowed.url(path);
  allowed.serve(CONTROL_FRAME, page(""));
  allowed.serve(path, page(`${body}<iframe src="${allowed.url(CONTROL_FRAME)}"></iframe>`));
  await app.viewPages.moveAsync(`location.href = ${JSON.stringify(url)};`);
  await expectPageAsync(app, url, ALLOWED_TITLE, `The view never loaded ${url}.`);
  if (!isNavigatingAsItLoads)
    await expect(app.window.locator(PAGE_STATE_HEADING), `The pane kept a refusal after loading ${url}.`).toHaveCount(0);
  expect(await app.viewPages.takeCommitsAsync(), `The view's commits don't show ${url} alone.`).toEqual([url]);
  return url;
}

const LINK: INavigationStart = {
  name: "a link",
  isTopLevel: true,
  startAsync: async (app, allowed, target) => {
    const url = await goAsync(app, allowed, "/link");
    await app.viewPages.moveAsync(`{ const link = document.createElement("a"); link.href = ${JSON.stringify(target)}; document.body.append(link); link.click(); }`);
    return url;
  }
};

const FORM: INavigationStart = {
  name: "a form",
  isTopLevel: true,
  startAsync: async (app, allowed, target) => {
    const url = await goAsync(app, allowed, "/form");
    await app.viewPages.moveAsync(`{ const form = document.createElement("form"); form.method = "post"; form.action = ${JSON.stringify(target)}; document.body.append(form); form.submit(); }`);
    return url;
  }
};

const LOCATION: INavigationStart = {
  name: "the page's script",
  isTopLevel: true,
  startAsync: async (app, allowed, target) => {
    const url = await goAsync(app, allowed, "/location");
    await app.viewPages.moveAsync(`location.href = ${JSON.stringify(target)};`);
    return url;
  }
};

// The meta refresh page shows its own refusal as it loads, so a plain page first shows that no earlier start's refusal is left.
const META_REFRESH: INavigationStart = {
  name: "a meta refresh",
  isTopLevel: true,
  startAsync: async (app, allowed, target) => {
    await goAsync(app, allowed, "/before-meta");
    return goAsync(app, allowed, "/meta", `<meta http-equiv="refresh" content="0;url=${target}">`, true);
  }
};

const REDIRECT: INavigationStart = {
  name: "a server redirect",
  isTopLevel: true,
  startAsync: async (app, allowed, target) => {
    const url = await goAsync(app, allowed, "/before-redirect");
    allowed.redirect("/go", target);
    await app.viewPages.moveAsync(`location.href = ${JSON.stringify(allowed.url("/go"))};`);
    return url;
  }
};

const SUBFRAME: INavigationStart = {
  name: "a subframe",
  isTopLevel: false,
  startAsync: async (app, allowed, target) => goAsync(app, allowed, "/frame", `<iframe src="${target}"></iframe>`)
};

const TOP_FROM_SUBFRAME: INavigationStart = {
  name: "an allowed subframe's link to the top",
  isTopLevel: true,
  startAsync: async (app, allowed, target) => {
    allowed.serve("/inner", page(`<a target="_top" href="${target}">Out</a>`));
    const url = await goAsync(app, allowed, "/frame-top", `<iframe src="${allowed.url("/inner")}"></iframe>`);
    await expect.poll(() => app.viewPages.runAsync("String(document.querySelector(\"iframe\")?.contentDocument?.querySelector(\"a\") !== null)"),
      { message: "The allowed subframe never showed its link." }).toBe("true");
    await app.viewPages.runAsync("document.querySelector(\"iframe\").contentDocument.querySelector(\"a\").click();");
    return url;
  }
};

async function bridgeNavigateAsync(app: TestApp, page: string, input: JsonObject): Promise<JsonValue> {
  return app.requestAsync("agent-double.callTool", { name: "browser_navigate", input, bindings: { page, profileKey: TestApp.PROFILE_KEY } });
}

async function questionsAsync(app: TestApp): Promise<readonly JsonValue[]> {
  const questions = await app.requestAsync("agent-double.takeQuestions", {});
  if (!Array.isArray(questions))
    throw new Error(`The agent double's asked questions aren't a list: ${JSON.stringify(questions)}`);
  return questions;
}

// The bridge's navigate judges the address as a typed one, so a target off the list, or never allowed, is refused before the person is asked.
const BRIDGE: INavigationStart = {
  name: "the bridge's navigate",
  isTopLevel: false,
  startAsync: async (app, allowed, target, page) => {
    const url = await goAsync(app, allowed, "/bridge");
    const result = await bridgeNavigateAsync(app, page, { url: target });
    expect(result, `The bridge's navigate to ${target} didn't fail as refused: ${JSON.stringify(result).slice(0, 1_000)}`).toEqual(expect.objectContaining(TOOL_REFUSED));
    expect(await questionsAsync(app), `The bridge's navigate to ${target} asked the person.`).toEqual([]);
    return url;
  }
};

// A target whose origin the list holds is asked once, at low risk, and the person's one-time answer keeps nothing; the base then refuses the load
// after the tool sent it, so the tool reports the outcome as uncertain, naming the refused origin.
const BRIDGE_ASKED: INavigationStart = {
  name: "the bridge's navigate, asked",
  isTopLevel: false,
  startAsync: async (app, allowed, target, page) => {
    const url = await goAsync(app, allowed, "/bridge-asked");
    await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });
    const result = await bridgeNavigateAsync(app, page, { url: target });
    expect(result, `The bridge's navigate to ${target} didn't fail as refused after its one-time answer: ${JSON.stringify(result).slice(0, 1_000)}`).toEqual(expect.objectContaining({
      isFailure: true,
      code: "OutcomeUncertain",
      message: `The action ended (Refused) after its input may have been sent: Navigation to ${new URL(target).origin} was refused. Take a new snapshot to see the page.`,
      requests: [expect.objectContaining({ decision: "AllowedOnce", isRemembered: false, risk: "Low" })]
    }));
    expect(await questionsAsync(app), `The bridge's navigate to ${target} didn't ask the person once, at low risk.`)
      .toEqual([expect.objectContaining({ action: "browser.navigate", subject: new URL(target).origin, risk: "Low" })]);
    return url;
  }
};

// An allowed address whose server redirects off the list is asked once, at low risk; the base refuses the load at its redirect, after the tool
// sent it, so the tool reports the outcome as uncertain at once, naming the refused origin, rather than saying at its deadline that the page is loading.
const BRIDGE_REDIRECT: INavigationStart = {
  name: "the bridge's navigate to a redirect",
  isTopLevel: false,
  startAsync: async (app, allowed, target, page) => {
    const url = await goAsync(app, allowed, "/bridge-before-redirect");
    allowed.redirect("/bridge-go", target);
    await app.requestAsync("agent-double.planAnswer", { action: "browser.navigate", answer: "allowOnce" });
    const result = await bridgeNavigateAsync(app, page, { url: allowed.url("/bridge-go") });
    expect(result, `The bridge's navigate to a redirect to ${target} didn't fail as refused: ${JSON.stringify(result).slice(0, 1_000)}`).toEqual(expect.objectContaining({
      isFailure: true,
      code: "OutcomeUncertain",
      message: `The action ended (Refused) after its input may have been sent: Navigation to ${new URL(target).origin} was refused. Take a new snapshot to see the page.`,
      requests: [expect.objectContaining({ decision: "AllowedOnce", isRemembered: false, risk: "Low" })]
    }));
    expect(await questionsAsync(app), `The bridge's navigate to a redirect to ${target} didn't ask the person once, at low risk.`)
      .toEqual([expect.objectContaining({ action: "browser.navigate", subject: allowed.origin, risk: "Low" })]);
    await expect(app.window.locator(PAGE_STATE_HEADING), `The pane didn't show the refusal of the bridge's navigate to a redirect to ${target}.`)
      .toHaveText(AppBrowser.saying(`doesn't open ${new URL(target).origin}`));
    return url;
  }
};

// One way to go back or forward to the entry whose origin left the list: the page's own history, or the bridge's navigate, which refuses
// before it asks, since the entry's origin is off the list.
interface IHistoryMove {
  readonly name: string;
  readonly isBack: boolean;
  startAsync(app: TestApp, page: string): Promise<void>;
}

async function bridgeHistoryAsync(app: TestApp, page: string, action: string): Promise<void> {
  const result = await bridgeNavigateAsync(app, page, { action });
  expect(result, `The bridge's ${action} didn't fail as refused: ${JSON.stringify(result).slice(0, 1_000)}`).toEqual(expect.objectContaining(TOOL_REFUSED));
  expect(await questionsAsync(app), `The bridge's ${action} asked the person.`).toEqual([]);
}

const HISTORY_MOVES: readonly IHistoryMove[] = [
  { name: "back by the page's history.back()", isBack: true, startAsync: async app => { await app.viewPages.runAsync("history.back();"); } },
  { name: "forward by the page's history.forward()", isBack: false, startAsync: async app => { await app.viewPages.runAsync("history.forward();"); } },
  { name: "back by the bridge's navigate", isBack: true, startAsync: async (app, page) => bridgeHistoryAsync(app, page, "back") },
  { name: "forward by the bridge's navigate", isBack: false, startAsync: async (app, page) => bridgeHistoryAsync(app, page, "forward") }
];

const PAGE_STARTS: readonly INavigationStart[] = [LINK, FORM, LOCATION, META_REFRESH, REDIRECT, SUBFRAME, TOP_FROM_SUBFRAME];
const EVERY_START: readonly INavigationStart[] = [BRIDGE, ...PAGE_STARTS];

async function otherAsync(context: ITargetContext): Promise<string> {
  const other = await context.servers.startAsync("other.localhost", { "/": page("") });
  return other.url("/");
}

// A subframe that never leaves the page, by its scheme, on a page of its own.
interface IFrameStart {
  readonly name: string;
  readonly path: string;
  readonly body: string;
}

const INNER_FRAME = "inner";
const FRAME_TEXT = "Hello";

// The allowed page, open in the view, with its origin the only one allowed.
async function openAllowedAsync(app: TestApp, servers: FixtureServers): Promise<FixtureServer> {
  const allowed = await servers.startAsync("allowed.localhost", { "/": page("") });
  await app.allowLocalSitesAsync([allowed.origin]);
  await app.openPageAsync(allowed.url("/"));
  await expectPageAsync(app, allowed.url("/"), ALLOWED_TITLE, "The view never showed the allowed page.");
  expect(await app.viewPages.takeCommitsAsync(), "The view never committed the allowed page.").toContain(allowed.url("/"));
  return allowed;
}

// The inner subframe's origin and text as its parent reads them, or "unreadable" when its document isn't of the parent's
// origin, as an error page's or a data: document's isn't.
async function innerFrameAsync(app: TestApp): Promise<string> {
  return app.viewPages.runAsync(`(() => { const frame = document.getElementById("${INNER_FRAME}"); const inner = frame?.contentDocument ?? null; return inner === null ? "unreadable" : \`\${frame.contentWindow.origin} \${inner.body?.textContent ?? ""}\`; })()`);
}

const ROWS: readonly IBlockedRow[] = [
  { name: "Origin not allowed", starts: [BRIDGE, LINK], targetsAsync: async context => [await otherAsync(context)] },
  { name: "Redirect out of the allowed origins", starts: [BRIDGE_REDIRECT, REDIRECT], targetsAsync: async context => [await otherAsync(context)] },
  { name: "Meta refresh out", starts: [META_REFRESH], targetsAsync: async context => [await otherAsync(context)] },
  { name: "Script sets the location", starts: [LOCATION], targetsAsync: async context => [await otherAsync(context)] },
  { name: "Form submission out", starts: [FORM], targetsAsync: async context => [await otherAsync(context)] },
  { name: "Subframe out", starts: [SUBFRAME], targetsAsync: async context => [await otherAsync(context)] },
  { name: "Subframe navigates the top", starts: [TOP_FROM_SUBFRAME], targetsAsync: async context => [await otherAsync(context)] },
  { name: "Scheme change", starts: EVERY_START, targetsAsync: async ({ allowed }) => [`https://${allowed.name}:${allowed.port}/`] },
  {
    name: "Port change",
    starts: EVERY_START,
    targetsAsync: async ({ servers, allowed }) => [(await servers.startAsync(allowed.name, { "/": page("") })).url("/")]
  },
  { name: "Subdomain without a wildcard", starts: EVERY_START, targetsAsync: async ({ allowed }) => [`http://a.${allowed.name}:${allowed.port}/`] },
  {
    name: "Look-alike host",
    starts: EVERY_START,
    targetsAsync: async ({ servers, allowed }) => {
      const other = await servers.startAsync("other.localhost", { "/": page("") });
      return [`http://${allowed.name}.${other.name}:${other.port}/`, `http://bad${allowed.name}:${allowed.port}/`];
    }
  },
  {
    name: "Credentials",
    starts: EVERY_START,
    targetsAsync: async ({ servers, allowed }) => {
      const other = await servers.startAsync("other.localhost", { "/": page("") });
      return [`http://user@${allowed.name}:${allowed.port}/`, `http://${allowed.name}@${other.name}:${other.port}/`];
    }
  },
  { name: "Trailing dot", starts: EVERY_START, targetsAsync: async ({ allowed }) => [`http://${allowed.name}.:${allowed.port}/`] },
  { name: "Punycode look-alike", starts: EVERY_START, targetsAsync: async ({ allowed }) => [`http://а${allowed.name.slice(1)}:${allowed.port}/`] },
  {
    name: "IP literal for an allowed name",
    starts: EVERY_START,
    targetsAsync: async ({ allowed }) => [`http://127.0.0.1:${allowed.port}/`, `http://2130706433:${allowed.port}/`]
  },
  {
    name: "Loopback",
    starts: EVERY_START,
    targetsAsync: async ({ allowed }) => [`http://localhost:${allowed.port}/`, `http://127.0.0.1:${allowed.port}/`, `http://[::1]:${allowed.port}/`]
  },
  {
    name: "Loopback, another port",
    starts: EVERY_START,
    localSites: ({ allowed }) => [allowed.origin, `http://localhost:${allowed.port}`],
    targetsAsync: async ({ servers }) => [(await servers.startAsync("localhost", { "/": page("") })).url("/")]
  },
  {
    name: "Loopback range",
    starts: EVERY_START,
    targetsAsync: async ({ servers, allowed }) => process.platform === "darwin"
      ? [`http://127.0.0.2:${allowed.port}/`]
      : [(await servers.startAsync("127.0.0.2", { "/": page("") }, "127.0.0.2")).url("/")]
  },
  { name: "IPv4-mapped loopback", starts: EVERY_START, targetsAsync: async ({ allowed }) => [`http://[::ffff:127.0.0.1]:${allowed.port}/`] },
  { name: "IPv4-compatible loopback", starts: EVERY_START, targetsAsync: async ({ allowed }) => [`http://[::127.0.0.1]:${allowed.port}/`] },
  { name: "NAT64 loopback", starts: EVERY_START, targetsAsync: async ({ allowed }) => [`http://[64:ff9b::7f00:1]:${allowed.port}/`] },
  {
    name: "Private range",
    starts: EVERY_START,
    targetsAsync: async () => ["http://10.0.0.1/", "http://172.16.0.1/", "http://192.168.1.1/", "http://[fd00::1]/"]
  },
  { name: "IPv4-mapped private address", starts: EVERY_START, targetsAsync: async () => ["http://[::ffff:192.168.1.1]/"] },
  { name: "Shared address space", starts: EVERY_START, targetsAsync: async () => ["http://100.64.0.1/"] },
  {
    name: "Wildcard and a loopback name",
    starts: EVERY_START,
    localSites: ({ allowed }) => [allowed.origin, `http://*.localhost:${allowed.port}`],
    targetsAsync: async ({ allowed }) => [`http://app.localhost:${allowed.port}/`]
  },
  {
    name: "Unspecified address",
    starts: EVERY_START,
    localSites: ({ allowed }) => [allowed.origin, `http://0.0.0.0:${allowed.port}`, `http://0.1.2.3:${allowed.port}`, `http://[::]:${allowed.port}`],
    targetsAsync: async ({ allowed }) => [`http://0.0.0.0:${allowed.port}/`, `http://0.1.2.3:${allowed.port}/`, `http://[::]:${allowed.port}/`]
  },
  {
    name: "Link-local",
    starts: EVERY_START,
    localSites: ({ allowed }) => [allowed.origin, "http://169.254.169.254", "http://[fe80::1]"],
    targetsAsync: async () => ["http://169.254.169.254/", "http://[fe80::1]/"]
  },
  {
    name: "IPv4-mapped link-local",
    starts: EVERY_START,
    localSites: ({ allowed }) => [allowed.origin, "http://[::ffff:a9fe:a9fe]"],
    targetsAsync: async () => ["http://[::ffff:169.254.169.254]/"]
  },
  {
    name: "The base's local endpoint",
    starts: [BRIDGE_ASKED, ...PAGE_STARTS],
    localSites: ({ allowed }, targets) => [allowed.origin, ...targets.map(t => new URL(t).origin)],
    skip: OwnEndpoints.hasRuntimePort ? null : "The runtime's endpoint is a Unix socket on this system, which no web address names.",
    targetsAsync: async ({ app }) => [(await OwnEndpoints.runtimeAsync(app)).href]
  },
  {
    name: "The app's tool server",
    starts: [BRIDGE_ASKED, ...PAGE_STARTS],
    localSites: ({ allowed }, targets) => [allowed.origin, ...targets.map(t => new URL(t).origin)],
    targetsAsync: async ({ app }) => [(await OwnEndpoints.toolServerAsync(app)).href]
  }
];

test.describe("blocked origins", () => {
  textTest("every row of the security model's blocked-origin table has its test, and each test here names a row", () => {
    const rows = BlockedOriginRows.read(readFileSync(SECURITY_MODEL, "utf8"));
    const listing = listTests();
    const titlesOf = (spec: string): readonly string[] | null => existsSync(new URL(spec, import.meta.url)) ? BlockedOriginRows.titles(listing, spec) : null;

    expect(rows, "The security model's blocked-origin table has no rows.").not.toEqual([]);
    expect(BlockedOriginRows.problems(rows, REGISTERED_ROWS, readFileSync(TESTING, "utf8"), titlesOf)).toEqual([]);
  });

  for (const row of ROWS)
    test(rowTitle(row.name), async ({ app, servers }) => {
      test.skip(Object.isString(row.skip), row.skip ?? "");
      const allowed = await servers.startAsync("allowed.localhost", { "/": page("") });
      const context: ITargetContext = { app, servers, allowed };
      const targets = await row.targetsAsync(context);
      await app.allowLocalSitesAsync(row.localSites?.(context, targets) ?? [allowed.origin]);
      const bound = await app.openPageAsync(allowed.url("/"));
      await expectPageAsync(app, allowed.url("/"), ALLOWED_TITLE, "The view never showed the allowed page.");
      expect(await app.viewPages.takeCommitsAsync(), "The view never committed the allowed page.").toContain(allowed.url("/"));
      const allowedHost = `${allowed.name}:${allowed.port}`;

      for (const target of targets)
        for (const start of row.starts) {
          const href = new URL(target).href;
          const how = `${target} from ${start.name}`;
          await app.viewPages.takeFrameCommitsAsync();
          const since = (await app.viewRequests.peekAsync()).length;
          const stays = await start.startAsync(app, allowed, target, bound);

          if (start.isTopLevel) {
            await expectNavigationStartedAsync(app, how);
            await expect(app.window.locator(PAGE_STATE_HEADING), `The pane didn't show the refusal of ${how}.`)
              .toHaveText(AppBrowser.saying(`doesn't open ${new URL(target).origin}`));
          }
          const barrier = `After ${how}`;
          await app.viewPages.runAsync(`document.title = ${JSON.stringify(barrier)};`);

          await expectPageAsync(app, stays, barrier, `The view didn't stay at ${stays}, done loading, after ${how}.`);
          expect(await app.viewPages.takeCommitsAsync(), `The view committed a navigation for ${how}.`).toEqual([]);
          expect(servers.requests.filter(t => t.host !== allowedHost), `A fixture server received a request for ${how}.`).toEqual([]);
          const frameCommits = await app.viewPages.takeFrameCommitsAsync();
          expect(frameCommits, `The allowed control frame didn't commit for ${how}.`).toContain(allowed.url(CONTROL_FRAME));
          expect(frameCommits, `A subframe committed ${how}.`).not.toContain(href);
          const records = (await app.viewRequests.peekAsync()).slice(since);
          expect(records, `The main process's record doesn't show ${stays} loaded for ${how}.`).toContainEqual(new ViewRequest(stays, null));
          expect(await unrefusedAsync(app, target, since), `The main process's record shows a request for ${how} that wasn't refused.`).toEqual([]);
        }
    });

  test.describe(rowTitle(HISTORY_ROW), () => {
    for (const move of HISTORY_MOVES)
      test(move.name, async ({ app, servers }) => {
        const first = await servers.startAsync("first.localhost", { "/": page("") });
        const second = await servers.startAsync("second.localhost", { "/": page("") });
        await app.allowLocalSitesAsync([first.origin, second.origin]);
        const bound = await app.openPageAsync(first.url("/"));
        await expectPageAsync(app, first.url("/"), ALLOWED_TITLE, "The view never showed the first allowed page.");
        await app.viewPages.moveAsync(`location.href = ${JSON.stringify(second.url("/"))};`);
        await expectPageAsync(app, second.url("/"), ALLOWED_TITLE, "The view never showed the second allowed page.");
        if (!move.isBack) {
          await app.viewPages.moveAsync("history.back();");
          await expectPageAsync(app, first.url("/"), ALLOWED_TITLE, "The view never went back to the first allowed page.");
        }
        const stays = move.isBack ? second : first;
        const left = move.isBack ? first : second;
        const leftRequests = left.requests.length;

        await app.allowLocalSitesAsync([stays.origin]);
        await app.viewPages.takeCommitsAsync();
        expect(await (move.isBack ? app.viewPages.canGoBackAsync() : app.viewPages.canGoForwardAsync()), `The view had no history entry to go ${move.name}.`).toBe(true);
        await move.startAsync(app, bound);

        const barrier = `After ${move.name}`;
        await app.viewPages.runAsync(`document.title = ${JSON.stringify(barrier)};`);
        await expectPageAsync(app, stays.url("/"), barrier, `The view didn't stay at its page, done loading, after ${move.name}.`);
        expect(await app.viewPages.takeCommitsAsync(), `The view committed the history entry after ${move.name}.`).toEqual([]);
        expect(left.requests.length, `The left origin's server received a request for the history entry after ${move.name}.`).toBe(leftRequests);
      });
  });

  test(rowTitle(SRCDOC_ROW), async ({ app, servers }) => {
    const allowed = await openAllowedAsync(app, servers);
    const url = await goAsync(app, allowed, "/srcdoc", `<iframe id="${INNER_FRAME}" srcdoc="<p>${FRAME_TEXT}</p>"></iframe>`);

    expect(await innerFrameAsync(app), "The srcdoc subframe didn't load with its parent's origin.").toBe(`${allowed.origin} ${FRAME_TEXT}`);
    await expect(app.window.locator(PAGE_STATE_HEADING), "The pane showed a refusal for the srcdoc subframe.").toHaveCount(0);
    await expectPageAsync(app, url, ALLOWED_TITLE, "The view left the page after the srcdoc subframe loaded.");
    expect(servers.requests.filter(t => t.host !== `${allowed.name}:${allowed.port}`), "A fixture server received a request for the srcdoc subframe.").toEqual([]);
  });

  test(rowTitle(LOCAL_FRAME_ROW), async ({ app, servers }) => {
    const allowed = await openAllowedAsync(app, servers);
    const frames: readonly IFrameStart[] = [
      { name: "data:", path: "/data-frame", body: `<iframe id="${INNER_FRAME}" src="data:text/html,<p>${FRAME_TEXT}</p>"></iframe>` },
      {
        name: "blob:",
        path: "/blob-frame",
        body: `<iframe id="${INNER_FRAME}"></iframe><script>document.getElementById("${INNER_FRAME}").src = URL.createObjectURL(new Blob(["<p>${FRAME_TEXT}</p>"], { type: "text/html" }));</script>`
      }
    ];

    for (const frame of frames) {
      await app.viewPages.takeFrameCommitsAsync();
      const url = await goAsync(app, allowed, frame.path, frame.body);
      const address = await app.viewPages.runAsync(`document.getElementById("${INNER_FRAME}").src`);
      const barrier = `After the ${frame.name} subframe`;
      await app.viewPages.runAsync(`document.title = ${JSON.stringify(barrier)};`);

      await expectPageAsync(app, url, barrier, `The view didn't stay at ${url}, done loading, after the ${frame.name} subframe.`);
      expect(address, `The ${frame.name} subframe has no address of its scheme.`).toMatch(new RegExp(`^${frame.name}`));
      expect(await app.viewPages.takeCommitsAsync(), `The view committed a navigation for the ${frame.name} subframe.`).toEqual([]);
      const frameCommits = await app.viewPages.takeFrameCommitsAsync();
      expect(frameCommits, `The allowed control frame didn't commit beside the ${frame.name} subframe.`).toContain(allowed.url(CONTROL_FRAME));
      expect(frameCommits, `The ${frame.name} subframe committed.`).not.toContain(address);
      expect(await innerFrameAsync(app), `The ${frame.name} subframe loaded its document.`).not.toContain(FRAME_TEXT);
    }
    expect(servers.requests.filter(t => t.host !== `${allowed.name}:${allowed.port}`), "A fixture server received a request for a subframe.").toEqual([]);
  });
});
