/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PermissionDecision, type ToolResult } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PageChangedAfterGrantException } from "../../src/exceptions/page-changed-after-grant.exception.ts";
import { PageLoadingException } from "../../src/exceptions/page-loading.exception.ts";
import { Resources } from "../../src/resources.ts";
import { ClickTool } from "../../src/tools/click.tool.ts";
import { ConsoleTool } from "../../src/tools/console.tool.ts";
import { NavigateTool } from "../../src/tools/navigate.tool.ts";
import { ScreenshotTool } from "../../src/tools/screenshot.tool.ts";
import { SnapshotTool } from "../../src/tools/snapshot.tool.ts";
import { TabsTool } from "../../src/tools/tabs.tool.ts";
import { WaitForTool } from "../../src/tools/wait-for.tool.ts";
import type { JsonObject, JsonValue } from "../../src/types/json-value.ts";
import { CallFailures } from "../fixtures/call-failures.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";
import { ToolBench } from "../fixtures/tool-bench.fixture.ts";

// A call while the view's main frame waits for a navigation's next document, when every call the page answers waits for that document,
// waits for it until its time ends: a read then answers with the page the view still shows, and an input fails before it's sent.
describe("a call while a navigation is pending", () => {
  const FRAME: JsonObject = { frameTree: { frame: { id: "F1", loaderId: "L1", url: "https://shop.test/cart/", securityOrigin: "https://shop.test" } } };
  const HISTORY: JsonObject = { currentIndex: 0, entries: [{ url: "https://shop.test/cart/", title: "Cart" }] };
  const LINES: readonly JsonValue[] = [[1, "button", "Pay", "", false, 4]];

  let bench: ToolBench;

  function startNavigation(): void {
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameStartedNavigating", { frameId: "F1", url: "https://shop.test/help", loaderId: "L2", navigationType: "differentDocument" });
  }

  function commit(): void {
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameNavigated", { frame: { id: "F1", loaderId: "L2", url: "https://shop.test/help" } });
  }

  function texts(result: ToolResult): (string | undefined)[] {
    return result.content.map(t => Object.isString(t.value) ? t.value : undefined);
  }

  // A first read, which has the module watch the view's navigations from then on.
  async function watchAsync(): Promise<void> {
    await bench.runAsync(new SnapshotTool(bench.kit), bench.call({}));
  }

  afterEach(() => {
    vi.useRealTimers();
    bench[Symbol.dispose]();
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    bench = new ToolBench();
    bench.surface.answer("Page.getFrameTree", FRAME);
    bench.surface.answer("Page.getNavigationHistory", HISTORY);
    bench.surface.snapshot = () => ScriptedViews.snapshotOf("Cart", LINES);
  });

  it("waits for the next document before it reads the page, and reads it once the frame committed it", async () => {
    await watchAsync();
    startNavigation();
    const running: Promise<ToolResult> = bench.runAsync(new SnapshotTool(bench.kit), bench.call({}));
    await vi.advanceTimersByTimeAsync(1_000);
    const sent: number = bench.surface.snapshotRequests.length;
    commit();

    const result: ToolResult = await running;

    expect([sent, bench.surface.snapshotRequests.length, texts(result).includes(Resources.stillLoading)]).toEqual([1, 2, false]);
  });

  it("answers a snapshot with the page the view shows and the still-loading note when the next document doesn't come in time, reading nothing", async () => {
    await watchAsync();
    startNavigation();
    const running: Promise<ToolResult> = bench.runAsync(new SnapshotTool(bench.kit), bench.call({}));
    await vi.advanceTimersByTimeAsync(5_000 - Resources.readMarginMilliseconds);

    const result: ToolResult = await running;

    expect([texts(result).slice(-2), result.structured, bench.surface.snapshotRequests.length]).toEqual([[Resources.formatNavigated("https://shop.test/cart/", "Cart"), Resources.stillLoading],
      { page: { url: "https://shop.test/cart/", title: "Cart" } }, 1]);
  });

  it("sends a read back to the wait when a navigation starts during it, and reads the next document once the frame committed it", async () => {
    await watchAsync();
    let release: (value: JsonValue) => void = () => undefined;
    bench.surface.snapshot = () => {
      bench.surface.snapshot = () => ScriptedViews.snapshotOf("Help", LINES);
      startNavigation();
      return new Promise<JsonValue>(resolve => release = resolve);
    };
    const running: Promise<ToolResult> = bench.runAsync(new SnapshotTool(bench.kit), bench.call({}));
    await vi.advanceTimersByTimeAsync(1_000);
    const sent: number = bench.surface.snapshotRequests.length;
    commit();
    release(ScriptedViews.snapshotOf("Cart", LINES));

    const result: ToolResult = await running;

    expect([sent, bench.surface.snapshotRequests.length, texts(result).some(t => t?.includes("Title: Help") === true)]).toEqual([2, 3, true]);
  });

  it("answers a read sent back by a navigation that starts during it with the still-loading note when the next document doesn't come in time", async () => {
    await watchAsync();
    bench.surface.snapshot = () => {
      startNavigation();
      return new Promise<JsonValue>(() => undefined);
    };
    const running: Promise<ToolResult> = bench.runAsync(new SnapshotTool(bench.kit), bench.call({}));
    await vi.advanceTimersByTimeAsync(5_000 - Resources.readMarginMilliseconds);

    const result: ToolResult = await running;

    expect([texts(result).slice(-2), bench.surface.snapshotRequests.length]).toEqual([[Resources.formatNavigated("https://shop.test/cart/", "Cart"), Resources.stillLoading], 2]);
  });

  it("answers a screenshot with the page the view shows and the still-loading note when the next document doesn't come in time, capturing nothing", async () => {
    await watchAsync();
    startNavigation();
    const running: Promise<ToolResult> = bench.runAsync(new ScreenshotTool(bench.kit), bench.call({}));
    await vi.advanceTimersByTimeAsync(5_000 - Resources.readMarginMilliseconds);

    const result: ToolResult = await running;

    expect([texts(result).slice(-2), bench.methods.includes("Page.captureScreenshot")]).toEqual([[Resources.formatNavigated("https://shop.test/cart/", "Cart"), Resources.stillLoading], false]);
  });

  it("reads the console at once, naming the page the view shows, and starts no console for the next document", async () => {
    await watchAsync();
    startNavigation();
    const before: number = bench.methods.length;
    const running: Promise<ToolResult> = bench.runAsync(new ConsoleTool(bench.kit), bench.call({}));
    await vi.advanceTimersByTimeAsync(0);

    const result: ToolResult = await running;

    expect([result.structured, bench.methods.slice(before)]).toEqual([{ page: { url: "https://shop.test/cart/", title: "Cart" } }, ["Page.getNavigationHistory"]]);
  });

  it("ends a wait for text unmet when the next document doesn't come in its time, with the page the view shows", async () => {
    await watchAsync();
    startNavigation();
    const before: number = bench.methods.length;
    const running: Promise<ToolResult> = bench.runAsync(new WaitForTool(bench.kit), bench.call({ text: "Help", timeoutMilliseconds: 1_000 }));
    await vi.advanceTimersByTimeAsync(1_000);

    const result: ToolResult = await running;

    expect([texts(result).at(-1), result.structured, bench.methods.slice(before)]).toEqual([Resources.formatWaitNotMet(1_000),
      { page: { url: "https://shop.test/cart/", title: "Cart" } }, ["Page.getNavigationHistory"]]);
  });

  it("ends a wait for text unmet when a navigation that starts during it is still pending at its time, reading no text meanwhile", async () => {
    await watchAsync();
    bench.surface.answer("Accessibility.getFullAXTree", { nodes: [{ nodeId: "1", role: { value: "RootWebArea" }, name: { value: "Cart" } }] });
    const running: Promise<ToolResult> = bench.runAsync(new WaitForTool(bench.kit), bench.call({ text: "Help", timeoutMilliseconds: 1_000 }));
    await vi.advanceTimersByTimeAsync(100);
    startNavigation();
    const before: number = bench.methods.length;
    await vi.advanceTimersByTimeAsync(900);

    const result: ToolResult = await running;

    expect([texts(result).at(-1), result.structured, bench.methods.slice(before).includes("Accessibility.getFullAXTree"), bench.methods.at(-1)])
      .toEqual([Resources.formatWaitNotMet(1_000), { page: { url: "https://shop.test/cart/", title: "Cart" } }, false, "Page.getNavigationHistory"]);
  });

  it("waits for the load of a pending navigation without a call the page holds, and meets it at the next document's load", async () => {
    await watchAsync();
    startNavigation();
    const before: number = bench.methods.length;
    const running: Promise<ToolResult> = bench.runAsync(new WaitForTool(bench.kit), bench.call({ load: true, timeoutMilliseconds: 1_000 }));
    await vi.advanceTimersByTimeAsync(100);
    const sent: readonly string[] = bench.methods.slice(before);
    commit();
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.loadEventFired", { timestamp: 2 });

    const result: ToolResult = await running;

    expect([sent, texts(result).at(-1)]).toEqual([[], Resources.waitMet]);
  });

  it("fails a click as the page still loading when the next document doesn't come in time, finding no element and pressing nothing", async () => {
    await watchAsync();
    startNavigation();
    const before: number = bench.methods.length;
    const failing: Promise<void> = CallFailures.expectAsync(bench.runAsync(new ClickTool(bench.kit), bench.call({ reference: "e1" })), PageLoadingException,
      { reason: "Unavailable", moduleCode: "browser.pageLoading" });
    await vi.advanceTimersByTimeAsync(5_000 - Resources.readMarginMilliseconds);

    await failing;
    expect(bench.methods.slice(before)).toEqual([]);
  });

  it("waits on a navigation that started before any read of a view followed from its opening, and reports the page still loading", async () => {
    void bench.kit.navigations.followAsync(ToolBench.VIEW);
    await vi.advanceTimersByTimeAsync(0);
    startNavigation();
    const before: number = bench.methods.length;
    const running: Promise<ToolResult> = bench.runAsync(new SnapshotTool(bench.kit), bench.call({}));
    await vi.advanceTimersByTimeAsync(5_000 - Resources.readMarginMilliseconds);

    const result: ToolResult = await running;

    expect([texts(result).slice(-2), bench.methods.slice(before)]).toEqual([[Resources.formatNavigated("https://shop.test/cart/", "Cart"), Resources.stillLoading],
      ["Page.getNavigationHistory"]]);
  });

  const LEFT: JsonValue = { label: "From", kind: "Text", value: "https://shop.test/cart/" };
  const LOADING: JsonValue = { label: "Still loading", kind: "Text", value: "https://shop.test/help" };

  // A navigation of the view's main frame starts, as the engine reports it.
  function startAt(url: string, loaderId: string): void {
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameStartedNavigating", { frameId: "F1", url, loaderId, navigationType: "differentDocument" });
  }

  // The tool's own navigation takes its document and loads.
  function landAt(url: string): void {
    startAt(url, "L3");
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.frameNavigated", { frame: { id: "F1", loaderId: "L3", url } });
    bench.surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L3", url, securityOrigin: new URL(url).origin } } });
    bench.surface.answer("Page.getNavigationHistory", { currentIndex: 1, entries: [{ url: "https://shop.test/cart/", title: "Cart" }, { url, title: "Start" }] });
    bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.loadEventFired", { timestamp: 3 });
  }

  function navigateTo(url: string, input: JsonObject = {}): Promise<ToolResult> {
    return bench.runAsync(new NavigateTool(bench.kit), bench.call({ url, ...input }, new AbortController(), ToolBench.SESSION, 15_000));
  }

  function shareTab(): void {
    bench.surface.profileKeys.set(ToolBench.VIEW, "links");
    bench.keep("links", ["https://shop.test"]);
    bench.shares.share("page-1", ToolBench.SESSION, "Scout");
  }

  it("takes the place of a load whose document doesn't come, naming the page still shown and that load on the card, and asks the page nothing", async () => {
    bench.keep("workspace-1", ["https://shop.test"]);
    await watchAsync();
    startNavigation();
    const before: number = bench.methods.length;
    let sent: readonly string[] = [];
    bench.surface.afterNavigation = (): void => {
      sent = bench.methods.slice(before);
      landAt("https://shop.test/start");
    };
    const running: Promise<ToolResult> = navigateTo("https://shop.test/start");
    await vi.advanceTimersByTimeAsync(Resources.pendingDocumentWaitMilliseconds - 1);
    const early: number = bench.permissions.requests.length;
    await vi.advanceTimersByTimeAsync(1);

    const result: ToolResult = await running;

    expect([early, sent, result.structured]).toEqual([0, [], { page: { url: "https://shop.test/start", title: "Cart" } }]);
    expect(bench.permissions.requests.map(t => t.details)).toEqual([[LEFT, { label: "To", kind: "Text", value: "https://shop.test/start" }, LOADING]]);
  });

  it("leaves the page as usual when its document comes within the short wait", async () => {
    bench.keep("workspace-1", ["https://shop.test"]);
    await watchAsync();
    startNavigation();
    bench.surface.afterNavigation = (): void => landAt("https://shop.test/start");
    const running: Promise<ToolResult> = navigateTo("https://shop.test/start");
    await vi.advanceTimersByTimeAsync(1_000);
    commit();

    await running;

    expect(bench.permissions.requests.map(t => t.details.map(u => u.label))).toEqual([["From", "To"]]);
  });

  it("names the page still shown when it takes the place of a pending Back, whose history already gives the page it goes to, and lands", async () => {
    bench.keep("workspace-1", ["https://shop.test"]);
    const entries: readonly JsonValue[] = ["https://shop.test/", "https://shop.test/list", "https://shop.test/cart/"].map(t => ({ url: t, title: "Shop" }));
    await watchAsync();
    startAt("https://shop.test/list", "L2");
    bench.surface.answer("Page.getNavigationHistory", { currentIndex: 1, entries });
    bench.surface.afterNavigation = (): void => {
      landAt("https://shop.test/start");
      bench.surface.answer("Page.getNavigationHistory", { currentIndex: 3, entries: [...entries, { url: "https://shop.test/start", title: "Start" }] });
    };
    const running: Promise<ToolResult> = navigateTo("https://shop.test/start");
    await vi.advanceTimersByTimeAsync(Resources.pendingDocumentWaitMilliseconds);

    const result: ToolResult = await running;

    expect(bench.permissions.requests.map(t => t.details)).toEqual([[LEFT, { label: "To", kind: "Text", value: "https://shop.test/start" },
      { label: "Still loading", kind: "Text", value: "https://shop.test/list" }]]);
    expect(result.structured).toEqual({ page: { url: "https://shop.test/start", title: "Cart" } });
  });

  // A Back from the cart to the list whose document doesn't come: the history's current entry is already the list's, as the engine answers.
  async function goBackAsync(): Promise<void> {
    await watchAsync();
    startAt("https://shop.test/list", "L2");
    bench.surface.answer("Page.getNavigationHistory", { currentIndex: 0, entries: [{ url: "https://shop.test/list", title: "List" }, { url: "https://shop.test/cart/", title: "Cart" }] });
  }

  it("answers a snapshot and a screenshot during a pending Back with the page still shown, not the one it goes to", async () => {
    await goBackAsync();
    const running: Promise<ToolResult[]> = Promise.all([new SnapshotTool(bench.kit), new ScreenshotTool(bench.kit)].map(t => bench.runAsync(t, bench.call({}))));
    await vi.advanceTimersByTimeAsync(5_000);

    const results: readonly ToolResult[] = await running;

    expect(results.map(t => [texts(t).slice(-2), t.structured])).toEqual(Array.from({ length: 2 }, () =>
      [[Resources.formatNavigated("https://shop.test/cart/", "Cart"), Resources.stillLoading], { page: { url: "https://shop.test/cart/", title: "Cart" } }]));
  });

  it("answers a navigate back whose page doesn't come with the page still shown, and that the other one is still opening", async () => {
    const entries: readonly JsonValue[] = [{ url: "https://shop.test/list", title: "List" }, { url: "https://shop.test/cart/", title: "Cart" }];
    bench.keep("workspace-1", ["https://shop.test"]);
    await watchAsync();
    bench.surface.answer("Page.getNavigationHistory", { currentIndex: 1, entries });
    bench.surface.afterNavigation = (): void => {
      startAt("https://shop.test/list", "L2");
      bench.surface.answer("Page.getNavigationHistory", { currentIndex: 0, entries });
    };
    const running: Promise<ToolResult> = bench.runAsync(new NavigateTool(bench.kit), bench.call({ action: "back" }));
    await vi.advanceTimersByTimeAsync(5_000);

    const result: ToolResult = await running;

    expect([texts(result).slice(-2), result.structured]).toEqual([[Resources.formatNavigated("https://shop.test/cart/", "Cart"), Resources.formatStillOpening("https://shop.test/list")],
      { page: { url: "https://shop.test/cart/", title: "Cart" } }]);
  });

  it("names the page still shown in a console read and an unmet wait during a pending Back", async () => {
    await goBackAsync();
    const reading: Promise<ToolResult> = bench.runAsync(new ConsoleTool(bench.kit), bench.call({}));
    await vi.advanceTimersByTimeAsync(0);
    const read: ToolResult = await reading;
    const waiting: Promise<ToolResult> = bench.runAsync(new WaitForTool(bench.kit), bench.call({ text: "List", timeoutMilliseconds: 1_000 }));
    await vi.advanceTimersByTimeAsync(1_000);

    const waited: ToolResult = await waiting;

    expect([read.structured, waited.structured]).toEqual(Array.from({ length: 2 }, () => ({ page: { url: "https://shop.test/cart/", title: "Cart" } })));
  });

  it("lists the session's page during a pending Back by the page still shown", async () => {
    await goBackAsync();

    const result: ToolResult = await bench.runAsync(new TabsTool(bench.kit), bench.call({}));

    expect(texts(result).at(-1)).toBe("- tab page-1: this session's own page, https://shop.test/cart/, titled \"Cart\"");
  });

  it.each(["its document comes", "another load takes its place", "the page shown moves within its document"])("refuses to take a load's place when %s while the person decides", async change => {
    bench.keep("workspace-1", ["https://shop.test"]);
    bench.permissions.automaticDecision = null;
    await watchAsync();
    startNavigation();
    const failing: Promise<void> = CallFailures.expectAsync(navigateTo("https://shop.test/start"), PageChangedAfterGrantException, { reason: "Stale" });
    await vi.advanceTimersByTimeAsync(Resources.pendingDocumentWaitMilliseconds);
    if (change === "its document comes")
      commit();
    else if (change === "another load takes its place")
      startNavigation();
    else
      bench.surface.emitProtocolEvent(ToolBench.VIEW, "Page.navigatedWithinDocument", { frameId: "F1", url: "https://shop.test/cart/#pay" });
    bench.permissions.answerNext(PermissionDecision.AllowedOnce);

    await failing;
    expect(bench.surface.navigations).toEqual([]);
  });

  it("still fails as the page loading when the call has no time left to go anywhere", async () => {
    await watchAsync();
    startNavigation();
    const failing: Promise<void> = CallFailures.expectAsync(bench.runAsync(new NavigateTool(bench.kit),
      bench.call({ url: "https://shop.test/" }, new AbortController(), ToolBench.SESSION, Resources.readMarginMilliseconds)), PageLoadingException, { reason: "Unavailable" });

    await failing;
    expect(bench.surface.navigations).toEqual([]);
  });

  it("leaves a load the person started in their own tab alone, and doesn't hold the tab to its list while it runs", async () => {
    shareTab();
    void bench.kit.navigations.followAsync(ToolBench.VIEW);
    await vi.advanceTimersByTimeAsync(0);
    startNavigation();
    const failing: Promise<void> = CallFailures.expectAsync(navigateTo("https://shop.test/start", { tab: "page-1" }), PageLoadingException, { reason: "Unavailable" });
    await vi.advanceTimersByTimeAsync(15_000 - Resources.readMarginMilliseconds);

    await failing;
    expect([bench.surface.navigations, bench.permissions.requests, [...bench.surface.allowedOrigins]]).toEqual([[], [], []]);
  });

  it("holds the person's tab to its list only once the person's load there ended", async () => {
    shareTab();
    void bench.kit.navigations.followAsync(ToolBench.VIEW);
    await vi.advanceTimersByTimeAsync(0);
    startNavigation();
    bench.surface.afterNavigation = (): void => landAt("https://shop.test/start");
    const running: Promise<ToolResult> = navigateTo("https://shop.test/start", { tab: "page-1" });
    await vi.advanceTimersByTimeAsync(1_000);
    const held: number = bench.surface.allowedOrigins.size;
    commit();

    await running;

    expect([held, bench.surface.allowedOrigins.size, bench.surface.navigations.length]).toEqual([0, 1, 1]);
  });

  it.each(["its own", "the person's newer"])("in the person's tab, takes the place of %s load only when it started it", async kind => {
    shareTab();
    void bench.kit.navigations.followAsync(ToolBench.VIEW);
    await vi.advanceTimersByTimeAsync(0);
    bench.surface.afterNavigation = (): void => startAt("https://shop.test/help", "L2");
    const first: Promise<ToolResult> = navigateTo("https://shop.test/help", { tab: "page-1" });
    await vi.advanceTimersByTimeAsync(15_000);
    await first;
    const asked: number = bench.permissions.requests.length;
    if (kind === "the person's newer")
      startAt("https://shop.test/typed", "L4");
    bench.surface.afterNavigation = (): void => landAt("https://shop.test/start");

    const second: Promise<unknown> = navigateTo("https://shop.test/start", { tab: "page-1" }).then(t => t.structured, (error: unknown) => error);
    await vi.advanceTimersByTimeAsync(15_000);
    const outcome: unknown = await second;

    if (kind === "its own") {
      expect(outcome).toEqual({ page: { url: "https://shop.test/start", title: "Cart" } });
      expect(bench.permissions.requests.slice(asked).flatMap(t => t.details)).toContainEqual(LOADING);
    }
    else
      expect([outcome instanceof PageLoadingException, bench.surface.navigations.length]).toEqual([true, 1]);
  });

  it("names the page still shown and the load it replaces when a move in the person's tab first asks for the site", async () => {
    shareTab();
    void bench.kit.navigations.followAsync(ToolBench.VIEW);
    await vi.advanceTimersByTimeAsync(0);
    bench.surface.afterNavigation = (): void => startAt("https://shop.test/help", "L2");
    const first: Promise<ToolResult> = navigateTo("https://shop.test/help", { tab: "page-1" });
    await vi.advanceTimersByTimeAsync(15_000);
    await first;
    const asked: number = bench.permissions.requests.length;
    bench.surface.afterNavigation = (): void => landAt("https://other.test/");
    const second: Promise<ToolResult> = navigateTo("https://other.test/", { tab: "page-1" });
    await vi.advanceTimersByTimeAsync(15_000);
    await second;

    expect(bench.permissions.requests.slice(asked).map(t => [t.action, t.details.map(u => u.label)])).toEqual([
      ["browser.useSignedInSite", ["Page", "Uses", "From", "Still loading"]],
      ["browser.navigateInSharedTab", ["From", "To", "Still loading"]]
    ]);
  });
});
