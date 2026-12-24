/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ClosedPages } from "../../../src/app/services/closed-pages.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("ClosedPages", () => {
  let context: WindowContext;
  let reads: PromiseWithResolvers<JsonValue>[];

  function listingOf(...instances: readonly string[]): JsonObject {
    return { pages: instances.map(t => ({ instance: t, url: `https://example.com/${t}`, title: t, image: null })) };
  }

  function shown(closed: ClosedPages): readonly string[] {
    return closed.pages().map(t => t.instance);
  }

  beforeEach(() => {
    context = new WindowContext();
    reads = [];
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.readClosedPages)
        return declared(method, parameters);
      const read: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      reads.push(read);
      return read.promise;
    };
  });

  it("reads the closed tabs at first and after each change in any window, and keeps the newest answer", async () => {
    const closed: ClosedPages = new ClosedPages(context);
    context.emit(BrowserEvents.closedPagesChanged, null);
    reads[1]?.resolve(listingOf("b", "a"));
    await vi.waitFor(() => expect(shown(closed)).toEqual(["b", "a"]));
    reads[0]?.resolve(listingOf("a"));
    await reads[0]?.promise;
    await Promise.resolve();

    expect([shown(closed), reads.length, context.logs]).toEqual([["b", "a"], 2, []]);
  });

  it("shows none and logs it when they can't be read, and shows them again after the next change", async () => {
    const closed: ClosedPages = new ClosedPages(context);
    reads[0]?.resolve(listingOf("a"));
    await vi.waitFor(() => expect(shown(closed)).toEqual(["a"]));
    context.emit(BrowserEvents.closedPagesChanged, null);
    reads[1]?.reject(new Error("gone"));
    await vi.waitFor(() => expect(shown(closed)).toEqual([]));
    context.emit(BrowserEvents.closedPagesChanged, null);
    reads[2]?.resolve(listingOf("a"));
    await vi.waitFor(() => expect(shown(closed)).toEqual(["a"]));

    expect(context.logs).toEqual(["The closed tabs weren't read: Error."]);
  });

  it("reads no more once it closed, and drops an answer that comes later", async () => {
    const closed: ClosedPages = new ClosedPages(context);
    closed.close();
    context.emit(BrowserEvents.closedPagesChanged, null);
    reads[0]?.resolve(listingOf("a"));
    await reads[0]?.promise;
    await Promise.resolve();

    expect([shown(closed), reads.length, context.listenersOf(BrowserEvents.closedPagesChanged)]).toEqual([[], 1, 0]);
  });
});
