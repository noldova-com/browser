/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, PageAction } from "@noldova/browser.protocol";
import { FailureCode, ShellClients, WebViewDataKind, WebViewEventKind, WebViewFailure, WebViewFailureKind } from "@noldova/desktop.protocol";
import { ClientClosure, type IMethodHandler, MethodFailureException, MethodRegisteredException, ModuleDeactivatedException, NotificationHandle, ProductFileException, ProductInfo,
  RequestContext, ToolRegisteredException, type ToolSession, WebViewFailureException } from "@noldova/desktop.runtime";
import { afterEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { PageInstanceInvalidException } from "../src/exceptions/page-instance-invalid.exception.ts";
import { StaleReferenceException } from "../src/exceptions/stale-reference.exception.ts";
import type { WindowRequestMalformedException } from "../src/exceptions/window-request-malformed.exception.ts";
import { WindowRequestUnreadException } from "../src/exceptions/window-request-unread.exception.ts";
import { SessionPage } from "../src/models/session-page.ts";
import type { SessionStates } from "../src/models/session-states.ts";
import { ShownPage } from "../src/models/shown-page.ts";
import { SnapshotReference } from "../src/models/snapshot-reference.ts";
import { ToolDescriptors } from "../src/models/tool-descriptors.ts";
import type { ToolKit } from "../src/models/tool-kit.ts";
import { RuntimePart } from "../src/runtime-part.ts";
import type { ConsoleBuffers } from "../src/services/console-buffers.ts";
import { BookmarkStore } from "../src/services/bookmark-store.ts";
import { DatabaseAskingStore } from "../src/services/database-asking-store.ts";
import { UnseenTabs } from "../src/services/unseen-tabs.ts";
import { DatabaseHoldStore } from "../src/services/database-hold-store.ts";
import { DatabaseLastTabStore } from "../src/services/database-last-tab-store.ts";
import { DatabaseOriginStore } from "../src/services/database-origin-store.ts";
import { DatabasePageStore } from "../src/services/database-page-store.ts";
import { JsonShapes } from "../src/services/json-shapes.ts";
import type { RuntimeDomains } from "../src/services/runtime-domains.ts";
import { ToolResults } from "../src/services/tool-results.ts";
import { BrowserTools } from "../src/tools/browser-tools.ts";
import type { JsonObject, JsonValue } from "../src/types/json-value.ts";
import { CodedError } from "./fixtures/coded-error.fixture.ts";
import { BrowserContext, linesAsync, SqliteModuleDatabase, writtenTo } from "./fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "./fixtures/missing-part.error.ts";
import { ProductFile } from "./fixtures/product-file.fixture.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";
import { UnhandledRejections } from "./fixtures/unhandled-rejections.fixture.ts";

const REFERENCE: SnapshotReference = new SnapshotReference("view-1", "document", 7);
const PAGE: ShownPage = new ShownPage("https://shop.test/", "Shop");
const FRAME: JsonValue = { frameTree: { frame: { id: "F1", loaderId: "L1", url: "https://shop.test/", securityOrigin: "https://shop.test" } } };
const TREE: JsonValue = { nodes: [{ nodeId: "1", role: { value: "RootWebArea" }, name: { value: "Shop" } }] };

// Views whose frame tree, which the part reads as it follows each view, fails as a view's does, unless a test scripts it.
function viewsOf(viewIds: readonly string[]): ScriptedViews {
  const surface: ScriptedViews = new ScriptedViews(viewIds);
  surface.fail("Page.getFrameTree", new WebViewFailure(WebViewFailureKind.Crashed));
  return surface;
}

function pageViews(...instances: readonly string[]): ScriptedViews {
  const surface: ScriptedViews = new ScriptedViews(instances.map((_instance, index) => `view-${index + 1}`));
  instances.forEach((instance, index) => surface.instances.set(`view-${index + 1}`, instance));
  surface.acknowledge(...ScriptedViews.emptyReplies);
  surface.serveWorlds();
  surface.answer("Page.getFrameTree", FRAME);
  surface.answer("Accessibility.getFullAXTree", TREE);
  return surface;
}

// A part and a reader of the session states its tools keep once it's active.
class ActivePart {
  public readonly part: RuntimePart;
  public readonly states: () => SessionStates;

  public constructor(part: RuntimePart, states: () => SessionStates) {
    this.part = part;
    this.states = states;
  }
}

// A request the window sends the part: its method and its payload.
class MethodRequest {
  public readonly method: string;
  public readonly payload: JsonValue;

  public constructor(method: string, payload: JsonValue) {
    this.method = method;
    this.payload = payload;
  }
}

// Where a request comes from: the shell's client and the window it names, if any.
class RequestOrigin {
  public readonly client: string;
  public readonly window: number | null;

  public constructor(client: string, window: number | null) {
    this.client = client;
    this.window = window;
  }
}

// A method and the failure it gives a request that isn't one.
class MalformedRequestCase {
  public readonly method: string;
  public readonly failure: new (...args: never[]) => WindowRequestMalformedException;

  public constructor(method: string, failure: new (...args: never[]) => WindowRequestMalformedException) {
    this.method = method;
    this.failure = failure;
  }
}

// A view's controlled mark as the part set it.
class ControlMark {
  public readonly viewId: string;
  public readonly isControlled: boolean;

  public constructor(viewId: string, isControlled: boolean) {
    this.viewId = viewId;
    this.isControlled = isControlled;
  }
}

// The command line, a module's own entry, and the main process with no window: none may send the window's requests.
const REFUSED_ORIGINS: readonly RequestOrigin[] = [new RequestOrigin("cli", null), new RequestOrigin("app", 1), new RequestOrigin(ShellClients.mainProcess, null)];

function kitOf(create: MockInstance<typeof BrowserTools.create>): ToolKit {
  const kit: ToolKit | undefined = create.mock.calls.at(-1)?.[0];
  if (Object.isUndefined(kit))
    throw new MissingPartError("active part");
  return kit;
}

function partOf(): ActivePart {
  const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
  return new ActivePart(new RuntimePart(), (): SessionStates => kitOf(create).sessions);
}

async function databaseWithAsync(profileKey: string, origins: readonly string[]): Promise<SqliteModuleDatabase> {
  const database: SqliteModuleDatabase = new SqliteModuleDatabase([...DatabaseOriginStore.migrations, ...DatabasePageStore.migrations, DatabasePageStore.imageMigration, DatabaseHoldStore.migration, BookmarkStore.migration,
    DatabasePageStore.titleMigration, DatabaseAskingStore.migration, ...DatabaseLastTabStore.migrations, UnseenTabs.migration, DatabaseLastTabStore.openerMigration,
    DatabasePageStore.ledMigration, DatabaseLastTabStore.ledMigration]);
  await new DatabaseOriginStore(database).writeAsync(profileKey, origins);
  return database;
}

function typeAsync(context: BrowserContext, payload: JsonValue, client: string = ShellClients.mainProcess, window: number | null = 1): Promise<JsonValue> {
  return requestAsync(context, BrowserMethods.allowTypedAddress, payload, client, window);
}

function requestAsync(context: BrowserContext, method: string, payload: JsonValue, client: string = ShellClients.mainProcess, window: number | null = 1,
  connection: number = 1): Promise<JsonValue> {
  const handler: IMethodHandler | undefined = context.methods.get(method);
  if (Object.isUndefined(handler))
    throw new MissingPartError(`method ${method} the part registered`);
  return handler.handleAsync(new RequestContext(client, payload, new AbortController().signal, connection, window));
}

describe("RuntimePart", () => {
  afterEach(() => {
    UnhandledRejections.stop();
    vi.restoreAllMocks();
  });

  it("refuses every tool's call while the setting Let agents use the browser is off, and reads the setting through its context", async () => {
    const context: BrowserContext = new BrowserContext();
    context.settingValues.set("browser.agentTools", false);
    await new RuntimePart().activateAsync(context);

    expect(await context.tools.openSession("conversation-1", {}).callAsync("browser_snapshot", {})).toMatchObject({ isFailure: true, code: "Unavailable", moduleCode: "browser.toolsOff" });
  });

  it.each(["browser.popupSites", "browser.unblockedSites", "browser.trackingSites"])("keeps what two windows change in %s at the same time, in either order, and takes a site off with each entry that covers it", async setting => {
    const context: BrowserContext = new BrowserContext();
    await new RuntimePart().activateAsync(context);
    const listAsync = (host: string, isListed: boolean, window: number): Promise<JsonValue> => requestAsync(context, BrowserMethods.listSite, { setting, host, isListed }, ShellClients.mainProcess, window);
    const listed: JsonValue[] = [];
    for (const windows of [[1, 2], [2, 1]] as const) {
      context.settingValues.set(setting, "wiki.example");
      await Promise.all(windows.map(t => listAsync(`site-${String(t)}.example`, true, t)));
      listed.push(context.settingValues.get(setting) ?? null);
    }
    const write: MockInstance = vi.spyOn(context.settings, "write");
    await listAsync("site-1.example", true, 1);
    const again: number = write.mock.calls.length;
    await listAsync("www.site-1.example", false, 2);

    expect([listed, again, context.settingValues.get(setting)]).toEqual([["wiki.example, site-1.example, site-2.example", "wiki.example, site-2.example, site-1.example"], 0, "wiki.example, site-2.example"]);
    await expect(requestAsync(context, BrowserMethods.listSite, { setting: "browser.localSites", host: "site-1.example", isListed: true })).rejects.toThrow("$.setting");
    await expect(requestAsync(context, BrowserMethods.listSite, { setting, host: "site-3.example", isListed: true }, ShellClients.mainProcess, null)).rejects.toThrow();
    expect(context.settingValues.get(setting)).toBe("wiki.example, site-2.example");
  });

  it("fails a window's change of a list of sites when Noldova Desktop couldn't save it, and answers the next one that it saves", async () => {
    const context: BrowserContext = new BrowserContext();
    await new RuntimePart().activateAsync(context);
    const failure: Error = new Error("The disk is full.");
    const listAsync = (host: string): Promise<JsonValue> => requestAsync(context, BrowserMethods.listSite, { setting: "browser.popupSites", host, isListed: true });
    context.settings.answer("savedAsync", () => Promise.reject(failure));

    await expect(listAsync("site-1.example")).rejects.toBe(failure);
    context.settings.answer("savedAsync", () => Promise.resolve());

    expect(await listAsync("site-2.example")).toBeNull();
  });

  it("registers the nine built tools with Noldova Desktop's registry, and withdraws them when it deactivates", async () => {
    const context: BrowserContext = new BrowserContext();
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(context);

    expect(context.tools.openSession("conversation-1", {}).listTools().map(t => t.name))
      .toEqual(["browser_navigate", "browser_snapshot", "browser_click", "browser_type", "browser_press_key", "browser_screenshot", "browser_console",
        "browser_wait_for", "browser_tabs"]);

    await part.deactivateAsync();

    expect(context.tools.openSession("conversation-2", {}).listTools()).toEqual([]);
  });

  it("publishes an agent's control of a page to every window through its declared event, one control across its calls, and withdraws the event when it deactivates", async () => {
    const context: BrowserContext = new BrowserContext(pageViews("page-1"));
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(context);
    const session: ToolSession = context.tools.openSession("conversation-1", { page: "page-1", profileKey: "workspace-1", agentName: "Scout" });

    await session.callAsync("browser_snapshot", {});
    await session.callAsync("browser_snapshot", {});

    const events: JsonValue[] = context.events.get(BrowserEvents.pageActivity) ?? [];
    expect(events.map(t => JsonShapes.isObject(t) ? [t["instance"], t["state"]] : null))
      .toEqual([["page-1", "Acting"], ["page-1", "Idle"], ["page-1", "Acting"], ["page-1", "Idle"]]);
    expect(new Set(events.map(t => JsonShapes.isObject(t) ? t["activity"] : null)).size).toBe(1);
    expect(await requestAsync(context, BrowserMethods.readActivities, null)).toEqual([expect.objectContaining({ instance: "page-1", state: "Idle" })]);
    await part.deactivateAsync();
    expect([...context.events.keys()]).toEqual([]);
  });

  it("ends an agent's control of a page when the window forgets the page, and when the agent's session ends", async () => {
    const first: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const second: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const context: BrowserContext = new BrowserContext(pageViews(first, second));
    await new RuntimePart().activateAsync(context);
    const firstSession: ToolSession = context.tools.openSession("conversation-1", { page: first, profileKey: "workspace-1", agentName: "Scout" });
    const secondSession: ToolSession = context.tools.openSession("conversation-2", { page: second, profileKey: "workspace-1", agentName: "Scout" });
    await firstSession.callAsync("browser_snapshot", {});
    await secondSession.callAsync("browser_snapshot", {});

    expect(await requestAsync(context, BrowserMethods.forgetPage, { instance: first })).toBeNull();
    secondSession.end();

    expect((context.events.get(BrowserEvents.pageActivity) ?? []).map(t => JsonShapes.isObject(t) ? [t["instance"], t["state"]] : null).slice(-2))
      .toEqual([[first, "Ended"], [second, "Ended"]]);
    expect(await requestAsync(context, BrowserMethods.readActivities, null)).toEqual([]);
  });

  it("stops a page's call from the window, refuses the session it was taken from until that session ends, and lets another session act", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const surface: ScriptedViews = pageViews(instance);
    const reading: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    surface.snapshot = () => {
      reading.resolve();
      return new Promise<JsonValue>(() => undefined);
    };
    const context: BrowserContext = new BrowserContext(surface);
    const bindings: JsonObject = { page: instance, profileKey: "workspace-1", agentName: "Scout" };
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const taken: ToolSession = context.tools.openSession("conversation-1", bindings);
    const waiting: Promise<unknown> = taken.callAsync("browser_snapshot", {});
    await reading.promise;
    expect(await requestAsync(context, BrowserMethods.readActivities, null)).toEqual([expect.objectContaining({ instance, agentName: "Scout", action: "Reading", state: "Acting" })]);

    expect(await requestAsync(context, BrowserMethods.stopPage, { instance, isTakingOver: true })).toBeNull();

    expect(await waiting).toMatchObject({ isFailure: true, code: "Stopped" });
    expect(await requestAsync(context, BrowserMethods.readActivities, null)).toEqual([]);
    expect(await taken.callAsync("browser_snapshot", {})).toMatchObject({ isFailure: true, code: "Unavailable", moduleCode: "browser.takenOver" });
    surface.snapshot = () => ScriptedViews.snapshotOf("Shop", []);
    expect(await context.tools.openSession("conversation-2", bindings).callAsync("browser_snapshot", {})).toMatchObject({ isFailure: false });
    expect(kitOf(create).stops.isTakenOver(instance, taken.id, taken.scope)).toBe(true);
    taken.end();
    expect(kitOf(create).stops.isTakenOver(instance, taken.id, taken.scope)).toBe(false);
  });

  it("keeps a page the person took over from the turn's other session once it opens again in another workspace, not from another agent, until the turn ends, fails or is stopped", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const bindings = (profileKey: string, agentName: string): JsonObject => ({ page: instance, profileKey, agentName });
    const endings: readonly ((context: BrowserContext, turn: ToolSession) => Promise<void>)[] = [
      async (_context, turn) => turn.end(),
      async (_context, turn) => {
        expect(await turn.callAsync("browser_click", { element: "gone" })).toMatchObject({ isFailure: true });
        turn.end();
      },
      async (context, turn) => {
        context.tools.stopSession(turn.id, "The person stopped the turn.");
        turn.end();
      }];
    for (const endAsync of endings) {
      const surface: ScriptedViews = pageViews(instance);
      surface.profileKeys.set("view-1", "workspace-1");
      const context: BrowserContext = new BrowserContext(surface);
      await new RuntimePart().activateAsync(context);
      const first: ToolSession = context.tools.openSession("chat-1/scout", bindings("workspace-1", "Scout"));
      await first.callAsync("browser_snapshot", {});
      await requestAsync(context, BrowserMethods.stopPage, { instance, isTakingOver: true });
      surface.close("view-1");
      await requestAsync(context, BrowserMethods.forgetPage, { instance });
      surface.instances.set("view-3", instance);
      surface.open("view-3", "workspace-2");

      const second: ToolSession = context.tools.openSession("chat-1/scout", bindings("workspace-2", "Scout"));
      const refused: unknown = await second.callAsync("browser_snapshot", {});
      const other: unknown = await context.tools.openSession("chat-1/dana", bindings("workspace-2", "Dana")).callAsync("browser_snapshot", {});
      await endAsync(context, first);
      second.end();
      const next: unknown = await context.tools.openSession("chat-1/scout", bindings("workspace-2", "Scout")).callAsync("browser_snapshot", {});

      expect(refused).toMatchObject({ isFailure: true, code: "Unavailable", moduleCode: "browser.takenOver" });
      expect([other, next]).toEqual([expect.objectContaining({ isFailure: false }), expect.objectContaining({ isFailure: false })]);
    }
  });

  it("withdraws what it registered when the registry already holds one of its tools, and follows no view", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const context: BrowserContext = new BrowserContext(surface);
    context.tools.register(ToolDescriptors.snapshot, { handleAsync: async () => ToolResults.text("tree", PAGE) });

    await expect(new RuntimePart().activateAsync(context)).rejects.toBeInstanceOf(ToolRegisteredException);

    expect([context.tools.openSession("conversation-1", {}).listTools().map(t => t.name), [...context.events.keys()]]).toEqual([["browser_snapshot"], []]);
    expect(surface.viewListenerCount).toBe(0);
  });

  it("declares the allowed origins', the pages' and the held tabs' migrations in the order they shipped, each new one after them", () => {
    expect(new RuntimePart().migrations.map(t => t.id)).toEqual(["create-allowed-origins", "create-pages", "add-page-agent", "drop-starred-allowed-origins", "add-page-image",
      "create-held-pages", "create-bookmarks", "mark-favorites", "add-page-title", "create-asking-pages", "create-last-tab", "add-last-tab-time", "create-unseen-tabs",
      "add-last-tab-opener", "add-page-led", "add-last-tab-led"]);
  });

  it("keeps a page's record, which a later run reads, until the window forgets it", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf([]));
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(context);
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";

    expect(await requestAsync(context, BrowserMethods.readPage, { instance })).toBeNull();
    expect(await requestAsync(context, BrowserMethods.rememberPage, { instance, profileKey: "workspace-1", url: "https://docs.example.com/pricing" })).toBeNull();
    await part.deactivateAsync();
    const later: BrowserContext = new BrowserContext(viewsOf([]), context.database);
    await new RuntimePart().activateAsync(later);

    expect(await requestAsync(later, BrowserMethods.readPage, { instance })).toEqual({ instance, profileKey: "workspace-1", url: "https://docs.example.com/pricing" });
    expect(await requestAsync(later, BrowserMethods.forgetPage, { instance })).toBeNull();
    expect(await requestAsync(later, BrowserMethods.readPage, { instance })).toBeNull();
  });

  it("claims a page for one window at a time, checking and holding in one step, until that window forgets it or closes, or its connection goes, and a later run holds none", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf([]));
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(context);
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const other: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const record = { instance, profileKey: "workspace-1", url: "https://docs.example.com/" };
    const claim = (window: number, connection: number = 1, page: string = instance): Promise<JsonValue> =>
      requestAsync(context, BrowserMethods.claimPage, { instance: page }, ShellClients.mainProcess, window, connection);
    const refused = { agentName: null, isClaimed: false, isHere: false, record: null };

    await requestAsync(context, BrowserMethods.rememberPage, record, ShellClients.mainProcess, 1);
    expect([await claim(2), await claim(1, 2), await claim(1)]).toEqual([refused, refused, { agentName: null, isClaimed: true, isHere: true, record }]);
    await context.close(new ClientClosure(1, 2));
    await context.close(new ClientClosure(2, null));
    expect(await claim(2)).toEqual(refused);
    await context.close(new ClientClosure(1, 1));
    expect(await claim(2)).toEqual({ agentName: null, isClaimed: true, isHere: false, record });

    const both: readonly JsonValue[] = await Promise.all([claim(3, 1, other), claim(4, 1, other)]);
    expect(both).toEqual([{ agentName: null, isClaimed: true, isHere: false, record: null }, refused]);
    await context.close(new ClientClosure(1, null));
    expect(await claim(4, 1, other)).toEqual({ agentName: null, isClaimed: true, isHere: false, record: null });

    await part.deactivateAsync();
    const later: BrowserContext = new BrowserContext(viewsOf([]), context.database);
    await new RuntimePart().activateAsync(later);
    expect(await requestAsync(later, BrowserMethods.claimPage, { instance }, ShellClients.mainProcess, 9)).toEqual({ agentName: null, isClaimed: true, isHere: false, record });
  });

  it("holds the pages a window reports open, shown or not, leaves a page another window has to it, and keeps its record from that other window", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf([]));
    await new RuntimePart().activateAsync(context);
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const other: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const from = (window: number, method: string, payload: JsonValue): Promise<JsonValue> => requestAsync(context, method, payload, ShellClients.mainProcess, window);
    const isClaimed = async (window: number, page: string = instance): Promise<JsonValue | undefined> => {
      const answer: JsonValue = await from(window, BrowserMethods.claimPage, { instance: page });
      return JsonShapes.isObject(answer) ? answer["isClaimed"] : undefined;
    };

    expect(await from(1, BrowserMethods.holdPages, { instances: [instance, other] })).toEqual({ agents: [], refused: [] });
    expect(await from(2, BrowserMethods.holdPages, { instances: [other, instance] })).toEqual({ agents: [], refused: [other, instance] });
    expect([await isClaimed(2), await isClaimed(2, other), await isClaimed(1)]).toEqual([false, false, true]);

    await from(2, BrowserMethods.rememberPage, { instance, profileKey: "workspace-2", url: "https://status.example.com/" });
    expect(await from(1, BrowserMethods.readPage, { instance })).toBeNull();
    await from(1, BrowserMethods.rememberPage, { instance, profileKey: "workspace-1", url: "https://docs.example.com/" });
    await from(2, BrowserMethods.forgetPage, { instance });
    expect([await from(1, BrowserMethods.readPage, { instance }), await isClaimed(2)])
      .toEqual([{ instance, profileKey: "workspace-1", url: "https://docs.example.com/" }, false]);

    await from(1, BrowserMethods.forgetPage, { instance });
    expect([await from(1, BrowserMethods.readPage, { instance }), await from(2, BrowserMethods.claimPage, { instance })])
      .toEqual([null, { agentName: null, isClaimed: true, isHere: false, record: null }]);
    expect(await from(1, BrowserMethods.holdPages, { instances: [] })).toEqual({ agents: [], refused: [] });
  });

  it("records on a page's record the agent whose call acts on it, and gives it with the page to a window that claims it or reports it open", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const second: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const unacted: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
    const context: BrowserContext = new BrowserContext(pageViews(instance, second));
    await new RuntimePart().activateAsync(context);
    const record = { instance, profileKey: "workspace-1", url: "https://docs.example.com/" };
    for (const page of [instance, second, unacted])
      await requestAsync(context, BrowserMethods.rememberPage, { ...record, instance: page });

    expect(await context.tools.openSession("conversation-1", { page: instance, profileKey: "workspace-1", agentName: "Scout" }).callAsync("browser_snapshot", {}))
      .toMatchObject({ isFailure: false });
    expect(await context.tools.openSession("conversation-2", { page: second, profileKey: "workspace-1", agentName: "Helper" }).callAsync("browser_snapshot", {}))
      .toMatchObject({ isFailure: false });
    await requestAsync(context, BrowserMethods.rememberPage, { ...record, url: "https://docs.example.com/pricing" });

    expect(await requestAsync(context, BrowserMethods.claimPage, { instance }))
      .toEqual({ agentName: "Scout", isClaimed: true, isHere: true, record: { ...record, url: "https://docs.example.com/pricing" } });
    expect(await requestAsync(context, BrowserMethods.holdPages, { instances: [second, instance, unacted] }))
      .toEqual({ agents: [{ agentName: "Helper", instance: second }, { agentName: "Scout", instance }], refused: [] });
    expect(await requestAsync(context, BrowserMethods.holdPages, { instances: [instance] }, ShellClients.mainProcess, 2)).toEqual({ agents: [], refused: [instance] });
  });

  it("refuses a session an app bound to the links workspace, the person's own browsing, even on a link's page open there", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const views: ScriptedViews = pageViews(instance);
    views.profileKeys.set("view-1", "links");
    const context: BrowserContext = new BrowserContext(views);
    await new RuntimePart().activateAsync(context);

    expect(await context.tools.openSession("conversation-1", { page: instance, profileKey: "links", agentName: "Scout" }).callAsync("browser_snapshot", {}))
      .toMatchObject({ isFailure: true, code: "Unavailable", moduleCode: "browser.unbound" });
    expect(views.calls.map(t => t.method)).not.toContain("Accessibility.getFullAXTree");
  });

  it("logs an agent it fails to record, and the call goes on", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const context: BrowserContext = new BrowserContext(pageViews(instance));
    context.database.run("INSERT INTO asking_pages (instance) VALUES (?)", instance);
    await new RuntimePart().activateAsync(context);
    context.database.failNext("run", new CodedError("The disk is full.", "ERR_SQLITE_ERROR"));

    const result: unknown = await context.tools.openSession("conversation-1", { page: instance, profileKey: "workspace-1", agentName: "Scout" }).callAsync("browser_snapshot", {});

    expect([result, writtenTo(context.log)])
      .toEqual([expect.objectContaining({ isFailure: false }), ["The agent of a page wasn't recorded, so a window may not count it after a restart: Error: The disk is full."]]);
  });

  it("refuses an agent's call in a tab it can't mark as one an agent has controlled, and takes the next one once it can", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const context: BrowserContext = new BrowserContext(pageViews(instance));
    await new RuntimePart().activateAsync(context);
    const session = context.tools.openSession("conversation-1", { page: instance, profileKey: "workspace-1", agentName: "Scout" });
    context.database.failNext("run", new CodedError("The disk is full.", "ERR_SQLITE_ERROR"));

    const results: readonly unknown[] = [await session.callAsync("browser_snapshot", {}), await session.callAsync("browser_snapshot", {})];

    expect(results).toMatchObject([{ isFailure: true }, { isFailure: false }]);
    expect(context.database.readAll("SELECT instance FROM asking_pages").map(t => t["instance"])).toEqual([instance]);
  });

  it("fails the call, logging nothing, when recording its agent fails with a bug rather than the database's failure", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const context: BrowserContext = new BrowserContext(pageViews(instance));
    context.database.run("INSERT INTO asking_pages (instance) VALUES (?)", instance);
    await new RuntimePart().activateAsync(context);
    context.database.failNext("run", new TypeError("The store broke."));

    const result: unknown = await context.tools.openSession("conversation-1", { page: instance, profileKey: "workspace-1", agentName: "Scout" }).callAsync("browser_snapshot", {});

    expect([result, writtenTo(context.log)]).toEqual([expect.objectContaining({ isFailure: true }), []]);
  });

  it("lets go of a page the asking window has, keeping its record, and leaves a page another window has to it", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf([]));
    await new RuntimePart().activateAsync(context);
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const record = { instance, profileKey: "workspace-1", url: "https://docs.example.com/" };
    const from = (window: number, method: string, payload: JsonValue): Promise<JsonValue> => requestAsync(context, method, payload, ShellClients.mainProcess, window);

    await from(1, BrowserMethods.rememberPage, record);
    expect(await from(2, BrowserMethods.letGoPage, { instance })).toBeNull();
    expect(await from(2, BrowserMethods.claimPage, { instance })).toEqual({ agentName: null, isClaimed: false, isHere: false, record: null });
    expect(await from(1, BrowserMethods.letGoPage, { instance })).toBeNull();
    expect(await from(2, BrowserMethods.claimPage, { instance })).toEqual({ agentName: null, isClaimed: true, isHere: false, record });
  });

  it("lets another window take a page whose tab is about to move, with its record, keeps it here until then, and leaves another window's page alone", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf([]));
    await new RuntimePart().activateAsync(context);
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const empty: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const record = { instance, profileKey: "workspace-1", url: "https://docs.example.com/" };
    const from = (window: number, method: string, payload: JsonValue): Promise<JsonValue> => requestAsync(context, method, payload, ShellClients.mainProcess, window);
    await from(1, BrowserMethods.rememberPage, record);
    await from(1, BrowserMethods.claimPage, { instance: empty });

    await from(2, BrowserMethods.leavePage, { ...record, url: "" });
    const refused: JsonValue = await from(2, BrowserMethods.claimPage, { instance });
    const left: readonly JsonValue[] = [await from(1, BrowserMethods.leavePage, { ...record, url: "" }), await from(1, BrowserMethods.leavePage, { instance: empty, profileKey: "links", url: "" })];
    const stayed: JsonValue = await from(1, BrowserMethods.claimPage, { instance });
    const moved: readonly JsonValue[] = [await from(2, BrowserMethods.claimPage, { instance }), await from(2, BrowserMethods.claimPage, { instance: empty })];

    expect([refused, left, stayed, moved, await from(1, BrowserMethods.claimPage, { instance })]).toEqual([
      { agentName: null, isClaimed: false, isHere: false, record: null }, [null, null],
      { agentName: null, isClaimed: true, isHere: true, record },
      [{ agentName: null, isClaimed: true, isHere: false, record }, { agentName: null, isClaimed: true, isHere: false, record: { instance: empty, profileKey: "links", url: "" } }],
      { agentName: null, isClaimed: false, isHere: false, record: null }
    ]);
  });

  it("clears what a workspace's sites saved and its tabs' icons, and keeps what the person answered the sites", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);

    const instance = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const record = { instance, profileKey: "workspace-1", url: "https://docs.example.com/" };
    const image = "data:image/png;base64,iVBORw0KGgo=";
    const other = { ...record, instance: "6ba7b810-9dad-11d1-80b4-00c04fd430c8", profileKey: "workspace-2", image };
    await requestAsync(context, BrowserMethods.rememberPage, { ...record, image });
    await requestAsync(context, BrowserMethods.rememberPage, other);
    expect(await requestAsync(context, BrowserMethods.clearBrowsingData, { profileKey: "workspace-1", part: "SiteData", since: null })).toBeNull();
    expect([surface.clearedProfiles, surface.keptAnswers]).toEqual([["workspace-1"], ["workspace-1"]]);
    expect(context.events.get(BrowserEvents.iconsCleared)).toEqual(["workspace-1"]);
    expect(await requestAsync(context, BrowserMethods.readPage, { instance })).toEqual(record);
    expect(await requestAsync(context, BrowserMethods.readPage, { instance: other.instance })).toEqual(other);
  });

  it.each([["workspace-1", "Answers", WebViewDataKind.Permissions], ["links", "Answers", WebViewDataKind.Permissions], ["workspace-1", "SavedFiles", WebViewDataKind.SavedFiles],
    ["links", "SavedFiles", WebViewDataKind.SavedFiles]])("clears of %s only the part %s, and keeps the tabs' icons", async (profileKey, part, kind) => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const clears: unknown[] = [];
    surface.webViews.answer("clearProfileAsync", (...t: readonly unknown[]) => {
      clears.push(t);
      return Promise.resolve();
    });
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);
    const record = { instance: "0f8fad5b-d9cb-469f-a165-70867728950e", profileKey, url: "https://docs.example.com/", image: "data:image/png;base64,iVBORw0KGgo=" };
    await requestAsync(context, BrowserMethods.rememberPage, record);

    expect(await requestAsync(context, BrowserMethods.clearBrowsingData, { profileKey, part, since: null })).toBeNull();

    expect([clears, context.events.get(BrowserEvents.iconsCleared) ?? []]).toEqual([[[profileKey, [kind]]], []]);
    expect(await requestAsync(context, BrowserMethods.readPage, { instance: record.instance })).toEqual(record);
  });

  it("says in a notification what wasn't cleared once a window asks for it, and nothing before", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    surface.webViews.answer("clearProfileAsync", () => Promise.reject(new Error("The profile wasn't cleared.")));
    const context: BrowserContext = new BrowserContext(surface);
    const posted: string[] = [];
    context.answer("postNotification", post => {
      posted.push(post.title);
      return new NotificationHandle("n-1", () => true, () => undefined);
    });
    await new RuntimePart().activateAsync(context);
    const payload = { profileKey: "links", part: "Answers", since: null };

    await expect(requestAsync(context, BrowserMethods.clearBrowsingData, payload)).rejects.toThrow("The profile wasn't cleared.");
    const before: readonly string[] = [...posted];
    expect(await requestAsync(context, BrowserMethods.sayNotCleared, payload)).toBeNull();

    expect([before, posted]).toEqual([[], ["Not cleared: Your answers to sites."]]);
  });

  it("answers that something of a workspace's site data is left when only what goes after it failed, logs why, and says it when asked", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf(["view-1"]));
    const posted: (string | null)[] = [];
    context.answer("postNotification", post => {
      posted.push(post.key);
      return new NotificationHandle("n-1", () => true, () => undefined);
    });
    await new RuntimePart().activateAsync(context);
    const payload = { profileKey: "workspace-1", part: "SiteData", since: null };
    context.database.failNext("run", new CodedError("The disk is full.", "ERR_SQLITE_ERROR"));

    expect(await requestAsync(context, BrowserMethods.clearBrowsingData, payload)).toEqual({ part: "SiteData" });
    expect(writtenTo(context.log)).toContainEqual(expect.stringMatching(/^Clearing the browsing data left something that goes after SiteData: .*The disk is full\.$/u));
    await requestAsync(context, BrowserMethods.sayNotCleared, payload);

    expect(posted).toEqual(["SiteData workspace-1"]);
  });

  it("refuses the page and browsing-data requests from the command line, a module's own entry or no window, and keeps or clears nothing", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const requests: readonly MethodRequest[] = [
      new MethodRequest(BrowserMethods.rememberPage, { instance, profileKey: "workspace-1", url: "" }),
      new MethodRequest(BrowserMethods.readPage, { instance }),
      new MethodRequest(BrowserMethods.forgetPage, { instance }),
      new MethodRequest(BrowserMethods.clearBrowsingData, { profileKey: "workspace-1", part: "SiteData", since: null }),
      new MethodRequest(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: null }),
      new MethodRequest(BrowserMethods.sayNotCleared, { profileKey: "workspace-1", part: "SiteData", since: null }),
      new MethodRequest(BrowserMethods.stopPage, { instance, isTakingOver: true }),
      new MethodRequest(BrowserMethods.readActivities, null),
      new MethodRequest(BrowserMethods.claimPage, { instance }),
      new MethodRequest(BrowserMethods.holdPages, { instances: [instance] }),
      new MethodRequest(BrowserMethods.letGoPage, { instance }),
      new MethodRequest(BrowserMethods.leavePage, { instance, profileKey: "workspace-1", url: "" }),
      new MethodRequest(BrowserMethods.passTypedRedirect, { instance, profileKey: "workspace-1", url: "https://example.com/" }),
      new MethodRequest(BrowserMethods.endTypedRedirects, { instance }),
      new MethodRequest(BrowserMethods.readyPage, { instance }),
      new MethodRequest(BrowserMethods.openFromPage, { instance, opener: instance }),
      new MethodRequest(BrowserMethods.sharePage, { instance, session: "session-1", agentName: "Scout" }),
      new MethodRequest(BrowserMethods.stopSharing, { instance }),
      new MethodRequest(BrowserMethods.readShares, null),
      new MethodRequest(BrowserMethods.readListedPages, null),
      new MethodRequest(BrowserMethods.resumePage, { instance }),
      new MethodRequest(BrowserMethods.readTargetShares, null),
      new MethodRequest(BrowserMethods.sharePageWithTarget, null),
      new MethodRequest(BrowserMethods.stopTargetShare, null),
      new MethodRequest(BrowserMethods.readHistory, { text: "", before: null }),
      new MethodRequest(BrowserMethods.suggestVisits, { text: "a", before: null }),
      new MethodRequest(BrowserMethods.removeVisit, { id: 1 }),
      new MethodRequest(BrowserMethods.removeSiteVisits, { host: "example.com" }),
      new MethodRequest(BrowserMethods.clearHistory, null),
      new MethodRequest(BrowserMethods.settleRemovals, null)
    ];

    for (const { method, payload } of requests) {
      for (const { client, window } of REFUSED_ORIGINS) {
        const refusal: unknown = await requestAsync(context, method, payload, client, window).catch((error: unknown) => error);
        expect(refusal, `${method} ${client}`).toBeInstanceOf(MethodFailureException);
        expect(refusal, `${method} ${client}`).toMatchObject({ failure: { code: FailureCode.Unauthorized } });
      }
    }
    expect([new DatabasePageStore(context.database).read(instance), surface.clearedProfiles]).toEqual([null, []]);
  });

  it("fails page and browsing-data requests that aren't ones", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf([]));
    await new RuntimePart().activateAsync(context);

    const failures: readonly MalformedRequestCase[] = [
      ...[BrowserMethods.readPage, BrowserMethods.forgetPage, BrowserMethods.claimPage, BrowserMethods.letGoPage, BrowserMethods.endTypedRedirects, BrowserMethods.readyPage,
        BrowserMethods.resumePage]
        .map(t => new MalformedRequestCase(t, PageInstanceInvalidException)),
      ...[BrowserMethods.rememberPage, BrowserMethods.leavePage, BrowserMethods.stopPage, BrowserMethods.passTypedRedirect, BrowserMethods.clearBrowsingData, BrowserMethods.holdPages, BrowserMethods.openFromPage]
        .map(t => new MalformedRequestCase(t, WindowRequestUnreadException))
    ];
    for (const { method, failure } of failures)
      await expect(requestAsync(context, method, { instance: "page" }), method).rejects.toThrow(failure);
  });

  it("fails the app's name when the build has no product file", async () => {
    using product: ProductFile = new ProductFile();
    const context: BrowserContext = new BrowserContext(viewsOf([]));
    vi.spyOn(ProductInfo, "current", "get").mockImplementation(() => ProductInfo.read(product.missing));
    await new RuntimePart().activateAsync(context);

    await expect(requestAsync(context, BrowserMethods.readAppName, null)).rejects.toThrow(ProductFileException);
  });

  it("gives the app's name, as its build's product file names it, to any client", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf([]));
    await new RuntimePart().activateAsync(context);

    expect(await requestAsync(context, BrowserMethods.readAppName, null)).toBe(ProductFile.NAME);
    expect(await requestAsync(context, BrowserMethods.readAppName, null, "cli", null)).toBe(ProductFile.NAME);
  });

  it("marks as no longer controlled each view it lists as it activates or hears open, but one an agent's control holds, which it marks until the control ends", async () => {
    const surface: ScriptedViews = pageViews("page-1", "page-2");
    const marks: ControlMark[] = [];
    surface.webViews.answer("setControlledAsync", (viewId, isControlled) => {
      marks.push(new ControlMark(viewId, isControlled));
      return Promise.resolve();
    });
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);
    const session: ToolSession = context.tools.openSession("conversation-1", { page: "page-1", profileKey: "workspace-1", agentName: "Scout" });

    await session.callAsync("browser_snapshot", {});
    surface.open("view-1", "workspace-1");
    surface.open("view-3", "workspace-1");
    session.end();

    expect(marks).toEqual([new ControlMark("view-1", false), new ControlMark("view-2", false), new ControlMark("view-1", true), new ControlMark("view-3", false),
      new ControlMark("view-1", false)]);
  });

  it("gives a view that opens its workspace's origins, as the module's database keeps them", async () => {
    const surface: ScriptedViews = viewsOf([]);
    await partOf().part.activateAsync(new BrowserContext(surface, await databaseWithAsync("workspace-1", ["https://kept.example"])));

    const allowed: Promise<readonly string[]> = surface.allowedAsync("view-1");
    surface.open("view-1", "workspace-1");

    expect(await allowed).toEqual(["https://kept.example"]);
  });

  it("gives the views already open when it activates their workspace's origins", async () => {
    const surface: ScriptedViews = viewsOf(["view-1", "view-2"]);
    surface.profileKeys.set("view-2", "workspace-2");
    const allowed: Promise<(readonly string[])[]> = Promise.all(["view-1", "view-2"].map(t => surface.allowedAsync(t)));
    await partOf().part.activateAsync(new BrowserContext(surface, await databaseWithAsync("workspace-2", ["https://kept.example"])));

    expect(await allowed).toEqual([[], ["https://kept.example"]]);
  });

  it("answers the window's word on a page only once the page's views have their workspace's origins, and null", async () => {
    const surface: ScriptedViews = viewsOf(["view-1", "view-2"]);
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    surface.instances.set("view-1", instance);
    const context: BrowserContext = new BrowserContext(surface, await databaseWithAsync("workspace-1", ["https://kept.example"]));
    const given: Promise<(readonly string[])[]> = Promise.all(["view-1", "view-2"].map(t => surface.allowedAsync(t)));
    await new RuntimePart().activateAsync(context);
    await given;
    surface.allowedOrigins.clear();
    const held: (() => void)[] = [];
    const holding: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    surface.allowing = () => new Promise<void>(resolve => {
      held.push(resolve);
      holding.resolve();
    });
    const answers: JsonValue[] = [];

    const answered: Promise<void> = requestAsync(context, BrowserMethods.readyPage, { instance }).then(t => void answers.push(t));
    await holding.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    const before: JsonValue[] = [...answers];
    held.forEach(t => t());
    await answered;

    expect([before, answers, Object.fromEntries(surface.allowedOrigins), writtenTo(context.log)]).toEqual([[], [null], { "view-1": ["https://kept.example"] }, []]);
  });

  it("answers the window's word on a page only once the module knows its view's main frame, so it follows the page's first load", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const surface: ScriptedViews = pageViews(instance);
    const tree: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    surface.answerWith("Page.getFrameTree", () => tree.promise);
    const context: BrowserContext = new BrowserContext(surface);
    const given: Promise<readonly string[]> = surface.allowedAsync("view-1");
    await new RuntimePart().activateAsync(context);
    await given;
    const answers: JsonValue[] = [];

    const answered: Promise<void> = requestAsync(context, BrowserMethods.readyPage, { instance }).then(t => void answers.push(t));
    await new Promise<void>(resolve => setImmediate(resolve));
    const before: JsonValue[] = [...answers];
    tree.resolve(FRAME);
    await answered;

    expect([before, answers]).toEqual([[], [null]]);
  });

  it("answers the window's word on a page whose view refuses its frame tree, so its first load doesn't wait for the limit", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const surface: ScriptedViews = viewsOf(["view-1"]);
    surface.instances.set("view-1", instance);
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);

    const answer: JsonValue = await requestAsync(context, BrowserMethods.readyPage, { instance });

    expect([answer, surface.calls.some(t => t.method === "Page.getFrameTree")]).toEqual([null, true]);
  });

  it("answers null and logs the window's word on a page with no open view, giving no view origins", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const context: BrowserContext = new BrowserContext(surface, await databaseWithAsync("workspace-1", ["https://kept.example"]));
    const given: Promise<readonly string[]> = surface.allowedAsync("view-1");
    await new RuntimePart().activateAsync(context);
    await given;
    surface.allowedOrigins.clear();

    expect(await requestAsync(context, BrowserMethods.readyPage, { instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7" })).toBeNull();
    expect([Object.fromEntries(surface.allowedOrigins), writtenTo(context.log)]).toEqual([{}, [
      "The window asked for the origins of page 7c9e6679-7425-40de-944b-e07fc1f90ae7, which has no open view, so its first address may be refused."
    ]]);
  });

  it("opens the person's tabs to any website as it activates and as one opens, and no agent's page", async () => {
    const surface: ScriptedViews = pageViews("0f8fad5b-d9cb-469f-a165-70867728950e", "7c9e6679-7425-40de-944b-e07fc1f90ae7");
    surface.profileKeys.set("view-1", "links");
    surface.instances.set("view-3", "4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a");
    const given: Promise<unknown> = Promise.all(["view-1", "view-2", "view-3"].map(t => surface.allowedAsync(t)));
    await new RuntimePart().activateAsync(new BrowserContext(surface));

    surface.open("view-3", "links");
    await given;

    expect([...surface.publicViews].sort()).toEqual(["view-1", "view-3"]);
  });

  it("keeps a page the window opens from a tab an agent acts on to the allowed sites, and opens it to any once the person takes that tab over", async () => {
    const opener: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const instance: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
    const surface: ScriptedViews = pageViews(opener, instance);
    surface.profileKeys.set("view-1", "links").set("view-2", "links");
    const context: BrowserContext = new BrowserContext(surface);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    const given: Promise<unknown> = Promise.all(["view-1", "view-2"].map(t => surface.allowedAsync(t)));
    await new RuntimePart().activateAsync(context);
    await given;
    const { origins, stops }: ToolKit = kitOf(create);
    const control = stops.begin(new SessionPage("view-1", opener, "links", "Scout", true), "session-1", "conversation-1", PageAction.Clicking, new AbortController().signal);
    await origins.holdAsync(opener, "view-1", "links");
    stops.finish(control);

    const answer: JsonValue = await requestAsync(context, BrowserMethods.openFromPage, { instance, opener });
    await requestAsync(context, BrowserMethods.readyPage, { instance });
    const held: string[] = [...surface.publicViews];
    const opened: Promise<unknown> = Promise.all(["view-1", "view-2"].map(t => surface.allowedAsync(t)));
    await requestAsync(context, BrowserMethods.stopPage, { instance: opener, isTakingOver: true });
    await opened;

    expect([answer, held, [...surface.publicViews].sort()]).toEqual([true, [], ["view-1", "view-2"]]);
  });

  it("asks the person again in a tab opened from one an agent has controlled, also after they took that one over, until the tab is gone, and in no other", async () => {
    const opener: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const instance: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
    const other: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const context: BrowserContext = new BrowserContext(pageViews(opener, instance));
    new DatabaseAskingStore(context.database).add(opener);
    await new RuntimePart().activateAsync(context);

    await requestAsync(context, BrowserMethods.stopPage, { instance: opener, isTakingOver: true });
    await requestAsync(context, BrowserMethods.openFromPage, { instance, opener });
    await requestAsync(context, BrowserMethods.openFromPage, { instance: "9b2d4f6a-1c3e-4a5b-8d7f-0e1f2a3b4c5d", opener: other });
    const marked: JsonValue = await requestAsync(context, BrowserMethods.readListedPages, null);
    await requestAsync(context, BrowserMethods.forgetPage, { instance: opener });

    expect(marked).toMatchObject({ asking: [opener, instance] });
    expect(await requestAsync(context, BrowserMethods.readListedPages, null)).toMatchObject({ asking: [instance] });
  });

  it("lets the site of a link the person pressed join its page's workspace, and nothing of a local link or of a view that isn't open", async () => {
    const surface: ScriptedViews = pageViews("0f8fad5b-d9cb-469f-a165-70867728950e");
    surface.profileKeys.set("view-1", "links");
    const context: BrowserContext = new BrowserContext(surface);
    const given: Promise<readonly string[]> = surface.allowedAsync("view-1");
    await new RuntimePart().activateAsync(context);
    await given;
    const joined: Promise<readonly string[]> = surface.allowedAsync("view-1");

    surface.emitViewEvent("view-9", WebViewEventKind.LinkPressed, { address: "https://closed.example/" });
    surface.emitViewEvent("view-1", WebViewEventKind.LinkPressed, { address: "http://192.168.1.2/" });
    surface.emitViewEvent("view-1", WebViewEventKind.LinkPressed, { address: "https://shop.example/cart" });

    expect([await joined, writtenTo(context.log)]).toEqual([["https://shop.example"], []]);
  });

  it("logs the site of a pressed link that can't join", async () => {
    const surface: ScriptedViews = pageViews("0f8fad5b-d9cb-469f-a165-70867728950e");
    const context: BrowserContext = new BrowserContext(surface);
    const given: Promise<readonly string[]> = surface.allowedAsync("view-1");
    await new RuntimePart().activateAsync(context);
    await given;
    context.database.run("DROP TABLE allowed_origins");
    const written: Promise<readonly string[]> = linesAsync(context.log, 1);

    surface.emitViewEvent("view-1", WebViewEventKind.LinkPressed, { address: "https://shop.example/" });

    expect(await written).toEqual([expect.stringMatching(/^The site of a link the person pressed in view view-1 wasn't allowed: Error: no such table: allowed_origins/u)]);
  });

  it("answers Left to a typed address whose pane's page an agent's call that can move it started on after its origin was kept", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const surface: ScriptedViews = pageViews(instance);
    const context: BrowserContext = new BrowserContext(surface);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    const given: Promise<readonly string[]> = surface.allowedAsync("view-1");
    await new RuntimePart().activateAsync(context);
    await given;
    const session: ToolSession = context.tools.openSession("conversation-1", { page: instance, profileKey: "workspace-1", agentName: "Scout" });
    const holding: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const held: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    surface.allowing = () => {
      surface.allowing = async () => undefined;
      holding.resolve();
      return held.promise;
    };

    const answer: Promise<JsonValue> = typeAsync(context, { profileKey: "workspace-1", url: "https://one.example/", instance });
    await holding.promise;
    const moving: Promise<unknown> = session.callAsync("browser_navigate", { url: "https://two.example/" });
    await vi.waitFor(() => expect(kitOf(create).stops.movesOn(instance)).toBe(1));
    held.resolve();
    const answered: JsonValue = await answer;
    await requestAsync(context, BrowserMethods.stopPage, { instance, isTakingOver: false });
    await moving;

    expect([answered, await kitOf(create).origins.isAllowedAsync("workspace-1", "https://one.example")]).toEqual([{ kind: "Left" }, true]);
  });

  it("answers Left and keeps no origin for a typed address whose pane's page an agent's call that can move it started on while it waited for its turn", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const surface: ScriptedViews = pageViews(instance);
    const context: BrowserContext = new BrowserContext(surface);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    const given: Promise<readonly string[]> = surface.allowedAsync("view-1");
    await new RuntimePart().activateAsync(context);
    await given;
    const session: ToolSession = context.tools.openSession("conversation-1", { page: instance, profileKey: "workspace-1", agentName: "Scout" });
    const holding: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const held: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    surface.allowing = () => {
      surface.allowing = async () => undefined;
      holding.resolve();
      return held.promise;
    };

    const first: Promise<JsonValue> = typeAsync(context, { profileKey: "workspace-1", url: "https://zero.example/" });
    await holding.promise;
    const answer: Promise<JsonValue> = typeAsync(context, { profileKey: "workspace-1", url: "https://one.example/", instance });
    const moving: Promise<unknown> = session.callAsync("browser_navigate", { url: "https://two.example/" });
    await vi.waitFor(() => expect(kitOf(create).stops.movesOn(instance)).toBe(1));
    held.resolve();
    const answered: JsonValue[] = [await first, await answer];
    await requestAsync(context, BrowserMethods.stopPage, { instance, isTakingOver: false });
    await moving;

    expect([answered, await kitOf(create).origins.isAllowedAsync("workspace-1", "https://one.example")])
      .toEqual([[{ kind: "Allowed", origin: "https://zero.example" }, { kind: "Left" }], false]);
  });

  it("answers a typed address as before when the agent's calls only read the page, start after the answer or on another page, or the request names no page",
    async () => {
      const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
      const other: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
      const surface: ScriptedViews = pageViews(instance, other);
      const context: BrowserContext = new BrowserContext(surface);
      await new RuntimePart().activateAsync(context);
      const session: ToolSession = context.tools.openSession("conversation-1", { page: other, profileKey: "workspace-1", agentName: "Scout" });
      const reader: ToolSession = context.tools.openSession("conversation-2", { page: instance, profileKey: "workspace-1", agentName: "Helper" });
      const holding: PromiseWithResolvers<void> = Promise.withResolvers<void>();
      const held: PromiseWithResolvers<void> = Promise.withResolvers<void>();

      const first: JsonValue = await typeAsync(context, { profileKey: "workspace-1", url: "https://one.example/", instance: other });
      await session.callAsync("browser_snapshot", {});
      surface.allowing = () => {
        surface.allowing = async () => undefined;
        holding.resolve();
        return held.promise;
      };
      const answers: Promise<JsonValue[]> = Promise.all([
        typeAsync(context, { profileKey: "workspace-1", url: "https://two.example/", instance }),
        typeAsync(context, { profileKey: "workspace-1", url: "https://three.example/" })
      ]);
      await holding.promise;
      const calls: unknown[] = [await session.callAsync("browser_snapshot", {}), await reader.callAsync("browser_snapshot", {}), await reader.callAsync("browser_console", {})];
      held.resolve();

      expect([first, ...await answers, calls]).toEqual([
        { kind: "Allowed", origin: "https://one.example" }, { kind: "Allowed", origin: "https://two.example" }, { kind: "Allowed", origin: "https://three.example" },
        [expect.objectContaining({ isFailure: false }), expect.objectContaining({ isFailure: false }), expect.objectContaining({ isFailure: false })]
      ]);
    });

  it("answers a typed address: its origin joins the workspace's views and the database, which a later run reads", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const context: BrowserContext = new BrowserContext(surface);
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(context);

    expect(await typeAsync(context, { profileKey: "workspace-1", url: "https://docs.example.com/pricing" }))
      .toEqual({ kind: "Allowed", origin: "https://docs.example.com" });
    expect(surface.allowedOrigins.get("view-1")).toEqual(["https://docs.example.com"]);
    await part.deactivateAsync();

    const later: ScriptedViews = viewsOf([]);
    await new RuntimePart().activateAsync(new BrowserContext(later, context.database));
    const allowed: Promise<readonly string[]> = later.allowedAsync("view-2");
    later.open("view-2", "workspace-1");

    expect(await allowed).toEqual(["https://docs.example.com"]);
  });

  it("allows the sites on this computer or network that the settings name, and once the person changes them, the new ones alone, in every open view", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const context: BrowserContext = new BrowserContext(surface);
    context.settingValues.set("browser.localSites", "http://127.0.0.1:4173, not a site");
    await new RuntimePart().activateAsync(context);

    expect(await typeAsync(context, { profileKey: "workspace-1", url: "http://127.0.0.1:4173/form" })).toEqual({ kind: "Allowed", origin: "http://127.0.0.1:4173" });
    expect([surface.allowedOrigins.get("view-1"), await new DatabaseOriginStore(context.database).readAsync("workspace-1")]).toEqual([["http://127.0.0.1:4173"], []]);
    context.changeSetting("browser.localSites", "http://127.0.0.1:5000");

    expect(await typeAsync(context, { profileKey: "workspace-1", url: "http://127.0.0.1:5000/" })).toEqual({ kind: "Allowed", origin: "http://127.0.0.1:5000" });
    expect([surface.allowedOrigins.get("view-1"), await typeAsync(context, { profileKey: "workspace-1", url: "http://127.0.0.1:4173/form" }), writtenTo(context.log)]).toEqual([
      ["http://127.0.0.1:5000"], { kind: "Refused", reason: "Local" }, ["The sites on this computer or network ignore the entries that aren't a site's origin, at 2 in the list."]
    ]);
  });

  it("lets a page's view follow a typed address's redirect without keeping it, ends it on the window's word, and forgets it once the view closes", async () => {
    const surface: ScriptedViews = viewsOf(["view-1", "view-2"]);
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    surface.instances.set("view-1", instance);
    const context: BrowserContext = new BrowserContext(surface);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const pass = (): Promise<JsonValue> => requestAsync(context, BrowserMethods.passTypedRedirect, { instance, profileKey: "workspace-1", url: "https://www.example.com/" });

    expect(await pass()).toEqual({ kind: "Allowed", origin: "https://www.example.com" });
    expect([surface.allowedOrigins.get("view-1"), surface.allowedOrigins.get("view-2"), await new DatabaseOriginStore(context.database).readAsync("workspace-1")])
      .toEqual([["https://www.example.com"], [], []]);
    expect(await requestAsync(context, BrowserMethods.endTypedRedirects, { instance })).toBeNull();
    expect(surface.allowedOrigins.get("view-1")).toEqual([]);
    await pass();
    surface.close("view-1");

    expect(kitOf(create).origins.isPassing("view-1")).toBe(false);
  });

  it("answers a typed address it refuses with the reason, and keeps nothing", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf(["view-1"]));
    await new RuntimePart().activateAsync(context);

    expect(await typeAsync(context, { profileKey: "workspace-1", url: "file:///etc/hosts" })).toEqual({ kind: "Refused", reason: "NotWeb" });
    expect(await new DatabaseOriginStore(context.database).readAsync("workspace-1")).toEqual([]);
  });

  it("refuses a typed address from the command line, a module's own entry or no window, and keeps nothing", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);
    const request: JsonValue = { profileKey: "workspace-1", url: "https://docs.example.com/pricing" };

    for (const { client, window } of REFUSED_ORIGINS) {
      const refusal: unknown = await typeAsync(context, request, client, window).catch((error: unknown) => error);
      expect(refusal, client).toBeInstanceOf(MethodFailureException);
      expect(refusal, client).toMatchObject({ failure: { code: FailureCode.Unauthorized } });
    }
    expect(surface.allowedOrigins.get("view-1")).toEqual([]);
    expect(await new DatabaseOriginStore(context.database).readAsync("workspace-1")).toEqual([]);
  });

  it("fails a typed-address request that isn't one", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf(["view-1"]));
    await new RuntimePart().activateAsync(context);

    await expect(typeAsync(context, { profileKey: "workspace-1" })).rejects.toThrow(WindowRequestUnreadException);
  });

  it("withdraws its tools when the typed-address method is already registered", async () => {
    const context: BrowserContext = new BrowserContext();
    context.registerMethod(BrowserMethods.allowTypedAddress, { handleAsync: async () => null });

    await expect(new RuntimePart().activateAsync(context)).rejects.toBeInstanceOf(MethodRegisteredException);

    expect(context.tools.openSession("conversation-1", {}).listTools()).toEqual([]);
  });

  it("ignores the view events it doesn't follow", async () => {
    const surface: ScriptedViews = viewsOf([]);
    const context: BrowserContext = new BrowserContext(surface);
    await partOf().part.activateAsync(context);

    surface.emitViewEvent("view-1", WebViewEventKind.State, { address: "https://kept.example/", title: "Home", isLoading: false, canGoBack: false, canGoForward: false });
    const allowed: Promise<readonly string[]> = surface.allowedAsync("view-2");
    surface.open("view-2", "workspace-1");

    await allowed;
    expect([surface.allowedOrigins.has("view-1"), writtenTo(context.log)]).toEqual([false, []]);
  });

  it("logs the settings' new sites it couldn't give the open views", async () => {
    const context: BrowserContext = new BrowserContext(viewsOf(["view-1"]));
    context.database.run("DROP TABLE allowed_origins");
    await partOf().part.activateAsync(context);

    const written: Promise<readonly string[]> = linesAsync(context.log, 2);
    context.changeSetting("browser.localSites", "http://127.0.0.1:4173");

    expect(await written).toEqual([
      "The allowed origins of view view-1 weren't applied: Error: no such table: allowed_origins", "The sites on this computer or network weren't given to every open page: Error: no such table: allowed_origins"
    ]);
  });

  it("rethrows, logging nothing, a bug in giving the settings' new sites or a view's origins, rather than the main process's or the database's failure", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const context: BrowserContext = new BrowserContext(surface);
    const applied: Promise<readonly string[]> = surface.allowedAsync("view-1");
    await partOf().part.activateAsync(context);
    await applied;
    const settingsBug: TypeError = new TypeError("The settings' origins broke.");
    const viewBug: TypeError = new TypeError("The view's origins broke.");

    surface.webViews.answer("setAllowedOriginsAsync", () => Promise.reject(settingsBug));
    const fromSettings: Promise<unknown> = UnhandledRejections.nextAsync();
    context.changeSetting("browser.localSites", "http://127.0.0.1:4173");
    const settingsRejection: unknown = await fromSettings;
    surface.webViews.answer("setAllowedOriginsAsync", () => Promise.reject(viewBug));
    const fromView: Promise<unknown> = UnhandledRejections.nextAsync();
    surface.open("view-2", "workspace-1");

    expect([settingsRejection, await fromView, writtenTo(context.log)]).toEqual([settingsBug, viewBug, []]);
  });

  it("logs the settings' new sites and a view's origins it couldn't give when the main process fails the call or the part stops", async () => {
    const failures: readonly Error[] = [new WebViewFailureException(new WebViewFailure(WebViewFailureKind.ViewClosed)), new ModuleDeactivatedException("browser")];
    const logged: (readonly string[])[] = [];
    for (const failure of failures) {
      const surface: ScriptedViews = viewsOf(["view-1"]);
      const context: BrowserContext = new BrowserContext(surface);
      const applied: Promise<readonly string[]> = surface.allowedAsync("view-1");
      await partOf().part.activateAsync(context);
      await applied;
      surface.webViews.answer("setAllowedOriginsAsync", () => Promise.reject(failure));

      const fromSettings: Promise<readonly string[]> = linesAsync(context.log, 1);
      context.changeSetting("browser.localSites", "http://127.0.0.1:4173");
      await fromSettings;
      const fromView: Promise<readonly string[]> = linesAsync(context.log, 2);
      surface.open("view-2", "workspace-1");
      logged.push(await fromView);
    }

    expect(logged).toEqual(failures.map(t => [`The sites on this computer or network weren't given to every open page: ${String(t)}`,
      `The allowed origins of view view-2 weren't applied: ${String(t)}`]));
  });

  it("logs origins it couldn't give a view", async () => {
    const surface: ScriptedViews = viewsOf([]);
    const context: BrowserContext = new BrowserContext(surface);
    await partOf().part.activateAsync(context);
    context.database.run("DROP TABLE allowed_origins");

    const written: Promise<readonly string[]> = linesAsync(context.log, 1);
    surface.open("view-1", "workspace-1");

    expect(await written).toEqual(["The allowed origins of view view-1 weren't applied: Error: no such table: allowed_origins"]);
    expect(surface.allowedOrigins.size).toBe(0);
  });

  it("forgets a closed view's references and cursors, and only the references of a view that crashed or lost its profile", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const { part, states } = partOf();
    await part.activateAsync(new BrowserContext(surface));
    for (const kind of [WebViewEventKind.Crashed, WebViewEventKind.ProfileCleared]) {
      const id: string = states().issueReference("one", REFERENCE);
      states().writeCursor("one", "view-1", 5);

      surface.emitViewEvent("view-1", kind, kind === WebViewEventKind.ProfileCleared ? { profileKey: "workspace-1" } : {});

      expect(() => states().resolveReference("one", id, "view-1", "document"), kind).toThrow(StaleReferenceException);
      expect(states().readCursor("one", "view-1"), kind).toBe(5);
    }
    const id: string = states().issueReference("one", REFERENCE);

    surface.emitViewEvent("view-1", WebViewEventKind.Closed);

    expect(() => states().resolveReference("one", id, "view-1", "document")).toThrow(StaleReferenceException);
    expect(states().readCursor("one", "view-1")).toBe(0);
  });

  it("drops a closed view's Runtime tracker, console ring and navigations and stops hearing the view, and keeps another view's", async () => {
    const surface: ScriptedViews = viewsOf(["view-1", "view-2"]);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(new BrowserContext(surface));
    const kept: { consoles: ConsoleBuffers | null; domains: RuntimeDomains | null } = { consoles: kitOf(create).consoles, domains: kitOf(create).domains };
    const before: number = surface.protocolListenerCount;
    await kept.domains?.startAsync("view-1", "https://shop.test", t => surface.relay.sendAsync("view-1", t, {}, 1_000));
    kept.consoles?.start("view-2", "https://shop.test");
    surface.emitProtocolEvent("view-1", "Runtime.consoleAPICalled", { type: "log", args: [{ type: "string", value: "Cart loaded" }], timestamp: 0 });

    surface.emitViewEvent("view-1", WebViewEventKind.Closed);
    const listening: number = surface.protocolListenerCount - before;
    kept.consoles?.start("view-1", "https://shop.test");

    expect([listening, kept.consoles?.read("view-1", 0).next]).toEqual([-1, 0]);
  });

  it("follows the navigations of each view open at its start and of each view that opens later, from before any read", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(new BrowserContext(surface));
    surface.open("view-2", "workspace-1");
    const pending: boolean[] = ["view-1", "view-2"].map(view => {
      surface.emitProtocolEvent(view, "Page.frameNavigated", { frame: { id: `${view}-main`, url: "https://shop.test/" } });
      surface.emitProtocolEvent(view, "Page.frameStartedNavigating", { frameId: `${view}-main`, url: "https://shop.test/help", loaderId: "L2", navigationType: "differentDocument" });
      return kitOf(create).navigations.isPending(view);
    });

    expect(pending).toEqual([true, true]);
  });

  it.each([
    ["named", false, "https://shop.test/", true],
    ["blank", false, "about:blank", false],
    ["refused", true, "https://shop.test/", true]
  ])("tells the window after a restart whether an open view's page has to load again, by a frame tree that is %s, until a page shows", async (_, isRefused, url, isPending) => {
    const surface: ScriptedViews = pageViews();
    if (isRefused)
      surface.fail("Page.getFrameTree", new WebViewFailure(WebViewFailureKind.TimedOut));
    else
      surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L1", url, securityOrigin: "https://shop.test" } } });
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);
    const instance: string = crypto.randomUUID();
    surface.instances.set("view-1", instance);
    surface.open("view-1", "workspace-1");
    const readAsync = (): Promise<JsonValue> => requestAsync(context, BrowserMethods.readBlocking, { instance });
    await vi.waitFor(async () => expect(await readAsync()).toMatchObject({ isTrackingPending: isPending }));
    surface.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "F1", loaderId: "L2", navigationType: "differentDocument" });
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "F1", loaderId: "L2", url: "https://shop.test/help" } });

    expect(await readAsync()).toMatchObject({ isTrackingPending: false });
  });

  it("drops the Runtime tracker of a view that crashed, keeping its ring's entries, so its next use starts the new debugging session's Runtime again", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(new BrowserContext(surface));
    const kept: { domains: RuntimeDomains | null } = { domains: kitOf(create).domains };
    await kept.domains?.startAsync("view-1", "https://shop.test", t => surface.relay.sendAsync("view-1", t, {}, 1_000));
    surface.emitProtocolEvent("view-1", "Runtime.consoleAPICalled", { type: "log", args: [{ type: "string", value: "Cart loaded" }], timestamp: 0 });

    surface.emitViewEvent("view-1", WebViewEventKind.Crashed);
    await kept.domains?.startAsync("view-1", "https://shop.test", t => surface.relay.sendAsync("view-1", t, {}, 1_000));

    expect([kept.domains?.consoles.read("view-1", 0).entries.map(t => t.text), surface.calls.filter(t => t.method === "Runtime.enable").length])
      .toEqual([["Cart loaded"], 2]);
  });

  it("stops following the views when it deactivates, and deactivating again or first does nothing", async () => {
    const surface: ScriptedViews = viewsOf(["view-1"]);
    const { part, states } = partOf();
    await expect(part.deactivateAsync()).resolves.toBeUndefined();
    await part.activateAsync(new BrowserContext(surface));
    states().writeCursor("one", "view-1", 5);

    await part.deactivateAsync();
    await part.deactivateAsync();
    surface.emitViewEvent("view-1", WebViewEventKind.Closed);

    expect([surface.viewListenerCount, states().readCursor("one", "view-1")]).toEqual([0, 5]);
  });
});
