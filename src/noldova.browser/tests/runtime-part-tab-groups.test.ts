/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, ClosedPage, ClosedPageListing, HistoryListing, KeptTabGroup, KeptTabGroupListing } from "@noldova/browser.protocol";
import { ShellClients } from "@noldova/desktop.protocol";
import { ClientClosure, DatabaseDamagedException, type IMethodHandler, MethodFailureException, RequestContext } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RuntimePart } from "../src/runtime-part.ts";
import type { StoredTabGroup } from "../src/models/stored-tab-group.ts";
import { DatabaseAskingStore } from "../src/services/database-asking-store.ts";
import { DatabaseHoldStore } from "../src/services/database-hold-store.ts";
import { HistoryDatabase } from "../src/services/history-database.ts";
import { TabGroupStore } from "../src/services/tab-group-store.ts";
import { VisitWatch } from "../src/services/visit-watch.ts";
import type { JsonValue } from "../src/types/json-value.ts";
import { BrowserContext, writtenTo } from "./fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "./fixtures/missing-part.error.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";

const FIRST: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const SECOND: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
const HELD: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const CHAT: string = "1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b";
const EMPTY: string = "6fa459ea-ee8a-4ca4-894e-db77e160355e";
const UNKNOWN: string = "9b2d7a40-51c6-4f0e-b1d3-2a7c8e5f6011";
const ICON: string = "data:image/png;base64,iVBORw0KGgo=";

describe("RuntimePart's kept groups", () => {
  let context: BrowserContext;
  let part: RuntimePart;

  beforeEach(async () => {
    context = new BrowserContext(new ScriptedViews([]));
    new DatabaseHoldStore(context.database).add(HELD);
    new DatabaseHoldStore(context.database).add(SECOND);
    new DatabaseAskingStore(context.database).add(SECOND);
    part = new RuntimePart();
    await part.activateAsync(context);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await part.deactivateAsync();
  });

  function requestAsync(method: string, payload: JsonValue, client: string = ShellClients.mainProcess, window: number = 1, signal: AbortSignal = new AbortController().signal): Promise<JsonValue> {
    const handler: IMethodHandler | undefined = context.methods.get(method);
    if (Object.isUndefined(handler))
      throw new MissingPartError(`method ${method} the part registered`);
    return handler.handleAsync(new RequestContext(client, payload, signal, 1, window, null, null));
  }

  async function rememberAsync(instance: string, url: string, profileKey: string = "links"): Promise<void> {
    await requestAsync(BrowserMethods.rememberPage, { instance, profileKey, url, title: "Kept", image: ICON });
  }

  // Closes the tabs as a window does with a group the person closes: the group first, then each tab.
  async function closeGroupAsync(name: string, ...instances: readonly string[]): Promise<void> {
    await requestAsync(BrowserMethods.keepTabGroup, { name, color: "Green", instances });
    for (const instance of instances)
      await requestAsync(BrowserMethods.forgetPage, { instance, title: "Example" });
  }

  async function listAsync(): Promise<readonly KeptTabGroup[]> {
    return KeptTabGroupListing.fromJson(await requestAsync(BrowserMethods.readTabGroups, null)).groups;
  }

  async function closedAsync(): Promise<readonly string[]> {
    return ClosedPageListing.fromJson(await requestAsync(BrowserMethods.readClosedPages, null)).pages.map(t => t.url);
  }

  async function onlyAsync(): Promise<KeptTabGroup> {
    const [group]: readonly KeptTabGroup[] = await listAsync();
    if (Object.isUndefined(group))
      throw new MissingPartError("kept group");
    return group;
  }

  async function startAgainAsync(isRestored: boolean): Promise<void> {
    await part.deactivateAsync();
    const folder: string = context.moduleFolder;
    context = new BrowserContext(new ScriptedViews([]), context.database);
    context.answer("moduleFolder", folder);
    if (isRestored) {
      context.database.answer("restoredFrom", new Date());
      context.database.answer("settleRestored", () => undefined);
    }
    part = new RuntimePart();
    await part.activateAsync(context);
  }

  function marks(): readonly string[] {
    return new DatabaseHoldStore(context.database).read();
  }

  function askingMarks(): readonly string[] {
    return new DatabaseAskingStore(context.database).read();
  }

  async function openAsync(id: string, window: number = 1): Promise<KeptTabGroup | null> {
    const opened: JsonValue = await requestAsync(BrowserMethods.reopenTabGroup, { instance: id }, undefined, window);
    return Object.isNull(opened) ? null : KeptTabGroup.fromJson(opened);
  }

  function restorableAsync(): Promise<readonly string[]> {
    return requestAsync(BrowserMethods.readTabGroups, null).then(t => KeptTabGroupListing.fromJson(t).restorable);
  }

  // Holds the next turn of the history's file until the returned one ends.
  async function holdHistoryAsync(): Promise<PromiseWithResolvers<void>> {
    const opened = vi.spyOn(HistoryDatabase, "openAsync");
    await startAgainAsync(false);
    await listAsync();
    const database: HistoryDatabase | undefined = await opened.mock.results[0]?.value;
    if (Object.isUndefined(database))
      throw new MissingPartError("database");
    const read = Promise.withResolvers<void>();
    vi.spyOn(database.backgroundSaves, "readyAsync").mockReturnValueOnce(read.promise);
    return read;
  }

  function instancesOf(group: KeptTabGroup | null): readonly string[] {
    return group?.pages.map(t => t.instance) ?? [];
  }

  it("keeps a closed group with its pages in their order across a start, puts none of its tabs among the closed ones, and tells every window without an address", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(SECOND, "https://example.com/b");
    await closeGroupAsync("Garden", SECOND, FIRST);
    const closed: readonly string[] = await closedAsync();
    const told = context.events.get(BrowserEvents.tabGroupsChanged);
    await startAgainAsync(false);

    expect(await onlyAsync()).toMatchObject({ name: "Garden", color: "Green",
      pages: [new ClosedPage(SECOND, "https://example.com/b", "Kept", ICON), new ClosedPage(FIRST, "https://example.com/a", "Kept", ICON)] });
    expect([closed, told]).toEqual([[], [null]]);
  });

  it("keeps only the person's own pages with an address, and no group without one", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(CHAT, "https://example.com/chat", "workspace-1");
    await rememberAsync(EMPTY, "");
    await closeGroupAsync("Garden", FIRST, CHAT, EMPTY, UNKNOWN);
    await rememberAsync(CHAT, "https://example.com/chat", "workspace-1");
    await closeGroupAsync("Chat", CHAT, UNKNOWN);

    expect((await listAsync()).map(t => [t.name, t.pages.map(u => u.url)])).toEqual([["Garden", ["https://example.com/a"]]]);
  });

  it("puts the tabs among the closed ones when their group can't be written, so none is lost", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    vi.spyOn(TabGroupStore.prototype, "keep").mockImplementationOnce(() => {
      throw new Error("disk I/O error");
    });

    await expect(requestAsync(BrowserMethods.keepTabGroup, { name: "Garden", color: "Green", instances: [FIRST] })).rejects.toThrow();

    await requestAsync(BrowserMethods.forgetPage, { instance: FIRST, title: "Example" });

    expect([await listAsync(), await closedAsync()]).toEqual([[], ["https://example.com/a"]]);
  });

  it.each([["saved", true], ["not saved", false]] as const)("has the tabs that close while their group is saved among the closed ones only when it is %s in the end", async (_name, isSaved) => {
    const read: PromiseWithResolvers<void> = await holdHistoryAsync();
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(SECOND, "https://example.com/b");
    await rememberAsync(HELD, "https://example.com/c");
    if (!isSaved)
      vi.spyOn(TabGroupStore.prototype, "keep").mockImplementationOnce(() => {
        throw new Error("disk I/O error");
      });
    const keeping: Promise<unknown> = requestAsync(BrowserMethods.keepTabGroup, { name: "Garden", color: "Green", instances: [FIRST, SECOND, HELD] }).catch((error: unknown) => error);
    for (const instance of [FIRST, SECOND])
      await requestAsync(BrowserMethods.forgetPage, { instance, title: "Example" });
    const whileSaving: readonly string[] = await closedAsync();
    read.resolve();
    const answer: unknown = await keeping;
    const saved: readonly string[] = await closedAsync();
    await requestAsync(BrowserMethods.forgetPage, { instance: HELD, title: "Example" });

    expect([whileSaving, Object.isNull(answer)]).toEqual([[], isSaved]);
    expect([saved, await closedAsync(), (await listAsync()).length]).toEqual(isSaved ? [[], [], 1]
      : [["https://example.com/b", "https://example.com/a"], ["https://example.com/c", "https://example.com/b", "https://example.com/a"], 0]);
  });

  it("puts a tab the person opens again from a group among the closed ones once it closes by itself", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    await rememberAsync(FIRST, "https://example.com/a");
    await requestAsync(BrowserMethods.forgetPage, { instance: FIRST, title: "Example" });

    expect(await closedAsync()).toEqual(["https://example.com/a"]);
  });

  it("opens a group under new instances with their marks and keeps it until the window has it, which gets the same ones when it asks again", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(HELD, "https://example.com/b");
    await closeGroupAsync("Garden", FIRST, HELD);
    const { id }: KeptTabGroup = await onlyAsync();
    const closed: readonly string[] = marks();
    const opened: KeptTabGroup | null = await openAsync(id);
    const again: readonly (KeptTabGroup | null)[] = [await openAsync(id), await openAsync(id, 2)];
    const none: JsonValue = await requestAsync(BrowserMethods.reopenTabGroup, { instance: null });
    await requestAsync(BrowserMethods.finishTabGroup, { instance: null });
    await requestAsync(BrowserMethods.finishTabGroup, { instance: id }, undefined, 2);
    const kept: readonly KeptTabGroup[] = await listAsync();
    await requestAsync(BrowserMethods.finishTabGroup, { instance: id });

    expect([opened?.name, opened?.color, opened?.pages.map(t => t.url)]).toEqual(["Garden", "Green", ["https://example.com/a", "https://example.com/b"]]);
    expect(new Set(instancesOf(opened)).difference(new Set([FIRST, HELD])).size).toBe(2);
    expect([closed, marks()]).toEqual([[SECOND], [SECOND, instancesOf(opened)[1]]]);
    expect([again, none, kept.map(t => t.id)]).toEqual([[opened, null], null, [id]]);
    expect([await listAsync(), await openAsync(id)]).toEqual([[], null]);
  });

  it.each([["closed", "forget"], ["could not open", "both"], ["closed, though its mark could not be taken away", "refused"]] as const)(
    "gives a tab that the window %s before it finished a new instance with its marks when it asks again, and leaves the others as they are", async (_name, way) => {
      await rememberAsync(SECOND, "https://example.com/a");
      await rememberAsync(HELD, "https://example.com/b");
      await rememberAsync(FIRST, "https://example.com/c");
      await closeGroupAsync("Garden", SECOND, HELD, FIRST);
      const { id }: KeptTabGroup = await onlyAsync();
      const [lost = String.empty, ...live]: readonly string[] = instancesOf(await openAsync(id));
      for (const instance of way === "both" ? live : [lost, ...live])
        await rememberAsync(instance, "https://example.com/now");
      const expected = vi.spyOn(VisitWatch.prototype, "expectBack");
      vi.spyOn(TabGroupStore.prototype, "remove").mockImplementationOnce(() => {
        throw new Error("disk I/O error");
      });
      await expect(requestAsync(BrowserMethods.finishTabGroup, { instance: id })).rejects.toThrow("disk I/O error");
      if (way === "both")
        await rememberAsync(lost, "https://example.com/a");
      if (way === "refused")
        vi.spyOn(DatabaseAskingStore.prototype, "remove").mockImplementationOnce(() => {
          throw new Error("disk I/O error");
        });
      const closing: Promise<JsonValue> = requestAsync(BrowserMethods.forgetPage, { instance: lost, title: "Example" });
      await (way === "refused" ? expect(closing).rejects.toThrow("disk I/O error") : closing);
      const left: readonly string[] = marks();
      const again: readonly string[] = instancesOf(await openAsync(id));
      const same: readonly string[] = instancesOf(await openAsync(id));

      expect([again.length, again[0] === lost, again.slice(1), same]).toEqual([3, false, live, again]);
      expect([left, marks(), askingMarks().filter(t => t !== lost)]).toEqual([[live[0]], [live[0], again[0]], [again[0]]]);
      expect(new Set(expected.mock.calls.map(t => t[0]))).toEqual(new Set([again[0]]));
    });

  it("opens nothing and changes no mark while those of a tab the window closed can't be written again, and opens it with them once they can", async () => {
    await rememberAsync(SECOND, "https://example.com/a");
    await rememberAsync(HELD, "https://example.com/b");
    await closeGroupAsync("Garden", SECOND, HELD);
    const { id }: KeptTabGroup = await onlyAsync();
    const [lost = String.empty, live = String.empty]: readonly string[] = instancesOf(await openAsync(id));
    for (const instance of [lost, live])
      await rememberAsync(instance, "https://example.com/now");
    await requestAsync(BrowserMethods.forgetPage, { instance: lost, title: "Example" });
    const adding = vi.spyOn(DatabaseAskingStore.prototype, "add").mockImplementation(() => {
      throw new Error("disk I/O error");
    });
    for (const _ of [1, 2])
      await expect(openAsync(id)).rejects.toThrow("disk I/O error");
    const refused: readonly unknown[] = [marks(), askingMarks()];
    adding.mockRestore();
    const again: readonly string[] = instancesOf(await openAsync(id));

    expect([refused, again[1], again[0] === lost]).toEqual([[[live], []], live, false]);
    expect([marks(), askingMarks()]).toEqual([[live, again[0]], [again[0]]]);
  });

  it("gives a group two windows ask for at once to the first one only", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await closeGroupAsync("Garden", HELD);
    const { id }: KeptTabGroup = await onlyAsync();

    const [first, second] = await Promise.all([openAsync(id, 1), openAsync(id, 2)]);

    expect([first?.pages.map(t => t.url), second]).toEqual([["https://example.com/a"], null]);
    expect(marks()).toEqual([SECOND, ...instancesOf(first)]);
  });

  it("gives a group whose window closed before it had it to the next window, and drops the marks no tab got", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await rememberAsync(SECOND, "https://example.com/b");
    await closeGroupAsync("Garden", HELD, SECOND);
    const { id }: KeptTabGroup = await onlyAsync();
    const lost: KeptTabGroup | null = await openAsync(id);
    const [shown = String.empty, unshown] = instancesOf(lost);
    await rememberAsync(shown, "https://example.com/a");
    await context.close(new ClientClosure(1, 2));
    const other: KeptTabGroup | null = await openAsync(id, 2);
    await context.close(new ClientClosure(1, 1));
    const left: readonly string[] = marks();
    const opened: KeptTabGroup | null = await openAsync(id, 2);

    expect([other, left]).toEqual([null, [shown]]);
    expect(instancesOf(opened)).not.toContain(shown);
    expect(marks()).toEqual([shown, ...instancesOf(opened)]);
    expect(askingMarks()).toEqual([instancesOf(opened)[1]]);
    expect(askingMarks()).not.toContain(unshown);
  });

  it("keeps a tab once, whose window names it twice", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(SECOND, "https://example.com/b");
    await closeGroupAsync("Garden", SECOND, FIRST, SECOND);

    expect((await onlyAsync()).pages.map(t => t.instance)).toEqual([SECOND, FIRST]);
  });

  it("opens a tab once that a stored group holds twice, and leaves no mark of it when its window closes before it had the group", async () => {
    await rememberAsync(SECOND, "https://example.com/b");
    await closeGroupAsync("Garden", SECOND);
    const { id }: KeptTabGroup = await onlyAsync();
    const before: readonly string[] = marks();
    const find: TabGroupStore["find"] = TabGroupStore.prototype.find;
    vi.spyOn(TabGroupStore.prototype, "find").mockImplementation(function (this: TabGroupStore, asked: string): StoredTabGroup | null {
      const group: StoredTabGroup | null = find.call(this, asked);
      return group?.withTabs([...group.tabs, ...group.tabs]) ?? null;
    });
    const opened: readonly string[] = instancesOf(await openAsync(id));
    const held: readonly (readonly string[])[] = [marks(), askingMarks()];
    await context.close(new ClientClosure(1, 1));

    expect(opened).toHaveLength(1);
    expect(held).toEqual([[...before, ...opened], opened]);
    expect([marks(), askingMarks()]).toEqual([before, []]);
  });

  it.each([["group", BrowserMethods.reopenTabGroup], ["page of a group", BrowserMethods.openTabGroupPage]] as const)("gives no %s to a window that closed while the history was read, so the next window gets it",
    async (_name, method) => {
      const opened = vi.spyOn(HistoryDatabase, "openAsync");
      await startAgainAsync(false);
      await rememberAsync(HELD, "https://example.com/a");
      await closeGroupAsync("Garden", HELD);
      const database: HistoryDatabase | undefined = await opened.mock.results[0]?.value;
      if (Object.isUndefined(database))
        throw new MissingPartError("database");
      const instance: string = method === BrowserMethods.reopenTabGroup ? (await onlyAsync()).id : HELD;
      const read = Promise.withResolvers<void>();
      vi.spyOn(database.backgroundSaves, "readyAsync").mockReturnValueOnce(read.promise);
      const closing: AbortController = new AbortController();
      const asked: Promise<JsonValue> = requestAsync(method, { instance }, undefined, 1, closing.signal);
      closing.abort();
      await context.close(new ClientClosure(1, 1));
      read.resolve();
      const first: JsonValue = await asked;
      const left: readonly string[] = marks();
      const second: JsonValue = await requestAsync(method, { instance }, undefined, 2);

      expect([first, left, Object.isNull(second)]).toEqual([null, [SECOND], false]);
      expect(marks().length).toBe(2);
    });

  it("drops the marks of a page from a group that its window never showed, once that window closes, and keeps those of one it showed", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await closeGroupAsync("Garden", HELD);
    const openPageAsync = async (window: number): Promise<string> =>
      ClosedPage.fromJson(await requestAsync(BrowserMethods.openTabGroupPage, { instance: HELD }, undefined, window)).instance;
    const shown: string = await openPageAsync(1);
    const again: string = await openPageAsync(1);
    await rememberAsync(shown, "https://example.com/a");
    const lost: string = await openPageAsync(1);
    const other: string = await openPageAsync(2);
    const before: readonly string[] = marks();
    await context.close(new ClientClosure(1, 1));

    expect([again, new Set([shown, lost, other]).size, before]).toEqual([shown, 3, [SECOND, shown, lost, other]]);
    expect(marks()).toEqual([SECOND, shown, other]);
  });

  it.each([["never showed", false], ["shows", true]] as const)("drops the marks of a tab that left its group while it opened once the window closes, unless it is one the window %s", async (_name, isShown) => {
    await rememberAsync(SECOND, "https://other.example/a");
    await rememberAsync(HELD, "https://example.com/b");
    await closeGroupAsync("Garden", SECOND, HELD);
    const { id }: KeptTabGroup = await onlyAsync();
    const [left = String.empty, stayed = String.empty] = instancesOf(await openAsync(id));
    if (isShown)
      await rememberAsync(left, "https://other.example/a");
    await requestAsync(BrowserMethods.removeSiteVisits, { host: "other.example" });
    const again: KeptTabGroup | null = await openAsync(id);
    await rememberAsync(stayed, "https://example.com/b");
    await requestAsync(BrowserMethods.finishTabGroup, { instance: id });
    const finished: readonly unknown[] = [marks(), askingMarks(), await listAsync()];
    await context.close(new ClientClosure(1, 1));

    expect([instancesOf(again), finished]).toEqual([[stayed], [[left, stayed], [left], []]]);
    expect([marks(), askingMarks()]).toEqual(isShown ? [[left, stayed], [left]] : [[stayed], []]);
  });

  it("drops the marks of a whole group the person cleared while it opened once the window closes", async () => {
    await rememberAsync(SECOND, "https://example.com/a");
    await closeGroupAsync("Garden", SECOND);
    const { id }: KeptTabGroup = await onlyAsync();
    const opened: readonly string[] = instancesOf(await openAsync(id));
    await requestAsync(BrowserMethods.removeSiteVisits, { host: "example.com" });
    const again: KeptTabGroup | null = await openAsync(id);
    await requestAsync(BrowserMethods.finishTabGroup, { instance: id });
    const finished: readonly unknown[] = [again, marks(), askingMarks()];
    await context.close(new ClientClosure(1, 1));

    expect([finished, marks(), askingMarks()]).toEqual([[null, [HELD, ...opened], opened], [HELD], []]);
  });

  it("drops the marks of a group's tabs that no window showed when the window closes while it finishes", async () => {
    const opened = vi.spyOn(HistoryDatabase, "openAsync");
    await startAgainAsync(false);
    await rememberAsync(HELD, "https://example.com/a");
    await closeGroupAsync("Garden", HELD);
    const { id }: KeptTabGroup = await onlyAsync();
    const database: HistoryDatabase | undefined = await opened.mock.results[0]?.value;
    if (Object.isUndefined(database))
      throw new MissingPartError("database");
    await openAsync(id);
    const read = Promise.withResolvers<void>();
    vi.spyOn(database.backgroundSaves, "readyAsync").mockReturnValueOnce(read.promise);
    const finishing: Promise<JsonValue> = requestAsync(BrowserMethods.finishTabGroup, { instance: id });
    await context.close(new ClientClosure(1, 1));
    read.resolve();
    await finishing;

    expect([marks(), await listAsync()]).toEqual([[SECOND], []]);
  });

  it("gives a page of a group a new instance after the window closed the one it had", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await closeGroupAsync("Garden", HELD);
    const first: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.openTabGroupPage, { instance: HELD }));
    await requestAsync(BrowserMethods.forgetPage, { instance: first.instance, title: "Example" });
    const second: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.openTabGroupPage, { instance: HELD }));

    expect([second.instance === first.instance, marks()]).toEqual([false, [SECOND, second.instance]]);
  });

  it("gives each page of a group its own new instance when the window asks for one before it shows another, and the same again when it asks once more", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await rememberAsync(SECOND, "https://other.example/a");
    await closeGroupAsync("Garden", HELD, SECOND);
    const openPageAsync = async (instance: string): Promise<ClosedPage> => ClosedPage.fromJson(await requestAsync(BrowserMethods.openTabGroupPage, { instance }));

    const first: ClosedPage = await openPageAsync(HELD);
    const second: ClosedPage = await openPageAsync(SECOND);
    const again: readonly ClosedPage[] = [await openPageAsync(HELD), await openPageAsync(SECOND)];

    expect(new Set([HELD, SECOND, first.instance, second.instance]).size).toBe(4);
    expect([first.url, second.url]).toEqual(["https://example.com/a", "https://other.example/a"]);
    expect(again.map(t => [t.instance, t.url])).toEqual([[first.instance, first.url], [second.instance, second.url]]);
  });

  it("says in the log, without an address, when the marks no tab got stay", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await closeGroupAsync("Garden", HELD);
    await openAsync((await onlyAsync()).id);
    vi.spyOn(context.database, "run").mockImplementation(() => {
      throw new DatabaseDamagedException("Browser", "module.sqlite", 11, "damaged");
    });

    await context.close(new ClientClosure(1, 1));

    expect(writtenTo(context.log)).toContainEqual(expect.stringMatching(/^The marks of a tab that no window opened from its group stay: /));
    expect(writtenTo(context.log).join()).not.toContain("example.com");
    vi.restoreAllMocks();
  });

  it("opens one page of a group under a new instance and keeps the group, and none for a page it doesn't know", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await closeGroupAsync("Garden", HELD);
    const page: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.openTabGroupPage, { instance: HELD }));
    const none: readonly JsonValue[] = [await requestAsync(BrowserMethods.openTabGroupPage, { instance: UNKNOWN }), await requestAsync(BrowserMethods.openTabGroupPage, { instance: null })];

    expect([page.url, page.instance === HELD, marks()]).toEqual(["https://example.com/a", false, [SECOND, page.instance]]);
    expect([none, (await onlyAsync()).pages.map(t => t.instance)]).toEqual([[null, null], [HELD]]);
  });

  it.each([["second", DatabaseHoldStore, 1], ["last", DatabaseAskingStore, 0]] as const)("writes no mark and keeps the group when the %s mark can't be written, and opens it when the window asks again",
    async (_name, storeClass, written) => {
      await rememberAsync(HELD, "https://example.com/a");
      await rememberAsync(SECOND, "https://example.com/b");
      await closeGroupAsync("Garden", HELD, SECOND);
      const { id }: KeptTabGroup = await onlyAsync();
      const add = storeClass.prototype.add;
      let writes: number = 0;
      const adding = vi.spyOn(storeClass.prototype, "add").mockImplementation(function(this: DatabaseHoldStore & DatabaseAskingStore, instance: string): void {
        if (writes++ === written)
          throw new Error("disk I/O error");
        add.call(this, instance);
      });

      await expect(openAsync(id)).rejects.toThrow("disk I/O error");
      const left: readonly unknown[] = [marks(), askingMarks(), (await onlyAsync()).id];
      adding.mockRestore();
      const opened: KeptTabGroup | null = await openAsync(id);

      expect(left).toEqual([[], [], id]);
      expect([marks(), askingMarks()]).toEqual([instancesOf(opened), [instancesOf(opened)[1]]]);
    });

  it("keeps the groups when the tabs' own file is damaged", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await closeGroupAsync("Garden", HELD);
    const { id }: KeptTabGroup = await onlyAsync();
    context.database.failNext("run", new DatabaseDamagedException("Browser", "module.sqlite", 11, "damaged"));

    await expect(openAsync(id)).rejects.toThrow(DatabaseDamagedException);

    expect((await onlyAsync()).id).toBe(id);
  });

  it("lists none while the history's file can't be opened", async () => {
    vi.spyOn(HistoryDatabase, "openAsync").mockRejectedValue(new Error("The file is locked."));
    await startAgainAsync(false);

    expect(await listAsync()).toEqual([]);
  });

  it("passes on what else keeps the groups from being read", async () => {
    vi.spyOn(TabGroupStore.prototype, "list").mockImplementation(() => {
      throw new Error("disk I/O error");
    });

    await expect(listAsync()).rejects.toThrow("disk I/O error");
  });

  it("keeps nothing of a group in the module's database, so a copy of it brings back none the person cleared", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    const tables: readonly unknown[] = context.database.readAll("SELECT name FROM sqlite_master WHERE type = 'table'").map(t => t["name"]);
    const held: readonly unknown[] = tables.flatMap(t => context.database.readAll(`SELECT * FROM "${String(t)}"`)).filter(t => /Garden|example\.com/v.test(JSON.stringify(t)));
    await requestAsync(BrowserMethods.clearHistory, null);
    await startAgainAsync(true);

    expect([tables.length > 0, held, await listAsync()]).toEqual([true, [], []]);
  });

  it("deletes a group and gives it back, and does nothing without one named", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    const group: KeptTabGroup = await onlyAsync();
    const answers: JsonValue[] = [await requestAsync(BrowserMethods.deleteTabGroup, { instance: null })];
    const kept: readonly KeptTabGroup[] = await listAsync();
    answers.push(await requestAsync(BrowserMethods.deleteTabGroup, { instance: group.id }));
    for (const instance of [null, UNKNOWN])
      answers.push(await requestAsync(BrowserMethods.restoreTabGroup, { instance }));
    const deleted: readonly KeptTabGroup[] = await listAsync();
    const restorable: (readonly string[])[] = [await restorableAsync()];
    answers.push(await requestAsync(BrowserMethods.restoreTabGroup, { instance: group.id }));
    restorable.push(await restorableAsync());
    const restored: readonly KeptTabGroup[] = await listAsync();
    answers.push(await requestAsync(BrowserMethods.deleteTabGroup, { instance: UNKNOWN }));
    await requestAsync(BrowserMethods.finishTabGroup, { instance: group.id });

    expect([kept, deleted, restored, await listAsync()]).toEqual([[group], [], [group], [group]]);
    expect(restorable).toEqual([[group.id], []]);
    expect(answers).toEqual([false, true, false, false, true, false]);
  });

  it("gives a deleted group back later when it can't be written now, and none once the person cleared any of the history", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    const { id }: KeptTabGroup = await onlyAsync();
    await requestAsync(BrowserMethods.deleteTabGroup, { instance: id });
    vi.spyOn(TabGroupStore.prototype, "keep").mockImplementationOnce(() => {
      throw new Error("disk I/O error");
    });
    await expect(requestAsync(BrowserMethods.restoreTabGroup, { instance: id })).rejects.toThrow("disk I/O error");
    await requestAsync(BrowserMethods.restoreTabGroup, { instance: id });
    const restored: readonly string[] = (await listAsync()).map(t => t.id);
    await requestAsync(BrowserMethods.deleteTabGroup, { instance: id });
    const told: number | undefined = context.events.get(BrowserEvents.tabGroupsChanged)?.length;
    await requestAsync(BrowserMethods.removeSiteVisits, { host: "other.example" });
    const toldAfter: number | undefined = context.events.get(BrowserEvents.tabGroupsChanged)?.length;
    await requestAsync(BrowserMethods.restoreTabGroup, { instance: id });

    expect([restored, await listAsync(), await restorableAsync()]).toEqual([[id], [], []]);
    expect(toldAfter).toBeGreaterThan(told ?? 0);
  });

  it("tells the windows which tabs the groups still have once the person cleared any of the history, by their instances alone", async () => {
    const now: number = Date.now();
    vi.useFakeTimers({ now: now - 3_600_000, toFake: ["Date"] });
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    vi.useRealTimers();
    await rememberAsync(SECOND, "https://example.com/b");
    await rememberAsync(UNKNOWN, "https://other.example/c");
    await closeGroupAsync("Kitchen", SECOND, UNKNOWN);
    const before: number | undefined = context.events.get(BrowserEvents.tabGroupsCleared)?.length;
    await requestAsync(BrowserMethods.removeSiteVisits, { host: "other.example" });
    await requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: now - 1_800_000 });
    await requestAsync(BrowserMethods.clearHistory, null);

    expect([before, context.events.get(BrowserEvents.tabGroupsCleared)]).toEqual([0, [{ instances: [SECOND, FIRST] }, { instances: [FIRST] }, { instances: [] }]]);
  });

  it("gives no deleted group back after a clearing that failed in part", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    const { id }: KeptTabGroup = await onlyAsync();
    const removeSite = TabGroupStore.prototype.removeSite;
    let calls: number = 0;
    vi.spyOn(TabGroupStore.prototype, "removeSite").mockImplementation(function(this: TabGroupStore, host: string): void {
      if (++calls === 2)
        throw new Error("disk I/O error");
      removeSite.call(this, host);
    });
    const removing: Promise<JsonValue> = requestAsync(BrowserMethods.removeSiteVisits, { host: "other.example" });
    const deleting: Promise<JsonValue> = requestAsync(BrowserMethods.deleteTabGroup, { instance: id });
    await expect(removing).rejects.toThrow("disk I/O error");
    await deleting;
    await requestAsync(BrowserMethods.restoreTabGroup, { instance: id });

    expect([calls, await listAsync(), context.events.get(BrowserEvents.tabGroupsCleared)]).toEqual([2, [], []]);
  });

  it.each([
    ["the browsing data", BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: null }], ["the history", BrowserMethods.clearHistory, null],
    ["the site", BrowserMethods.removeSiteVisits, { host: "example.com" }]
  ] as const)("forgets the groups with %s, also one that closes while it is being cleared", async (_name, method, payload) => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    await rememberAsync(SECOND, "https://example.com/b");

    await Promise.all([requestAsync(method, payload), closeGroupAsync("Late", SECOND)]);

    expect(await listAsync()).toEqual([]);
  });

  it("takes a page removed from the history out of its group", async () => {
    await part.deactivateAsync();
    const surface: ScriptedViews = new ScriptedViews([]);
    surface.instances.set("view-1", EMPTY);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    surface.serveWorlds();
    surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "about:blank", securityOrigin: "null" } } });
    const folder: string = context.moduleFolder;
    context = new BrowserContext(surface, context.database);
    context.answer("moduleFolder", folder);
    part = new RuntimePart();
    await part.activateAsync(context);
    surface.open("view-1", "links");
    surface.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "main", url: "https://example.com/b", loaderId: "loader", navigationType: "differentDocument" });
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://example.com/b" }, type: "Navigation" });
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(EMPTY, "https://example.com/b");
    await closeGroupAsync("Garden", FIRST, EMPTY);
    const [visit] = HistoryListing.fromJson(await requestAsync(BrowserMethods.readHistory, { text: "", before: null })).visits;

    await requestAsync(BrowserMethods.removeVisit, { id: visit?.id ?? 0 });

    expect((await onlyAsync()).pages.map(t => t.url)).toEqual(["https://example.com/a"]);
  });

  it.each([
    [BrowserMethods.readTabGroups, null], [BrowserMethods.keepTabGroup, { name: "Garden", color: "Green", instances: [] }], [BrowserMethods.reopenTabGroup, { instance: FIRST }],
    [BrowserMethods.finishTabGroup, { instance: FIRST }], [BrowserMethods.deleteTabGroup, { instance: FIRST }], [BrowserMethods.restoreTabGroup, { instance: FIRST }], [BrowserMethods.openTabGroupPage, { instance: FIRST }]
  ] as const)("takes %s only from a window of the app", async (method, payload) => {
    await expect(requestAsync(method, payload, "other")).rejects.toThrow(MethodFailureException);
  });
});
