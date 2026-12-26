/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CompletableSites } from "../../../src/app/services/completable-sites.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("CompletableSites", () => {
  let context: WindowContext;
  let answers: PromiseWithResolvers<JsonValue>[];
  let sites: CompletableSites;

  function reads(): number {
    return context.requests.filter(t => t.method === BrowserMethods.readTypedSites).length;
  }

  async function answerAsync(index: number, hosts: readonly string[]): Promise<void> {
    answers[index]?.resolve({ hosts: [...hosts] });
    await vi.waitFor(() => expect(sites.hosts).toEqual(hosts));
  }

  beforeEach(() => {
    context = new WindowContext();
    answers = [];
    context.answerRequest = () => {
      const answer: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      answers.push(answer);
      return answer.promise;
    };
    sites = new CompletableSites(context);
  });

  // As the runtime part tells of a removal.
  function tellRemoval(): void {
    context.emit(BrowserEvents.historyRemoved, null);
    context.emit(BrowserEvents.historyChanged, null);
  }

  it("reads the sites as the window starts and after each change of the history, and has the last ones until the next answer", async () => {
    const before: readonly string[] = sites.hosts;
    await answerAsync(0, ["one.example"]);
    context.emit(BrowserEvents.historyChanged, null);
    const during: readonly string[] = sites.hosts;
    await answerAsync(1, ["two.example", "one.example"]);

    expect([before, during, reads()]).toEqual([[], ["one.example"], 2]);
  });

  it("reads them again once for all changes during a read", async () => {
    context.emit(BrowserEvents.historyChanged, null);
    sites.read();
    const during: number = reads();
    await answerAsync(0, ["one.example"]);
    await vi.waitFor(() => expect(reads()).toBe(2));
    await answerAsync(1, ["two.example"]);

    expect([during, reads()]).toEqual([1, 2]);
  });

  it("has none once they can't be read, and logs only the kind of failure", async () => {
    await answerAsync(0, ["one.example"]);
    sites.read();
    answers[1]?.reject(new RangeError("secret words"));
    await vi.waitFor(() => expect(sites.hosts).toEqual([]));

    expect(context.logs).toEqual(["The sites the person typed weren't read, so the address field completes none: RangeError."]);
  });

  it("has none after a removal until the next answer, also when a read from before it answers later", async () => {
    await answerAsync(0, ["removed.example", "one.example"]);
    sites.read();
    tellRemoval();
    const removed: readonly string[] = sites.hosts;
    answers[1]?.resolve({ hosts: ["removed.example", "one.example"] });
    await vi.waitFor(() => expect(reads()).toBe(3));
    const answered: readonly string[] = sites.hosts;
    await answerAsync(2, ["one.example"]);

    expect([removed, answered, sites.hosts]).toEqual([[], [], ["one.example"]]);
  });

  it("reads the sites once for a removal, and has none until then", async () => {
    await answerAsync(0, ["removed.example", "one.example"]);
    tellRemoval();
    const removed: readonly string[] = sites.hosts;
    await answerAsync(1, ["one.example"]);

    expect([removed, reads()]).toEqual([[], 2]);
  });

  it("reads no more after it closed", async () => {
    context.emit(BrowserEvents.historyChanged, null);
    sites.close();
    await answerAsync(0, ["one.example"]);

    expect([reads(), context.listenersOf(BrowserEvents.historyChanged), context.listenersOf(BrowserEvents.historyRemoved)]).toEqual([1, 0, 0]);
  });
});
