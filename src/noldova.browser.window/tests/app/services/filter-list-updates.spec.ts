/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { FilterListsMalformedException } from "../../../src/app/exceptions/filter-lists-malformed.exception.ts";
import { FilterListUpdates } from "../../../src/app/services/filter-list-updates.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("FilterListUpdates", () => {
  it("reads the lists' state, asks for an update, follows the event, and is one for a window part", async () => {
    const context: WindowContext = new WindowContext();
    const updates: FilterListUpdates = FilterListUpdates.of(context);
    const before: unknown = updates.lists();

    await updates.readAsync();
    const read: unknown = updates.lists()?.updatedAt;
    await updates.updateAsync();
    const updated: unknown = updates.lists()?.updatedAt;
    context.emit(BrowserEvents.filterListsChanged, { titles: ["EasyList"], updatedAt: 9, isUpdating: true, hasFailed: false, lacksScriptlets: false });

    expect([before, read, updated, updates.lists()?.updatedAt, FilterListUpdates.of(context) === updates]).toEqual([null, null, 5, 9, true]);
    expect(context.requests.map(t => t.method)).toEqual(["browser.readFilterLists", "browser.updateFilterLists"]);
    updates.close();
    expect(context.listenersOf(BrowserEvents.filterListsChanged)).toBe(0);
  });

  it("logs a state it can't read and keeps the one before", async () => {
    const context: WindowContext = new WindowContext();
    const updates: FilterListUpdates = new FilterListUpdates(context);
    context.answerRequest = () => Promise.reject(new RangeError("stopped"));

    await updates.readAsync();
    context.answerRequest = () => Promise.resolve({});
    await updates.readAsync();

    expect([updates.lists(), context.logs]).toEqual([null, ["RangeError", FilterListsMalformedException.name].map(t => `The filter lists' state wasn't read: ${t}.`)]);
    updates.close();
  });
});
