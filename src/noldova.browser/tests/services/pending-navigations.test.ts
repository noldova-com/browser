/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewEventKind, WebViewFailure, WebViewFailureKind } from "@noldova/desktop.protocol";
import { ModuleDeactivatedException, ToolAbortReason } from "@noldova/desktop.runtime";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CallCancelledException } from "../../src/exceptions/call-cancelled.exception.ts";
import type { FrameFacts } from "../../src/models/frame-facts.ts";
import { PendingNavigations } from "../../src/services/pending-navigations.ts";
import type { JsonValue } from "../../src/types/json-value.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

describe("PendingNavigations", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const start = (surface: ScriptedViews, frameId: string = "main", viewId: string = "view-1"): void => {
    surface.emitProtocolEvent(viewId, "Page.frameStartedNavigating", { frameId, url: "https://shop.test/help", loaderId: "loader-2", navigationType: "differentDocument" });
  };

  // Whether the view settles within a second, which a fake clock lets run out.
  const settleAsync = async (navigations: PendingNavigations, signal: AbortSignal = new AbortController().signal): Promise<boolean> => {
    const settling: Promise<boolean> = navigations.settleAsync("view-1", Date.now() + 1_000, signal);
    await vi.advanceTimersByTimeAsync(1_000);
    return settling;
  };

  it("finds no navigation pending in a view it doesn't watch, so it settles at once, while a start there never comes", async () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    let isStarted: boolean = false;
    void navigations.startedAsync("view-1").then(() => {
      isStarted = true;
    });
    start(surface);
    await Promise.resolve();

    expect([navigations.isPending("view-1"), await navigations.settleAsync("view-1", 0, new AbortController().signal), isStarted, surface.protocolListenerCount])
      .toEqual([false, true, false, 0]);
  });

  it("names a followed view's main frame once a commit or a read did", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    surface.hang("Page.getFrameTree");
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    void navigations.followAsync("view-1");
    const before: string | null = navigations.frameOf("view-1");
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://shop.test/help" } });

    expect([before, navigations.frameOf("view-1"), navigations.frameOf("view-9")]).toEqual([null, "main", null]);
  });

  it("is pending from the main frame's start of a navigation to another document until its commit", async () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    navigations.watch("view-1", "main", "https://shop.test/");
    start(surface);
    const pending: boolean = navigations.isPending("view-1");

    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://shop.test/help" } });

    expect([pending, navigations.isPending("view-1")]).toEqual([true, false]);
  });

  it("gives the address the main frame last showed, through a pending navigation, and none for a view no commit or read named a frame of", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    surface.hang("Page.getFrameTree");
    const unknown: string | null = navigations.shownAddressOf("view-1");
    void navigations.followAsync("view-1");
    const unnamed: string | null = navigations.shownAddressOf("view-1");
    navigations.watch("view-1", "main", "https://shop.test/");
    start(surface);
    const pending: string | null = navigations.shownAddressOf("view-1");
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://shop.test/help" } });

    expect([unknown, unnamed, pending, navigations.shownAddressOf("view-1")]).toEqual([null, null, "https://shop.test/", "https://shop.test/help"]);
  });

  it("ends a pending navigation when the main frame stops loading without a commit, as for a download", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    navigations.watch("view-1", "main", "https://shop.test/");
    start(surface);
    surface.emitProtocolEvent("view-1", "Page.frameStoppedLoading", { frameId: "main" });

    expect(navigations.isPending("view-1")).toBe(false);
  });

  it("ignores a move within the document and the navigations of another frame", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    navigations.watch("view-1", "main", "https://shop.test/");
    surface.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "main", url: "https://shop.test/#top", navigationType: "sameDocument" });
    start(surface, "inner");

    expect(navigations.isPending("view-1")).toBe(false);
  });

  it("gives a pending load the address its frame still shows: the last read's, commit's or move's, and a failed page's own", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    const shown: (string | undefined)[] = [];
    const note = (): void => {
      start(surface);
      shown.push(navigations.pendingOf("view-1")?.frame.address);
    };
    navigations.watch("view-1", "main", "https://shop.test/cart");
    note();
    surface.emitProtocolEvent("view-1", "Page.navigatedWithinDocument", { frameId: "inner", url: "https://shop.test/ad#1" });
    surface.emitProtocolEvent("view-1", "Page.navigatedWithinDocument", { frameId: "main", url: "https://shop.test/cart#pay" });
    note();
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://shop.test/help", urlFragment: "#top" } });
    note();
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "chrome-error://chromewebdata/", unreachableUrl: "https://down.test/" } });
    note();

    expect(shown).toEqual(["https://shop.test/cart", "https://shop.test/cart#pay", "https://shop.test/help#top", "https://down.test/"]);
  });

  it("follows the main frame a later read names, and listens once per view", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    navigations.watch("view-1", "main", "https://shop.test/");
    navigations.watch("view-1", "main-2", "https://shop.test/");
    start(surface, "main");
    const old: boolean = navigations.isPending("view-1");
    start(surface, "main-2");

    expect([old, navigations.isPending("view-1"), surface.protocolListenerCount, surface.viewListenerCount]).toEqual([false, true, 1, 1]);
  });

  it("follows a view before any read once a commit names its main frame, and no frame's navigation before that or an inner frame's after", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    surface.hang("Page.getFrameTree");
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    void navigations.followAsync("view-1");
    start(surface);
    const unnamed: boolean = navigations.isPending("view-1");
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://shop.test/" } });
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "inner", parentId: "main", url: "https://shop.test/ad" } });
    start(surface, "inner");
    const inner: boolean = navigations.isPending("view-1");
    start(surface);
    void navigations.followAsync("view-1");

    expect([unnamed, inner, navigations.isPending("view-1"), surface.protocolListenerCount, surface.viewListenerCount]).toEqual([false, false, true, 1, 1]);
  });

  const TREE: JsonValue = { frameTree: { frame: { id: "main", loaderId: "L1", url: "https://shop.test/", securityOrigin: "https://shop.test" } } };

  it("gives the page a followed view shows when no commit came first, the one that failed rather than the error page's, and nothing otherwise", async () => {
    const shown: ScriptedViews = new ScriptedViews(["view-1"]);
    shown.answer("Page.getFrameTree", TREE);
    const failed: ScriptedViews = new ScriptedViews(["view-1"]);
    failed.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "chrome-error://chromewebdata/", unreachableUrl: "https://shop.test/a", securityOrigin: "://" } } });
    const committed: ScriptedViews = new ScriptedViews(["view-1"]);
    committed.answer("Page.getFrameTree", TREE);
    const navigations: PendingNavigations = new PendingNavigations(committed.webViews);
    const following: Promise<FrameFacts | null> = navigations.followAsync("view-1");
    committed.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://shop.test/" } });

    const facts: readonly (FrameFacts | null)[] = [await new PendingNavigations(shown.webViews).followAsync("view-1"),
      await new PendingNavigations(failed.webViews).followAsync("view-1"), await following, await navigations.followAsync("view-1")];
    expect(facts.map(t => t?.address ?? null)).toEqual(["https://shop.test/", "https://shop.test/a", null, null]);
  });

  it("names a followed view's main frame from its frame tree, read within the longest wait Noldova Desktop takes, so a navigation that starts before any commit is followed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    surface.answer("Page.getFrameTree", TREE);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    void navigations.followAsync("view-1");
    await vi.advanceTimersByTimeAsync(0);
    start(surface);

    expect([navigations.isPending("view-1"), surface.calls.map(t => [t.method, t.timeoutMilliseconds])]).toEqual([true, [["Page.getFrameTree", 10_000]]]);
  });

  it("is ready for a page once the frame tree of its view is read or refused, and at once for a page with no followed view or a closed one", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    surface.instances.set("view-1", instance);
    const tree: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    surface.answerWith("Page.getFrameTree", () => tree.promise);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    await navigations.readyAsync(instance);
    void navigations.followAsync("view-1");
    await navigations.readyAsync("7c9e6679-7425-40de-944b-e07fc1f90ae7");
    const answers: boolean[] = [];

    const ready: Promise<void> = navigations.readyAsync(instance).then(() => {
      start(surface);
      answers.push(navigations.isPending("view-1"));
    });
    await new Promise<void>(resolve => setImmediate(resolve));
    const before: readonly boolean[] = [...answers];
    tree.resolve(TREE);
    await ready;

    expect([before, answers]).toEqual([[], [true]]);
  });

  it("is ready for a page whose frame tree is refused or malformed too, and follows its view only once a commit names the main frame", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const refused: ScriptedViews = new ScriptedViews(["view-1"]);
    refused.fail("Page.getFrameTree", new WebViewFailure(WebViewFailureKind.Crashed));
    const malformed: ScriptedViews = new ScriptedViews(["view-1"]);
    malformed.answer("Page.getFrameTree", {});
    const follows: boolean[][] = [];

    for (const surface of [refused, malformed]) {
      surface.instances.set("view-1", instance);
      const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
      void navigations.followAsync("view-1");
      await navigations.readyAsync(instance);
      start(surface);
      const first: boolean = navigations.isPending("view-1");
      surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://shop.test/" } });
      start(surface);
      follows.push([first, navigations.isPending("view-1")]);
    }

    expect(follows).toEqual([[false, true], [false, true]]);
  });

  it("keeps the main frame a commit named before the frame tree answered, and leaves unnamed a view whose frame tree fails or isn't an object", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const named: ScriptedViews = new ScriptedViews(["view-1"]);
    let release: (value: JsonValue) => void = () => undefined;
    named.answerWith("Page.getFrameTree", () => new Promise<JsonValue>(resolve => release = resolve));
    const failing: ScriptedViews = new ScriptedViews(["view-1"]);
    failing.fail("Page.getFrameTree", new WebViewFailure(WebViewFailureKind.Crashed));
    const odd: ScriptedViews = new ScriptedViews(["view-1"]);
    odd.answer("Page.getFrameTree", "main");
    const pending: boolean[] = [];
    for (const surface of [named, failing, odd]) {
      const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
      void navigations.followAsync("view-1");
      await vi.advanceTimersByTimeAsync(0);
      start(surface, "main");
      const unnamed: boolean = navigations.isPending("view-1");
      surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "first", url: "https://shop.test/" } });
      release(TREE);
      await vi.advanceTimersByTimeAsync(0);
      start(surface, "first");
      const first: boolean = navigations.isPending("view-1");
      surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "first", url: "https://shop.test/" } });
      start(surface, "main");
      pending.push(unnamed, first, navigations.isPending("view-1"));
    }

    expect(pending).toEqual([false, true, false, false, true, false, false, true, false]);
  });

  it("settles following a view whose frame tree fails as the view does, as the part stops or is malformed, and fails it with any other failure of the read", async () => {
    const failing: ScriptedViews = new ScriptedViews(["view-1"]);
    failing.fail("Page.getFrameTree", new WebViewFailure(WebViewFailureKind.Crashed));
    const stopped: ScriptedViews = new ScriptedViews(["view-1"]);
    stopped.answerWith("Page.getFrameTree", () => {
      throw new ModuleDeactivatedException("browser");
    });
    const malformed: ScriptedViews = new ScriptedViews(["view-1"]);
    malformed.answer("Page.getFrameTree", { frameTree: {} });
    const broken: ScriptedViews = new ScriptedViews(["view-1"]);
    const bug: TypeError = new TypeError("The relay broke.");
    broken.answerWith("Page.getFrameTree", () => {
      throw bug;
    });

    await expect(new PendingNavigations(failing.webViews).followAsync("view-1")).resolves.toBeNull();
    await expect(new PendingNavigations(stopped.webViews).followAsync("view-1")).resolves.toBeNull();
    await expect(new PendingNavigations(malformed.webViews).followAsync("view-1")).resolves.toBeNull();
    await expect(new PendingNavigations(broken.webViews).followAsync("view-1")).rejects.toBe(bug);
  });

  it("stops following every view as it is disposed, and a view it follows again starts over", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1", "view-2"]);
    surface.hang("Page.getFrameTree");
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    void navigations.followAsync("view-1");
    navigations.watch("view-2", "main", "https://shop.test/");
    start(surface, "main", "view-2");

    navigations[Symbol.dispose]();
    const listeners: number[] = [surface.protocolListenerCount, surface.viewListenerCount];
    void navigations.followAsync("view-2");

    expect([listeners, navigations.isPending("view-2"), surface.protocolListenerCount]).toEqual([[0, 0], false, 1]);
  });

  it("ends a pending navigation on the view's crash and keeps watching it, and forgets the view once it closed", () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1", "view-2"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    navigations.watch("view-1", "main", "https://shop.test/");
    start(surface);
    surface.emitViewEvent("view-2", WebViewEventKind.Crashed);
    const otherView: boolean = navigations.isPending("view-1");
    surface.emitViewEvent("view-1", WebViewEventKind.Crashed);
    const crashedPending: boolean = navigations.isPending("view-1");
    const crashedListeners: number = surface.protocolListenerCount;
    start(surface);
    const again: boolean = navigations.isPending("view-1");

    surface.emitViewEvent("view-1", WebViewEventKind.Closed);

    expect([otherView, crashedPending, crashedListeners, again, navigations.isPending("view-1"), surface.protocolListenerCount, surface.viewListenerCount])
      .toEqual([true, false, 1, true, false, 0, 0]);
  });

  it("settles the next start of a navigation in a watched view", async () => {
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    navigations.watch("view-1", "main", "https://shop.test/");
    const started: Promise<void> = navigations.startedAsync("view-1");
    start(surface);

    await expect(started).resolves.toBeUndefined();
  });

  it("settles once a pending navigation ends before the time given, and answers false when the time comes first", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    navigations.watch("view-1", "main", "https://shop.test/");
    start(surface);
    const late: boolean = await settleAsync(navigations);
    const settling: Promise<boolean> = navigations.settleAsync("view-1", Date.now() + 1_000, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(500);

    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://shop.test/help" } });

    expect([late, await settling, vi.getTimerCount()]).toEqual([false, true, 0]);
  });

  it("answers false at once for a time already past, with no timer", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    navigations.watch("view-1", "main", "https://shop.test/");
    start(surface);
    const settling: Promise<boolean> = navigations.settleAsync("view-1", Date.now(), new AbortController().signal);

    expect([await settling, vi.getTimerCount()]).toEqual([false, 0]);
  });

  it("fails a wait for a pending navigation as the call's signal aborts, before or while it waits, and leaves no timer", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const surface: ScriptedViews = new ScriptedViews(["view-1"]);
    const navigations: PendingNavigations = new PendingNavigations(surface.webViews);
    navigations.watch("view-1", "main", "https://shop.test/");
    start(surface);
    const before: AbortController = new AbortController();
    before.abort(ToolAbortReason.Cancelled);
    const during: AbortController = new AbortController();
    const waiting: Promise<boolean> = navigations.settleAsync("view-1", Date.now() + 1_000, during.signal);
    during.abort(ToolAbortReason.Cancelled);

    await expect(navigations.settleAsync("view-1", Date.now() + 1_000, before.signal)).rejects.toBeInstanceOf(CallCancelledException);
    await expect(waiting).rejects.toBeInstanceOf(CallCancelledException);
    expect(vi.getTimerCount()).toBe(0);
  });
});
