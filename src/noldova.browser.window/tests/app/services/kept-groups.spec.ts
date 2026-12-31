/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, ClosedPage, KeptTabGroup, KeptTabGroupListing } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { KeptGroups } from "../../../src/app/services/kept-groups.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("KeptGroups", () => {
  let context: WindowContext;
  let reads: PromiseWithResolvers<JsonValue>[];
  let failing: string | null;

  function groupOf(id: string): KeptTabGroup {
    return new KeptTabGroup(id, `Group ${id}`, "Blue", [new ClosedPage(`${id}-1`, `https://${id}.example/`, id, null)], 1);
  }

  function listingOf(...ids: readonly string[]): JsonValue {
    return new KeptTabGroupListing(ids.map(groupOf), ["deleted"]).toJson();
  }

  function shown(groups: KeptGroups): readonly string[] {
    return groups.groups().map(t => t.id);
  }

  beforeEach(() => {
    context = new WindowContext();
    reads = [];
    failing = null;
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => {
      if (method === failing)
        return Promise.reject(new Error("gone"));
      if (method !== BrowserMethods.readTabGroups)
        return declared(method, parameters);
      const read: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      reads.push(read);
      return read.promise;
    };
  });

  it("reads the groups at first and after each change in any window, and keeps the newest answer", async () => {
    const groups: KeptGroups = new KeptGroups(context);
    context.emit(BrowserEvents.tabGroupsChanged, null);
    reads[1]?.resolve(listingOf("b", "a"));
    await vi.waitFor(() => expect(shown(groups)).toEqual(["b", "a"]));
    reads[0]?.resolve(listingOf("a"));
    await reads[0]?.promise;
    await Promise.resolve();

    expect([shown(groups), [...groups.restorable()], reads.length, context.logs]).toEqual([["b", "a"], ["deleted"], 2, []]);
  });

  it("keeps those read last, and those that can still come back, and logs it when they can't be read, without what the answer held", async () => {
    const groups: KeptGroups = new KeptGroups(context);
    reads[0]?.resolve(listingOf("a"));
    await vi.waitFor(() => expect(shown(groups)).toEqual(["a"]));
    context.emit(BrowserEvents.tabGroupsChanged, null);
    reads[1]?.resolve({ groups: [{ name: "Secret" }] });
    await vi.waitFor(() => expect(context.logs).toEqual(["The closed groups weren't read: ClosedPagesMalformedException."]));
    const unread: readonly unknown[] = [shown(groups), [...groups.restorable()]];
    context.emit(BrowserEvents.tabGroupsChanged, null);
    reads[2]?.resolve(new KeptTabGroupListing([groupOf("b")]).toJson());
    await vi.waitFor(() => expect(shown(groups)).toEqual(["b"]));

    expect([unread, groups.restorable().size]).toEqual([[["a"], ["deleted"]], 0]);
  });

  it("says that a group was deleted, or came back in its place, when only the read after it fails, and changes nothing when the deletion failed too", async () => {
    const groups: KeptGroups = new KeptGroups(context);
    const listed: readonly KeptTabGroup[] = [3, 2, 1].map(t => new KeptTabGroup(`g${t}`, `Group ${t}`, "Blue", groupOf(`g${t}`).pages, t));
    reads[0]?.resolve(new KeptTabGroupListing(listed).toJson());
    await vi.waitFor(() => expect(shown(groups)).toEqual(["g3", "g2", "g1"]));
    const changeAsync = async (change: () => Promise<void>): Promise<readonly unknown[]> => {
      const count: number = reads.length;
      const changing: Promise<unknown> = change().catch((error: unknown) => String(error));
      await vi.waitFor(() => expect(reads).toHaveLength(count + 1));
      reads[count]?.reject(new Error("busy"));
      return [await changing, shown(groups), [...groups.restorable()]];
    };

    const deleted: readonly unknown[] = await changeAsync(() => groups.deleteAsync("g2"));
    const restored: readonly unknown[] = await changeAsync(() => groups.restoreAsync("g2"));
    const absent: readonly unknown[] = await changeAsync(() => groups.restoreAsync("g9"));
    const unlisted: readonly unknown[] = await changeAsync(() => groups.deleteAsync("g8"));
    failing = BrowserMethods.deleteTabGroup;
    const refused: readonly unknown[] = await changeAsync(() => groups.deleteAsync("g1"));

    expect(deleted).toEqual([undefined, ["g3", "g1"], ["g2"]]);
    expect(restored).toEqual([undefined, ["g3", "g2", "g1"], []]);
    expect(absent).toEqual([undefined, ["g3", "g2", "g1"], []]);
    expect(unlisted).toEqual([undefined, ["g3", "g2", "g1"], ["g8"]]);
    expect(refused).toEqual(["Error: gone", ["g3", "g2", "g1"], ["g8"]]);
  });

  it.each([[true, ["b"], ["a"]], [false, ["a", "b"], []]] as const)("shows what the last of two changes that overlap made of a group, when the reads after them fail (it is a deletion: %s)", async (isDeletionLast, listed, restorable) => {
    const groups: KeptGroups = new KeptGroups(context);
    reads[0]?.resolve(new KeptTabGroupListing(["a", "b"].map(groupOf)).toJson());
    await vi.waitFor(() => expect(shown(groups)).toEqual(["a", "b"]));
    if (isDeletionLast) {
      const deleting: Promise<void> = groups.deleteAsync("a");
      await vi.waitFor(() => expect(reads).toHaveLength(2));
      reads[1]?.resolve(new KeptTabGroupListing([groupOf("b")], ["a"]).toJson());
      await deleting;
    }
    const first: number = reads.length;
    const answers: PromiseWithResolvers<JsonValue>[] = [];
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.deleteTabGroup && method !== BrowserMethods.restoreTabGroup)
        return answer(method, parameters);
      const change: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      answers.push(change);
      return change.promise;
    };
    const changes: readonly Promise<void>[] = isDeletionLast ? [groups.restoreAsync("a"), groups.deleteAsync("a")] : [groups.deleteAsync("a"), groups.restoreAsync("a")];
    for (const [index, change] of answers.entries()) {
      change.resolve(true);
      await vi.waitFor(() => expect(reads).toHaveLength(first + index + 1));
    }
    for (const read of reads.slice(first))
      read.reject(new Error("busy"));
    await Promise.all(changes);

    expect([answers.length, shown(groups).toSorted(), [...groups.restorable()]]).toEqual([2, listed, restorable]);
  });

  it.each([[0, 1], [1, 0]] as const)("shows the answer of a read that worked when one that began after it fails (read %i ends first)", async (...ends) => {
    const groups: KeptGroups = new KeptGroups(context);
    context.emit(BrowserEvents.tabGroupsChanged, null);
    for (const end of ends) {
      if (end === 0)
        reads[0]?.resolve(listingOf("a"));
      else
        reads[1]?.reject(new Error("busy"));
      await Promise.allSettled([reads[end]?.promise]);
    }

    await vi.waitFor(() => expect([shown(groups), [...groups.restorable()], context.logs]).toEqual([["a"], ["deleted"], ["The closed groups weren't read: Error."]]));
  });

  it("keeps a change on top of a read that began before the runtime part made it, and shows none that it didn't make", async () => {
    const groups: KeptGroups = new KeptGroups(context);
    const deleting: Promise<void> = groups.deleteAsync("a");
    await vi.waitFor(() => expect(reads).toHaveLength(2));
    reads[0]?.resolve(listingOf("a", "b"));
    reads[1]?.reject(new Error("busy"));
    await deleting;
    const deleted: readonly unknown[] = [shown(groups), [...groups.restorable()]];
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.deleteTabGroup || method === BrowserMethods.restoreTabGroup ? Promise.resolve(false) : answer(method, parameters);
    for (const change of [groups.deleteAsync("b"), groups.restoreAsync("deleted")]) {
      await vi.waitFor(() => expect(reads.length).toBeGreaterThan(3));
      for (const read of reads.slice(2))
        read.reject(new Error("busy"));
      await change;
    }

    expect([deleted, shown(groups), [...groups.restorable()]]).toEqual([[["b"], ["deleted", "a"]], ["b"], ["deleted", "a"]]);
  });

  describe("once the person cleared any of the history", () => {
    function groupWith(id: string, ...pages: readonly string[]): KeptTabGroup {
      return new KeptTabGroup(id, `Group ${id}`, "Blue", pages.map(t => new ClosedPage(t, `https://${t}.example/`, t, null)), 1);
    }

    function pagesOf(groups: KeptGroups): readonly (readonly [string, readonly string[]])[] {
      return groups.groups().map(t => [t.name, t.pages.map(u => u.instance)]);
    }

    it("takes what went off the list at once, and every Undo, and keeps the rest, also when the groups can't be read after it", async () => {
      const groups: KeptGroups = new KeptGroups(context);
      reads[0]?.resolve(new KeptTabGroupListing([groupWith("old", "a"), groupWith("part", "b", "c"), groupWith("new", "d")], ["deleted"]).toJson());
      await vi.waitFor(() => expect(groups.groups()).toHaveLength(3));
      context.emit(BrowserEvents.tabGroupsChanged, null);
      context.emit(BrowserEvents.tabGroupsCleared, { instances: ["c", "d"] });
      const cleared: readonly unknown[] = [pagesOf(groups), [...groups.restorable()]];
      reads[1]?.reject(new Error("busy"));
      await vi.waitFor(() => expect(context.logs).toHaveLength(1));

      expect(cleared).toEqual([[["Group part", ["c"]], ["Group new", ["d"]]], []]);
      expect([pagesOf(groups), [...groups.restorable()]]).toEqual(cleared);
    });

    it("brings nothing back with an earlier read that ends after it, and shows what a later read brings", async () => {
      const groups: KeptGroups = new KeptGroups(context);
      context.emit(BrowserEvents.tabGroupsCleared, { instances: ["d"] });
      reads[0]?.resolve(new KeptTabGroupListing([groupWith("old", "a"), groupWith("new", "d")], ["deleted"]).toJson());
      await vi.waitFor(() => expect(groups.groups()).not.toEqual([]));
      const early: readonly unknown[] = [pagesOf(groups), [...groups.restorable()]];
      context.emit(BrowserEvents.tabGroupsChanged, null);
      reads[1]?.resolve(new KeptTabGroupListing([groupWith("later", "e"), groupWith("new", "d")]).toJson());

      await vi.waitFor(() => expect(pagesOf(groups)).toEqual([["Group later", ["e"]], ["Group new", ["d"]]]));
      expect(early).toEqual([[["Group new", ["d"]]], []]);
    });
  });

  it("forgets a deleted group once a read says that it can't come back, so a later failed read doesn't show it", async () => {
    const groups: KeptGroups = new KeptGroups(context);
    reads[0]?.resolve(listingOf("a"));
    await vi.waitFor(() => expect(shown(groups)).toEqual(["a"]));
    const deleting: Promise<void> = groups.deleteAsync("a");
    await vi.waitFor(() => expect(reads).toHaveLength(2));
    reads[1]?.resolve(new KeptTabGroupListing([], []).toJson());
    await deleting;
    const restoring: Promise<void> = groups.restoreAsync("a");
    await vi.waitFor(() => expect(reads).toHaveLength(3));
    reads[2]?.reject(new Error("busy"));
    await restoring;

    expect(shown(groups)).toEqual([]);
  });

  it("keeps a group of pages the person closes, name, color and tabs in their order, and only logs when that fails", async () => {
    const groups: KeptGroups = new KeptGroups(context);
    context.raiseTabGroupClosing("browser.page", { name: "Garden", color: "Green", instances: ["b", "a"] });
    context.raiseTabGroupClosing("other.page", { name: "Other", color: "Red", instances: ["c"] });
    failing = BrowserMethods.keepTabGroup;
    context.raiseTabGroupClosing("browser.page", { name: "Kitchen", color: "Red", instances: ["d"] });
    await vi.waitFor(() => expect(context.logs).toHaveLength(1));

    expect([context.requests.filter(t => t.method === BrowserMethods.keepTabGroup).map(t => t.parameters), context.logs, shown(groups)])
      .toEqual([[{ name: "Garden", color: "Green", instances: ["b", "a"] }, { name: "Kitchen", color: "Red", instances: ["d"] }], ["A closed group wasn't kept or finished: Error."], []]);
  });

  it("takes a group, or none that is gone, finishes one, and says when a group can't be deleted or brought back", async () => {
    const groups: KeptGroups = new KeptGroups(context);
    const gone: KeptTabGroup | null = await groups.takeAsync("a");
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.reopenTabGroup ? Promise.resolve(groupOf("a").toJson()) : declared(method, parameters);
    const taken: KeptTabGroup | null = await groups.takeAsync("a");
    const deleting: Promise<void> = groups.deleteAsync("a");
    await vi.waitFor(() => expect(reads).toHaveLength(2));
    context.emit(BrowserEvents.tabGroupsChanged, null);
    let isDeleted: boolean = false;
    void deleting.then(() => {
      isDeleted = true;
    });
    reads[1]?.resolve(listingOf("a"));
    await new Promise(resolve => queueMicrotask(() => queueMicrotask(() => queueMicrotask(() => queueMicrotask(() => resolve(null))))));
    const early: readonly unknown[] = [isDeleted, shown(groups)];
    reads[2]?.resolve(listingOf());
    await deleting;
    const afterwards: readonly unknown[] = [isDeleted, shown(groups)];
    const restoring: Promise<void> = groups.restoreAsync("a");
    await vi.waitFor(() => expect(reads).toHaveLength(4));
    reads[3]?.resolve(listingOf("a"));
    await restoring;
    const restored: readonly string[] = shown(groups);

    expect([early, afterwards, restored]).toEqual([[false, ["a"]], [true, []], ["a"]]);

    failing = BrowserMethods.finishTabGroup;
    await groups.finishAsync("a");
    failing = BrowserMethods.deleteTabGroup;
    const failed: Promise<unknown> = groups.deleteAsync("a").catch((error: unknown) => String(error));
    await vi.waitFor(() => expect(reads).toHaveLength(5));
    reads[4]?.resolve(listingOf("b"));
    const refusals: unknown[] = [await failed, shown(groups)];
    failing = BrowserMethods.restoreTabGroup;
    const failedToo: Promise<unknown> = groups.restoreAsync("a").catch((error: unknown) => String(error));
    await vi.waitFor(() => expect(reads).toHaveLength(6));
    reads[5]?.resolve(listingOf("c"));
    refusals.push(await failedToo, shown(groups));

    expect(refusals).toEqual(["Error: gone", ["b"], "Error: gone", ["c"]]);

    expect([gone, taken, context.logs]).toEqual([null, groupOf("a"), ["A closed group wasn't kept or finished: Error."]]);
    expect(context.requests.filter(t => t.method !== BrowserMethods.readTabGroups).map(t => [t.method, t.parameters])).toEqual([BrowserMethods.reopenTabGroup, BrowserMethods.reopenTabGroup, BrowserMethods.deleteTabGroup, BrowserMethods.restoreTabGroup,
      BrowserMethods.finishTabGroup, BrowserMethods.deleteTabGroup, BrowserMethods.restoreTabGroup].map(t => [t, { instance: "a" }]));
  });

  it("listens and reads no more once it closed, and drops an answer that comes later", async () => {
    const groups: KeptGroups = new KeptGroups(context);
    groups.close();
    context.emit(BrowserEvents.tabGroupsChanged, null);
    context.raiseTabGroupClosing("browser.page", { name: "Garden", color: "Green", instances: ["b"] });
    reads[0]?.resolve(listingOf("a"));
    await reads[0]?.promise;
    await Promise.resolve();

    expect([shown(groups), context.requests.map(t => t.method), context.listenersOf(BrowserEvents.tabGroupsChanged), context.listenersOf(BrowserEvents.tabGroupsCleared)]).toEqual([[], [BrowserMethods.readTabGroups], 0, 0]);
  });
});
