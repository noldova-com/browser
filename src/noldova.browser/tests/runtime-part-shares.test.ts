/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import { ShellClients, WebViewEventKind, WebViewFailure, WebViewFailureKind } from "@noldova/desktop.protocol";
import { ClientClosure, type IMethodHandler, PermissionDecision, PermissionRevocation, RequestContext, type ToolSession } from "@noldova/desktop.runtime";
import { afterEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { ShareRequestInvalidException } from "../src/exceptions/share-request-invalid.exception.ts";
import { TabNotPersonsException } from "../src/exceptions/tab-not-persons.exception.ts";
import type { IShareSnapshot, IShareTarget } from "../src/api/index.ts";
import type { TabShare } from "../src/models/tab-share.ts";
import type { ToolKit } from "../src/models/tool-kit.ts";
import { RuntimePart } from "../src/runtime-part.ts";
import { BrowserTools } from "../src/tools/browser-tools.ts";
import type { JsonObject, JsonValue } from "../src/types/json-value.ts";
import { BrowserContext, writtenTo } from "./fixtures/desktop-fakes.fixture.ts";
import { MemoryRememberedPermissions } from "./fixtures/memory-remembered-permissions.fixture.ts";
import { PermissionAnswers } from "./fixtures/permission-answers.fixture.ts";
import { MissingPartError } from "./fixtures/missing-part.error.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";

const OWN: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const SHARED: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
const MAIL: string = "https://mail.test";
const BINDINGS: JsonObject = { page: OWN, profileKey: "workspace-1", agentName: "Builder" };

// The session's own page in view-1 and the person's page in view-2, of the links workspace, both showing the mail site.
function views(): ScriptedViews {
  const surface: ScriptedViews = new ScriptedViews(["view-1", "view-2"]);
  surface.instances.set("view-1", OWN);
  surface.instances.set("view-2", SHARED);
  surface.profileKeys.set("view-2", "links");
  surface.acknowledge(...ScriptedViews.emptyReplies);
  surface.serveWorlds();
  surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L1", url: `${MAIL}/`, securityOrigin: MAIL } } });
  surface.answer("Page.getNavigationHistory", { currentIndex: 0, entries: [{ url: `${MAIL}/`, title: "Inbox" }] });
  return surface;
}

function requestAsync(context: BrowserContext, method: string, payload: JsonValue, window: number = 1): Promise<JsonValue> {
  const handler: IMethodHandler | undefined = context.methods.get(method);
  if (Object.isUndefined(handler))
    throw new MissingPartError(`method ${method} the part registered`);
  return handler.handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 1, window));
}

function kitOf(create: MockInstance<typeof BrowserTools.create>): ToolKit {
  const kit: ToolKit | undefined = create.mock.calls.at(-1)?.[0];
  if (Object.isUndefined(kit))
    throw new MissingPartError("active part");
  return kit;
}

async function tabsAsync(session: ToolSession): Promise<readonly string[]> {
  const result: unknown = await session.callAsync("browser_tabs", {});
  return JSON.stringify(result).match(/- tab [0-9a-f-]{36}/g) ?? [];
}

describe("RuntimePart's shared tabs", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the Stop row neutral for opaque, malformed, failed and superseded documents", async () => {
    const surface = views();
    const context = new BrowserContext(surface);
    const create = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const targetLabel = "Research";
    const target = kitOf(create).shares.service.register({ targetLabel, audienceNotice: "All members of Research." });
    await requestAsync(context, BrowserMethods.claimPage, { instance: SHARED });
    await requestAsync(context, BrowserMethods.readTargetShares, null);
    await requestAsync(context, BrowserMethods.sharePageWithTarget, {
      version: 1, epoch: target.read().epoch, instance: SHARED, generation: 0, targetId: target.targetId, targetLabel
    });
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(target.read().shares[0]?.host).toBe("mail.test");
    const state = { title: "Private inbox", canGoBack: false, canGoForward: false, address: MAIL, isLoading: false };
    const frame = { id: "main", loaderId: "doc", url: MAIL, securityOrigin: MAIL };
    for (const invalid of [{ securityOrigin: "null" }, { id: "" }, { loaderId: "" }, { unreachableUrl: MAIL },
      { url: "https://other.test" }, { url: "https://other.test", securityOrigin: "https://other.test" }]) {
      surface.answer("Page.getFrameTree", { frameTree: { frame: { ...frame, ...invalid } } });
      surface.emitViewEvent("view-2", WebViewEventKind.State, state);
      await new Promise<void>(resolve => setImmediate(resolve));
      expect(target.read().shares[0]?.host).toBeNull();
    }
    for (const malformed of [null, {}]) {
      surface.answer("Page.getFrameTree", malformed);
      surface.emitViewEvent("view-2", WebViewEventKind.State, state);
      await new Promise<void>(resolve => setImmediate(resolve));
      expect(target.read().shares[0]?.host).toBeNull();
    }
    surface.fail("Page.getFrameTree", new WebViewFailure(WebViewFailureKind.ViewClosed));
    surface.emitViewEvent("view-2", WebViewEventKind.State, state);
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(writtenTo(context.log)).toEqual([]);
    for (const cause of [new TypeError("invalid frame"), "unexpected"]) {
      surface.answerWith("Page.getFrameTree", () => Promise.reject(cause));
      surface.emitViewEvent("view-2", WebViewEventKind.State, state);
      await new Promise<void>(resolve => setImmediate(resolve));
      expect(target.read().shares[0]?.host).toBeNull();
    }
    expect(writtenTo(context.log)).toEqual([expect.stringContaining("TypeError"), expect.stringContaining("Unknown error")]);
    const held = Promise.withResolvers<JsonValue>();
    surface.answerWith("Page.getFrameTree", () => held.promise);
    surface.emitViewEvent("view-2", WebViewEventKind.State, state);
    surface.answer("Page.getFrameTree", { frameTree: { frame: { ...frame, securityOrigin: "null" } } });
    surface.emitViewEvent("view-2", WebViewEventKind.State, state);
    held.resolve({ frameTree: { frame } });
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(target.read().shares[0]?.host).toBeNull();

    const revoked = Promise.withResolvers<JsonValue>();
    surface.answerWith("Page.getFrameTree", () => revoked.promise);
    surface.emitViewEvent("view-2", WebViewEventKind.State, state);
    const changes: IShareSnapshot[] = [];
    target.subscribe(snapshot => changes.push(snapshot));
    await requestAsync(context, BrowserMethods.letGoPage, { instance: SHARED });
    revoked.resolve({ frameTree: { frame } });
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(changes.map(snapshot => snapshot.shares)).toEqual([[]]);
  });

  it("binds a target selection and Stop to the holding window, runtime epoch and tab generation", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const kit: ToolKit = kitOf(create);
    const targetLabel: string = "Research";
    const target: IShareTarget = kit.shares.service.register({ targetLabel, audienceNotice: "All members of Research." });
    const epoch: string = target.read().epoch;
    const choice: JsonObject = { version: 1, epoch, instance: SHARED, generation: 0, targetId: target.targetId, targetLabel };
    await requestAsync(context, BrowserMethods.claimPage, { instance: SHARED });
    await requestAsync(context, BrowserMethods.claimPage, { instance: OWN });

    await expect(requestAsync(context, BrowserMethods.readTargetShares, {})).rejects.toThrow(ShareRequestInvalidException);
    await expect(requestAsync(context, BrowserMethods.sharePageWithTarget, null)).rejects.toThrow(ShareRequestInvalidException);
    expect(await requestAsync(context, BrowserMethods.readTargetShares, null, 2)).toMatchObject({ tabs: [] });
    expect(await requestAsync(context, BrowserMethods.readTargetShares, null)).toEqual({
      version: 1, epoch, revision: 0, tabs: [{ instance: SHARED, generation: 0, recipient: null }]
    });
    await expect(requestAsync(context, BrowserMethods.sharePageWithTarget, choice, 2)).rejects.toThrow(ShareRequestInvalidException);
    for (const invalid of [{ ...choice, version: 2 }, { ...choice, epoch: "old" }, { ...choice, generation: -1 },
      { ...choice, instance: OWN }, { ...choice, session: "session-1" }, { ...choice, targetLabel: "old" }])
      await expect(requestAsync(context, BrowserMethods.sharePageWithTarget, invalid)).rejects.toThrow(ShareRequestInvalidException);

    surface.answer("Page.getFrameTree", { frameTree: { frame: {
      id: "main", loaderId: "doc", url: "https://mail.test:8443/inbox?name=private", securityOrigin: "https://mail.test:8443"
    } } });
    const state = { title: "Private inbox", canGoBack: false, canGoForward: false };
    surface.emitViewEvent("view-2", WebViewEventKind.State, {
      ...state, address: "https://mail.test:8443/inbox?name=private", isLoading: false
    });
    await requestAsync(context, BrowserMethods.sharePageWithTarget, choice);
    const shareId: string | undefined = target.read().shares[0]?.shareId;
    if (Object.isUndefined(shareId))
      throw new MissingPartError("target share");
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(target.read().shares).toEqual([{ instance: SHARED, shareId, host: "mail.test:8443" }]);
    expect(context.events.get(BrowserEvents.targetSharesChanged)).toEqual([{ version: 1, epoch, revision: 1 }, { version: 1, epoch, revision: 2 }]);
    expect(await requestAsync(context, BrowserMethods.readTargetShares, null)).toMatchObject({
      tabs: [{ instance: SHARED, generation: 1, recipient: { kind: "target", shareId, targetId: target.targetId, targetLabel } }]
    });
    const stop: JsonObject = { version: 1, epoch, instance: SHARED, generation: 1, shareId };
    await expect(requestAsync(context, BrowserMethods.stopTargetShare, { ...stop, session: "mixed" })).rejects.toThrow(ShareRequestInvalidException);
    await expect(requestAsync(context, BrowserMethods.stopTargetShare, { ...stop, shareId: "invalid" })).rejects.toThrow(ShareRequestInvalidException);
    await expect(requestAsync(context, BrowserMethods.stopTargetShare, stop, 2)).rejects.toThrow(ShareRequestInvalidException);
    expect(await requestAsync(context, BrowserMethods.stopTargetShare, { ...stop, generation: 0 })).toMatchObject({ outcome: "stale" });
    surface.emitViewEvent("view-2", WebViewEventKind.State, { ...state, address: "https://elsewhere.test/", isLoading: true });
    expect(target.read().shares[0]?.host).toBeNull();
    expect(await requestAsync(context, BrowserMethods.stopTargetShare, stop)).toMatchObject({ outcome: "stopped" });
    await expect(requestAsync(context, BrowserMethods.sharePageWithTarget, choice)).rejects.toThrow(ShareRequestInvalidException);
    expect(target.read().shares).toEqual([]);
  });

  it("invalidates a crashed tab and leaves the other held view alone", async () => {
    const surface = views();
    const context = new BrowserContext(surface);
    const create = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const kit = kitOf(create);
    surface.profileKeys.set("view-1", "links");
    await requestAsync(context, BrowserMethods.claimPage, { instance: SHARED });
    await requestAsync(context, BrowserMethods.claimPage, { instance: OWN });
    await requestAsync(context, BrowserMethods.readTargetShares, null);
    const active = context.tools.openSession("active", BINDINGS);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: active.id, agentName: "Scout" });
    const state = { title: "Inbox", canGoBack: false, canGoForward: false, address: MAIL, isLoading: false };
    surface.emitViewEvent("view-1", WebViewEventKind.State, state);
    surface.emitViewEvent("view-2", WebViewEventKind.State, state);
    const stops = vi.spyOn(kit.stops, "stop");
    const original = kit.shares.generation(OWN);
    surface.emitViewEvent("view-2", WebViewEventKind.Crashed, {});
    expect(kit.shares.generation(OWN)).toBe(original);
    expect(kit.shares.find(SHARED)).toBeNull();
    expect(stops).toHaveBeenCalledWith(SHARED, false);
    await requestAsync(context, BrowserMethods.readTargetShares, null);
    await requestAsync(context, BrowserMethods.letGoPage, { instance: OWN });
    expect(kit.shares.generation(OWN)).toBeGreaterThan(original);
  });

  it("retires the selection when the holding window disconnects or releases its page", async () => {
    const context: BrowserContext = new BrowserContext(views());
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const targetLabel: string = "Research";
    const target: IShareTarget = kitOf(create).shares.service.register({ targetLabel, audienceNotice: "All members of Research." });
    const choice = { version: 1, epoch: target.read().epoch, instance: SHARED, generation: 0, targetId: target.targetId, targetLabel };
    await requestAsync(context, BrowserMethods.claimPage, { instance: SHARED });
    await requestAsync(context, BrowserMethods.readTargetShares, null);
    await requestAsync(context, BrowserMethods.sharePageWithTarget, choice);
    await context.close(new ClientClosure(1, 2));
    expect(target.read().shares).toHaveLength(1);
    await context.close(new ClientClosure(1, 1));
    expect(target.read().shares).toEqual([]);
    await requestAsync(context, BrowserMethods.claimPage, { instance: SHARED });
    const generation = kitOf(create).shares.generation(SHARED);
    expect(generation).toBeGreaterThan(choice.generation);
    expect(await requestAsync(context, BrowserMethods.readTargetShares, null)).toMatchObject({
      tabs: [{ instance: SHARED, generation, recipient: null }]
    });
    await expect(requestAsync(context, BrowserMethods.sharePageWithTarget, choice)).rejects.toThrow(ShareRequestInvalidException);
    await requestAsync(context, BrowserMethods.sharePageWithTarget, { ...choice, generation });
    await requestAsync(context, BrowserMethods.letGoPage, { instance: SHARED });
    expect(target.read().shares).toEqual([]);
  });

  it("shows the audience through Desktop and carries only the site decision to a later member", async () => {
    const context = new BrowserContext(views());
    const answers = new PermissionAnswers();
    context.center.open(new MemoryRememberedPermissions());
    context.center.registerAnswerer("permissions", answers, context.log);
    const create = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const kit = kitOf(create);
    const audienceNotice = "All current and future members of Research can use this site.";
    const target = kit.shares.service.register({ targetLabel: "Research", audienceNotice });
    kit.shares.select(SHARED, 0, target.targetId, "Research");
    const bindings = { ...BINDINGS, shareTargetId: target.targetId };
    const first = context.tools.openSession("one", bindings);
    target.bind(first);
    const move = { tab: SHARED, url: MAIL + "/next" };
    const pending = first.callAsync("browser_navigate", move);
    await answers.raised;
    expect(answers.requests[0]).toMatchObject({
      requiresPerson: true, action: "browser.useSignedInSite", labels: { AllowOnce: "Allow for this share" }
    });
    expect(answers.requests[0]?.details).toContainEqual(expect.objectContaining({ label: "Who gets access", value: audienceNotice }));
    answers.automaticDecision = PermissionDecision.Denied;
    answers.answerNext(PermissionDecision.AllowedOnce);
    expect(await pending).toMatchObject({ isFailure: true });
    first.end();
    const second = context.tools.openSession("two", bindings);
    target.bind(second);
    expect(await second.callAsync("browser_navigate", move)).toMatchObject({ isFailure: true });
    expect(answers.requests.map(t => t.action)).toEqual(["browser.useSignedInSite", "browser.navigateInSharedTab", "browser.navigateInSharedTab"]);
    expect(context.views.navigations).toEqual([]);
  });

  it("keeps one target grant across actual sessions but never grants access through a copied binding", async () => {
    const context: BrowserContext = new BrowserContext(views());
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(context);
    const kit: ToolKit = kitOf(create);
    const target: IShareTarget = kit.shares.service.register({ targetLabel: "Research", audienceNotice: "Everyone in Research can use this site." });
    const bindings: JsonObject = { ...BINDINGS, shareTargetId: target.targetId };
    const snapshots: IShareSnapshot[] = [];
    const unsubscribe: () => void = target.subscribe(t => snapshots.push(t));
    const share: TabShare = kit.shares.select(SHARED, 0, target.targetId, "Research");
    const first: ToolSession = context.tools.openSession("same", bindings);
    const next: ToolSession = context.tools.openSession("same", { ...bindings });

    expect(await tabsAsync(first)).toEqual([`- tab ${OWN}`]);
    target.bind(first);
    target.bind(first);
    expect(await tabsAsync(first)).toEqual([`- tab ${OWN}`, `- tab ${SHARED}`]);
    expect(await tabsAsync(next)).toEqual([`- tab ${OWN}`]);
    expect(await next.callAsync("browser_snapshot", { tab: SHARED })).toMatchObject({ moduleCode: "browser.notShared" });
    expect(await requestAsync(context, BrowserMethods.readShares, null)).toEqual({ shares: [] });
    await requestAsync(context, BrowserMethods.stopSharing, { instance: SHARED });
    await expect(requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: next.id, agentName: "Scout" }))
      .rejects.toThrow(ShareRequestInvalidException);
    first.end();
    expect(() => target.bind(first)).toThrow(ShareRequestInvalidException);
    expect(target.read().shares).toEqual([{ instance: SHARED, shareId: share.shareId, host: null }]);
    target.bind(next);
    expect(await tabsAsync(next)).toEqual([`- tab ${OWN}`, `- tab ${SHARED}`]);
    target.unbind(next);
    target.unbind(next);
    expect(await tabsAsync(next)).toEqual([`- tab ${OWN}`]);
    target.bind(next);
    const other = kit.shares.service.register({ targetLabel: "Other", audienceNotice: "Other members" });
    const another = context.tools.openSession("other", { ...BINDINGS, shareTargetId: other.targetId });
    other.bind(another);
    other.unbind(another);
    other.bind(another);
    other.dispose();
    expect(await tabsAsync(next)).toEqual([`- tab ${OWN}`, `- tab ${SHARED}`]);
    target.rename({ targetLabel: "New name" });
    expect(share.agentName).toBe("New name");
    expect(snapshots.at(-1)).toEqual(target.read());
    unsubscribe();
    await part.deactivateAsync();
    expect(target.read().shares).toEqual([]);
    expect(() => target.bind(next)).toThrow(ShareRequestInvalidException);
    expect(() => kit.shares.service.register({ targetLabel: "Test", audienceNotice: "All members" })).toThrow(ShareRequestInvalidException);
  });

  it("keeps a replacement direct share when an earlier session's Stop arrives", async () => {
    const context = new BrowserContext(views());
    const create = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const first = context.tools.openSession("conversation-1", BINDINGS);
    const other = context.tools.openSession("conversation-2", BINDINGS);
    await requestAsync(context, BrowserMethods.claimPage, { instance: SHARED });
    const choice = { instance: SHARED, session: first.id, agentName: "Scout" };
    await requestAsync(context, BrowserMethods.sharePage, choice);
    await requestAsync(context, BrowserMethods.readTargetShares, null);
    const shares = kitOf(create).shares;
    const stop = { version: 1, epoch: shares.epoch, generation: shares.generation(SHARED), instance: SHARED, session: first.id };
    await requestAsync(context, BrowserMethods.sharePage, { ...choice, session: other.id });
    await expect(requestAsync(context, BrowserMethods.stopTargetShare, { ...stop, session: "" })).rejects.toThrow(ShareRequestInvalidException);
    expect(await requestAsync(context, BrowserMethods.stopTargetShare, stop)).toMatchObject({ outcome: "stale" });
    expect(await tabsAsync(other)).toContain(`- tab ${SHARED}`);
    await requestAsync(context, BrowserMethods.sharePage, choice);
    expect(await requestAsync(context, BrowserMethods.stopTargetShare, stop)).toMatchObject({ outcome: "stale" });
    expect(await tabsAsync(first)).toContain(`- tab ${SHARED}`);
    expect(await requestAsync(context, BrowserMethods.stopTargetShare, { ...stop, generation: shares.generation(SHARED) })).toMatchObject({ outcome: "stopped" });
    expect(await tabsAsync(first)).not.toContain(`- tab ${SHARED}`);
  });

  it("refuses a menu choice after the session ends without replacing a live share", async () => {
    const context = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);
    const first = context.tools.openSession("conversation-1", BINDINGS);
    const other = context.tools.openSession("conversation-2", BINDINGS);
    const choice = { instance: SHARED, session: first.id, agentName: "Scout" };
    await requestAsync(context, BrowserMethods.sharePage, { ...choice, session: other.id });
    first.end();
    await expect(requestAsync(context, BrowserMethods.sharePage, choice)).rejects.toThrow(ShareRequestInvalidException);
    expect(await tabsAsync(other)).toContain(`- tab ${SHARED}`);
  });

  it("shares a page of the person's workspace with one session, which lists and reaches it by its id, publishes the shares and stops", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);
    const session: ToolSession = context.tools.openSession("conversation-1", BINDINGS);
    const other: ToolSession = context.tools.openSession("conversation-2", BINDINGS);

    expect(await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: session.id, agentName: "Scout" })).toBeNull();

    const share: JsonObject = { instance: SHARED, session: session.id, agentName: "Scout", sites: [] };
    expect([await requestAsync(context, BrowserMethods.readShares, null), context.events.get(BrowserEvents.pageShares)])
      .toEqual([{ shares: [share] }, [{ shares: [share] }]]);
    expect([await tabsAsync(session), await tabsAsync(other)]).toEqual([[`- tab ${OWN}`, `- tab ${SHARED}`], [`- tab ${OWN}`]]);
    expect(await other.callAsync("browser_snapshot", { tab: SHARED })).toMatchObject({ isFailure: true, code: "Unavailable", moduleCode: "browser.notShared" });

    const stopped: JsonValue = await requestAsync(context, BrowserMethods.stopSharing, { instance: SHARED });
    expect([stopped, await requestAsync(context, BrowserMethods.stopSharing, { instance: SHARED })]).toEqual([null, null]);
    expect([await requestAsync(context, BrowserMethods.readShares, null), await tabsAsync(session)]).toEqual([{ shares: [] }, [`- tab ${OWN}`]]);
  });

  it("refuses a share when the host cannot ask the person and blocks existing access if support goes away", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);
    const session: ToolSession = context.tools.openSession("conversation-1", BINDINGS);
    const request: JsonObject = { instance: SHARED, session: session.id, agentName: "Scout" };
    await requestAsync(context, BrowserMethods.sharePage, request);
    context.permissions.answer("supportsPersonOnly", false);

    await expect(requestAsync(context, BrowserMethods.sharePage, request)).rejects.toThrow(TabNotPersonsException);
    expect(await tabsAsync(session)).toEqual([`- tab ${OWN}`]);
    expect(await session.callAsync("browser_snapshot", { tab: SHARED })).toMatchObject({ isFailure: true, moduleCode: "browser.notShared" });
  });

  it("refuses to share a page of an app's workspace or one that isn't open, and a share that isn't one", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);

    const closed: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

    await expect(requestAsync(context, BrowserMethods.sharePage, { instance: OWN, session: "session-1", agentName: "Scout" }))
      .rejects.toThrow(TabNotPersonsException);
    await expect(requestAsync(context, BrowserMethods.sharePage, { instance: closed, session: "session-1", agentName: "Scout" }))
      .rejects.toThrow(TabNotPersonsException);
    await expect(requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: "", agentName: "Scout" }))
      .rejects.toThrow(ShareRequestInvalidException);
    expect(await requestAsync(context, BrowserMethods.readShares, null)).toEqual({ shares: [] });
  });

  it("stops the call the earlier session runs in a tab shared again with another, and lets a session the person took the tab from use it again", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const first: ToolSession = context.tools.openSession("conversation-1", BINDINGS);
    const second: ToolSession = context.tools.openSession("conversation-2", BINDINGS);
    const kit: ToolKit = kitOf(create);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: first.id, agentName: "Scout" });
    kit.stops.stop(SHARED, true);
    const stops: MockInstance<typeof kit.stops.stop> = vi.spyOn(kit.stops, "stop");

    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: first.id, agentName: "Scout" });
    const kept: boolean = kit.stops.isTakenOver(SHARED, first.id, first.scope);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: second.id, agentName: "Scout" });

    expect([kept, stops.mock.calls]).toEqual([false, [[SHARED, false]]]);
  });

  it("keeps live grants independent of old remembered choices", async () => {
    const context: BrowserContext = new BrowserContext(views());
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const kit: ToolKit = kitOf(create);
    const active = context.tools.openSession("active", BINDINGS);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: active.id, agentName: "Scout" });
    const share: TabShare | null = kit.shares.find(SHARED);
    if (Object.isNull(share))
      throw new MissingPartError("share");
    kit.shares.allow(share, MAIL);
    const stops: MockInstance<typeof kit.stops.stop> = vi.spyOn(kit.stops, "stop");

    context.permissions.raiseRevoked(new PermissionRevocation("browser.click", MAIL, "chat"));
    context.permissions.raiseRevoked(new PermissionRevocation("browser.useSignedInSite", null, "chat"));
    const before: boolean = share.allows(MAIL);
    context.permissions.raiseRevoked(new PermissionRevocation("browser.useSignedInSite", MAIL, "chat"));

    expect([before, share.allows(MAIL), stops.mock.calls]).toEqual([true, true, []]);
  });

  it("keeps a tab shared with a target to the allowed sites after the member that acted there is followed by one that reads and both end, until the person takes it over", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    const opened: Promise<unknown> = surface.allowedAsync("view-2");
    await new RuntimePart().activateAsync(context);
    await opened;
    const kit: ToolKit = kitOf(create);
    const target: IShareTarget = kit.shares.service.register({ targetLabel: "Research", audienceNotice: "Everyone in Research can use this site." });
    kit.shares.select(SHARED, 0, target.targetId, "Research");
    const bindings: JsonObject = { ...BINDINGS, shareTargetId: target.targetId };
    const first: ToolSession = context.tools.openSession("one", bindings);
    const second: ToolSession = context.tools.openSession("two", bindings);
    target.bind(first);
    target.bind(second);
    const isOpen: boolean[] = [surface.publicViews.has("view-2")];

    await first.callAsync("browser_navigate", { tab: SHARED, url: `${MAIL}/next` });
    isOpen.push(surface.publicViews.has("view-2"));
    await second.callAsync("browser_snapshot", { tab: SHARED });
    isOpen.push(surface.publicViews.has("view-2"));
    first.end();
    second.end();
    await requestAsync(context, BrowserMethods.readyPage, { instance: SHARED });
    isOpen.push(surface.publicViews.has("view-2"));
    const listed: JsonValue = await requestAsync(context, BrowserMethods.readListedPages, null);
    const given: Promise<unknown> = surface.allowedAsync("view-2");
    await requestAsync(context, BrowserMethods.stopPage, { instance: SHARED, isTakingOver: true });
    await given;

    expect([...isOpen, surface.publicViews.has("view-2")]).toEqual([true, false, false, false, true]);
    expect(listed).toEqual({ held: [SHARED], opened: [], asking: [SHARED] });
    await vi.waitFor(() => expect(context.events.get(BrowserEvents.listedPages)).toEqual([
      { held: [], opened: [], asking: [SHARED] }, { held: [SHARED], opened: [], asking: [SHARED] }, { held: [], opened: [], asking: [SHARED] }
    ]));
  });

  it("keeps a tab an agent acted in to the allowed sites as its share ends without the person, until the person types an address, goes back or presses a link there", async () => {
    for (const isTarget of [true, false])
      for (const step of ["typing", "going back", "a link"]) {
        const surface: ScriptedViews = views();
        const context: BrowserContext = new BrowserContext(surface);
        const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
        await new RuntimePart().activateAsync(context);
        const kit: ToolKit = kitOf(create);
        const target: IShareTarget = kit.shares.service.register({ targetLabel: "Research", audienceNotice: "Everyone in Research can use this site." });
        const session: ToolSession = context.tools.openSession("one", isTarget ? { ...BINDINGS, shareTargetId: target.targetId } : BINDINGS);
        if (isTarget) {
          target.bind(session);
          kit.shares.select(SHARED, 0, target.targetId, "Research");
        }
        else
          await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: session.id, agentName: "Scout" });
        await session.callAsync("browser_navigate", { tab: SHARED, url: `${MAIL}/next` });
        session.end();
        target.dispose();
        await requestAsync(context, BrowserMethods.allowTypedAddress, { instance: SHARED, profileKey: "links", url: "http://192.168.1.2/" });
        const ended: unknown[] = [kit.shares.find(SHARED), surface.publicViews.has("view-2")];

        if (step === "a link") {
          surface.emitViewEvent("view-2", WebViewEventKind.LinkPressed, { address: `${MAIL}/next` });
          await vi.waitFor(() => expect(surface.publicViews.has("view-2")).toBe(true));
        }
        else if (step === "typing")
          await requestAsync(context, BrowserMethods.allowTypedAddress, { instance: SHARED, profileKey: "links", url: `${MAIL}/typed` });
        else
          await requestAsync(context, BrowserMethods.resumePage, { instance: SHARED });

        expect([ended, surface.publicViews.has("view-2")], `target ${isTarget}, step ${step}`).toEqual([[null, false], true]);
      }
  });

  it("keeps a tab an agent acted in to the allowed sites when the person presses a link there while it is still shared", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);
    const session: ToolSession = context.tools.openSession("one", BINDINGS);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: session.id, agentName: "Scout" });
    await session.callAsync("browser_navigate", { tab: SHARED, url: `${MAIL}/next` });

    surface.emitViewEvent("view-2", WebViewEventKind.LinkPressed, { address: `${MAIL}/next` });
    await requestAsync(context, BrowserMethods.readyPage, { instance: SHARED });

    expect([surface.publicViews.has("view-2"), await requestAsync(context, BrowserMethods.readListedPages, null)]).toEqual([false, { held: [SHARED], opened: [], asking: [SHARED] }]);
  });

  it("keeps a tab an agent acted in to the allowed sites after the runtime part starts again, for the view still there and for the restored one, until the person goes on there", async () => {
    for (const isRestored of [false, true]) {
      const surface: ScriptedViews = views();
      const context: BrowserContext = new BrowserContext(surface);
      const part: RuntimePart = new RuntimePart();
      await part.activateAsync(context);
      const session: ToolSession = context.tools.openSession("one", BINDINGS);
      await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: session.id, agentName: "Scout" });
      await session.callAsync("browser_navigate", { tab: SHARED, url: `${MAIL}/next` });
      await part.deactivateAsync();

      const later: ScriptedViews = isRestored ? views() : surface;
      const view: string = isRestored ? "view-9" : "view-2";
      if (isRestored)
        later.close("view-2");
      later.instances.set(view, SHARED);
      const again: BrowserContext = new BrowserContext(later, context.database);
      const applied: Promise<unknown> = later.allowedAsync(view);
      await new RuntimePart().activateAsync(again);
      if (isRestored)
        later.open(view, "links");
      await applied;
      await requestAsync(again, BrowserMethods.readyPage, { instance: SHARED });
      const listed: JsonValue = await requestAsync(again, BrowserMethods.readListedPages, null);
      const kept: boolean = later.publicViews.has(view);
      await requestAsync(again, BrowserMethods.resumePage, { instance: SHARED });

      expect([listed, kept, later.publicViews.has(view)], `restored ${isRestored}`).toEqual([{ held: [SHARED], opened: [], asking: [SHARED] }, false, true]);
      expect(await requestAsync(again, BrowserMethods.readListedPages, null)).toEqual({ held: [], opened: [], asking: [SHARED] });
    }
  });

  it("opens a tab an agent acted in as the person stops sharing it or shares it with another, each way they can", async () => {
    const acts: readonly ((context: BrowserContext, tab: JsonObject, target: IShareTarget, other: ToolSession, session: ToolSession) => Promise<unknown>)[] = [
      context => requestAsync(context, BrowserMethods.stopSharing, { instance: SHARED }),
      (context, _tab, _target, other) => requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: other.id, agentName: "Helper" }),
      (context, tab, _target, _other, session) => requestAsync(context, BrowserMethods.stopTargetShare, { ...tab, session: session.id }),
      (context, tab, target) => requestAsync(context, BrowserMethods.sharePageWithTarget, { ...tab, targetId: target.targetId, targetLabel: "Research" })
    ];
    for (const [index, act] of acts.entries()) {
      const surface: ScriptedViews = views();
      const context: BrowserContext = new BrowserContext(surface);
      const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
      await new RuntimePart().activateAsync(context);
      await requestAsync(context, BrowserMethods.claimPage, { instance: SHARED });
      const target: IShareTarget = kitOf(create).shares.service.register({ targetLabel: "Research", audienceNotice: "Everyone in Research can use this site." });
      const session: ToolSession = context.tools.openSession("one", BINDINGS);
      await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: session.id, agentName: "Scout" });
      await session.callAsync("browser_navigate", { tab: SHARED, url: `${MAIL}/next` });
      const read: JsonValue = await requestAsync(context, BrowserMethods.readTargetShares, null);
      const { epoch, tabs } = JSON.parse(JSON.stringify(read)) as { epoch: string; tabs: { generation: number }[] };
      const held: boolean = surface.publicViews.has("view-2");
      const given: Promise<unknown> = surface.allowedAsync("view-2");

      await act(context, { version: 1, epoch, instance: SHARED, generation: tabs[0]?.generation ?? -1 }, target, context.tools.openSession("two", BINDINGS), session);
      await given;

      expect([held, surface.publicViews.has("view-2")], `act ${index}`).toEqual([false, true]);
    }
  });

  it("ends a share when its page closes, and keeps it while another page closes", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);

    const active = context.tools.openSession("active", BINDINGS);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: active.id, agentName: "Scout" });
    surface.close("view-1");
    const kept: JsonValue = await requestAsync(context, BrowserMethods.readShares, null);
    surface.close("view-2");
    const closed: JsonValue = await requestAsync(context, BrowserMethods.readShares, null);

    expect([kept, closed]).toEqual([{ shares: [{ instance: SHARED, session: active.id, agentName: "Scout", sites: [] }] }, { shares: [] }]);
  });

  it("ends a forgotten page's share and an ended session's shares", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);
    const session: ToolSession = context.tools.openSession("conversation-1", BINDINGS);

    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: session.id, agentName: "Scout" });
    session.end();
    const ended: JsonValue = await requestAsync(context, BrowserMethods.readShares, null);
    const active = context.tools.openSession("active", BINDINGS);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: active.id, agentName: "Scout" });
    await requestAsync(context, BrowserMethods.forgetPage, { instance: SHARED });

    expect([ended, await requestAsync(context, BrowserMethods.readShares, null)]).toEqual([{ shares: [] }, { shares: [] }]);
  });

  it("follows a view's crash without ending its share", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);
    const active = context.tools.openSession("active", BINDINGS);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: active.id, agentName: "Scout" });

    surface.crash("view-2");

    expect(await requestAsync(context, BrowserMethods.readShares, null)).toMatchObject({ shares: [{ instance: SHARED }] });
  });
});
