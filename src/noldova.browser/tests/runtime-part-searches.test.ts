/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import { FailureCode, ShellClients, WebViewEventKind } from "@noldova/desktop.protocol";
import { type IMethodHandler, RequestContext, type ToolSession } from "@noldova/desktop.runtime";
import { afterEach, describe, expect, it, type MockInstance, vi } from "vitest";

import type { ToolKit } from "../src/models/tool-kit.ts";
import { RuntimePart } from "../src/runtime-part.ts";
import { DatabaseOriginStore } from "../src/services/database-origin-store.ts";
import { BrowserTools } from "../src/tools/browser-tools.ts";
import type { JsonValue } from "../src/types/json-value.ts";
import { BrowserContext } from "./fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "./fixtures/missing-part.error.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";

const CHAT: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const OWN: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
const ENGINE: string = "https://duckduckgo.com";

// A chat's page in view-1 and the person's own tab in view-2, both showing the search engine.
function views(): ScriptedViews {
  const surface: ScriptedViews = new ScriptedViews(["view-1", "view-2"]);
  surface.instances.set("view-1", CHAT);
  surface.instances.set("view-2", OWN);
  surface.profileKeys.set("view-2", "links");
  surface.acknowledge(...ScriptedViews.emptyReplies);
  surface.serveWorlds();
  surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L1", url: `${ENGINE}/`, securityOrigin: ENGINE } } });
  surface.answer("Page.getNavigationHistory", { currentIndex: 0, entries: [{ url: `${ENGINE}/`, title: "Search" }] });
  return surface;
}

function requestAsync(context: BrowserContext, method: string, payload: JsonValue, client: string = ShellClients.mainProcess, window: number | null = 1): Promise<JsonValue> {
  const handler: IMethodHandler | undefined = context.methods.get(method);
  if (Object.isUndefined(handler))
    throw new MissingPartError(`method ${method} the part registered`);
  return handler.handleAsync(new RequestContext(client, payload, new AbortController().signal, 1, window));
}

function kitOf(create: MockInstance<typeof BrowserTools.create>): ToolKit {
  const kit: ToolKit | undefined = create.mock.calls.at(-1)?.[0];
  if (Object.isUndefined(kit))
    throw new MissingPartError("active part");
  return kit;
}

describe("RuntimePart's searches", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens a search in the person's own tab, and in a new one from a chat's page or a page it doesn't know, and allows no site for it", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);

    expect(await requestAsync(context, BrowserMethods.openSearch, { text: "rust book", instance: OWN })).toEqual({ url: `${ENGINE}/?q=rust%20book`, opensTab: false });
    expect(await requestAsync(context, BrowserMethods.openSearch, { text: "rust book", instance: CHAT })).toEqual({ url: `${ENGINE}/?q=rust%20book`, opensTab: true });
    expect(await requestAsync(context, BrowserMethods.openSearch, { text: "rust", instance: "5b1c2a7e-3d4f-4e8a-9b0c-1d2e3f4a5b6c" })).toMatchObject({ opensTab: true });
    const store: DatabaseOriginStore = new DatabaseOriginStore(context.database);
    expect([await store.readAsync("workspace-1"), await store.readAsync("links")]).toEqual([[], []]);
  });

  it("searches for a text that looks like an address, as for any other", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);

    expect(await requestAsync(context, BrowserMethods.openSearch, { text: "https://example.com/a?b=c", instance: OWN }))
      .toEqual({ url: `${ENGINE}/?q=https%3A%2F%2Fexample.com%2Fa%3Fb%3Dc`, opensTab: false });
  });

  it("gives no address for a search that is too long for one", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);

    expect(await requestAsync(context, BrowserMethods.openSearch, { text: "a".repeat(32_768), instance: OWN })).toEqual({ opensTab: false });
  });

  it("opens a new tab from a shared tab an agent acts in, and searches there again once the person has the tab back", async () => {
    const context: BrowserContext = new BrowserContext(views());
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const kit: ToolKit = kitOf(create);
    const session: ToolSession = context.tools.openSession("conversation-1", { page: CHAT, profileKey: "workspace-1", agentName: "Scout" });
    await requestAsync(context, BrowserMethods.sharePage, { instance: OWN, session: session.id, agentName: "Scout" });
    await kit.origins.holdAsync(OWN, "view-2", "links");

    expect(await requestAsync(context, BrowserMethods.openSearch, { text: "rust", instance: OWN })).toMatchObject({ opensTab: true });
    await requestAsync(context, BrowserMethods.stopSharing, { instance: OWN });
    expect(await requestAsync(context, BrowserMethods.openSearch, { text: "rust", instance: OWN })).toMatchObject({ opensTab: false });
  });

  it("takes the search engines out of what a share allows, so the agent asks again, and leaves its other sites", async () => {
    const context: BrowserContext = new BrowserContext(views());
    const create: MockInstance<typeof BrowserTools.create> = vi.spyOn(BrowserTools, "create");
    await new RuntimePart().activateAsync(context);
    const { shares }: ToolKit = kitOf(create);
    const session: ToolSession = context.tools.openSession("conversation-1", { page: CHAT, profileKey: "workspace-1", agentName: "Scout" });
    await requestAsync(context, BrowserMethods.sharePage, { instance: OWN, session: session.id, agentName: "Scout" });
    const share = shares.find(OWN);
    if (Object.isNull(share))
      throw new MissingPartError("share");
    for (const origin of [ENGINE, "https://www.google.com", "https://example.com"])
      shares.allow(share, origin);

    await requestAsync(context, BrowserMethods.openSearch, { text: "rust", instance: OWN });

    expect([ENGINE, "https://www.google.com", "https://example.com"].map(t => share.allows(t))).toEqual([false, false, true]);
    expect(context.events.get(BrowserEvents.pageShares)?.at(-1)).toMatchObject({ shares: [{ sites: ["https://example.com"] }] });
    const sent: number | undefined = context.events.get(BrowserEvents.pageShares)?.length;
    await requestAsync(context, BrowserMethods.openSearch, { text: "rust", instance: OWN });
    expect(context.events.get(BrowserEvents.pageShares)?.length).toBe(sent);
  });

  it("lets a pressed link to a search engine join nothing, and gives the hosts of the sites that did", async () => {
    const surface: ScriptedViews = views();
    const context: BrowserContext = new BrowserContext(surface);
    await new RuntimePart().activateAsync(context);
    surface.emitViewEvent("view-2", WebViewEventKind.LinkPressed, { address: "https://www.bing.com/ck/a?u=x" });
    await requestAsync(context, BrowserMethods.allowTypedAddress, { profileKey: "links", url: "https://example.com/a" });
    await requestAsync(context, BrowserMethods.allowTypedAddress, { profileKey: "links", url: "http://example.com/b" });
    await requestAsync(context, BrowserMethods.allowTypedAddress, { profileKey: "links", url: "https://docs.example.com:8443/" });

    expect(await requestAsync(context, BrowserMethods.readTypedSites, null)).toEqual({ hosts: ["example.com", "docs.example.com:8443"] });
  });

  it("keeps an engine's address the person pressed off the list of their own tabs, and lets a typed one join there and a pressed one in a chat's workspace", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);
    const store: DatabaseOriginStore = new DatabaseOriginStore(context.database);
    const url: string = "https://www.bing.com/ck/a?u=x";

    const inTab: JsonValue = await requestAsync(context, BrowserMethods.allowTypedAddress, { profileKey: "links", url, instance: OWN, isPressed: true });
    const inNewTab: JsonValue = await requestAsync(context, BrowserMethods.allowTypedAddress, { profileKey: "links", url, isPressed: true });
    await requestAsync(context, BrowserMethods.allowTypedAddress, { profileKey: "links", url: "https://example.com/", isPressed: true });
    expect([inTab, inNewTab, await store.readAsync("links")])
      .toEqual([{ kind: "Allowed", origin: "https://www.bing.com" }, { kind: "Allowed", origin: "https://www.bing.com" }, ["https://example.com"]]);

    await requestAsync(context, BrowserMethods.allowTypedAddress, { profileKey: "links", url });
    await requestAsync(context, BrowserMethods.allowTypedAddress, { profileKey: "workspace-1", url, isPressed: true });
    expect([await store.readAsync("links"), await store.readAsync("workspace-1")]).toEqual([["https://example.com", "https://www.bing.com"], ["https://www.bing.com"]]);
  });

  it("asks no engine while the setting is off", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);

    expect(await requestAsync(context, BrowserMethods.suggest, { text: "rust" })).toEqual({ phrases: [] });
  });

  it("takes each of the methods from the app's window alone", async () => {
    const context: BrowserContext = new BrowserContext(views());
    await new RuntimePart().activateAsync(context);
    const payloads: ReadonlyMap<string, JsonValue> = new Map<string, JsonValue>([[BrowserMethods.suggest, { text: "rust" }],
      [BrowserMethods.openSearch, { text: "rust", instance: OWN }], [BrowserMethods.readTypedSites, null]]);

    for (const [method, payload] of payloads)
      for (const client of ["cli", "app"])
        await expect(requestAsync(context, method, payload, client, client === "app" ? 1 : null), method).rejects.toMatchObject({ failure: { code: FailureCode.Unauthorized } });
    for (const [method, payload] of payloads)
      await expect(requestAsync(context, method, payload, ShellClients.mainProcess, null), method).rejects.toMatchObject({ failure: { code: FailureCode.Unauthorized } });
  });
});
