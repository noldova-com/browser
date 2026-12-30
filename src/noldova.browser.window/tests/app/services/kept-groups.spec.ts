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

  it("shows none and logs it when they can't be read, without what the answer held", async () => {
    const groups: KeptGroups = new KeptGroups(context);
    reads[0]?.resolve(listingOf("a"));
    await vi.waitFor(() => expect(shown(groups)).toEqual(["a"]));
    context.emit(BrowserEvents.tabGroupsChanged, null);
    reads[1]?.resolve({ groups: [{ name: "Secret" }] });
    await vi.waitFor(() => expect(shown(groups)).toEqual([]));

    expect(groups.restorable().size).toBe(0);
    expect(context.logs).toEqual(["The closed groups weren't read: ClosedPagesMalformedException."]);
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

    expect([early, afterwards, restored]).toEqual([[false, []], [true, []], ["a"]]);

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

    expect([shown(groups), context.requests.map(t => t.method), context.listenersOf(BrowserEvents.tabGroupsChanged)]).toEqual([[], [BrowserMethods.readTabGroups], 0]);
  });
});
