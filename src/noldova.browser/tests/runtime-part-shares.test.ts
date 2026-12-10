/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import { ShellClients } from "@noldova/desktop.protocol";
import { type IMethodHandler, PermissionRevocation, RequestContext, type ToolSession } from "@noldova/desktop.runtime";
import { afterEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { ShareRequestInvalidException } from "../src/exceptions/share-request-invalid.exception.ts";
import { TabNotPersonsException } from "../src/exceptions/tab-not-persons.exception.ts";
import type { TabShare } from "../src/models/tab-share.ts";
import type { ToolKit } from "../src/models/tool-kit.ts";
import { RuntimePart } from "../src/runtime-part.ts";
import { BrowserTools } from "../src/tools/browser-tools.ts";
import type { JsonObject, JsonValue } from "../src/types/json-value.ts";
import { BrowserContext } from "./fixtures/desktop-fakes.fixture.ts";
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

function requestAsync(context: BrowserContext, method: string, payload: JsonValue): Promise<JsonValue> {
  const handler: IMethodHandler | undefined = context.methods.get(method);
  if (Object.isUndefined(handler))
    throw new MissingPartError(`method ${method} the part registered`);
  return handler.handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 1, 1));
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
    const kept: boolean = kit.stops.isTakenOver(SHARED, first.id);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: second.id, agentName: "Scout" });

    expect([kept, stops.mock.calls]).toEqual([false, [[SHARED, false]]]);
  });

  it("takes a site the person no longer lets the chat use from every share and stops the calls in those tabs, and ignores other revocations", async () => {
    const context: BrowserContext = new BrowserContext(views());
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const kit: ToolKit = kitOf(create);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: "session-1", agentName: "Scout" });
    const share: TabShare | null = kit.shares.find(SHARED);
    if (Object.isNull(share))
      throw new MissingPartError("share");
    kit.shares.allow(share, MAIL);
    const stops: MockInstance<typeof kit.stops.stop> = vi.spyOn(kit.stops, "stop");

    context.permissions.raiseRevoked(new PermissionRevocation("browser.click", MAIL, "chat"));
    context.permissions.raiseRevoked(new PermissionRevocation("browser.useSignedInSite", null, "chat"));
    const before: boolean = share.allows(MAIL);
    context.permissions.raiseRevoked(new PermissionRevocation("browser.useSignedInSite", MAIL, "chat"));

    expect([before, share.allows(MAIL), stops.mock.calls]).toEqual([true, false, [[SHARED, false]]]);
  });

  it("ends a share when its page closes, and keeps it while another page closes", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);

    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: "session-9", agentName: "Scout" });
    surface.close("view-1");
    const kept: JsonValue = await requestAsync(context, BrowserMethods.readShares, null);
    surface.close("view-2");
    const closed: JsonValue = await requestAsync(context, BrowserMethods.readShares, null);

    expect([kept, closed]).toEqual([{ shares: [{ instance: SHARED, session: "session-9", agentName: "Scout", sites: [] }] }, { shares: [] }]);
  });

  it("ends a forgotten page's share and an ended session's shares", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);
    const session: ToolSession = context.tools.openSession("conversation-1", BINDINGS);

    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: session.id, agentName: "Scout" });
    session.end();
    const ended: JsonValue = await requestAsync(context, BrowserMethods.readShares, null);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: "session-9", agentName: "Scout" });
    await requestAsync(context, BrowserMethods.forgetPage, { instance: SHARED });

    expect([ended, await requestAsync(context, BrowserMethods.readShares, null)]).toEqual([{ shares: [] }, { shares: [] }]);
  });

  it("follows a view's crash without ending its share", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);
    await requestAsync(context, BrowserMethods.sharePage, { instance: SHARED, session: "session-9", agentName: "Scout" });

    surface.crash("view-2");

    expect(await requestAsync(context, BrowserMethods.readShares, null)).toMatchObject({ shares: [{ instance: SHARED }] });
  });
});
