/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolAbortReason } from "@noldova/desktop.runtime";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CallStoppedException } from "../../src/exceptions/call-stopped.exception.ts";
import { WithinDocumentMove } from "../../src/models/within-document-move.ts";
import { LoadWaiter } from "../../src/services/load-waiter.ts";
import type { JsonObject } from "../../src/types/json-value.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

describe("LoadWaiter", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts a load of its view that came before the wait started", async () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1", "view-2"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, null, false);
    surface.emitProtocolEvent("view-1", "Page.loadEventFired", { timestamp: 1 });

    expect(await loads.waitAsync(Date.now() + 5_000, new AbortController().signal)).toBe(true);
  });

  it("answers false once the time passes with no load of its own view", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const surface: ScriptedViews = new ScriptedViews(["view-1", "view-2"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, null, false);
    surface.emitProtocolEvent("view-2", "Page.loadEventFired", { timestamp: 1 });
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: {} });

    const waiting: Promise<boolean> = loads.waitAsync(Date.now() + 1_000, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(await waiting).toBe(false);
  });

  it("ends the wait by the abort's reason", async () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, null, false);
    const controller: AbortController = new AbortController();

    const waiting: Promise<boolean> = loads.waitAsync(Date.now() + 5_000, controller.signal);
    controller.abort(ToolAbortReason.Stopped);

    await expect(waiting).rejects.toBeInstanceOf(CallStoppedException);
  });

  it("ends a wait whose signal aborted before it started at once, by the abort's reason, even after a load", async () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, null, false);
    surface.emitProtocolEvent("view-1", "Page.loadEventFired", { timestamp: 1 });
    const controller: AbortController = new AbortController();
    controller.abort(ToolAbortReason.Stopped);

    await expect(loads.waitAsync(Date.now() + 5_000, controller.signal)).rejects.toBeInstanceOf(CallStoppedException);
  });

  it("answers by a load that comes while it waits, and clears its timer", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, null, false);

    const waiting: Promise<boolean> = loads.waitAsync(Date.now() + 1_000, new AbortController().signal);
    surface.emitProtocolEvent("view-1", "Page.loadEventFired", { timestamp: 1 });

    expect([await waiting, vi.getTimerCount()]).toEqual([true, 0]);
  });

  it("ends the wait on its move's navigation within its frame's document to its URL, even after another frame took a new document", async () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", new WithinDocumentMove("F1", "https://docs.example/start"), null, false);
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "F2", parentId: "F1" } });
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", {});

    const waiting: Promise<boolean> = loads.waitAsync(Date.now() + 5_000, new AbortController().signal);
    surface.emitProtocolEvent("view-1", "Page.navigatedWithinDocument", { frameId: "F1", url: "https://docs.example/start" });

    expect(await waiting).toBe(true);
  });

  const MOVE: WithinDocumentMove = new WithinDocumentMove("F1", "https://docs.example/next#top");

  it.each<[string, WithinDocumentMove | null, readonly [string, JsonObject][]]>([
    ["another frame's navigation within its document", MOVE, [["Page.navigatedWithinDocument", { frameId: "F2", url: "https://docs.example/next#top" }]]],
    ["its frame's navigation within its document to another URL, as the page's own pushState before the move commits", MOVE, [
      ["Page.navigatedWithinDocument", { frameId: "F1", url: "https://docs.example/guide?step=2" }]
    ]],
    ["one that comes after its frame took a new document, whose load it waits for", MOVE, [
      ["Page.frameNavigated", { frame: { id: "F1", url: "https://docs.example/next" } }],
      ["Page.navigatedWithinDocument", { frameId: "F1", url: "https://docs.example/next#top" }]
    ]],
    ["any, with no move that may stay in its document", null, [
      ["Page.frameNavigated", { frame: { id: "F1", url: "https://docs.example/next" } }],
      ["Page.navigatedWithinDocument", { frameId: "F1", url: "https://docs.example/next#top" }]
    ]]
  ])("doesn't end the wait on %s", async (_case: string, within: WithinDocumentMove | null, events: readonly [string, JsonObject][]) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", within, null, false);
    events.forEach(([method, params]) => surface.emitProtocolEvent("view-1", method, params));

    const waiting: Promise<boolean> = loads.waitAsync(Date.now() + 1_000, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(await waiting).toBe(false);
  });

  const STARTED: readonly [string, JsonObject] = ["Page.frameStartedNavigating", { frameId: "F1", url: "https://docs.example/next", loaderId: "L2", navigationType: "differentDocument" }];

  it("counts a load once its frame committed the document of the navigation that started in it after the wait began", async () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, "F1", false);
    surface.emitProtocolEvent("view-1", ...STARTED);
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "F1", loaderId: "L2" } });
    surface.emitProtocolEvent("view-1", "Page.loadEventFired", { timestamp: 1 });

    expect(await loads.waitAsync(Date.now() + 5_000, new AbortController().signal)).toBe(true);
  });

  it.each<[string, readonly (readonly [string, JsonObject])[]]>([
    ["the load of the document it leaves, as one still loading from an earlier move", [["Page.loadEventFired", { timestamp: 1 }]]],
    ["the commit and load of another document, as one an earlier move left loading", [
      STARTED, ["Page.frameNavigated", { frame: { id: "F1", loaderId: "L9" } }], ["Page.loadEventFired", { timestamp: 1 }]
    ]],
    ["a commit with no navigation started since the wait began", [["Page.frameNavigated", { frame: { id: "F1", loaderId: "L2" } }], ["Page.loadEventFired", { timestamp: 1 }]]],
    ["the document of a navigation a newer one replaced", [
      STARTED, ["Page.frameStartedNavigating", { frameId: "F1", loaderId: "L3", navigationType: "differentDocument" }],
      ["Page.frameNavigated", { frame: { id: "F1", loaderId: "L2" } }], ["Page.loadEventFired", { timestamp: 1 }]
    ]],
    ["another frame's navigation", [
      STARTED, ["Page.frameStartedNavigating", { frameId: "F2", loaderId: "L2", navigationType: "differentDocument" }], ["Page.frameNavigated", { frame: { id: "F2", loaderId: "L2" } }],
      ["Page.loadEventFired", { timestamp: 1 }]
    ]],
    ["a navigation that started within its document", [
      ["Page.frameStartedNavigating", { frameId: "F1", loaderId: "L1", navigationType: "sameDocument" }], ["Page.frameNavigated", { frame: { id: "F1", loaderId: "L1" } }],
      ["Page.loadEventFired", { timestamp: 1 }]
    ]],
    ["a commit with no frame", [STARTED, ["Page.frameNavigated", {}], ["Page.loadEventFired", { timestamp: 1 }]]]
  ])("doesn't count %s", async (_case: string, events: readonly (readonly [string, JsonObject])[]) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, "F1", false);
    events.forEach(([method, params]) => surface.emitProtocolEvent("view-1", method, params));

    const waiting: Promise<boolean> = loads.waitAsync(Date.now() + 1_000, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(await waiting).toBe(false);
  });

  it("ends the wait as opening nothing when the navigation that started stops loading without a commit, and only when asked to", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    using ending: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, "F1", true);
    using waiting: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, "F1", false);
    surface.emitProtocolEvent("view-1", "Page.frameStoppedLoading", { frameId: "F1" });
    surface.emitProtocolEvent("view-1", ...STARTED);
    surface.emitProtocolEvent("view-1", "Page.frameStoppedLoading", { frameId: "F2" });
    expect(ending.isWithoutDocument).toBe(false);
    surface.emitProtocolEvent("view-1", "Page.frameStoppedLoading", { frameId: "F1" });

    const waited: Promise<boolean> = waiting.waitAsync(Date.now() + 1_000, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(1_000);

    expect([await ending.waitAsync(Date.now(), new AbortController().signal), ending.isWithoutDocument, await waited, waiting.isWithoutDocument])
      .toEqual([true, true, false, false]);
  });

  it("ends the wait at the load, never as opening nothing, when the frame stops loading once it committed", async () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    using loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, "F1", true);
    surface.emitProtocolEvent("view-1", ...STARTED);
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "F1", loaderId: "L2" } });
    surface.emitProtocolEvent("view-1", "Page.frameStoppedLoading", { frameId: "F1" });
    surface.emitProtocolEvent("view-1", "Page.loadEventFired", { timestamp: 1 });

    expect([await loads.waitAsync(Date.now() + 5_000, new AbortController().signal), loads.isWithoutDocument]).toEqual([true, false]);
  });

  it("stops hearing the view once disposed", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const loads: LoadWaiter = new LoadWaiter(surface.relay, "view-1", null, null, false);
    const listening: number = surface.protocolListenerCount;

    loads[Symbol.dispose]();

    expect([listening, surface.protocolListenerCount]).toEqual([1, 0]);
  });
});
